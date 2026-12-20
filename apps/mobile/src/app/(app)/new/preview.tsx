import { brand, formatEventWhen, menuSummary } from '@dopotluck/shared';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCreateEvent, useProfile, useThemeTokens } from '@/features/events/api';
import { useDraft, validateDraft } from '@/features/events/draft-store';
import { coverInk, ThemeCover } from '@/features/events/theme-cover';
import { coverSource } from '@/features/media/cover';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { Segmented } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

/** What guests will see, before anything is saved. Publishing creates the event. */
export default function Preview() {
  const draft = useDraft((s) => s.draft);
  const clearDraft = useDraft((s) => s.clear);
  const { session } = useSession();
  const profile = useProfile(session?.user.id);
  const tokens = useThemeTokens(draft?.themeId);
  const createEvent = useCreateEvent();
  const [tab, setTab] = useState<'page' | 'chat'>('page');

  const result = draft ? validateDraft(draft) : null;
  if (!draft || !result?.ok) {
    return (
      <View style={styles.empty}>
        <Text style={type.body}>Some details need fixing first.</Text>
        <Button title="Back to edit" onPress={() => router.back()} />
      </View>
    );
  }
  const event = result.event;
  const hostName = profile.data?.display_name || 'Your host';
  const when = formatEventWhen(event.startsAt, event.timezone);
  const whenWhere = [when, event.locationName].filter(Boolean).join(' · ');
  const kind = event.type === 'potluck' ? 'a potluck' : 'a party';
  const photo = coverSource(draft.cover);
  const ink = coverInk(tokens, photo);

  function publish() {
    createEvent.mutate(
      { input: event, cover: draft?.cover ?? null },
      {
        onSuccess: ({ id, coverError }) => {
          if (coverError) {
            Alert.alert(
              'Published, but the photo didn’t upload',
              `Add it again from Edit event. (${coverError})`,
            );
          }
          const from = draft?.copyGuestsFrom;
          clearDraft();
          router.dismissAll();
          router.push({ pathname: '/event/[id]', params: { id } });
          // "Host again" with guests: go straight to re-inviting them.
          if (from) {
            router.push({
              pathname: '/event/[id]/invite',
              params: { id, from: from.eventId, fromTitle: from.title },
            });
          }
        },
      },
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
              <Text style={styles.link}>Edit</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'page', label: 'Invite page' },
            { value: 'chat', label: 'Link in chat' },
          ]}
        />

        {tab === 'page' ? (
          <View style={styles.page}>
            <ThemeCover tokens={tokens} photo={photo} height={photo ? 190 : 150} iconSize={56}>
              <Text style={[styles.coverKicker, { color: ink }]}>
                {hostName} invited you to {kind}
              </Text>
              <Text style={[styles.coverTitle, { color: ink }]}>{event.title}</Text>
            </ThemeCover>
            <View style={styles.pageBody}>
              <Text style={type.body}>{whenWhere}</Text>
              <View style={styles.rsvpRow}>
                {['Going', 'Maybe', 'Can’t'].map((l, i) => (
                  <View key={l} style={[styles.rsvp, i === 0 && styles.rsvpPrimary]}>
                    <Text style={[styles.rsvpText, i === 0 && { color: colors.surface }]}>{l}</Text>
                  </View>
                ))}
              </View>
              {event.type === 'potluck' || event.menu.length > 0 ? (
                <Text style={type.muted}>Menu: {menuSummary(event.menu)}</Text>
              ) : null}
              {event.partyOptions.dressCode ? (
                <Text style={type.muted}>Dress code: {event.partyOptions.dressCode}</Text>
              ) : null}
              {event.description ? <Text style={type.body}>{event.description}</Text> : null}
              {event.address ? (
                <Text style={type.muted}>
                  {event.addressVisibility === 'going'
                    ? 'Address is shared after guests RSVP Going.'
                    : `Address: ${event.address}`}
                </Text>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={styles.chat}>
            <Text style={styles.chatTime}>Today</Text>
            <View style={styles.bubble}>
              <View style={styles.linkCard}>
                <ThemeCover tokens={tokens} photo={photo} height={90} iconSize={36} />
                <View style={styles.linkBody}>
                  <Text style={styles.linkTitle}>You&rsquo;re invited: {event.title}</Text>
                  <Text style={styles.linkSub}>{when} · RSVP, no app needed</Text>
                  <Text style={styles.linkDomain}>{brand.domain}</Text>
                </View>
              </View>
              <Text style={styles.bubbleText}>
                {event.type === 'potluck' ? 'Come eat with us!' : 'Come party with us!'}{' '}
                {brand.domain}/e/…
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {createEvent.error ? <Text style={styles.error}>{createEvent.error.message}</Text> : null}
        <Button title="Looks good · Publish" onPress={publish} loading={createEvent.isPending} />
        <Text style={[type.muted, { textAlign: 'center' }]}>You&rsquo;ll invite friends next.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md },
  empty: { flex: 1, padding: space.lg, gap: space.md, justifyContent: 'center' },
  link: { color: colors.primary, fontWeight: '600', fontSize: 16 },
  page: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  coverKicker: { fontSize: 14, opacity: 0.9 },
  coverTitle: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  pageBody: { padding: space.md, gap: space.md },
  rsvpRow: { flexDirection: 'row', gap: space.sm },
  rsvp: {
    flex: 1,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  rsvpPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  rsvpText: { fontWeight: '600', color: colors.ink },
  chat: { backgroundColor: '#ECE5DD', borderRadius: radius.lg, padding: space.md, gap: space.sm },
  chatTime: { alignSelf: 'center', fontSize: 12, color: colors.inkMuted },
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    backgroundColor: '#DCF8C6',
    borderRadius: radius.md,
    padding: 6,
    gap: 6,
  },
  linkCard: { borderRadius: radius.sm, overflow: 'hidden', backgroundColor: '#F4F4F4' },
  linkBody: { padding: space.sm, gap: 2 },
  linkTitle: { fontWeight: '700', color: colors.ink },
  linkSub: { fontSize: 13, color: colors.inkMuted },
  linkDomain: { fontSize: 12, color: colors.inkMuted },
  bubbleText: { fontSize: 15, color: colors.ink, paddingHorizontal: 4 },
  footer: {
    padding: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  error: { color: colors.danger, textAlign: 'center' },
});
