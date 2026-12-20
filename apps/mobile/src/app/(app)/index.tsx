import { formatEventWhen } from '@dopotluck/shared';
import { Link, router, Stack } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useProfile, useThemes, useUpdateDisplayName } from '@/features/events/api';
import { useHomeEvents, type HomeEvent } from '@/features/events/home';
import { PasteInvite } from '@/features/invites/paste-invite';
import { useUnreadCount } from '@/features/notifications/api';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { TextField } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

export default function Home() {
  const { session } = useSession();
  const userId = session?.user.id;
  const profile = useProfile(userId);
  const events = useHomeEvents(userId);
  const themes = useThemes();
  const unread = useUnreadCount(userId);
  const [tab, setTab] = useState<'hosting' | 'invited'>('hosting');

  const needsName = profile.data && !profile.data.display_name.trim();
  const first = profile.data?.display_name.split(' ')[0];
  const data = events.data;
  // Start on "Invited" if there is nothing to host but invites are waiting.
  const shownTab =
    tab === 'hosting' && data && !data.hosting.length && data.invited.length ? 'invited' : tab;
  const list = data ? data[shownTab] : [];
  const tint = (themeId: string | null) =>
    themes.data?.find((t) => t.id === themeId)?.tokens.bg ?? colors.primary;

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={styles.headerIcons}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
                hitSlop={8}
                onPress={() => router.push('/notifications')}
              >
                <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"
                    stroke={colors.ink}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
                {unread ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Profile"
                hitSlop={8}
                onPress={() => router.push('/profile')}
                style={styles.me}
              >
                <Text style={styles.meText}>{(first ?? '?')[0]?.toUpperCase()}</Text>
              </Pressable>
            </View>
          ),
        }}
      />

      {needsName ? (
        <NameCard userId={userId} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          // The invite box's button works on the first tap with the keyboard up.
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={events.isFetching && !events.isPending}
              onRefresh={() => {
                events.refetch();
              }}
            />
          }
        >
          <View>
            <Text style={type.title}>Hi{first ? ` ${first}` : ''}</Text>
            <Text style={type.muted}>Your gatherings</Text>
          </View>

          <View style={styles.tabs}>
            {(['hosting', 'invited'] as const).map((t) => {
              const on = shownTab === t;
              const n = data?.[t].length ?? 0;
              const replies =
                t === 'invited' ? (data?.invited.filter((e) => e.needsReply).length ?? 0) : 0;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => setTab(t)}
                  style={[styles.tab, on && styles.tabOn]}
                >
                  <Text style={[styles.tabText, on && { color: colors.ink }]}>
                    {t === 'hosting' ? 'Hosting' : 'Invited'} · {n}
                  </Text>
                  {replies ? <View style={styles.tabDot} /> : null}
                </Pressable>
              );
            })}
          </View>

          {events.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : events.error ? (
            <Text style={styles.error}>{events.error.message}</Text>
          ) : list.length === 0 ? (
            <View style={styles.empty}>
              <Text style={type.heading}>
                {shownTab === 'hosting' ? 'Nothing planned yet' : 'No invites yet'}
              </Text>
              <Text style={[type.muted, { textAlign: 'center' }]}>
                {shownTab === 'hosting'
                  ? 'Host a potluck or a party in a minute.'
                  : 'When friends invite you, it shows up here.'}
              </Text>
            </View>
          ) : (
            list.map((e) => <EventCard key={e.id} event={e} tint={tint(e.theme_id)} />)
          )}

          {data && (shownTab === 'invited' || !data.invited.length) ? <PasteInvite /> : null}

          {data?.past.length ? (
            <View style={styles.past}>
              <Text style={type.heading}>Past events</Text>
              {data.past.map((e) => (
                <View key={e.id} style={styles.pastRow}>
                  <Link href={{ pathname: '/event/[id]', params: { id: e.id } }} asChild>
                    <Pressable accessibilityRole="button" style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{e.title}</Text>
                      <Text style={type.muted}>
                        {new Date(e.starts_at).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        · {e.status}
                      </Text>
                    </Pressable>
                  </Link>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({ pathname: '/event/[id]/host-again', params: { id: e.id } })
                    }
                    style={styles.again}
                  >
                    <Text style={styles.againText}>Host again</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}

      {!needsName ? (
        <View style={styles.footer}>
          <Button title="New event" onPress={() => router.push('/new')} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function EventCard({ event: e, tint }: { event: HomeEvent; tint: string }) {
  const d = new Date(e.starts_at);
  const mon = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: e.timezone }).format(
    d,
  );
  const day = new Intl.DateTimeFormat(undefined, { day: '2-digit', timeZone: e.timezone }).format(
    d,
  );
  const when = formatEventWhen(e.starts_at, e.timezone).split(' · ')[1];
  const weekday = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    timeZone: e.timezone,
  }).format(d);
  return (
    <Link href={{ pathname: '/event/[id]', params: { id: e.id } }} asChild>
      <Pressable accessibilityRole="button" style={styles.card}>
        <View style={[styles.date, { backgroundColor: tint }]}>
          <Text style={styles.dateMon}>{mon}</Text>
          <Text style={styles.dateDay}>{day}</Text>
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.kind}>{e.type === 'potluck' ? 'Potluck' : 'Party'}</Text>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {e.title}
          </Text>
          <Text style={type.muted} numberOfLines={1}>
            {weekday} · {when}
            {e.location_name ? ` · ${e.location_name}` : ''}
          </Text>
          <Text style={[styles.status, e.needsReply && { color: colors.accent }]} numberOfLines={1}>
            {e.status}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

/** First run after phone sign-in: we need a name to show on invites. */
function NameCard({ userId }: { userId: string | undefined }) {
  const [name, setName] = useState('');
  const save = useUpdateDisplayName(userId);
  return (
    <View style={styles.nameCard}>
      <Text style={type.title}>Welcome to dopotluck!</Text>
      <Text style={type.muted}>What should we call you? Friends see this on your invites.</Text>
      <TextField
        label="Your name"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        placeholder="Enter Name"
        maxLength={60}
        error={save.error?.message}
      />
      <Button
        title="Continue"
        disabled={!name.trim()}
        loading={save.isPending}
        onPress={() => save.mutate(name)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  headerIcons: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  badge: {
    position: 'absolute',
    top: -6,
    right: -8,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.surface, fontSize: 11, fontWeight: '800' },
  me: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meText: { color: colors.surface, fontWeight: '800' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#ECE6F3',
    borderRadius: radius.md,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  tabOn: { backgroundColor: colors.surface },
  tabText: { fontWeight: '700', color: colors.inkMuted },
  tabDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  card: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.sm,
    alignItems: 'center',
  },
  date: {
    width: 56,
    height: 64,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateMon: { color: colors.surface, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  dateDay: { color: colors.surface, fontSize: 22, fontWeight: '800' },
  cardBody: { flex: 1, gap: 1 },
  kind: { fontSize: 12, fontWeight: '700', color: colors.primary, textTransform: 'uppercase' },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  status: { fontSize: 13, fontWeight: '600', color: colors.ink, marginTop: 2 },
  empty: { alignItems: 'center', gap: space.xs, marginVertical: space.xl },
  past: { gap: space.sm, marginTop: space.md },
  pastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  again: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 6,
  },
  againText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  footer: { padding: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  nameCard: { padding: space.lg, gap: space.md, marginTop: space.xl },
  error: { color: colors.danger },
});
