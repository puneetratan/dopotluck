import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAddPost, useMyInvite, usePosts, useSaveRsvp } from '@/features/events/api';
import { timeAgo } from '@/features/notifications/format';
import { Button } from '@/ui/button';
import { fieldStyles, Section, Stepper } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

const OPTIONS = [
  { value: 'yes', label: 'Going' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'Can’t go' },
] as const;

/** A guest's own answer, from the app. */
export function RsvpCard({
  eventId,
  userId,
  allowPlusOnes,
}: {
  eventId: string;
  userId: string | undefined;
  allowPlusOnes: boolean;
}) {
  const invite = useMyInvite(eventId, userId);
  const save = useSaveRsvp(eventId);
  const current = invite.data?.rsvp ?? null;
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<'yes' | 'maybe' | 'no' | null>(null);
  const [adults, setAdults] = useState<number | null>(null);
  const [kids, setKids] = useState<number | null>(null);
  const [plus, setPlus] = useState<string[] | null>(null);

  if (!invite.data) return null;
  const pick = status ?? current?.status ?? null;
  const a = adults ?? (current?.adults || 1);
  const k = kids ?? current?.kids ?? 0;
  const names = plus ?? current?.plus_one_names ?? [];
  const open = editing || !current;

  function send() {
    if (!pick || !invite.data) return;
    save.mutate(
      {
        inviteId: invite.data.id,
        status: pick,
        adults: a,
        kids: k,
        plusOneNames: names.slice(0, a - 1),
      },
      { onSuccess: () => setEditing(false) },
    );
  }

  if (!open && current) {
    return (
      <Section
        title="Your RSVP"
        right={
          <Pressable accessibilityRole="button" onPress={() => setEditing(true)}>
            <Text style={styles.link}>Change</Text>
          </Pressable>
        }
      >
        <Text style={[type.body, { fontWeight: '700' }]}>
          {current.status === 'yes'
            ? `You’re going${current.adults + current.kids > 1 ? ` · ${current.adults + current.kids} of you` : ''}`
            : current.status === 'maybe'
              ? 'You said maybe'
              : 'You can’t make it'}
        </Text>
      </Section>
    );
  }

  return (
    <Section title="Can you make it?">
      <View style={styles.options}>
        {OPTIONS.map((o) => (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: pick === o.value }}
            onPress={() => setStatus(o.value)}
            style={[styles.option, pick === o.value && styles.optionOn]}
          >
            <Text style={[styles.optionText, pick === o.value && { color: colors.surface }]}>
              {o.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {pick && pick !== 'no' ? (
        <>
          <View style={styles.row}>
            <Text style={[type.body, { flex: 1 }]}>
              {allowPlusOnes ? 'Adults (you and your +1s)' : 'Adults'}
            </Text>
            <Stepper
              label="adults"
              value={a}
              min={1}
              max={allowPlusOnes ? 50 : 10}
              onChange={setAdults}
            />
          </View>
          {allowPlusOnes && a > 1
            ? Array.from({ length: Math.min(a - 1, 10) }, (_, i) => (
                <TextInput
                  key={i}
                  style={fieldStyles.input}
                  value={names[i] ?? ''}
                  onChangeText={(t) => {
                    const next = [...names];
                    next[i] = t;
                    setPlus(next);
                  }}
                  placeholder={`Name of your +${i + 1} (optional)`}
                  placeholderTextColor={colors.inkMuted}
                  accessibilityLabel={`Name of guest ${i + 1} you’re bringing`}
                  maxLength={60}
                />
              ))
            : null}
          <View style={styles.row}>
            <Text style={[type.body, { flex: 1 }]}>Kids</Text>
            <Stepper label="kids" value={k} min={0} max={20} onChange={setKids} />
          </View>
        </>
      ) : null}
      {save.error ? <Text style={styles.error}>{save.error.message}</Text> : null}
      <Button
        title={current ? 'Update RSVP' : 'Send RSVP'}
        disabled={!pick}
        loading={save.isPending}
        onPress={send}
      />
    </Section>
  );
}

/** Host updates ("Parking is on the street after 6"). */
export function Updates({
  eventId,
  userId,
  isHost,
  readOnly,
}: {
  eventId: string;
  userId: string | undefined;
  isHost: boolean;
  readOnly: boolean;
}) {
  const posts = usePosts(eventId);
  const add = useAddPost(eventId, userId);
  const [body, setBody] = useState('');
  const list = posts.data ?? [];
  if (!isHost && list.length === 0) return null;

  return (
    <Section title="Updates">
      {list.length === 0 ? (
        <Text style={type.muted}>
          Post parking tips, changes or last-minute asks. Guests get notified.
        </Text>
      ) : (
        list.map((p) => (
          <View key={p.id} style={styles.post}>
            <Text style={type.muted}>
              {p.author_id === userId ? 'You' : 'Host'} · {timeAgo(p.created_at)}
            </Text>
            <Text style={type.body}>{p.body}</Text>
          </View>
        ))
      )}
      {isHost && !readOnly ? (
        <View style={styles.compose}>
          <TextInput
            style={[fieldStyles.input, { flex: 1 }]}
            value={body}
            onChangeText={setBody}
            placeholder="Post an update to all guests"
            placeholderTextColor={colors.inkMuted}
            accessibilityLabel="Update for guests"
            maxLength={2000}
            multiline
          />
          <Button
            title="Send"
            disabled={!body.trim()}
            loading={add.isPending}
            onPress={() => add.mutate(body, { onSuccess: () => setBody('') })}
          />
        </View>
      ) : null}
      {add.error ? <Text style={styles.error}>{add.error.message}</Text> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  link: { color: colors.primary, fontWeight: '600' },
  options: { flexDirection: 'row', gap: space.sm },
  option: {
    flex: 1,
    paddingVertical: space.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  optionOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { fontWeight: '700', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  post: {
    gap: 2,
    paddingBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  compose: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  error: { color: colors.danger, textAlign: 'center' },
});
