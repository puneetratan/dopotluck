import { formatEventWhen } from '@dopotluck/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useEvent, useEventAddress, useThemeTokens } from '@/features/events/api';
import { ThemeCover } from '@/features/events/theme-cover';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { Section } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const event = useEvent(id);
  const address = useEventAddress(id);
  const tokens = useThemeTokens(event.data?.theme_id);

  if (event.isPending)
    return <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />;
  if (event.error) return <Text style={styles.error}>{event.error.message}</Text>;

  const e = event.data;
  const isHost = e.host_id === session?.user.id;
  const itemsFor = (categoryId: string) => e.menu_items.filter((m) => m.category_id === categoryId);
  const open = e.menu_items.filter((m) => !m.claimed_by && !m.name).length;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: '' }} />
      <View style={styles.coverWrap}>
        <ThemeCover tokens={tokens} height={160} iconSize={56}>
          <Text style={[styles.title, { color: tokens.ink }]}>{e.title}</Text>
          <Text style={[styles.when, { color: tokens.ink }]}>
            {formatEventWhen(e.starts_at, e.timezone)}
          </Text>
        </ThemeCover>
      </View>

      <Section title="Where">
        {e.location_name ? <Text style={type.body}>{e.location_name}</Text> : null}
        {address.data ? (
          <Text style={type.body}>{address.data}</Text>
        ) : (
          <Text style={type.muted}>
            {isHost ? 'No address added.' : 'The address appears once you RSVP Going.'}
          </Text>
        )}
        {isHost && address.data ? (
          <Text style={type.muted}>
            {e.address_visibility === 'going'
              ? 'Only guests who are going see the address.'
              : 'Everyone invited sees the address.'}
          </Text>
        ) : null}
      </Section>

      {e.description ? (
        <Section title="About">
          <Text style={type.body}>{e.description}</Text>
        </Section>
      ) : null}

      {e.menu_categories.length > 0 ? (
        <Section title="Menu" right={<Text style={type.muted}>{open} open</Text>}>
          {e.menu_categories.map((c) => (
            <View key={c.id} style={styles.cat}>
              <Text style={styles.catName}>{c.name}</Text>
              <View style={styles.slots}>
                {itemsFor(c.id).map((m) => (
                  <View
                    key={m.id}
                    style={[styles.slot, (m.name || m.claimed_by) && styles.slotTaken]}
                  >
                    <Text style={styles.slotText}>
                      {m.name ?? (m.claimed_by ? 'Taken' : 'Open')}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      {isHost ? (
        <View style={styles.actions}>
          <Button title="Invite friends (next step)" disabled />
          <Text style={[type.muted, { textAlign: 'center' }]}>
            Your event is published. Inviting by text, email and link comes in the next build.
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  coverWrap: { borderRadius: radius.lg, overflow: 'hidden' },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  when: { fontSize: 16, opacity: 0.9 },
  cat: { gap: space.sm },
  catName: { fontWeight: '700', color: colors.ink },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  slot: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
  },
  slotTaken: {
    borderStyle: 'solid',
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  slotText: { color: colors.ink, fontSize: 14 },
  actions: { gap: space.sm },
  error: { color: colors.danger, padding: space.md },
});
