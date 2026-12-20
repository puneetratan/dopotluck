import { inviteMessage } from '@dopotluck/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useEvent } from '@/features/events/api';
import { useCreateInvites, useInvites, useShareLink } from '@/features/invites/api';
import {
  contactsAccess,
  loadContacts,
  presentAccessPicker,
  type ContactsAccess,
  type PhoneContact,
} from '@/features/invites/contacts';
import { sendByEmail, sendByText } from '@/features/invites/send';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { fieldStyles } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

/** Pick people from the phone book; texts go from the host's own Messages app. */
export default function ContactsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const event = useEvent(id);
  const link = useShareLink(id);
  const invites = useInvites(id);
  const createInvites = useCreateInvites(id, session?.user.id);

  // Asks for permission the first time, then reads the phone book (on the device only).
  const book = useQuery({
    queryKey: ['phone-contacts'],
    gcTime: 0,
    retry: false,
    queryFn: async (): Promise<{ access: ContactsAccess; contacts: PhoneContact[] }> => {
      const access = await contactsAccess(true);
      const ok = access === 'all' || access === 'limited';
      return { access, contacts: ok ? await loadContacts() : [] };
    },
  });
  const access = book.isPending ? 'loading' : book.error ? 'denied' : book.data.access;
  const contacts = useMemo(() => book.data?.contacts ?? [], [book.data]);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // People already invited (matched by phone or email) can't be picked again.
  const already = useMemo(() => {
    const set = new Set<string>();
    for (const i of invites.data ?? []) {
      if (i.phone) set.add(i.phone);
      if (i.email) set.add(i.email.toLowerCase());
    }
    return set;
  }, [invites.data]);
  const isInvited = (c: PhoneContact) =>
    (!!c.phone && already.has(c.phone)) || (!!c.email && already.has(c.email));

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? contacts.filter((c) => c.name.toLowerCase().includes(q) || c.display.includes(q))
      : contacts;
    const groups = new Map<string, PhoneContact[]>();
    for (const c of filtered) {
      const letter = /[a-z]/i.test(c.name[0] ?? '') ? c.name[0]!.toUpperCase() : '#';
      groups.set(letter, [...(groups.get(letter) ?? []), c]);
    }
    return [...groups.entries()].map(([title, data]) => ({ title, data }));
  }, [contacts, query]);

  const chosen = contacts.filter((c) => picked[c.id] && !isInvited(c));
  const bySms = chosen.filter((c) => c.via === 'sms');
  const byEmail = chosen.filter((c) => c.via === 'email');

  async function invite() {
    if (!event.data || !link.data || chosen.length === 0) return;
    setError(null);
    setSending(true);
    try {
      const message = inviteMessage({
        title: event.data.title,
        type: event.data.type,
        startsAt: event.data.starts_at,
        timezone: event.data.timezone,
        url: link.data,
      });
      const sent: PhoneContact[] = [];
      if (
        bySms.length &&
        (await sendByText(
          bySms.map((c) => c.phone!),
          message,
        ))
      )
        sent.push(...bySms);
      if (
        byEmail.length &&
        (await sendByEmail(
          byEmail.map((c) => c.email!),
          event.data.title,
          message,
        ))
      ) {
        sent.push(...byEmail);
      }
      if (sent.length === 0) return; // host backed out of Messages/Mail: record nothing
      await createInvites.mutateAsync(
        sent.map((c) => ({
          name: c.name,
          phone: c.via === 'sms' ? c.phone : null,
          email: c.via === 'email' ? c.email : null,
          channel: c.via,
        })),
      );
      router.back();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (access === 'loading') {
    return <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />;
  }

  if (access === 'denied' || access === 'undetermined') {
    return (
      <View style={styles.empty}>
        <Text style={type.heading}>Contacts are off</Text>
        <Text style={[type.muted, { textAlign: 'center' }]}>
          Allow dopotluck to see your contacts to pick who to invite. Nothing is uploaded; only the
          people you invite are saved to this event.
        </Text>
        {book.error ? <Text style={styles.error}>{book.error.message}</Text> : null}
        <Button title="Open Settings" onPress={() => Linking.openSettings()} />
        <Button title="Share the link instead" variant="outline" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <View style={styles.top}>
        <TextInput
          style={fieldStyles.input}
          value={query}
          onChangeText={setQuery}
          placeholder="Search contacts"
          placeholderTextColor={colors.inkMuted}
          accessibilityLabel="Search contacts"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        <Text style={type.muted}>
          {access === 'limited'
            ? 'Showing contacts you shared with dopotluck. Nothing is uploaded. '
            : 'Nothing is uploaded. Only people you invite are saved to this event. '}
          {access === 'limited' ? (
            <Text
              style={styles.linkText}
              onPress={async () => {
                await presentAccessPicker();
                book.refetch();
              }}
            >
              Manage access
            </Text>
          ) : null}
        </Text>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled
        contentContainerStyle={{ paddingBottom: space.lg }}
        ListEmptyComponent={
          <Text style={[type.muted, styles.emptyList]}>
            {contacts.length === 0 ? 'No contacts with a phone number or email.' : 'No matches.'}
          </Text>
        }
        renderSectionHeader={({ section }) => <Text style={styles.letter}>{section.title}</Text>}
        renderItem={({ item: c }) => {
          const invited = isInvited(c);
          const on = !invited && !!picked[c.id];
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: invited }}
              disabled={invited}
              onPress={() => setPicked((p) => ({ ...p, [c.id]: !p[c.id] }))}
              style={[styles.row, invited && { opacity: 0.55 }]}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {c.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('')}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={type.body} numberOfLines={1}>
                  {c.name}
                </Text>
                <Text style={type.muted} numberOfLines={1}>
                  {invited ? 'Already invited' : c.display}
                </Text>
              </View>
              <Text style={styles.via}>{c.via === 'sms' ? 'SMS' : 'Email'}</Text>
              <View style={[styles.check, on && styles.checkOn]}>
                {on ? <Text style={styles.checkMark}>✓</Text> : null}
              </View>
            </Pressable>
          );
        }}
      />

      <View style={styles.footer}>
        <Text style={[type.muted, { textAlign: 'center' }]}>
          {chosen.length
            ? [
                bySms.length ? `${bySms.length} by text from your phone` : null,
                byEmail.length ? `${byEmail.length} by email from your phone` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'Select people to invite'}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          title={
            chosen.length
              ? `Invite ${chosen.length} ${chosen.length === 1 ? 'person' : 'people'}`
              : 'Invite'
          }
          disabled={chosen.length === 0 || !link.data}
          loading={sending}
          onPress={invite}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { padding: space.md, gap: space.sm },
  linkText: { color: colors.primary, fontWeight: '600' },
  letter: {
    backgroundColor: colors.background,
    paddingHorizontal: space.md,
    paddingVertical: 4,
    fontWeight: '700',
    color: colors.inkMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E5DCEE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.primary, fontWeight: '700' },
  via: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.inkMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkMark: { color: colors.surface, fontWeight: '800', fontSize: 13 },
  footer: {
    padding: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  empty: {
    flex: 1,
    padding: space.lg,
    gap: space.md,
    justifyContent: 'center',
    alignItems: 'stretch',
  },
  emptyList: { textAlign: 'center', marginTop: space.xl },
  error: { color: colors.danger, textAlign: 'center' },
});
