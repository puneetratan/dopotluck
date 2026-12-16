/** dopotluck brand tokens. Used by the app, the RSVP site and email templates. */
export const brand = {
  name: 'dopotluck',
  tagline: 'Food · Friends · Fun',
  domain: 'dopotluck.com',
  // Same store listings as the old app (bundle ID com.dopotluck.potluck).
  // TODO: replace the App Store search link with the app's direct URL (needs its numeric ID).
  appStoreUrl: 'https://apps.apple.com/us/search?term=dopotluck',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.dopotluck.potluck',
  colors: {
    primary: '#5A3E9A', // purple: buttons, links, headers
    primaryDark: '#432C78',
    accent: '#BE2566', // magenta: badges, highlights
    ant: '#E8894A', // mascot orange: decoration only, never text
    background: '#F8F5FB',
    surface: '#FFFFFF',
    ink: '#1E1828',
    inkMuted: '#6B6378',
    border: '#DCD0E8',
    success: '#2F7D4F',
    danger: '#B42318',
  },
  /** Gradient used on event headers. */
  headerGradient: ['#5A3E9A', '#8E2F86', '#BE2566'] as const,
} as const;

export type BrandColor = keyof typeof brand.colors;
