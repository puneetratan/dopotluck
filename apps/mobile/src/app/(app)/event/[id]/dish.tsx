import { ALLERGENS, DIET_TAGS, dishInput, findSimilarDish } from '@dopotluck/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  useAddDish,
  useEvent,
  usePeople,
  useReleaseDish,
  useSaveDish,
  type EventDetail,
  type MenuItem,
} from '@/features/events/api';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { Section, Stepper, TextField } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

/**
 * "Add your dish": fill an open slot (itemId), edit your dish (itemId), or add a
 * new dish to a category (categoryId).
 */
export default function DishScreen() {
  const { id, itemId, categoryId } = useLocalSearchParams<{
    id: string;
    itemId?: string;
    categoryId?: string;
  }>();
  const event = useEvent(id);

  if (event.isPending)
    return <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />;
  if (event.error) return <Text style={styles.error}>{event.error.message}</Text>;

  const item = itemId ? event.data.menu_items.find((m) => m.id === itemId) : undefined;
  const catId = item?.category_id ?? categoryId;
  const category = event.data.menu_categories.find((c) => c.id === catId);
  if (!category || (itemId && !item)) {
    return <Text style={styles.error}>This dish is no longer on the menu.</Text>;
  }
  return (
    <DishForm
      event={event.data}
      item={item}
      categoryId={category.id}
      categoryName={category.name}
    />
  );
}

function DishForm({
  event: e,
  item,
  categoryId,
  categoryName,
}: {
  event: EventDetail;
  item: MenuItem | undefined;
  categoryId: string;
  categoryName: string;
}) {
  const { session } = useSession();
  const me = session?.user.id;
  const isHost = e.host_id === me;
  const people = usePeople([e.host_id]);
  const save = useSaveDish(e.id);
  const add = useAddDish(e.id, me);
  const release = useReleaseDish(e.id);

  const filled = !!item && (!!item.name || !!item.claimed_by);
  const [name, setName] = useState(item?.name ?? '');
  const [serves, setServes] = useState(item?.serves ?? 8);
  const [notes, setNotes] = useState(item?.description ?? '');
  const [diet, setDiet] = useState<string[]>(item?.diet_tags ?? []);
  const [allergens, setAllergens] = useState<string[]>(item?.allergens ?? []);
  const [error, setError] = useState<string | null>(null);

  const others = e.menu_items.filter((m) => m.id !== item?.id);
  const similar = name.trim().length >= 4 ? findSimilarDish(name, others) : null;
  const similarWho = similar
    ? similar.provider === 'host'
      ? (people.data?.[e.host_id] ?? 'The host')
      : (similar.claimer?.name ?? 'Someone')
    : null;

  const toggle = (list: string[], set: (v: string[]) => void, v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const busy = save.isPending || add.isPending || release.isPending;

  function submit() {
    setError(null);
    const parsed = dishInput.safeParse({
      name,
      description: notes.trim() || undefined,
      serves,
      dietTags: diet,
      allergens,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the dish');
    const done = {
      onSuccess: () => router.back(),
      onError: (err: Error) => setError(friendly(err)),
    };
    if (item) {
      save.mutate(
        { itemId: item.id, dish: parsed.data, asHost: isHost, claimFirst: !filled },
        done,
      );
    } else {
      add.mutate({ categoryId, dish: parsed.data, asHost: isHost }, done);
    }
  }

  function giveUp() {
    if (!item) return;
    release.mutate(
      { itemId: item.id, asHost: isHost },
      { onSuccess: () => router.back(), onError: (err: Error) => setError(friendly(err)) },
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <Stack.Screen options={{ title: filled ? 'Your dish' : 'Add your dish' }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" automaticOffset>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          bottomOffset={space.lg}
        >
          <Text style={type.muted}>
            {e.title} · {categoryName}
            {item ? ' slot' : ''}
          </Text>

          <Section title="What are you bringing?">
            <TextField
              label="Dish name"
              value={name}
              onChangeText={(t) => {
                setName(t);
                setError(null);
              }}
              placeholder="e.g. Samosas with mint chutney"
              maxLength={80}
              autoFocus={!filled}
            />
            {similar ? (
              <Text style={styles.heads}>
                Heads up: {similarWho} is already bringing{' '}
                <Text style={{ fontWeight: '700' }}>{similar.name}</Text>. Maybe something
                different?
              </Text>
            ) : null}
            <View style={styles.servesRow}>
              <View style={{ flex: 1 }}>
                <Text style={type.body}>Serves about</Text>
                <Text style={type.muted}>Helps the host see if there’s enough</Text>
              </View>
              <Stepper label="servings" value={serves} min={1} max={60} onChange={setServes} />
            </View>
            <TextField
              label="Notes (optional)"
              value={notes}
              onChangeText={setNotes}
              placeholder="e.g. Needs reheating, mild spice"
              maxLength={300}
            />
          </Section>

          <Section title="This dish is">
            <Chips
              options={DIET_TAGS}
              selected={diet}
              onToggle={(v) => toggle(diet, setDiet, v)}
              color={colors.success}
            />
          </Section>

          <Section title="Contains">
            <Chips
              options={ALLERGENS}
              selected={allergens}
              onToggle={(v) => toggle(allergens, setAllergens, v)}
              color={colors.accent}
            />
          </Section>
        </KeyboardAwareScrollView>

        <View style={styles.footer}>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <Button
            title={filled ? 'Save changes' : 'Save my dish'}
            onPress={submit}
            loading={busy}
          />
          {filled ? (
            <Button
              title="I can’t bring this anymore"
              variant="outline"
              onPress={giveUp}
              disabled={busy}
            />
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Chips({
  options,
  selected,
  onToggle,
  color,
}: {
  options: readonly { value: string; label: string }[];
  selected: string[];
  onToggle: (v: string) => void;
  color: string;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <Pressable
            key={o.value}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            onPress={() => onToggle(o.value)}
            style={[styles.chip, on && { backgroundColor: color, borderColor: color }]}
          >
            <Text style={[styles.chipText, on && { color: colors.surface }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Turns database errors into something a guest can act on. */
function friendly(err: Error) {
  if (/already took this dish/i.test(err.message)) {
    return 'Someone just took this slot. Pick another one or add your own dish.';
  }
  return err.message;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  heads: {
    backgroundColor: '#FFF4E5',
    borderRadius: radius.md,
    padding: space.sm,
    color: colors.ink,
    fontSize: 14,
  },
  servesRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  footer: {
    padding: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  error: { color: colors.danger, padding: space.md },
  errorText: { color: colors.danger, textAlign: 'center' },
});
