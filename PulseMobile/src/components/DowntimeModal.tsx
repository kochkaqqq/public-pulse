import { useChatWindow } from '../chat/useChatWindow';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { colors, radius, spacing } from '../theme/tokens';

export const DOWNTIME_REASONS = [
  'Ожидание допуска на объект',
  'Ожидание согласования с заказчиком',
  'Ожидание материалов / оборудования',
  'Погодные условия',
  'Другое',
] as const;

export type DowntimeReason = typeof DOWNTIME_REASONS[number];

export interface DowntimeModalProps {
  visible: boolean;
  onClose: () => void;
  onStart: (reason: string, comment?: string) => Promise<void>;
  loading?: boolean;
}

export function DowntimeModal({
  visible,
  onClose,
  onStart,
  loading = false,
}: DowntimeModalProps) {
  useChatWindow(visible, onClose);
  const [selectedReason, setSelectedReason] = useState<string>(DOWNTIME_REASONS[0]);
  const [comment, setComment] = useState('');

  const handleSubmit = async () => {
    if (!selectedReason.trim() || loading) return;
    await onStart(selectedReason, comment.trim() || undefined);
    setComment('');
  };

  const handleClose = () => {
    if (loading) return;
    setComment('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.handle} />

            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTextWrap}>
                <AppText variant="headlineMd">Фиксация простоя</AppText>
                <AppText variant="caption" color={colors.onSurfaceVariant}>
                  Выберите причину вынужденной остановки работ
                </AppText>
              </View>
              <TouchableOpacity
                onPress={handleClose}
                disabled={loading}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <MaterialCommunityIcons name="close" size={24} color={colors.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
            >
              {/* Reasons list */}
              <View style={styles.reasonsList}>
                {DOWNTIME_REASONS.map((reason) => {
                  const isSelected = selectedReason === reason;
                  return (
                    <TouchableOpacity
                      key={reason}
                      style={[
                        styles.reasonItem,
                        isSelected && styles.reasonItemSelected,
                      ]}
                      onPress={() => setSelectedReason(reason)}
                      activeOpacity={0.7}
                    >
                      <View
                        style={[
                          styles.radioCircle,
                          isSelected && styles.radioCircleSelected,
                        ]}
                      >
                        {isSelected && <View style={styles.radioInnerDot} />}
                      </View>
                      <AppText
                        variant="bodyMd"
                        weight={isSelected ? 'semibold' : 'regular'}
                        color={isSelected ? colors.onSurface : colors.onSurfaceVariant}
                        style={styles.reasonText}
                      >
                        {reason}
                      </AppText>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Optional Comment */}
              <View style={styles.commentSection}>
                <AppText variant="labelSm" color={colors.onSurfaceVariant} style={styles.fieldLabel}>
                  Комментарий (необязательно)
                </AppText>
                <TextInput
                  style={styles.commentInput}
                  value={comment}
                  onChangeText={setComment}
                  placeholder="Опишите обстоятельства или детали..."
                  placeholderTextColor={colors.outlineVariant}
                  multiline
                  numberOfLines={3}
                  maxLength={500}
                  editable={!loading}
                  textAlignVertical="top"
                />
              </View>

              {/* Action Buttons */}
              <View style={styles.actions}>
                <TouchableOpacity
                  style={[
                    styles.startBtn,
                    (!selectedReason || loading) && styles.btnDisabled,
                  ]}
                  onPress={() => void handleSubmit()}
                  disabled={!selectedReason || loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <MaterialCommunityIcons name="loading" size={20} color={colors.onPrimary} />
                  ) : (
                    <MaterialCommunityIcons name="pause" size={20} color={colors.onPrimary} />
                  )}
                  <AppText variant="labelLg" color={colors.onPrimary}>
                    Начать простой
                  </AppText>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={handleClose}
                  disabled={loading}
                  activeOpacity={0.7}
                >
                  <AppText variant="labelMd" color={colors.onSurfaceVariant}>
                    Отмена
                  </AppText>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,28,40,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
    maxHeight: '85%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.outlineVariant,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  scroll: {
    flexShrink: 1,
  },
  content: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  reasonsList: {
    gap: spacing.xs,
  },
  reasonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    gap: spacing.md,
  },
  reasonItemSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceContainerLow,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleSelected: {
    borderColor: colors.primary,
  },
  radioInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  reasonText: {
    flex: 1,
  },
  commentSection: {
    gap: spacing.xs,
  },
  fieldLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.05,
  },
  commentInput: {
    minHeight: 76,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 14,
    color: colors.onSurface,
  },
  actions: {
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  startBtn: {
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.pending,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  cancelBtn: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
