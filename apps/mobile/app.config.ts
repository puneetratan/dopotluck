import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * APP_VARIANT=development gives a separate app (own bundle ID and name) that can sit
 * next to the store app on the same phone. Production keeps the old app's IDs so
 * v3 ships as an update to the existing App Store and Play Store listings.
 */
const IS_DEV = process.env.APP_VARIANT === 'development';
const BUNDLE_ID = IS_DEV ? 'com.dopotluck.potluck.dev' : 'com.dopotluck.potluck';

// Set once `npx eas-cli init` has made the EAS project (see docs/RELEASING.md). Push
// notifications and over-the-air updates stay off until then.
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: IS_DEV ? 'dopotluck (dev)' : 'dopotluck',
  slug: 'dopotluck',
  version: '3.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: IS_DEV ? 'dopotluck-dev' : 'dopotluck',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: BUNDLE_ID,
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
