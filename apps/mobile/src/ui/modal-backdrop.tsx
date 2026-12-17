import type { ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { space } from './theme';

/**
 * The dimmed, full-screen backdrop behind a dialog in a <Modal>. It keeps the dialog above
 * the keyboard on both platforms. A Modal is its own window and this view fills it, so
 * React Native's own avoider needs no header offset here.
 */
export function ModalBackdrop({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.backdrop, style]}>
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(30,24,40,0.45)',
    justifyContent: 'center',
    padding: space.lg,
  },
});
