import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { TextField } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

import { newSessionToken, placeDetails, placesEnabled, suggest, type Place } from './places';

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  onPick: (place: Place) => void;
  error?: string;
};

/** Address input with Google suggestions (when a Places key is configured). */
export function AddressField({ value, onChangeText, onPick, error }: Props) {
  const [session, setSession] = useState(newSessionToken);
  const [focused, setFocused] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const query = useDebounced(value, 300);
  const active = placesEnabled && focused && query.trim().length >= 3 && query !== picked;

  const suggestions = useQuery({
    queryKey: ['places', query, session],
    enabled: active,
    staleTime: 60_000,
    queryFn: () => suggest(query, session),
  });

  async function choose(placeId: string) {
    setPickError(null);
    try {
      const place = await placeDetails(placeId, session);
      setPicked(place.address);
      onPick(place);
      setSession(newSessionToken()); // one billing session per chosen address
    } catch (err) {
      setPickError((err as Error).message);
    }
  }

  return (
    <View style={{ gap: space.xs }}>
      <TextField
        label="Full address"
        value={value}
        onChangeText={(t) => {
          setPicked(null);
          onChangeText(t);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 200)}
        placeholder={placesEnabled ? 'Start typing an address' : '12 Maple Ave, Springfield'}
        textContentType="fullStreetAddress"
        maxLength={300}
        error={error ?? pickError ?? suggestions.error?.message}
      />
      {active && (suggestions.data?.length || suggestions.isFetching) ? (
        <View style={styles.list} accessibilityRole="list">
          {suggestions.isFetching && !suggestions.data ? (
            <ActivityIndicator style={{ padding: space.sm }} color={colors.primary} />
          ) : (
            suggestions.data?.slice(0, 5).map((s) => (
              <Pressable
                key={s.placeId}
                accessibilityRole="button"
                onPress={() => choose(s.placeId)}
                style={styles.item}
              >
                <Text style={type.body} numberOfLines={1}>
                  {s.main}
                </Text>
                {s.secondary ? (
                  <Text style={type.muted} numberOfLines={1}>
                    {s.secondary}
                  </Text>
                ) : null}
              </Pressable>
            ))
          )}
          <Text style={styles.powered}>Suggestions by Google</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  item: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  powered: { fontSize: 11, color: colors.inkMuted, textAlign: 'right', padding: 4 },
});
