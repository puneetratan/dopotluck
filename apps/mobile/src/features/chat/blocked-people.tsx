import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePeople } from '@/features/events/api';
import { Section } from '@/ui/fields';
import { colors, space, type } from '@/ui/theme';

import { useBlocks } from './api';

/** Profile → Blocked people: who you blocked in a chat, and unblocking. */
export function BlockedPeople({ userId }: { userId: string | undefined }) {
  const { list, unblock } = useBlocks(userId);
  const blocked = list.data ?? [];
  const people = usePeople(blocked.map((b) => b.blocked_id));
  if (blocked.length === 0) return null;
  return (
    <Section title="Blocked people">
      <Text style={type.muted}>
        You don’t see their chat messages or get notifications from them.
      </Text>
      {blocked.map((b) => (
        <View key={b.blocked_id} style={styles.row}>
          <Text style={[type.body, { flex: 1 }]}>{people.data?.[b.blocked_id] || 'Someone'}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => unblock.mutate(b.blocked_id)}
            disabled={unblock.isPending}
            hitSlop={8}
          >
            <Text style={styles.link}>Unblock</Text>
          </Pressable>
        </View>
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.xs },
  link: { color: colors.primary, fontWeight: '600' },
});
