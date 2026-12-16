import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { fieldStyles, Label } from './fields';
import { colors, space } from './theme';

type Props = { label: string; mode: 'date' | 'time'; value: Date; onChange: (d: Date) => void };

/** Native date or time picker: compact inline control on iOS, dialog on Android. */
export function DateTimeField({ label, mode, value, onChange }: Props) {
  const text =
    mode === 'date'
      ? value.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
      : value.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  return (
    <View style={styles.field}>
      <Label>{label}</Label>
      {Platform.OS === 'ios' ? (
        <DateTimePicker
          value={value}
          mode={mode}
          display="compact"
          minuteInterval={5}
          accentColor={colors.primary}
          minimumDate={mode === 'date' ? new Date() : undefined}
          onValueChange={(_e, d) => onChange(d)}
          style={styles.ios}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${text}`}
          style={[fieldStyles.input, styles.android]}
          onPress={() =>
            DateTimePickerAndroid.open({
              value,
              mode,
              minimumDate: mode === 'date' ? new Date() : undefined,
              onValueChange: (_e, d) => onChange(d),
            })
          }
        >
          <Text style={styles.value}>{text}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flex: 1, gap: space.xs },
  ios: { alignSelf: 'flex-start' },
  android: { justifyContent: 'center' },
  value: { fontSize: 16, color: colors.ink },
});
