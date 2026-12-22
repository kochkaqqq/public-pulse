import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { colors, spacing } from '../theme/tokens';
import { MaterialCommunityIcons } from '@expo/vector-icons';

interface PlaceholderProps {
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  hint?: string;
}

/* Temporary screen body used until real screens are implemented element by element. */
export function Placeholder({ title, icon, hint }: PlaceholderProps) {
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.content}>
        <MaterialCommunityIcons name={icon} size={56} color={colors.onSurfaceVariant} />
        <AppText variant="headlineLg" style={styles.title}>
          {title}
        </AppText>
        {!!hint && (
          <AppText variant="bodyMd" color={colors.onSurfaceVariant} center>
            {hint}
          </AppText>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.sm,
  },
  title: { marginTop: spacing.sm },
});