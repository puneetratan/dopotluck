import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * APP_VARIANT picks which app this is. development and preview are separate apps (own
 * bundle ID, name and link scheme) that sit next to the store app on the same phone:
 * - development: "dopotluck (dev)", loads its code from your computer (Metro).
 * - preview: "dopotluck (test)", a standalone build to share with testers (EAS preview).
 * Production keeps the old app's IDs so v3 ships as an update to the existing App Store
 * and Play Store listings.
 */
const VARIANTS = {
  development: {
    id: 'com.dopotluck.potluck.dev',
    name: 'dopotluck (dev)',
    scheme: 'dopotluck-dev',
  },
  preview: {
    id: 'com.dopotluck.potluck.preview',
    // iPhone uses an App ID already registered in the Apple developer account.
    iosId: 'com.potluckdev.dopotluck',
    name: 'dopotluck (test)',
    scheme: 'dopotluck-test',
  },
  production: { id: 'com.dopotluck.potluck', name: 'dopotluck', scheme: 'dopotluck' },
} as const;
const VARIANT =
  VARIANTS[(process.env.APP_VARIANT ?? 'production') as keyof typeof VARIANTS] ??
  VARIANTS.production;
const BUNDLE_ID = VARIANT.id;
const IOS_BUNDLE_ID = 'iosId' in VARIANT ? VARIANT.iosId : VARIANT.id;

// The EAS project (expo.dev/@puneetratan/dopotluck): cloud builds, push notifications and
// over-the-air updates. EAS_PROJECT_ID overrides it, e.g. for a project under another account.
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || '47797a84-937f-442c-95b0-565a2a5894cb';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: VARIANT.name,
  slug: 'dopotluck',
  owner: 'puneetratan',
  version: '3.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: VARIANT.scheme,
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: IOS_BUNDLE_ID,
    supportsTablet: true,
    associatedDomains: ['applinks:dopotluck.com'],
    usesAppleSignIn: true,
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      backgroundColor: '#F8F5FB',
      foregroundImage: './assets/images/android-icon-foreground.png',
    },
    predictiveBackGestureEnabled: false,
    // https://dopotluck.com/e/<token> opens the app when it's installed
    // (needs /.well-known/assetlinks.json on the website, see docs/SETUP.md).
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: 'dopotluck.com', pathPrefix: '/e/' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  web: {
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        // the ant and tagline from the old app's splash, on its pink-purple
        backgroundColor: '#AC3C82',
        image: './assets/images/splash-icon.png',
        imageWidth: 240,
      },
    ],
    'expo-sqlite',
    'expo-apple-authentication',
    ['expo-notifications', { color: '#5A3E9A' }],
    [
      'expo-image-picker',
      {
        photosPermission: 'dopotluck uses a photo you pick as the cover of your invite.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    [
      'expo-contacts',
      {
        contactsPermission:
          'dopotluck shows your contacts so you can pick who to invite. Nothing is uploaded.',
      },
    ],
  ],
  extra: {
    eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined,
  },
  // An over-the-air update only reaches builds with the same native code: the fingerprint
  // changes whenever a native library or native setting changes.
  runtimeVersion: { policy: 'fingerprint' },
  updates: EAS_PROJECT_ID ? { url: `https://u.expo.dev/${EAS_PROJECT_ID}` } : { enabled: false },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
});
