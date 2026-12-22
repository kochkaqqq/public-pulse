import React from 'react';
import { StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { AppText } from './AppText';
import { colors, radius, spacing } from '../theme/tokens';
import { fontFamily } from '../theme/fonts';

export interface FormInputProps extends TextInputProps {
  label?: string;
  multiline?: boolean;
}

export function FormInput({ label, multiline = false, style, ...rest }: FormInputProps) {
  return (
    <View style={styles.wrap}>
      {!!label && (
        <AppText variant="labelSm" color={colors.onSurfaceVariant} style={styles.label}>
          {label}
        </AppText>
      )}
      <TextInput
        placeholderTextColor={colors.outlineVariant}
        style={[styles.input, multiline && styles.multiline, style]}
        multiline={multiline}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
  label: { marginBottom: spacing.xs, textTransform: 'uppercase', letterSpacing: 0.06 },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.onSurface,
    fontFamily: fontFamily.regular,
    fontSize: 16,
    lineHeight: 22,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
    paddingTop: spacing.md,
  },
});