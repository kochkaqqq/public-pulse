import { Platform, TextStyle } from 'react-native';

/* Design tokens from stitch_service_field_operations_app / field_force_direct/DESIGN.md */

export const colors = {
  // Brand
  primary: '#1E40AF',
  onPrimary: '#FFFFFF',
  primaryContainer: '#1E40AF',
  primaryDeep: '#00288E',
  onPrimaryContainer: '#A8B8FF',
  secondary: '#006A61',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#86F2E4',
  onSecondaryContainer: '#006F66',

  // Semantic status
  success: '#1B9E3E',
  pending: '#F59E0B',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',

  // Surface / background
  background: '#F8FAFC',
  onBackground: '#121C28',
  surfaceCard: '#FFFFFF',
  surfaceContainer: '#E5EEFF',
  surfaceContainerLow: '#EEF4FF',
  surfaceContainerHigh: '#DFE9FA',
  onSurface: '#121C28',
  onSurfaceVariant: '#444653',
  inverseSurface: '#27313E',
  inverseOnSurface: '#EAF1FF',

  // Lines / outline
  outline: '#757684',
  outlineVariant: '#C4C5D5',
  border: '#E2E8F0',

  // Status-left accents
  amber: '#F59E0B',
  green: '#1B9A3E',
  red: '#BA1A1A',
  teal: '#0D9488',
} as const;

export type ColorKey = keyof typeof colors;

export const spacing = {
  unit: 4,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  gutter: 12,
  marginMobile: 16,
  stackSm: 8,
  stackMd: 16,
  stackLg: 24,
} as const;

export const radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
} as const;

/* Font family: Inter is bundled via expo-font at runtime.
   We expose the family name for styles; the loaded name key is in theme/font.ts */
export const fontFamily = 'Inter';

type TextVariant = {
  fontSize: number;
  fontWeight: TextStyle['fontWeight'];
  lineHeight: number;
  letterSpacing?: number;
};

/* Typography scale per DESIGN.md (mobile adjusted) */
export const typography: Record<string, TextVariant> = {
  display: { fontSize: 30, fontWeight: '700', lineHeight: 38, letterSpacing: -0.6 },
  headlineLg: { fontSize: 24, fontWeight: '600', lineHeight: 32 },
  headlineMd: { fontSize: 20, fontWeight: '600', lineHeight: 28 },
  headlineSm: { fontSize: 18, fontWeight: '600', lineHeight: 24 },
  titleMd: { fontSize: 22, fontWeight: '600', lineHeight: 28 },
  bodyLg: { fontSize: 18, fontWeight: '400', lineHeight: 26 },
  bodyMd: { fontSize: 16, fontWeight: '400', lineHeight: 24 },
  bodySm: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  labelLg: { fontSize: 14, fontWeight: '600', lineHeight: 20, letterSpacing: 0.01 },
  labelMd: { fontSize: 14, fontWeight: '500', lineHeight: 20, letterSpacing: 0.01 },
  labelSm: { fontSize: 12, fontWeight: '500', lineHeight: 16, letterSpacing: 0.04 },
  caption: { fontSize: 12, fontWeight: '400', lineHeight: 16 },
};

export const shadow = {
  card: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 3,
    },
    android: { elevation: 2 },
    default: undefined,
  }),
} as const;

export const touchTargetMin = 48;