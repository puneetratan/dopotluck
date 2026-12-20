import { suggestStart } from '@dopotluck/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useEvent, useEventAddress } from '@/features/events/api';
import { draftFromEvent, useDraft } from '@/features/events/draft-store';
import { useInvites } from '@/features/invites/api';
import { Button } from '@/ui/button';
import { DateTimeField } from '@/ui/date-time-field';
import { Section } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

/** Start a new event from a past one: same menu, place and guests, new date. */
export default function HostAgainScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useEvent(id);
  const address = useEventAddress(id);
  const invites = useInvites(id);
  const startDraft = useDraft((s) => s.start);
  const [copy, setCopy] = useState({ guests: true, menu: true, location: true });
  const [start, setStart] = useState<Date | null>(null);

  if (event.isPending || address.isPending || invites.isPending) {
    return <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />;
  }
  if (event.error) return <Text style={styles.error}>{event.error.message}</Text>;

  const e = event.data;
  const old = new Date(e.starts_at);
  const time = `${String(old.getHours()).padStart(2, '0')}:${String(old.getMinutes()).padStart(2, '0')}`;
  const when = start ?? suggestStart(new Date(), time);
  const guests = invites.data ?? [];
  const came = guests.filter((g) => g.rsvp?.status === 'yes').length;
  const menu = e.menu_categories.map((c) => ({
    name: c.name,
    slots: e.menu_items.filter((m) => m.category_id === c.id).length,
  }));
  const dishes = e.menu_items.filter((m) => m.name).length;

  const items = [
    {
      key: 'guests' as const,
      label: 'Guest list',
      sub: guests.length
        ? `${came} who came, plus ${guests.length - came} others you invited`
        : 'Nobody was invited',
      disabled: guests.length === 0,
    },
    {
      key: 'menu' as const,
      label: 'Menu slots',
      sub: menu.length ? menu.map((c) => `${c.name} ${c.slots}`).join(' · ') : 'No menu',
      disabled: menu.length === 0,
    },
    {
      key: 'location' as const,
      label: 'Location',
      sub: address.data ?? e.location_name ?? 'No location',
      disabled: !address.data && !e.location_name,
    },
  ];

  function review() {
    const draft = draftFromEvent(e, copy.location ? (address.data ?? null) : null);
    startDraft({
      ...draft,
      templateId: e.template_id ?? undefined,
      templateName: `Copy of ${e.title}`,
      start: when,
      locationName: copy.location ? draft.locationName : '',
      menu: copy.menu ? menu : [],
      copyGuestsFrom: copy.guests && guests.length ? { eventId: e.id, title: e.title } : undefined,
    });
    router.push('/new/details');
  }

  const date = old.toLocaleDateString(undefined, { month: 'short', day: '2-digit' }).toUpperCase();

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.source}>
          <View style={styles.dateBox}>
            <Text style={styles.dateText}>{date}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={type.muted}>Copying from</Text>
            <Text style={type.heading}>{e.title}</Text>
            <Text style={type.muted}>
              {came} {came === 1 ? 'guest' : 'guests'} came · {dishes}{' '}
              {dishes === 1 ? 'dish' : 'dishes'}
            </Text>
          </View>
        </View>

        <Section title="What to copy">
          {items.map((it) => {
            const on = copy[it.key] && !it.disabled;
            return (
              <Pressable
                key={it.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: it.disabled }}
                disabled={it.disabled}
                onPress={() => setCopy((c) => ({ ...c, [it.key]: !c[it.key] }))}
                style={[styles.item, it.disabled && { opacity: 0.5 }]}
              >
                <View style={[styles.check, on && styles.checkOn]}>
                  {on ? <Text style={styles.checkMark}>✓</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={type.body}>{it.label}</Text>
                  <Text style={type.muted}>{it.sub}</Text>
                </View>
              </Pressable>
            );
          })}
        </Section>

        <Section title="New date">
          <View style={styles.row}>
            <DateTimeField
              label="Date"
              mode="date"
              value={when}
              onChange={(d) => {
                const n = new Date(when);
                n.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
                setStart(n);
              }}
            />
            <DateTimeField
              label="Time"
              mode="time"
              value={when}
              onChange={(d) => {
                const n = new Date(when);
                n.setHours(d.getHours(), d.getMinutes(), 0, 0);
                setStart(n);
              }}
            />
          </View>
        </Section>
      </ScrollView>
      <View style={styles.footer}>
        <Button title="Review & create" onPress={review} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  source: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  dateBox: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: { color: colors.surface, fontWeight: '800', textAlign: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 4 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkMark: { color: colors.surface, fontWeight: '800' },
  row: { flexDirection: 'row', gap: space.md },
  footer: { padding: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  error: { color: colors.danger, padding: space.md },
});
