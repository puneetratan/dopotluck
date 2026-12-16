import { motifPath, type ThemeTokens } from '@dopotluck/shared';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** The coloured cover with the theme's motif, as on the invite page. */
export function ThemeCover({
  tokens,
  height = 120,
  iconSize = 44,
  style,
  children,
}: {
  tokens: ThemeTokens;
  height?: number;
  iconSize?: number;
  style?: ViewStyle;
  children?: ReactNode;
}) {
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

const styles = StyleSheet.create({
  cover: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
});
