import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radius, spacing, touchTargetMin } from '../theme/tokens';
import { AppText } from './AppText';

type ActionRowProps = {
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  accessibilityLabel?: string;
  disabled?: boolean;
  onPress: () => void;
};

export function ActionRow({ title, icon, accessibilityLabel, disabled, onPress }: ActionRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <MaterialCommunityIcons name={icon} size={22} color={colors.onSurfaceVariant} accessible={false} />
      <AppText weight="medium" style={styles.title}>{title}</AppText>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.outline} accessible={false} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTargetMin + spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.lg,
  },
  title: { flex: 1, textAlign: 'left' },
  pressed: { backgroundColor: colors.surfaceContainerLow },
  disabled: { opacity: 0.55 },
});
