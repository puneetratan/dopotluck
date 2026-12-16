import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export class SignInCancelled extends Error {}

/** Turns provider errors into something a person can act on. */
function friendly(message: string, provider: string) {
  if (/provider is not enabled|Unsupported provider|not enabled/i.test(message)) {
    return `${provider} sign-in isn’t switched on yet. Use your phone number for now.`;
  }
  return message;
}

export const appleAvailable = () =>
  Platform.OS === 'ios' ? AppleAuthentication.isAvailableAsync() : Promise.resolve(false);

/**
 * Native Sign in with Apple, then hands Apple's ID token to Supabase.
 * Needs the Apple provider enabled in Supabase with this app's bundle ID.
 */
export async function signInWithApple() {
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (err) {
    if ((err as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new SignInCancelled();
    throw err;
  }
  if (!credential.identityToken) throw new Error('Apple didn’t return a sign-in token. Try again.');

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw new Error(friendly(error.message, 'Apple'));

  // Apple only shares the name on the very first sign-in: keep it.
  const name = [credential.fullName?.givenName, credential.fullName?.familyName]
    .filter(Boolean)
    .join(' ');
  if (name) await supabase.auth.updateUser({ data: { full_name: name } });
  return name;
}

/**
 * Google through the system browser (works in Expo Go and in store builds).
 * Needs the Google provider enabled in Supabase and this redirect allowed.
 */
export async function signInWithGoogle() {
  const redirectTo = makeRedirectUri({ path: 'auth-callback' });
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data.url)
    throw new Error(friendly(error?.message ?? 'Could not start Google sign-in', 'Google'));

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') throw new SignInCancelled();

  const url = new URL(result.url);
  const code = url.searchParams.get('code');
  const providerError = url.searchParams.get('error_description');
  if (providerError) throw new Error(friendly(providerError, 'Google'));
  if (!code) throw new Error('Google sign-in didn’t finish. Try again.');
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw new Error(exchangeError.message);
}
