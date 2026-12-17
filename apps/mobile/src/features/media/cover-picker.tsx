import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Label } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

import { coverSource, pickCover } from './cover';

/**
 * "Cover photo" in the event form: pick a photo from the phone, change it or remove it.
 * The photo is only uploaded when the event is saved.
 */
export function CoverPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (cover: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const source = coverSource(value);

  async function choose() {
    setError(null);
    setBusy(true);
    try {
      const picked = await pickCover();
      if (picked) onChange(picked);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Label hint="optional">Cover photo</Label>
      {source ? (
        <View>
          <Image
            source={{ uri: source }}
            style={styles.photo}
            contentFit="cover"
            accessibilityLabel="Cover photo"
          />
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={choose} hitSlop={8} disabled={busy}>
              <Text style={styles.link}>Change photo</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange(null)}
              hitSlop={8}
              disabled={busy}
            >
              <Text style={[styles.link, { color: colors.danger }]}>Remove</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={choose}
          disabled={busy}
          style={({ pressed }) => [styles.empty, pressed && { opacity: 0.7 }]}
        >
          {busy ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <>
              <Text style={styles.plus}>＋</Text>
              <Text style={styles.link}>Add a photo</Text>
              <Text style={[type.muted, styles.hint]}>
                Shows on the invite instead of the pattern; the theme colours stay.
              </Text>
            </>
          )}
        </Pressable>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs, marginTop: space.sm },
  photo: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.md,
    backgroundColor: colors.border,
  },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    aspectRatio: 16 / 9,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space.md,
  },
  plus: { fontSize: 24, color: colors.primary },
  link: { color: colors.primary, fontWeight: '600' },
  hint: { textAlign: 'center', fontSize: 13 },
  error: { color: colors.danger },
});
