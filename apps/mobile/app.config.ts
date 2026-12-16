import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * APP_VARIANT=development gives a separate app (own bundle ID and name) that can sit
 * next to the store app on the same phone. Production keeps the old app's IDs so
 * v3 ships as an update to the existing App Store and Play Store listings.
 */
const IS_DEV = process.env.APP_VARIANT === 'development';
const BUNDLE_ID = IS_DEV ? 'com.dopotluck.potluck.dev' : 'com.dopotluck.potluck';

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
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      backgroundColor: '#F8F5FB',
      foregroundImage: './assets/images/android-icon-foreground.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#F8F5FB',
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
      },
    ],
    'expo-sqlite',
    [
      'expo-contacts',
      {
        contactsPermission:
          'dopotluck shows your contacts so you can pick who to invite. Nothing is uploaded.',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
});
