import { formatEventWhen } from '@dopotluck/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useEvent } from '@/features/events/api';
import { useInvites, useShareLink, type Invite } from '@/features/invites/api';
import { sendByEmail, sendByText } from '@/features/invites/send';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/button';
import { Section, TextField, ToggleRow } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

type Audience = 'going_no_dish' | 'no_reply' | 'all';

/** Remind guests to reply or grab a dish. App users get a notification; others a text from you. */
export default function NudgeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useEvent(id);
  const invites = useInvites(id);
  const link = useShareLink(id);
  const [audience, setAudience] = useState<Audience>('going_no_dish');
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const qc = useQueryClient();
  const autoNudge = useMutation({
    mutationFn: async (on: boolean) => {
      const { error } = await supabase
        .from('events')
        .update({ party_options: { ...event.data!.party_options, auto_nudge: on } })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events', id] }),
  });

  const nudge = useMutation({
    mutationFn: async ({ people, text }: { people: Invite[]; text: string }) => {
      const { data, error } = await supabase.rpc('nudge_guests', {
        p_event_id: id,
        p_audience: audience,
        p_message: text,
      });
      if (error) throw error;
      const withLink = `${text}\n${link.data ?? ''}`.trim();
      const phones = people.filter((p) => !p.user_id && p.phone).map((p) => p.phone!);
      const emails = people.filter((p) => !p.user_id && !p.phone && p.email).map((p) => p.email!);
      let texted = 0;
      if (phones.length && (await sendByText(phones, withLink))) texted += phones.length;
      if (emails.length && (await sendByEmail(emails, event.data!.title, withLink)))
        texted += emails.length;
      return { inApp: data as number, texted };
    },
    onSuccess: ({ inApp, texted }) =>
      setDone(
        [
          inApp ? `${inApp} notified in the app` : null,
          texted ? `${texted} by text or email` : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Nobody to nudge right now',
      ),
  });

  if (event.isPending || invites.isPending) {
    return <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />;
  }
  if (event.error) return <Text style={styles.error}>{event.error.message}</Text>;

  const e = event.data;
  const guests = invites.data ?? [];
  const bringing = new Set(e.menu_items.map((m) => m.claimed_by).filter(Boolean));
  const groups: Record<Audience, Invite[]> = {
    going_no_dish: guests.filter((g) => g.rsvp?.status === 'yes' && !bringing.has(g.id)),
    no_reply: guests.filter((g) => !g.rsvp),
    all: guests,
  };

  const open = e.menu_categories
    .map((c) => ({
      name: c.name,
      n: e.menu_items.filter((m) => m.category_id === c.id && !m.name && !m.claimed_by).length,
    }))
    .filter((c) => c.n > 0);
  const servings = e.menu_items.reduce((n, m) => n + (m.name ? (m.serves ?? 0) : 0), 0);
  const people = guests
    .filter((g) => g.rsvp?.status === 'yes')
    .reduce((n, g) => n + (g.rsvp!.adults ?? 0) + (g.rsvp!.kids ?? 0), 0);
  const stillOpen = open.map((c) => `${c.n} ${c.name.toLowerCase()}`).join(', ');
  const weekday = formatEventWhen(e.starts_at, e.timezone).split(',')[0];
  const defaultText =
    audience === 'no_reply'
      ? `${e.title} · ${weekday}. Can you let me know if you’re coming?`
      : `${e.title} · ${weekday}. ${stillOpen ? `Still open: ${stillOpen}. Can you grab one?` : 'Can’t wait to see you!'}`;
  const text = message ?? defaultText;

  const OPTIONS: { value: Audience; label: string }[] = [
    { value: 'going_no_dish', label: 'Going, no dish yet' },
    { value: 'no_reply', label: 'Everyone who hasn’t replied' },
    { value: 'all', label: 'All guests' },
  ];
  const chosen = groups[audience];

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        bottomOffset={space.lg}
      >
        {e.menu_items.length ? (
          <Section title="Still needed">
            {open.length ? (
              <View style={styles.chips}>
                {open.map((c) => (
                  <Text key={c.name} style={styles.chip}>
                    {c.n} {c.name}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={[type.body, { color: colors.success }]}>Every dish is covered!</Text>
            )}
            <Text style={type.muted}>
              Food so far: ~{servings} servings for {people} {people === 1 ? 'person' : 'people'}
            </Text>
            {people > 0 && servings < people ? (
              <Text style={styles.warn}>Food looks light. A nudge could help.</Text>
            ) : null}
          </Section>
        ) : null}

        <Section title="Send to">
          {OPTIONS.map((o) => {
            const on = audience === o.value;
            const n = groups[o.value].length;
            return (
              <Pressable
                key={o.value}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setAudience(o.value);
                  setMessage(null);
                  setDone(null);
                }}
                style={[styles.option, on && styles.optionOn]}
              >
                <View style={[styles.radio, on && styles.radioOn]} />
                <View style={{ flex: 1 }}>
                  <Text style={type.body}>{o.label}</Text>
                  <Text style={type.muted}>
                    {n} {n === 1 ? 'guest' : 'guests'}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </Section>

        <Section title="They’ll get">
          <TextField
            label="Message"
            value={text}
            onChangeText={setMessage}
            multiline
            maxLength={300}
          />
          <Text style={type.muted}>
            Guests with the app get a notification. Others get a text or email from your phone, with
            the invite link.
          </Text>
          <ToggleRow
            label="Send automatically 3 days before if slots are still open"
            hint="To guests with the app who are going and not bringing anything yet"
            value={e.party_options.auto_nudge !== false}
            onValueChange={(on) => autoNudge.mutate(on)}
          />
        </Section>

        {done ? <Text style={styles.done}>{done}</Text> : null}
        {nudge.error ? <Text style={styles.error}>{nudge.error.message}</Text> : null}
      </KeyboardAwareScrollView>
      <View style={styles.footer}>
        {done ? (
          <Button title="Done" onPress={() => router.back()} />
        ) : (
          <Button
            title={`Nudge ${chosen.length} ${chosen.length === 1 ? 'guest' : 'guests'}`}
            disabled={chosen.length === 0 || !text.trim()}
            loading={nudge.isPending}
            onPress={() => nudge.mutate({ people: chosen, text: text.trim() })}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    backgroundColor: '#FBE6EE',
    color: colors.accent,
    fontWeight: '700',
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  warn: { color: '#A87A00', fontWeight: '600' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  optionOn: { borderColor: colors.primary },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.border },
  radioOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  done: { color: colors.success, fontWeight: '700', textAlign: 'center' },
  footer: { padding: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  error: { color: colors.danger, padding: space.md, textAlign: 'center' },
});
