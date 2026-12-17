import { brand } from '@dopotluck/shared';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useState } from 'react';

import {
  MY_DIET,
  NOTIFY_PREFS,
  useDeleteAccount,
  useHostedCount,
  useMyProfile,
  useUpdateProfile,
} from '@/features/profile/api';
import { supabase } from '@/lib/supabase';
import { BlockedPeople } from '@/features/chat/blocked-people';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { Section, TextField, ToggleRow } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

const PROVIDER_LABEL: Record<string, string> = { google: 'Google', apple: 'Apple', phone: 'phone' };

export default function ProfileScreen() {
  const { session } = useSession();
  // Android draws under the navigation bar: end the list above it.
  const { bottom } = useSafeAreaInsets();
  const userId = session?.user.id;
  const profile = useMyProfile(userId);
  const hosted = useHostedCount(userId);
  const update = useUpdateProfile(userId);
  const del = useDeleteAccount();
  const [name, setName] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const p = profile.data;
  const provider = (session?.user.app_metadata?.provider as string | undefined) ?? 'phone';
  const prefs = p?.notify_prefs ?? {};
  const displayName = name ?? p?.display_name ?? '';

  const toggleDiet = (v: string) => {
    if (!p) return;
    const next = p.dietary.includes(v) ? p.dietary.filter((x) => x !== v) : [...p.dietary, v];
    update.mutate({ dietary: next });
  };

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: space.xl + bottom }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={space.lg}
    >
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(p?.display_name || '?')[0]?.toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.heading}>{p?.display_name || 'Your profile'}</Text>
          <Text style={type.muted}>
            Signed in with {PROVIDER_LABEL[provider] ?? provider}
            {hosted.data !== undefined
              ? ` · ${hosted.data} ${hosted.data === 1 ? 'event' : 'events'} hosted`
              : ''}
          </Text>
        </View>
      </View>

      <Section title="Your name">
        <TextField
          label="Shown on your invites"
          value={displayName}
          onChangeText={setName}
          maxLength={60}
          autoComplete="name"
        />
        {name !== null && name.trim() && name.trim() !== p?.display_name ? (
          <Button
            title="Save name"
            loading={update.isPending}
            onPress={() =>
              update.mutate({ display_name: name.trim() }, { onSuccess: () => setName(null) })
            }
          />
        ) : null}
      </Section>

      <Section title="My dietary needs">
        <Text style={type.muted}>Shared with hosts when you RSVP</Text>
        <View style={styles.chips}>
          {MY_DIET.map((d) => {
            const on = !!p?.dietary.includes(d.value);
            return (
              <Pressable
                key={d.value}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => toggleDiet(d.value)}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && { color: colors.surface }]}>{d.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section title="Push notifications">
        {NOTIFY_PREFS.map((n) => (
          <ToggleRow
            key={n.key}
            label={n.label}
            value={prefs[n.key] !== false}
            onValueChange={(v) => update.mutate({ notify_prefs: { ...prefs, [n.key]: v } })}
          />
        ))}
      </Section>

      <BlockedPeople userId={userId} />

      <Section title="Help">
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            Linking.openURL(`mailto:support@${brand.domain}?subject=Problem%20with%20dopotluck`)
          }
        >
          <Text style={styles.link}>Report a problem</Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL(`https://${brand.domain}/privacy`)}
        >
          <Text style={styles.link}>Privacy policy &amp; terms</Text>
        </Pressable>
      </Section>

      {update.error ? <Text style={styles.error}>{update.error.message}</Text> : null}

      <Button title="Sign out" variant="outline" onPress={() => supabase.auth.signOut()} />
      <Pressable
        accessibilityRole="button"
        onPress={() => setConfirm(true)}
        style={styles.deleteLink}
      >
        <Text style={styles.deleteText}>Delete my account</Text>
      </Pressable>

      <Modal
        visible={confirm}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirm(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <Text style={type.heading}>Delete your account?</Text>
            <Text style={type.muted}>
              Your profile, events you host and your photos are deleted for good. Dishes you claimed
              at other people’s events are shown as “Former guest”.
            </Text>
            {del.error ? <Text style={styles.error}>{del.error.message}</Text> : null}
            <Button title="Keep account" onPress={() => setConfirm(false)} />
            <Button
              title="Delete"
              variant="outline"
              loading={del.isPending}
              onPress={() => del.mutate()}
              style={{ borderColor: colors.danger }}
            />
          </View>
        </View>
      </Modal>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.surface, fontSize: 24, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.success, borderColor: colors.success },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  link: { color: colors.primary, fontWeight: '600', paddingVertical: 4 },
  deleteLink: { alignSelf: 'center', padding: space.sm },
  deleteText: { color: colors.danger, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(30,24,40,0.45)',
    justifyContent: 'center',
    padding: space.lg,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
  },
  error: { color: colors.danger, textAlign: 'center' },
});
