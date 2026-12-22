import React from 'react';
import { Text as RNText, TextProps, StyleSheet } from 'react-native';
import { colors, typography } from '../theme/tokens';
import { fontFamily } from '../theme/fonts';

type Variant = keyof typeof typography;

export interface AppTextProps extends TextProps {
  variant?: Variant;
  color?: string;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
  center?: boolean;
}

const WEIGHT_TO_FONT: Record<NonNullable<AppTextProps['weight']>, keyof typeof fontFamily> = {
  regular: 'regular',
  medium: 'medium',
  semibold: 'semibold',
  bold: 'bold',
};

export function AppText({
  variant = 'bodyMd',
  color = colors.onSurface,
  weight,
  center = false,
  style,
  ...rest
}: AppTextProps) {
  const spec = typography[variant] ?? typography.bodyMd ?? { fontSize: 16, fontWeight: '400', lineHeight: 24 };
  const family = fontFamily[WEIGHT_TO_FONT[weight ?? inferWeight(spec.fontWeight)]] ?? fontFamily.regular;
  return (
    <RNText
      style={[
        { fontSize: spec.fontSize, lineHeight: spec.lineHeight, letterSpacing: spec.letterSpacing },
        { fontFamily: family, color },
        center && styles.center,
        style,
      ]}
      {...rest}
    />
  );
}

function inferWeight(fontWeight?: number | string): 'regular' | 'medium' | 'semibold' | 'bold' {
  switch (String(fontWeight)) {
    case '700':
      return 'bold';
    case '600':
      return 'semibold';
    case '500':
      return 'medium';
    default:
      return 'regular';
  }
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
});