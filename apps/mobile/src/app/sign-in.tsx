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
 * Sign in with Apple, Google or a 6-digit code sent by email (no passwords).
 * Phone codes are only offered in development builds, for the test number
 * (415) 212-7777 with code 123456: production has no SMS service (docs/ROADMAP.md).
 * Apple and Google need the providers switched on in Supabase (docs/SETUP.md).
 */
const region = getLocales()[0]?.regionCode ?? null;
/** Off where the backend can't email codes yet (EXPO_PUBLIC_EMAIL_SIGNIN=off, e.g. staging before Resend). */
const EMAIL_SIGNIN = process.env.EXPO_PUBLIC_EMAIL_SIGNIN !== 'off';
const regionCode = callingCode(region);

export default function SignIn() {
  const [step, setStep] = useState<'choose' | 'email' | 'phone'>('choose');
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
            {EMAIL_SIGNIN ? (
              <Button title="Continue with email" onPress={() => setStep('email')} />
            ) : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Text style={[type.muted, styles.note]}>
              Used dopotluck before? Sign in with the same{' '}
              {EMAIL_SIGNIN ? 'Google, Apple or email' : 'Google or Apple'} account and your past
              events and friends come with you.
            </Text>
            {__DEV__ ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setStep('phone')}
                style={styles.back}
              >
                <Text style={styles.backText}>Test phone number (development only)</Text>
              </Pressable>
            ) : null}
          </View>
        ) : step === 'email' ? (
          <EmailSignIn onBack={() => setStep('choose')} />
        ) : (
          <PhoneSignIn onBack={() => setStep('choose')} />
        )}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** A 6-digit code by email: signs in existing accounts (old-app users too) and creates new ones. */
function EmailSignIn({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode() {
    setError(null);
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) return setError('Please check your email address.');
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: address });
    setBusy(false);
    if (error) {
      return setError(
        /rate limit|security purposes/i.test(error.message)
          ? 'Please wait a minute before asking for another code.'
          : error.message,
      );
    }
    setCode('');
    setSentTo(address);
  }

  async function verify() {
    if (!sentTo) return;
    setError(null);
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: sentTo, token: code, type: 'email' });
    setBusy(false);
    if (error) {
      setError(
        /expired|invalid/i.test(error.message)
          ? 'That code didn’t work. Check it, or send a new one.'
          : error.message,
      );
    }
  }

  return (
    <View style={styles.form}>
      {sentTo ? (
        <>
          <Text style={type.body}>Enter the 6-digit code we emailed to {sentTo}</Text>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={(t) => {
              setCode(t.replace(/\D/g, ''));
              setError(null);
            }}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={() => code.length === 6 && verify()}
            placeholder="123456"
            accessibilityLabel="Code from the email"
            autoFocus
          />
          <Button title="Sign in" onPress={verify} loading={busy} disabled={code.length !== 6} />
          <Text style={[type.muted, styles.hint]}>
            Not there? Check your spam folder. The code works for one hour.
          </Text>
          <Button title="Send a new code" variant="outline" onPress={sendCode} disabled={busy} />
          <Button title="Use a different email" variant="outline" onPress={() => setSentTo(null)} />
        </>
      ) : (
        <>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              setError(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={sendCode}
            placeholder="you@example.com"
            accessibilityLabel="Email address"
            autoFocus
          />
          <Text style={[type.muted, styles.hint]}>
            We’ll email you a 6-digit code. No password needed.
          </Text>
          <Button title="Email me a code" onPress={sendCode} loading={busy} />
        </>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>Other ways to sign in</Text>
      </Pressable>
    </View>
  );
}

/** Development only: the test number (no SMS service in production). */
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
