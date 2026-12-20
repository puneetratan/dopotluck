import Constants from 'expo-constants';
import { NativeModules } from 'react-native';

/**
 * The Mac's address as this phone sees it, in development: the host the app loaded its
 * JavaScript from. Undefined in store builds.
 */
function devServerHost(): string | undefined {
  if (!__DEV__) return undefined;
  const fromConfig = Constants.expoConfig?.hostUri?.split(':')[0];
  if (fromConfig) return fromConfig;
  const scriptUrl: unknown = NativeModules.SourceCode?.getConstants?.().scriptURL;
  if (typeof scriptUrl !== 'string') return undefined;
  const match = /^https?:\/\/([^:/]+)/.exec(scriptUrl);
  return match?.[1];
}

/**
 * On a real phone, 127.0.0.1 and localhost are the phone itself, not the Mac running
 * Supabase and the website. In development, point them at the Mac instead, so the same
 * .env.local works on simulators, emulators and phones on the same Wi-Fi.
 */
export function reachableUrl(url: string): string {
  const host = devServerHost();
  if (!host || host === 'localhost' || host === '127.0.0.1') return url;
  return url.replace(/^(https?:\/\/)(127\.0\.0\.1|localhost)(?=[:/]|$)/, `$1${host}`);
}
