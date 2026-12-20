import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { clearTouched, useDraft, validateDraft, type Draft } from '@/features/events/draft-store';
import { EventForm } from '@/features/events/event-form';
import { Button } from '@/ui/button';
import { colors, space, type } from '@/ui/theme';

export default function EventDetails() {
  const draft = useDraft((s) => s.draft);
  const update = useDraft((s) => s.update);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!draft) {
    return (
      <View style={styles.empty}>
        <Text style={type.body}>Nothing in progress.</Text>
        <Button title="Pick a template" onPress={() => router.replace('/new')} />
      </View>
    );
  }

  const set = (patch: Partial<Draft>) => {
    update(patch);
    setErrors((e) => clearTouched(e, patch));
  };

  function preview() {
    const r = validateDraft(draft!);
    if (!r.ok) return setErrors(r.errors);
    router.push('/new/preview');
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" automaticOffset>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          bottomOffset={space.lg}
        >
          <EventForm
            mode="create"
            value={draft}
            onChange={set}
            errors={errors}
            onChangeTemplate={() => router.back()}
          />
        </KeyboardAwareScrollView>
        <View style={styles.footer}>
          {Object.keys(errors).length > 0 ? (
            <Text style={styles.formError}>Check the highlighted fields.</Text>
          ) : null}
          <Button title="Preview invite" onPress={preview} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  empty: { flex: 1, padding: space.lg, gap: space.md, justifyContent: 'center' },
  footer: {
    padding: space.md,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  formError: { color: colors.danger, textAlign: 'center' },
});
