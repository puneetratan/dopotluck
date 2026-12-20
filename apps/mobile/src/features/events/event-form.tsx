import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useThemes } from '@/features/events/api';
import type { Draft } from '@/features/events/draft-store';
import { CoverPicker } from '@/features/media/cover-picker';
import { AddressField } from '@/features/places/address-field';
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
import { Button } from '@/ui/button';
import { colors, radius, space, type } from '@/ui/theme';

type Props = {
  value: Draft;
  onChange: (patch: Partial<Draft>) => void;
  errors: Record<string, string>;
  /** 'create' shows type, template and menu slots; 'edit' manages the menu on the event screen. */
  mode: 'create' | 'edit';
  onChangeTemplate?: () => void;
  /** Shown under the time field, e.g. "Changed from 6:30 PM". */
  timeNote?: string;
  children?: ReactNode;
};

/** The event fields shared by "New event" and "Edit event". */
export function EventForm({
  value: d,
  onChange: set,
  errors,
  mode,
  onChangeTemplate,
  timeNote,
}: Props) {
  const themes = useThemes();
  const [newCategory, setNewCategory] = useState('');

  const setDatePart = (picked: Date, part: 'date' | 'time') => {
    const next = new Date(d.start);
    if (part === 'date')
      next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
    else next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
    set({ start: next });
  };
  const setSlots = (i: number, slots: number) =>
    set({ menu: d.menu.map((c, j) => (j === i ? { ...c, slots } : c)) });
  const removeCategory = (i: number) => set({ menu: d.menu.filter((_, j) => j !== i) });
  const addCategory = () => {
    const name = newCategory.trim();
    if (!name || d.menu.length >= 12) return;
    set({ menu: [...d.menu, { name, slots: 2 }] });
    setNewCategory('');
  };
  const totalSlots = d.menu.reduce((n, c) => n + c.slots, 0);
  const showMenu = mode === 'create' && (d.type === 'potluck' || d.menu.length > 0);

  return (
    <>
      {mode === 'create' ? (
        <Segmented
          value={d.type}
          onChange={(v) => set({ type: v })}
          options={[
            { value: 'potluck', label: 'Potluck', hint: 'Everyone brings a dish' },
            { value: 'party', label: 'Party', hint: 'You host, guests RSVP' },
          ]}
        />
      ) : null}

      <Section
        title={mode === 'create' ? (d.templateName ?? 'Blank event') : 'Theme'}
        right={
          onChangeTemplate ? (
            <Pressable accessibilityRole="button" onPress={onChangeTemplate} hitSlop={8}>
              <Text style={styles.link}>Change template</Text>
            </Pressable>
          ) : null
        }
      >
        <Text style={type.muted}>Colours for the invite page and link preview</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.themes}
        >
          {(themes.data ?? []).map((t) => {
            const on = t.id === d.themeId;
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
        <CoverPicker value={d.cover} onChange={(cover) => set({ cover })} />
      </Section>

      <Section title="Details">
        <TextField
          label="Event name"
          value={d.title}
          onChangeText={(title) => set({ title })}
          placeholder="Holiday Potluck"
          maxLength={80}
          error={errors.title}
        />
        <View style={styles.row}>
          <DateTimeField
            label="Date"
            mode="date"
            value={d.start}
            onChange={(v) => setDatePart(v, 'date')}
          />
          <DateTimeField
            label="Time"
            mode="time"
            value={d.start}
            onChange={(v) => setDatePart(v, 'time')}
          />
        </View>
        {timeNote ? <Text style={styles.note}>{timeNote}</Text> : null}
        <FieldError message={errors.startsAt} />
        <TextField
          label="Location"
          hint="Shown to everyone"
          value={d.locationName}
          onChangeText={(locationName) => set({ locationName })}
          placeholder="e.g. Maple Ave area"
          maxLength={120}
          error={errors.locationName}
        />
        <AddressField
          value={d.address}
          onChangeText={(address) => set({ address, place: undefined })}
          onPick={(p) =>
            set({
              address: p.address,
              place: { lat: p.lat, lng: p.lng, city: p.city, countryCode: p.countryCode },
              ...(d.locationName.trim() || !p.city ? {} : { locationName: p.city }),
            })
          }
          error={errors.address}
        />
        <ToggleRow
          label="Share the address only with guests who are going"
          value={d.addressGoingOnly}
          onValueChange={(addressGoingOnly) => set({ addressGoingOnly })}
        />
        <TextField
          label="Description"
          value={d.description}
          onChangeText={(description) => set({ description })}
          placeholder="Anything guests should know"
          multiline
          maxLength={2000}
          error={errors.description}
        />
      </Section>

      {showMenu ? (
        <Section title="Menu slots" right={<Text style={type.muted}>{totalSlots} dishes</Text>}>
          {d.menu.map((c, i) => (
            <View key={`${c.name}-${i}`} style={styles.catRow}>
              <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>
                {c.name}
              </Text>
              <Stepper label={`${c.name} slots`} value={c.slots} onChange={(v) => setSlots(i, v)} />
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
          {d.menu.length < 12 ? (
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
        </Section>
      ) : null}

      <Section title={d.type === 'party' ? 'Party details' : 'Guests'}>
        {d.type === 'party' ? (
          <TextField
            label="Theme or dress code"
            value={d.partyOptions.dressCode ?? ''}
            onChangeText={(dressCode) => set({ partyOptions: { ...d.partyOptions, dressCode } })}
            placeholder="e.g. Ugly sweaters"
            maxLength={80}
          />
        ) : null}
        {d.type === 'potluck' || d.menu.length > 0 || mode === 'edit' ? (
          <ToggleRow
            label="Guests can also add their own dishes"
            value={d.allowGuestDishes}
            onValueChange={(allowGuestDishes) => set({ allowGuestDishes })}
          />
        ) : null}
        <ToggleRow
          label="Guests can bring a +1"
          value={d.partyOptions.allowPlusOnes}
          onValueChange={(allowPlusOnes) =>
            set({ partyOptions: { ...d.partyOptions, allowPlusOnes } })
          }
        />
        <ToggleRow
          label="Show guest list to invitees"
          value={d.partyOptions.showGuestList}
          onValueChange={(showGuestList) =>
            set({ partyOptions: { ...d.partyOptions, showGuestList } })
          }
        />
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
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
  note: { fontSize: 13, color: colors.accent },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  remove: { color: colors.inkMuted, fontSize: 16, paddingHorizontal: space.xs },
  addRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
});
