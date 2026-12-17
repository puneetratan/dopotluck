import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { colors, radius, space, type } from '@/ui/theme';

import { useMessages, useUnread } from './api';

/** Whether you can read and write this event's chat (hosts, and guests going or maybe). */
export function useIsChatMember(eventId: string, userId: string | undefined) {
  return useQuery({
    queryKey: ['chat', eventId, 'member', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('is_chat_member', { p_event: eventId });
      if (error) throw error;
      return data as boolean;
    },
  });
}

/** The way into the group chat from the event screen, with the unread count. */
export function ChatCard({ eventId, userId }: { eventId: string; userId: string | undefined }) {
  const member = useIsChatMember(eventId, userId);
  const isMember = member.data === true;
  const unread = useUnread(eventId, isMember);
  const messages = useMessages(eventId, isMember);
  const last = messages.data?.at(-1);
  const count = unread.data ?? 0;

  if (member.isPending) return null;
  if (!isMember) {
    return (
      <View style={[styles.card, styles.locked]}>
        <Text style={styles.title}>Group chat</Text>
        <Text style={type.muted}>Opens when you RSVP Going or Maybe.</Text>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? `Group chat, ${count} new` : 'Group chat'}
      onPress={() => router.push({ pathname: '/event/[id]/chat', params: { id: eventId } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
    >
      <View style={styles.row}>
        <Text style={styles.title}>Group chat</Text>
        {count > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{count > 99 ? '99+' : count} new</Text>
          </View>
        ) : null}
        <Text style={styles.chevron}>›</Text>
      </View>
      <Text style={type.muted} numberOfLines={1}>
        {last ? last.body : 'Talk with the host and everyone who’s coming.'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: space.xs,
  },
  locked: { opacity: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink, flex: 1 },
  badge: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  badgeText: { color: colors.surface, fontWeight: '700', fontSize: 12 },
  chevron: { fontSize: 24, color: colors.inkMuted, marginTop: -2 },
});
