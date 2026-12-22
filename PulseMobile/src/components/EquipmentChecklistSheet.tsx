import React from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { colors, radius, spacing, touchTargetMin } from '../theme/tokens';
import type { ChecklistItemState, ChecklistState } from '../utils/checklistState';

export interface EquipmentChecklistSheetProps {
  selection: string | null;
  state: ChecklistState;
  editable: boolean;
  onChange: (update: (previous: ChecklistState) => ChecklistState) => void;
  onClose: () => void;
}

export function EquipmentChecklistSheet({ selection, state, editable, onChange, onClose }: EquipmentChecklistSheetProps) {
  const equipment = state.equipment.find(entry => entry.id === selection);
  const commonOnly = selection === 'common';
  if (selection === null || (!commonOnly && !equipment)) return null;
  const index = state.equipment.findIndex(entry => entry.id === selection);
  const title = commonOnly ? 'Общие данные чеклиста' : equipment?.name.trim() || `Оборудование №${index + 1}`;

  const updateItem = (id: number, update: (item: ChecklistItemState) => ChecklistItemState) =>
    onChange(previous => ({ ...previous, items: previous.items.map(item => item.id === id ? update(item) : item) }));

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Закрыть чеклист" accessibilityRole="button" />
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.header}>
            <View style={styles.titleWrap}>
              <AppText variant="labelSm" color={colors.onSurfaceVariant}>{commonOnly ? 'ОБЩИЕ ЗНАЧЕНИЯ' : `${index + 1} ИЗ ${state.equipment.length}`}</AppText>
              <AppText variant="headlineSm">{title}</AppText>
            </View>
            <TouchableOpacity style={styles.iconButton} onPress={onClose} accessibilityLabel="Закрыть чеклист" accessibilityRole="button">
              <MaterialCommunityIcons name="close" size={24} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
            {!commonOnly && equipment && (
              <View style={styles.field}>
                <AppText variant="labelMd">Название оборудования</AppText>
                <TextInput
                  style={styles.input} value={equipment.name} editable={editable}
                  accessibilityLabel="Название оборудования" placeholder={`Оборудование №${index + 1}`}
                  placeholderTextColor={colors.outline} onChangeText={name => onChange(previous => ({
                    ...previous, equipment: previous.equipment.map(entry => entry.id === equipment.id ? { ...entry, name } : entry),
                  }))}
                />
              </View>
            )}
            <AppText variant="bodySm" color={colors.onSurfaceVariant}>
              {editable ? 'Ввод сохраняется в черновик на устройстве. Отправка на сервер — кнопкой «Сохранить чеклист» на экране выезда.' : 'Чеклист доступен только для просмотра.'}
            </AppText>
            {state.items.map((item, itemIndex) => (
              <View key={item.id} style={styles.card}>
                <AppText variant="bodyMd" weight="semibold">{itemIndex + 1}. {item.name}</AppText>
                {!commonOnly && equipment && (
                  <AnswerField label="Ответ для этого оборудования" valueType={item.valueType}
                    value={item.answers[equipment.id] ?? ''} editable={editable}
                    onChange={value => updateItem(item.id, current => ({
                      ...current, answers: { ...current.answers, [equipment.id]: value },
                    }))} />
                )}
                {commonOnly && <View style={styles.shared}>
                  <AppText variant="labelSm" color={colors.primary}>ОБЩЕЕ ДЛЯ ВСЕГО ОБОРУДОВАНИЯ</AppText>
                  <AnswerField label="Главное значение" valueType={item.valueType} value={item.value}
                    editable={editable} onChange={value => updateItem(item.id, current => ({ ...current, value }))} />
                  <View style={styles.field}>
                    <AppText variant="labelMd">Примечание · необязательно</AppText>
                    <TextInput style={[styles.input, styles.notes]} value={item.notes} editable={editable}
                      multiline accessibilityLabel={`${item.name}: общее примечание`}
                      placeholder="Комментарий ко всему оборудованию" placeholderTextColor={colors.outline}
                      onChangeText={notes => updateItem(item.id, current => ({ ...current, notes }))} />
                  </View>
                </View>}
              </View>
            ))}
          </ScrollView>
          <View style={styles.footer}>
            <TouchableOpacity style={styles.doneButton} onPress={onClose} accessibilityRole="button">
              <AppText variant="labelLg" color={colors.onPrimary}>{editable ? 'Готово' : 'Закрыть'}</AppText>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function AnswerField({ label, valueType, value, editable, onChange }: {
  label: string; valueType: string; value: string; editable: boolean; onChange: (value: string) => void;
}) {
  return (
    <View style={styles.field}>
      <AppText variant="labelMd">{label}</AppText>
      {valueType === 'Bool' ? (
        <View style={styles.boolGroup} accessibilityLabel={label}>
          {[{ value: 'true', label: 'Да' }, { value: 'false', label: 'Нет' }, { value: '', label: 'Не заполнено' }].map(option => (
            <TouchableOpacity key={option.value} disabled={!editable} accessibilityRole="radio"
              accessibilityLabel={`${label}: ${option.label}`} accessibilityState={{ checked: value === option.value, disabled: !editable }}
              style={[styles.boolButton, value === option.value && styles.boolActive]}
              onPress={() => onChange(option.value)}>
              <AppText variant="bodySm" color={value === option.value ? colors.onPrimary : colors.onSurface}>{option.label}</AppText>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <TextInput style={styles.input} value={value} editable={editable} accessibilityLabel={label}
          keyboardType={valueType === 'Float' ? 'decimal-pad' : 'default'}
          placeholder={valueType === 'Float' ? 'Введите число' : 'Введите значение'}
          placeholderTextColor={colors.outline} onChangeText={onChange} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(18,28,40,0.4)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', backgroundColor: colors.surfaceCard, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  header: { flexDirection: 'row', alignItems: 'flex-start', padding: spacing.lg, gap: spacing.sm },
  titleWrap: { flex: 1, gap: spacing.xs },
  scroll: { flexShrink: 1 },
  iconButton: { minWidth: touchTargetMin, minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.lg },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.lg },
  field: { gap: spacing.sm },
  input: { minHeight: touchTargetMin, borderRadius: radius.md, backgroundColor: colors.surfaceContainerLow, padding: spacing.md, fontSize: 16, color: colors.onSurface },
  notes: { minHeight: 80, textAlignVertical: 'top' },
  shared: { gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
  boolGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  boolButton: { minHeight: touchTargetMin, minWidth: 64, paddingHorizontal: spacing.md, justifyContent: 'center', alignItems: 'center', borderRadius: radius.md, backgroundColor: colors.surfaceContainerLow },
  boolActive: { backgroundColor: colors.primary },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  doneButton: { minHeight: touchTargetMin, backgroundColor: colors.primary, borderRadius: radius.md, justifyContent: 'center', alignItems: 'center' },
});
