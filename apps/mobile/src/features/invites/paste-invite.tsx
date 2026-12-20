import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/ui/button';
import { TextField } from '@/ui/fields';
import { colors, radius, space, type } from '@/ui/theme';

/** The invite token inside a pasted link (…/e/<token>) or the bare token. */
export function inviteTokenFrom(text: string): string | null {
  const m = text.trim().match(/(?:\/e\/|^)([0-9a-f]{32})(?:[/?#]|$)/i);
  return m ? m[1]!.toLowerCase() : null;
}

/**
 * For guests who RSVPed on the website: pasting their invite link adds the event (and
 * their RSVP) to the app. Opens the same screen as tapping an invite link.
 */
export function PasteInvite() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();

  if (!open) {
    return (
      <Text
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={styles.toggle}
        suppressHighlighting
      >
        RSVPed on the website? Add it here
      </Text>
    );
  }

  const submit = () => {
    const token = inviteTokenFrom(text);
    if (!token) {
      setError('That doesn’t look like an invite link. Copy the whole link from the message.');
      return;
    }
    setError(undefined);
    setText('');
    setOpen(false);
    router.push({ pathname: '/e/[token]', params: { token } });
  };

  return (
    <View style={styles.card}>
      <Text style={type.heading}>Add an invite</Text>
      <Text style={type.muted}>
        Paste the invite link you got, or the link of the page you RSVPed on. Your answer comes with
        it.
      </Text>
      <TextField
        label="Invite link"
        value={text}
        onChangeText={(t) => {
          setText(t);
          setError(undefined);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        onSubmitEditing={submit}
        placeholder="https://…/e/…"
        error={error}
      />
      <Button title="Add invite" disabled={!text.trim()} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: {
    ...type.body,
    color: colors.primary,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: space.sm,
  },
  card: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
