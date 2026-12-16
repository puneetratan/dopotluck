import { inviteMessage } from '@dopotluck/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useEvent } from '@/features/events/api';
import {
  useCreateInvites,
  useInvites,
  usePastFriends,
  useResetShareLink,
  useShareLink,
  type NewInvite,
} from '@/features/invites/api';
import {
  copyText,
  sendByEmail,
  sendByText,
  shareSheet,
  shareToWhatsApp,
} from '@/features/invites/send';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { Section } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

const CHANNELS = [
  { key: 'whatsapp', label: 'WhatsApp', icon: 'M4 20l1.5-4A8 8 0 1 1 8 18.5z' },
  { key: 'messages', label: 'Messages', icon: 'M4 5h16v11H9l-5 4z' },
  { key: 'email', label: 'Email', icon: 'M3 6h18v12H3zM3 6l9 7 9-7' },
  { key: 'more', label: 'More', icon: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6' },
] as const;

export default function InviteScreen() {
  const { id, from, fromTitle } = useLocalSearchParams<{
    id: string;
    from?: string;
    fromTitle?: string;
  }>();
  const { session } = useSession();
  const me = session?.user.id;
  const event = useEvent(id);
  const link = useShareLink(id);
  const invites = useInvites(id);
  const friends = usePastFriends(id, me);
  const createInvites = useCreateInvites(id, me);
  const resetLink = useResetShareLink(id);
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState<Record<string, boolean>>({});

  if (event.isPending || link.isPending) {
    return <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />;
  }
  if (event.error || link.error) {
    return <Text style={styles.error}>{(event.error ?? link.error)!.message}</Text>;
  }

  const e = event.data;
  const message = inviteMessage({
    title: e.title,
    type: e.type,
    startsAt: e.starts_at,
    timezone: e.timezone,
    url: link.data,
  });

  const invitedUsers = new Set((invites.data ?? []).map((i) => i.user_id).filter(Boolean));
  const friendList = (friends.data ?? []).filter((f) => !invitedUsers.has(f.userId));
  const chosen = friendList.filter((f) => picked[f.userId]);

  async function onChannel(key: (typeof CHANNELS)[number]['key']) {
    if (key === 'whatsapp') await shareToWhatsApp(message);
    else if (key === 'messages') await sendByText([], message);
    else if (key === 'email') await sendByEmail([], e.title, message);
    else await shareSheet(message);
  }

  async function copy() {
    await copyText(link.data!);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function inviteFriends() {
    createInvites.mutate(
      chosen.map((f) => ({ name: f.name, userId: f.userId, channel: 'app' as const })),
      { onSuccess: () => setPicked({}) },
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={type.heading}>Invite to {e.title}</Text>

        <Section title="Share a link">
          <Text style={type.muted}>Anyone with this link can RSVP. No app needed.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              Alert.alert(
                'Reset the link?',
                'The current link stops working. People who already replied keep their own links.',
                [
                  { text: 'Keep', style: 'cancel' },
                  { text: 'Reset', style: 'destructive', onPress: () => resetLink.mutate() },
                ],
              )
            }
          >
            <Text style={styles.linkText}>
              {resetLink.isPending
                ? 'Resetting…'
                : resetLink.isSuccess
                  ? 'New link ready'
                  : 'Reset link'}
            </Text>
          </Pressable>
          <View style={styles.linkRow}>
            <Text style={styles.link} numberOfLines={1} selectable>
              {link.data.replace(/^https?:\/\//, '')}
            </Text>
            <Pressable accessibilityRole="button" onPress={copy} style={styles.copy}>
              <Text style={styles.copyText}>{copied ? 'Copied' : 'Copy'}</Text>
            </Pressable>
          </View>
          <View style={styles.channels}>
            {CHANNELS.map((c) => (
              <Pressable
                key={c.key}
                accessibilityRole="button"
                accessibilityLabel={`Share by ${c.label}`}
                onPress={() => onChannel(c.key)}
                style={styles.channel}
              >
                <View style={styles.channelIcon}>
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                    <Path
                      d={c.icon}
                      stroke={colors.primary}
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </View>
                <Text style={styles.channelLabel}>{c.label}</Text>
              </Pressable>
            ))}
          </View>
        </Section>

        {from ? (
          <PreviousGuests
            eventId={id}
            fromId={from}
            fromTitle={fromTitle ?? 'your last event'}
            message={message}
            title={e.title}
          />
        ) : null}

        {friendList.length > 0 ? (
          <Section
            title="Friends from past events"
            right={
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setPicked(Object.fromEntries(friendList.map((f) => [f.userId, true])))
                }
              >
                <Text style={styles.linkText}>Select all</Text>
              </Pressable>
            }
          >
            {friendList.map((f) => {
              const on = !!picked[f.userId];
              return (
                <Pressable
                  key={f.userId}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => setPicked((p) => ({ ...p, [f.userId]: !on }))}
                  style={styles.person}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{f.name[0]?.toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={type.body}>{f.name}</Text>
                    <Text style={type.muted}>Went to {f.lastEvent}</Text>
                  </View>
                  <View style={[styles.check, on && styles.checkOn]}>
                    {on ? <Text style={styles.checkMark}>✓</Text> : null}
                  </View>
                </Pressable>
              );
            })}
            {chosen.length > 0 ? (
              <Button
                title={`Send invite to ${chosen.length} ${chosen.length === 1 ? 'friend' : 'friends'}`}
                onPress={inviteFriends}
                loading={createInvites.isPending}
              />
            ) : null}
          </Section>
        ) : null}

        <Button
          title="+ Pick from phone contacts"
          variant="outline"
          onPress={() => router.push({ pathname: '/event/[id]/contacts', params: { id } })}
        />
        {createInvites.error ? (
          <Text style={styles.error}>{createInvites.error.message}</Text>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Done" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: space.md,
  },
  link: { flex: 1, color: colors.ink, fontSize: 15 },
  copy: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 4,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  copyText: { color: colors.primary, fontWeight: '700' },
  channels: { flexDirection: 'row', justifyContent: 'space-between' },
  channel: { alignItems: 'center', gap: 4, flex: 1 },
  channelIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1ECF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  channelLabel: { fontSize: 12, color: colors.ink },
  linkText: { color: colors.primary, fontWeight: '600' },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 2 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.surface, fontWeight: '700' },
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
  footer: { padding: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  error: { color: colors.danger, padding: space.sm, textAlign: 'center' },
});

/** "Host again": everyone from the copied event, invited in one go. */
function PreviousGuests({
  eventId,
  fromId,
  fromTitle,
  message,
  title,
}: {
  eventId: string;
  fromId: string;
  fromTitle: string;
  message: string;
  title: string;
}) {
  const { session } = useSession();
  const previous = useInvites(fromId);
  const current = useInvites(eventId);
  const create = useCreateInvites(eventId, session?.user.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const have = new Set(
    (current.data ?? []).flatMap((i) => [i.user_id, i.phone, i.email].filter(Boolean)),
  );
  const todo = (previous.data ?? []).filter(
    (p) =>
      p.name !== 'Former guest' &&
      !(p.user_id && have.has(p.user_id)) &&
      !(p.phone && have.has(p.phone)) &&
      !(p.email && have.has(p.email)),
  );
  if (!previous.data || todo.length === 0) return null;

  const app = todo.filter((p) => p.user_id);
  const sms = todo.filter((p) => !p.user_id && p.phone);
  const mail = todo.filter((p) => !p.user_id && !p.phone && p.email);

  async function inviteAll() {
    setBusy(true);
    setError(null);
    try {
      const rows: NewInvite[] = app.map((p) => ({
        name: p.name ?? 'Guest',
        userId: p.user_id,
        channel: 'app' as const,
      }));
      if (
        sms.length &&
        (await sendByText(
          sms.map((p) => p.phone!),
          message,
        ))
      ) {
        rows.push(
          ...sms.map((p) => ({ name: p.name ?? 'Guest', phone: p.phone, channel: 'sms' as const })),
        );
      }
      if (
        mail.length &&
        (await sendByEmail(
          mail.map((p) => p.email!),
          title,
          message,
        ))
      ) {
        rows.push(
          ...mail.map((p) => ({
            name: p.name ?? 'Guest',
            email: p.email,
            channel: 'email' as const,
          })),
        );
      }
      await create.mutateAsync(rows);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={`Guests from ${fromTitle}`}>
      <Text style={type.muted}>
        {[
          app.length ? `${app.length} with the app get it right away` : null,
          sms.length ? `${sms.length} by text from your phone` : null,
          mail.length ? `${mail.length} by email` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <Text style={type.body} numberOfLines={3}>
        {todo.map((p) => p.name ?? p.phone ?? p.email).join(', ')}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title={`Invite all ${todo.length}`} loading={busy} onPress={inviteAll} />
    </Section>
  );
}
