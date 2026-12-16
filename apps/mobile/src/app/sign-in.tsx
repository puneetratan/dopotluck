import { brand, callingCode, toE164 } from '@dopotluck/shared';
import { Image } from 'expo-image';
import { getLocales } from 'expo-localization';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/button';
import { colors, radius, space, type } from '@/ui/theme';

/**
 * Phone sign-in works now (locally, (415) 212-7777 with code 123456).
 * Apple and Google need store credentials first: see docs/SETUP.md.
 */
const region = getLocales()[0]?.regionCode ?? null;
const regionCode = callingCode(region);

export default function SignIn() {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode() {
    setError(null);
    const e164 = toE164(phone, region);
    if (!e164) {
      return setError(
        regionCode
          ? `That doesn't look like a valid number. For a number outside ${regionCode}, start with + and the country code.`
          : 'Enter your number with + and the country code, e.g. +1 415 555 0123.',
      );
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ phone: e164 });
    setBusy(false);
    if (error) return setError(error.message);
    setSentTo(e164);
  }

  async function verify() {
    if (!sentTo) return;
    setError(null);
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ phone: sentTo, token: code, type: 'sms' });
    setBusy(false);
    if (error) setError(error.message);
    // On success the session provider switches to the signed-in screens.
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.hero}>
          <Image source={require('@/assets/images/icon.png')} style={styles.logo} />
          <Text style={[type.title, styles.wordmark]}>{brand.name}</Text>
          <Text style={type.muted}>{brand.tagline}</Text>
        </View>

        <View style={styles.form}>
          <Button title="Continue with Apple (coming soon)" variant="outline" disabled />
          <Button title="Continue with Google (coming soon)" variant="outline" disabled />
          <Text style={[type.muted, styles.or]}>or use your phone</Text>

          {sentTo ? (
            <>
              <Text style={type.body}>Enter the 6-digit code sent to {sentTo}</Text>
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={(t) => {
                  setCode(t);
                  setError(null);
                }}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                placeholder="123456"
                accessibilityLabel="Verification code"
              />
              <Button title="Verify" onPress={verify} loading={busy} disabled={code.length !== 6} />
              <Button
                title="Use a different number"
                variant="outline"
                onPress={() => setSentTo(null)}
              />
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={(t) => {
                  setPhone(t);
                  setError(null);
                }}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                placeholder={regionCode ? 'Your phone number' : '+1 415 555 0123'}
                accessibilityLabel="Phone number"
              />
              {regionCode ? (
                <Text style={[type.muted, styles.hint]}>
                  {regionCode} is added for you. Different country? Start with +.
                </Text>
              ) : null}
              <Button title="Send code" onPress={sendCode} loading={busy} />
            </>
          )}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  screen: { flex: 1, padding: space.lg, justifyContent: 'space-between' },
  hero: { alignItems: 'center', marginTop: space.xl, gap: space.xs },
  logo: { width: 112, height: 112, borderRadius: radius.lg },
  wordmark: { color: colors.primary, marginTop: space.sm },
  form: { gap: space.sm },
  or: { textAlign: 'center', marginVertical: space.sm },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    minHeight: 52,
    fontSize: 18,
    color: colors.ink,
  },
  error: { color: colors.danger, textAlign: 'center' },
  hint: { textAlign: 'center', fontSize: 13 },
});
