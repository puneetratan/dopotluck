import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useThemes } from '@/features/events/api';
import { useDraft, validateDraft, type Draft } from '@/features/events/draft-store';
import { Button } from '@/ui/button';
import { DateTimeField } from '@/ui/date-time-field';
import {
  FieldError,
  fieldStyles,
  Section,
  Segmented,
  Stepper,
  TextField,
  ToggleRow,
} from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

export default function EventDetails() {
  const draft = useDraft((s) => s.draft);
  const update = useDraft((s) => s.update);
  const themes = useThemes();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newCategory, setNewCategory] = useState('');

  if (!draft) {
    return (
      <View style={styles.empty}>
        <Text style={type.body}>Nothing in progress.</Text>
        <Button title="Pick a template" onPress={() => router.replace('/new')} />
      </View>
    );
  }

  const set = (patch: Partial<Draft>) => {
    update(patch);
    const touched = Object.keys(patch).map((k) => (k === 'start' ? 'startsAt' : k));
    if (touched.some((k) => errors[k])) {
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !touched.includes(k))));
    }
  };

  const setDatePart = (d: Date, part: 'date' | 'time') => {
    const next = new Date(draft.start);
    if (part === 'date') next.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
    else next.setHours(d.getHours(), d.getMinutes(), 0, 0);
    set({ start: next });
  };

  const setSlots = (i: number, slots: number) =>
    set({ menu: draft.menu.map((c, j) => (j === i ? { ...c, slots } : c)) });
  const removeCategory = (i: number) => set({ menu: draft.menu.filter((_, j) => j !== i) });
  const addCategory = () => {
    const name = newCategory.trim();
    if (!name || draft.menu.length >= 12) return;
    set({ menu: [...draft.menu, { name, slots: 2 }] });
    setNewCategory('');
  };
  const totalSlots = draft.menu.reduce((n, c) => n + c.slots, 0);
  const showMenu = draft.type === 'potluck' || draft.menu.length > 0;

  function preview() {
    const r = validateDraft(draft!);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    router.push('/new/preview');
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={100}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Segmented
            value={draft.type}
            onChange={(v) => set({ type: v })}
            options={[
              { value: 'potluck', label: 'Potluck', hint: 'Everyone brings a dish' },
              { value: 'party', label: 'Party', hint: 'You host, guests RSVP' },
            ]}
          />

          <Section
            title={draft.templateName ?? 'Blank event'}
            right={
              <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
                <Text style={styles.link}>Change template</Text>
              </Pressable>
            }
          >
            <Text style={type.muted}>Theme · used on the invite page and link preview</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.themes}
            >
              {(themes.data ?? []).map((t) => {
                const on = t.id === draft.themeId;
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${t.name} theme`}
                    onPress={() => set({ themeId: t.id })}
                    style={styles.themeItem}
                  >
                    <View style={[styles.swatchRing, on && { borderColor: colors.ink }]}>
                      <View style={[styles.swatch, { backgroundColor: t.tokens.bg }]}>
                        <View style={[styles.swatchDot, { backgroundColor: t.tokens.accent }]} />
                      </View>
                    </View>
                    <Text style={styles.themeName} numberOfLines={1}>
                      {t.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Section>

          <Section title="Details">
            <TextField
              label="Event name"
              value={draft.title}
              onChangeText={(title) => set({ title })}
              placeholder="Holiday Potluck"
              maxLength={80}
              error={errors.title}
            />
            <View style={styles.row}>
              <DateTimeField
                label="Date"
                mode="date"
                value={draft.start}
                onChange={(d) => setDatePart(d, 'date')}
              />
              <DateTimeField
                label="Time"
                mode="time"
                value={draft.start}
                onChange={(d) => setDatePart(d, 'time')}
              />
            </View>
            <FieldError message={errors.startsAt} />
            <TextField
              label="Location"
              hint="Shown to everyone"
              value={draft.locationName}
              onChangeText={(locationName) => set({ locationName })}
              placeholder="e.g. Maple Ave area"
              maxLength={120}
              error={errors.locationName}
            />
            <TextField
              label="Full address"
              value={draft.address}
              onChangeText={(address) => set({ address })}
              placeholder="12 Maple Ave, Springfield"
              textContentType="fullStreetAddress"
              maxLength={300}
              error={errors.address}
            />
            <ToggleRow
              label="Share the address only with guests who are going"
              value={draft.addressGoingOnly}
              onValueChange={(addressGoingOnly) => set({ addressGoingOnly })}
            />
            <TextField
              label="Description"
              value={draft.description}
              onChangeText={(description) => set({ description })}
              placeholder="Anything guests should know"
              multiline
              maxLength={2000}
              error={errors.description}
            />
          </Section>

          {showMenu ? (
            <Section title="Menu slots" right={<Text style={type.muted}>{totalSlots} dishes</Text>}>
              {draft.menu.map((c, i) => (
                <View key={`${c.name}-${i}`} style={styles.catRow}>
                  <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>
                    {c.name}
                  </Text>
                  <Stepper
                    label={`${c.name} slots`}
                    value={c.slots}
                    onChange={(v) => setSlots(i, v)}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${c.name}`}
                    onPress={() => removeCategory(i)}
                    hitSlop={8}
                  >
                    <Text style={styles.remove}>✕</Text>
                  </Pressable>
                </View>
              ))}
              {draft.menu.length < 12 ? (
                <View style={styles.addRow}>
                  <TextInput
                    style={[fieldStyles.input, { flex: 1 }]}
                    value={newCategory}
                    onChangeText={setNewCategory}
                    placeholder="Add a category, e.g. Drinks"
                    placeholderTextColor={colors.inkMuted}
                    accessibilityLabel="New menu category"
                    onSubmitEditing={addCategory}
                    returnKeyType="done"
                    maxLength={40}
                  />
                  <Button
                    title="Add"
                    variant="outline"
                    onPress={addCategory}
                    disabled={!newCategory.trim()}
                  />
                </View>
              ) : null}
              <FieldError message={errors.menu} />
              <ToggleRow
                label="Guests can also add their own dishes"
                value={draft.allowGuestDishes}
                onValueChange={(allowGuestDishes) => set({ allowGuestDishes })}
              />
            </Section>
          ) : null}

          <Section title={draft.type === 'party' ? 'Party details' : 'Guests'}>
            {draft.type === 'party' ? (
              <TextField
                label="Theme or dress code"
                value={draft.partyOptions.dressCode ?? ''}
                onChangeText={(dressCode) =>
                  set({ partyOptions: { ...draft.partyOptions, dressCode } })
                }
                placeholder="e.g. Ugly sweaters"
                maxLength={80}
              />
            ) : null}
            <ToggleRow
              label="Guests can bring a +1"
              value={draft.partyOptions.allowPlusOnes}
              onValueChange={(allowPlusOnes) =>
                set({ partyOptions: { ...draft.partyOptions, allowPlusOnes } })
              }
            />
            <ToggleRow
              label="Show guest list to invitees"
              value={draft.partyOptions.showGuestList}
              onValueChange={(showGuestList) =>
                set({ partyOptions: { ...draft.partyOptions, showGuestList } })
              }
            />
          </Section>
        </ScrollView>

        <View style={styles.footer}>
          {Object.keys(errors).length > 0 ? (
            <Text style={styles.formError}>Check the highlighted fields.</Text>
          ) : null}
          <Button title="Preview invite" onPress={preview} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  empty: { flex: 1, padding: space.lg, gap: space.md, justifyContent: 'center' },
  link: { color: colors.primary, fontWeight: '600' },
  themes: { gap: space.sm, paddingVertical: space.xs },
  themeItem: { alignItems: 'center', width: 64, gap: 4 },
  swatchRing: {
    padding: 3,
    borderRadius: radius.md + 3,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatch: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: { width: 14, height: 14, borderRadius: 7 },
  themeName: { fontSize: 12, color: colors.ink },
  row: { flexDirection: 'row', gap: space.md },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  remove: { color: colors.inkMuted, fontSize: 16, paddingHorizontal: space.xs },
  addRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  footer: {
    padding: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  formError: { color: colors.danger, textAlign: 'center' },
});
