import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useMarkRead, useNotifications, type AppNotification } from '@/features/notifications/api';
import {
  dayLabel,
  describe,
  timeAgo,
  type NotificationKind,
} from '@/features/notifications/format';
import { colors, radius, space, type } from '@/ui/theme';

const FILTERS: ('All' | NotificationKind)[] = ['All', 'RSVPs', 'Dishes', 'Updates'];
const ICON: Record<string, string> = {
  good: 'M5 12l5 5 9-10',
  bad: 'M6 6l12 12M18 6L6 18',
  maybe: 'M9 9a3 3 0 1 1 4 2.8c-.8.4-1 1-1 1.7M12 17v.5',
  info: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
};
const TINT = { good: colors.success, bad: '#8A7F78', maybe: '#A87A00', info: colors.primary };

export default function NotificationsScreen() {
  // Android draws under the navigation bar: end the list above it.
  const { bottom } = useSafeAreaInsets();
  const list = useNotifications();
  const markRead = useMarkRead();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');

  const rows = (list.data ?? []).filter((n) => filter === 'All' || describe(n).kind === filter);
  const sections = ['Today', 'Yesterday', 'This week', 'Earlier']
    .map((title) => ({ title, data: rows.filter((n) => dayLabel(n.created_at) === title) }))
    .filter((s) => s.data.length > 0);
  const unread = (list.data ?? []).some((n) => !n.read_at);

  function open(n: AppNotification) {
    if (!n.read_at) markRead.mutate([n.id]);
    if (!n.event_id) return;
    if (n.type === 'chat')
      router.push({ pathname: '/event/[id]/chat', params: { id: n.event_id } });
    else router.push({ pathname: '/event/[id]', params: { id: n.event_id } });
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () =>
            unread ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => markRead.mutate('all')}
              >
                <Text style={styles.link}>Mark all read</Text>
              </Pressable>
            ) : null,
        }}
      />
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Pressable
            key={f}
            accessibilityRole="button"
            accessibilityState={{ selected: f === filter }}
            onPress={() => setFilter(f)}
            style={[styles.chip, f === filter && styles.chipOn]}
          >
            <Text style={[styles.chipText, f === filter && { color: colors.surface }]}>{f}</Text>
          </Pressable>
        ))}
      </View>
      {list.isPending ? (
        <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(n) => n.id}
          refreshing={list.isFetching && !list.isPending}
          onRefresh={() => list.refetch()}
          contentContainerStyle={{ paddingBottom: space.xl + bottom }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={type.heading}>All caught up</Text>
              <Text style={type.muted}>RSVPs, dish claims and updates show up here.</Text>
            </View>
          }
          ListFooterComponent={
            sections.length ? (
              <Pressable accessibilityRole="button" onPress={() => router.push('/profile')}>
                <Text style={[styles.link, styles.footer]}>Choose which notifications you get</Text>
              </Pressable>
            ) : undefined
          }
          renderSectionHeader={({ section }) => <Text style={styles.day}>{section.title}</Text>}
          renderItem={({ item: n }) => {
            const d = describe(n);
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => open(n)}
                style={[styles.row, !n.read_at && styles.unread]}
              >
                <View style={[styles.icon, { backgroundColor: TINT[d.tone] }]}>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                    <Path
                      d={ICON[d.tone]}
                      stroke="#fff"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={type.body}>
                    <Text style={{ fontWeight: '700' }}>{d.who}</Text> {d.text}
                  </Text>
                  <Text style={type.muted}>{timeAgo(n.created_at)}</Text>
                </View>
                {!n.read_at ? <View style={styles.dot} /> : null}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  link: { color: colors.primary, fontWeight: '600', fontSize: 15 },
  filters: { flexDirection: 'row', gap: space.sm, padding: space.md, paddingBottom: space.sm },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  day: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    fontWeight: '700',
    color: colors.inkMuted,
    backgroundColor: colors.background,
  },
  row: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  unread: { backgroundColor: '#F6F1FC' },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  empty: { alignItems: 'center', gap: space.xs, marginTop: space.xl },
  footer: { textAlign: 'center', padding: space.lg },
});
