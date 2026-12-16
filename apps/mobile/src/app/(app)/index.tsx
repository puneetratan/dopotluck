import { formatEventWhen } from '@dopotluck/shared';
import { Link, router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  useMyEvents,
  useProfile,
  useThemes,
  useUpdateDisplayName,
  type EventSummary,
} from '@/features/events/api';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { TextField } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

export default function Home() {
  const { session } = useSession();
  const userId = session?.user.id;
  const profile = useProfile(userId);
  const events = useMyEvents();
  const themes = useThemes();

  const needsName = profile.data && !profile.data.display_name.trim();

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              onPress={() => supabase.auth.signOut()}
              hitSlop={8}
            >
              <Text style={styles.link}>Sign out</Text>
            </Pressable>
          ),
        }}
      />
      {needsName ? (
        <NameCard userId={userId} />
      ) : (
        <FlatList
          data={events.data ?? []}
          keyExtractor={(e) => e.id}
          refreshing={events.isFetching && !events.isPending}
          onRefresh={() => events.refetch()}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.header}>
              <Text style={type.title}>
                Hi{profile.data?.display_name ? `, ${profile.data.display_name.split(' ')[0]}` : ''}
                !
              </Text>
              <Text style={type.muted}>Your upcoming events</Text>
            </View>
          }
          ListEmptyComponent={
            events.isPending ? (
              <ActivityIndicator color={colors.primary} />
            ) : events.error ? (
              <Text style={styles.error}>{events.error.message}</Text>
            ) : (
              <View style={styles.empty}>
                <Text style={type.heading}>No events yet</Text>
                <Text style={type.muted}>Host a potluck or a party in a minute.</Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <EventCard
              event={item}
              isHost={item.host_id === userId}
              color={themes.data?.find((t) => t.id === item.theme_id)?.tokens.bg ?? colors.primary}
            />
          )}
        />
      )}
      {!needsName ? (
        <View style={styles.footer}>
          <Button title="New event" onPress={() => router.push('/new')} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function EventCard({
  event,
  isHost,
  color,
}: {
  event: EventSummary;
  isHost: boolean;
  color: string;
}) {
  return (
    <Link href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
      <Pressable accessibilityRole="button" style={styles.card}>
        <View style={[styles.stripe, { backgroundColor: color }]} />
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle}>{event.title}</Text>
          <Text style={type.muted}>
            {formatEventWhen(event.starts_at, event.timezone)}
            {event.location_name ? ` · ${event.location_name}` : ''}
          </Text>
          <View style={styles.badges}>
            <Text style={[styles.badge, isHost ? styles.badgeHost : styles.badgeGuest]}>
              {isHost ? 'Hosting' : 'Invited'}
            </Text>
            {event.status === 'draft' ? <Text style={styles.badge}>Draft</Text> : null}
          </View>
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
        placeholder="Priya Sharma"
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
  list: { padding: space.md, gap: space.sm, flexGrow: 1 },
  header: { gap: 2, marginBottom: space.sm },
  link: { color: colors.primary, fontWeight: '600', fontSize: 16 },
  empty: { alignItems: 'center', gap: space.xs, marginTop: space.xl },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  stripe: { width: 8 },
  cardBody: { flex: 1, padding: space.md, gap: 4 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  badges: { flexDirection: 'row', gap: space.xs, marginTop: 2 },
  badge: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.background,
    color: colors.inkMuted,
  },
  badgeHost: { backgroundColor: '#F1ECF8', color: colors.primary },
  badgeGuest: { backgroundColor: '#FBE6EE', color: colors.accent },
  footer: { padding: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  nameCard: { padding: space.lg, gap: space.md, marginTop: space.xl },
  error: { color: colors.danger },
});
