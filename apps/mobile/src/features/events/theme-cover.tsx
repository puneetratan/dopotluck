import { motifPath, type ThemeTokens } from '@dopotluck/shared';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * The invite cover: the host's photo when there is one, otherwise the theme's colour and
 * motif. With a photo, a dark wash keeps the title readable (use `onPhoto` for text colour).
 */
export function ThemeCover({
  tokens,
  photo,
  height = 120,
  iconSize = 44,
  style,
  children,
}: {
  tokens: ThemeTokens;
  /** Image URI (local pick or public URL). */
  photo?: string | null;
  height?: number;
  iconSize?: number;
  style?: ViewStyle;
  children?: ReactNode;
}) {
  if (photo) {
    return (
      <View style={[styles.cover, { backgroundColor: tokens.bg, minHeight: height }, style]}>
        <Image
          source={{ uri: photo }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          accessibilityIgnoresInvertColors
        />
        <View style={[StyleSheet.absoluteFill, styles.wash]} />
        {children}
      </View>
    );
  }
  return (
    <View style={[styles.cover, { backgroundColor: tokens.bg, minHeight: height }, style]}>
      <Svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
        <Path
          d={motifPath(tokens.motif)}
          stroke={tokens.accent}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      {children}
    </View>
  );
}

/** Text colour on a cover: white over a photo, the theme's ink otherwise. */
export const coverInk = (tokens: ThemeTokens, photo?: string | null) =>
  photo ? '#FFFFFF' : tokens.ink;

const styles = StyleSheet.create({
  cover: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    overflow: 'hidden',
  },
  wash: { backgroundColor: 'rgba(20,14,30,0.45)' },
});
