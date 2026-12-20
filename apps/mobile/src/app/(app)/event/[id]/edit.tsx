import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Modal, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  useCancelEvent,
  useDeleteEvent,
  useEvent,
  useEventAddress,
  useUpdateEvent,
  type EventDetail,
} from '@/features/events/api';
import {
  clearTouched,
  draftFromEvent,
  validateDraft,
  type Draft,
} from '@/features/events/draft-store';
import { EventForm } from '@/features/events/event-form';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { TextField } from '@/ui/fields';
import { ModalBackdrop } from '@/ui/modal-backdrop';
import { colors, radius, space, type } from '@/ui/theme';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const event = useEvent(id);
  const address = useEventAddress(id);

  if (event.isPending || address.isPending) {
    return <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />;
  }
  if (event.error) return <Text style={styles.error}>{event.error.message}</Text>;
  return <EditForm event={event.data} address={address.data ?? null} />;
}

function EditForm({ event: e, address }: { event: EventDetail; address: string | null }) {
  const { session } = useSession();
  const [draft, setDraft] = useState<Draft>(() => draftFromEvent(e, address));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelMessage, setCancelMessage] = useState('');
  const update = useUpdateEvent(e.id);
  const cancel = useCancelEvent(e.id, session?.user.id);
  const remove = useDeleteEvent(e.id);
  const isPrimaryHost = e.host_id === session?.user.id;

  const original = new Date(e.starts_at);
  const timeChanged = draft.start.getTime() !== original.getTime();
  const timeNote = timeChanged
    ? `Changed from ${original.toLocaleString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })}`
    : undefined;

  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors((errs) => clearTouched(errs, patch));
  };

  function save() {
    const r = validateDraft(draft, e.timezone);
    if (!r.ok) return setErrors(r.errors);
    update.mutate(
      { input: r.event, cover: draft.cover, before: e.cover_url },
      { onSuccess: () => router.back() },
    );
  }

  function confirmDelete() {
    Alert.alert(
      `Delete ${e.title}?`,
      'This removes the event, its menu and every RSVP for everyone. To keep a record and tell guests, cancel it instead.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => remove.mutate(undefined, { onSuccess: () => router.dismissTo('/') }),
        },
      ],
    );
  }

  function cancelEvent() {
    cancel.mutate(cancelMessage, {
      onSuccess: () => {
        setConfirmCancel(false);
        router.back();
      },
    });
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" automaticOffset>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          bottomOffset={space.lg}
        >
          <EventForm mode="edit" value={draft} onChange={set} errors={errors} timeNote={timeNote} />
          <Button
            title="Cancel this event"
            variant="outline"
            onPress={() => setConfirmCancel(true)}
            style={styles.cancelButton}
          />
          {isPrimaryHost ? (
            <Pressable accessibilityRole="button" onPress={confirmDelete} style={styles.deleteLink}>
              <Text style={styles.deleteText}>Delete event</Text>
            </Pressable>
          ) : null}
          {remove.error ? <Text style={styles.errorText}>{remove.error.message}</Text> : null}
        </KeyboardAwareScrollView>
        <View style={styles.footer}>
          {Object.keys(errors).length > 0 ? (
            <Text style={styles.errorText}>Check the highlighted fields.</Text>
          ) : null}
          {update.error ? <Text style={styles.errorText}>{update.error.message}</Text> : null}
          <Button title="Save changes" onPress={save} loading={update.isPending} />
        </View>
      </KeyboardAvoidingView>

      <Modal
        visible={confirmCancel}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmCancel(false)}
      >
        <ModalBackdrop>
          <View style={styles.dialog}>
            <Text style={type.heading}>Cancel {e.title}?</Text>
            <Text style={type.muted}>
              Guests will see that it’s cancelled. Their RSVPs and dish claims are kept, so you can
              host again later.
            </Text>
            <TextField
              label="Message to guests (optional)"
              value={cancelMessage}
              onChangeText={setCancelMessage}
              placeholder="So sorry, we’ll reschedule soon!"
              multiline
              maxLength={500}
            />
            {cancel.error ? <Text style={styles.errorText}>{cancel.error.message}</Text> : null}
            <Button title="Keep event" onPress={() => setConfirmCancel(false)} />
            <Button
              title="Cancel event"
              variant="outline"
              onPress={cancelEvent}
              loading={cancel.isPending}
              style={styles.cancelButton}
            />
          </View>
        </ModalBackdrop>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  cancelButton: { borderColor: colors.danger },
  deleteLink: { alignSelf: 'center', padding: space.sm },
  deleteText: { color: colors.danger, fontWeight: '600' },
  footer: {
    padding: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
  },
  error: { color: colors.danger, padding: space.md },
  errorText: { color: colors.danger, textAlign: 'center' },
});
