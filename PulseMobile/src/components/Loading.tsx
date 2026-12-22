import React from 'react';
import { ActivityIndicator, StyleSheet, View, Text } from 'react-native';
import { colors } from '../theme/tokens';
import { fontFamily } from '../theme/fonts';

/* Small inline spinner */
export function Spinner({ size = 'small', color = colors.primary }: { size?: 'small' | 'large'; color?: string }) {
  return <ActivityIndicator size={size} color={color} />;
}

/* Full-screen loader used while the first data of a screen is loading */
export function ScreenLoader({ label }: { label?: string }) {
  return (
    <View style={styles.screen}>
      <ActivityIndicator size="large" color={colors.primary} />
      {!!label && <Text style={styles.label}>{label}</Text>}
    </View>
  );
}

/* Absolute overlay for in-progress operations (submit, login, sync) */
export function LoadingOverlay({ label }: { label?: string }) {
  return (
    <View style={styles.overlayWrap}>
      <View style={styles.overlayBackdrop} />
      <View style={styles.overlayCard}>
        <ActivityIndicator size="large" color={colors.primary} />
        {!!label && <Text style={styles.label}>{label}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    padding: 24,
  },
  label: {
    marginTop: 12,
    fontSize: 14,
    color: colors.onSurfaceVariant,
    fontFamily: fontFamily.medium,
    textAlign: 'center',
  },
  overlayWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 900,
    elevation: 12,
  },
  overlayBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(18,28,40,0.35)',
  },
  overlayCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 28,
    alignItems: 'center',
    minWidth: 140,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
});