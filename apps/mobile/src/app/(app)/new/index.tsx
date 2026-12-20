import { defaultThemeTokens, menuSummary, type Template } from '@dopotluck/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTemplates, useThemes } from '@/features/events/api';
import { blankDraft, draftFromTemplate, useDraft } from '@/features/events/draft-store';
import { ThemeCover } from '@/features/events/theme-cover';
import { Button } from '@/ui/button';
import { colors, radius, space, type } from '@/ui/theme';

const FILTERS = ['All', 'Potluck', 'Party'] as const;
type Filter = (typeof FILTERS)[number];

function partyDetail(t: Template) {
  const o = t.party_options;
  const bits = [
    o.dress_code && 'Dress code',
    o.allow_plus_ones && '+1s',
    o.gift_note && 'Gift note',
    o.countdown && 'Countdown',
    o.byob && 'BYOB',
  ].filter(Boolean);
  return bits.join(', ') || 'RSVPs and guest list';
}

export default function PickTemplate() {
  const templates = useTemplates();
  const themes = useThemes();
  const startDraft = useDraft((s) => s.start);
  const [filter, setFilter] = useState<Filter>('All');
  const [picked, setPicked] = useState<string | null>(null);

  const list = (templates.data ?? []).filter(
    (t) => filter === 'All' || t.event_type === filter.toLowerCase(),
  );
  const selected = templates.data?.find((t) => t.id === picked) ?? null;

  function chooseSelected() {
    if (!selected) return;
    startDraft(draftFromTemplate(selected));
    router.push('/new/details');
  }

  function startBlank() {
    startDraft(blankDraft(filter === 'Party' ? 'party' : 'potluck'));
    router.push('/new/details');
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Text style={[type.heading, styles.pad]}>What&rsquo;s the occasion?</Text>
      <View style={[styles.filters, styles.pad]}>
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

      {templates.isPending ? (
        <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />
      ) : templates.error ? (
        <Text style={[styles.pad, { color: colors.danger }]}>{templates.error.message}</Text>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(t) => t.id}
          numColumns={2}
          columnWrapperStyle={{ gap: space.sm }}
          contentContainerStyle={[styles.pad, { gap: space.sm, paddingBottom: space.lg }]}
          renderItem={({ item }) => {
            const tokens =
              themes.data?.find((th) => th.id === item.theme_id)?.tokens ?? defaultThemeTokens;
            const on = item.id === picked;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={item.name}
                onPress={() => setPicked(item.id)}
                style={[styles.card, on && styles.cardOn]}
              >
                <ThemeCover tokens={tokens} height={84} iconSize={34} />
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={type.muted} numberOfLines={2}>
                    {item.event_type === 'potluck' ? menuSummary(item.menu) : partyDetail(item)}
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <View style={[styles.footer, styles.pad]}>
        {selected ? (
          <Text style={type.muted}>
            {selected.event_type === 'potluck'
              ? 'Includes menu slots, a matching theme, suggested time and description. Change anything next.'
              : 'Includes party options, a matching theme, suggested time and description. Change anything next.'}
          </Text>
        ) : null}
        <Button
          title={selected ? `Use ${selected.name}` : 'Pick a template'}
          disabled={!selected}
          onPress={chooseSelected}
        />
        <Button title="Start from blank" variant="outline" onPress={startBlank} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingTop: space.md, gap: space.sm },
  pad: { paddingHorizontal: space.md },
  filters: { flexDirection: 'row', gap: space.sm, marginBottom: space.xs },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  card: {
    flex: 1,
    maxWidth: '50%',
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cardOn: { borderColor: colors.ink },
  cardBody: { padding: space.sm, gap: 2 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  footer: {
    gap: space.sm,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
