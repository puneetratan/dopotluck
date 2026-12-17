import { brand, callingCode, toE164 } from '@dopotluck/shared';
import { useQuery } from '@tanstack/react-query';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { getLocales } from 'expo-localization';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  appleAvailable,
  SignInCancelled,
  signInWithApple,
  signInWithGoogle,
} from '@/features/auth/social';
import { supabase } from '@/lib/supabase';
import { Button } from '@/ui/button';
import { colors, radius, space, type } from '@/ui/theme';

/**
 * Sign in with Apple, Google or a phone number (no passwords).
 * Locally: (415) 212-7777 with code 123456. Apple and Google need the
 * providers switched on in Supabase (docs/SETUP.md).
 */
const region = getLocales()[0]?.regionCode ?? null;
const regionCode = callingCode(region);

export default function SignIn() {
  const [step, setStep] = useState<'choose' | 'phone'>('choose');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const apple = useQuery({
    queryKey: ['apple-available'],
    queryFn: appleAvailable,
    staleTime: Infinity,
  });

  async function social(provider: 'apple' | 'google') {
    setError(null);
    setBusy(provider);
    try {
      if (provider === 'apple') await signInWithApple();
      else await signInWithGoogle();
      // The session provider switches to the signed-in screens.
    } catch (err) {
      if (!(err instanceof SignInCancelled)) setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Scrolls the field you're typing in above the keyboard on both platforms. Android
          draws edge-to-edge, so the window no longer shrinks for the keyboard by itself. */}
      <KeyboardAwareScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
        // Room for the hint and the Send code / Verify button below the field.
        bottomOffset={140}
      >
        <View style={styles.hero}>
          <Image source={require('@/assets/images/icon.png')} style={styles.logo} />
          <Text style={[type.title, styles.wordmark]}>{brand.name}</Text>
          <Text style={type.muted}>{brand.tagline}</Text>
          <Text style={[type.body, styles.pitch]}>
            Plan the party. Share the plates. Invite anyone with just a link.
          </Text>
        </View>

        {step === 'choose' ? (
          <View style={styles.form}>
            {apple.data ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={radius.md}
                style={styles.appleButton}
                onPress={() => social('apple')}
              />
            ) : null}
            <Button
              title="Continue with Google"
              variant="outline"
              loading={busy === 'google'}
              onPress={() => social('google')}
            />
            <Button title="Continue with phone number" onPress={() => setStep('phone')} />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Text style={[type.muted, styles.note]}>
              Used dopotluck before? Sign in with the same Google, Apple or phone account and your
              past events and friends come with you.
            </Text>
          </View>
        ) : (
          <PhoneSignIn onBack={() => setStep('choose')} />
        )}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

function PhoneSignIn({ onBack }: { onBack: () => void }) {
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
  }

  return (
    <View style={styles.form}>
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
            returnKeyType="done"
            onSubmitEditing={() => code.length === 6 && verify()}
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
            returnKeyType="send"
            onSubmitEditing={sendCode}
            placeholder={regionCode ? 'Your phone number' : '+1 415 555 0123'}
            accessibilityLabel="Phone number"
            autoFocus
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
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>Other ways to sign in</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  screen: { flexGrow: 1, padding: space.lg, justifyContent: 'space-between', gap: space.xl },
  hero: { alignItems: 'center', marginTop: space.xl, gap: space.xs },
  logo: { width: 112, height: 112, borderRadius: radius.lg },
  wordmark: { color: colors.primary, marginTop: space.sm },
  pitch: { textAlign: 'center', marginTop: space.md, color: colors.inkMuted },
  form: { gap: space.sm },
  appleButton: { height: 52, width: '100%' },
  note: { textAlign: 'center', marginTop: space.sm, fontSize: 13 },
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
  hint: { textAlign: 'center', fontSize: 13 },
  back: { alignSelf: 'center', padding: space.sm },
  backText: { color: colors.primary, fontWeight: '600' },
  error: { color: colors.danger, textAlign: 'center' },
});
