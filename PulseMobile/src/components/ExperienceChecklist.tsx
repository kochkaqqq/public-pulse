import React, { useState } from 'react';
import { useChatWindow } from '../chat/useChatWindow';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ExperienceCheckListDTO } from '../api/types';
import { useChecklistEditor } from '../hooks/useChecklistEditor';
import { addEquipment, equipmentHasData, isChecklistAnswerFilled, newEquipmentId, removeEquipment } from '../utils/checklistState';
import { AppText } from './AppText';
import { EquipmentChecklistSheet } from './EquipmentChecklistSheet';
import { colors, radius, spacing, touchTargetMin } from '../theme/tokens';
import { useToast } from './ToastProvider';

export function ExperienceChecklist({ experienceId, workerId, checklist, editable, locked, onSaved }: {
  experienceId: number; workerId: number; checklist: ExperienceCheckListDTO;
  editable: boolean; locked: boolean; onSaved: (checklist: ExperienceCheckListDTO) => void;
}) {
  const editor = useChecklistEditor(experienceId, workerId, checklist, editable, onSaved);
  const [selection, setSelection] = useState<string | null>(null);
  useChatWindow(selection !== null, () => setSelection(null), editor.flushDraft);
  const toast = useToast();
  const { state } = editor;
  const commonFilled = state.items.filter(item => isChecklistAnswerFilled(item.valueType, item.value)).length;

  const deleteEquipment = (id: string, label: string) => {
    const remove = () => editor.change(previous => removeEquipment(previous, id));
    if (!equipmentHasData(state, id)) { remove(); return; }
    Alert.alert('Удалить оборудование?', `«${label}» и его ответы будут удалены из чеклиста. Общие значения и примечания сохранятся.`, [
      { text: 'Отмена', style: 'cancel' }, { text: 'Удалить', style: 'destructive', onPress: remove },
    ]);
  };

  const submit = async () => {
    if (await editor.save()) {
      setSelection(null);
      toast.success('Чеклист сохранён на сервере');
    }
  };
  const save = () => {
    if (editor.serverChanged) {
      Alert.alert('На сервере есть изменения', 'Открыт локальный черновик. Его сохранение заменит серверные данные чеклиста, включая изменения других сотрудников.', [
        { text: 'Отмена', style: 'cancel' }, { text: 'Заменить на сервере', style: 'destructive', onPress: () => void submit() },
      ]);
    } else void submit();
  };

  return (
    <View style={styles.card}>
      <AppText variant="labelSm" color={colors.onSurfaceVariant}>ЧЕКЛИСТ · ОБОРУДОВАНИЕ: {state.equipment.length}</AppText>
      {!editor.ready ? (
        <View style={styles.stack}>
          <AppText variant="bodySm" color={editor.loadError ? colors.error : colors.onSurfaceVariant}>
            {editor.loadError ?? 'Загрузка локального черновика…'}
          </AppText>
          {editor.loadError && <TouchableOpacity style={styles.button} onPress={editor.retryLoad} accessibilityRole="button"><AppText color={colors.primary}>Повторить загрузку черновика</AppText></TouchableOpacity>}
        </View>
      ) : (
        <>
          <AppText variant="bodySm" color={editor.storageStatus === 'error' ? colors.error : colors.onSurfaceVariant} accessibilityLiveRegion="polite">
            {editor.saving ? 'Сохранение на сервере…' : {
              server: 'Сохранено на сервере', writing: 'Сохранение на устройстве…',
              local: 'Черновик на устройстве · не отправлен',
              error: 'Ошибка локального хранилища. Данные могут потеряться при выходе.',
            }[editor.storageStatus]}
          </AppText>
          {editor.storageStatus === 'error' && editable && <TouchableOpacity style={styles.button} disabled={editor.saving} onPress={editor.retryStorage} accessibilityRole="button"><AppText color={colors.primary}>Повторить запись черновика</AppText></TouchableOpacity>}
          {editor.serverChanged && <AppText variant="bodySm" style={styles.warning}>Открыт ваш черновик. Серверный чеклист изменился; при сохранении он будет заменён.</AppText>}
          <TouchableOpacity style={styles.row} onPress={() => setSelection('common')} accessibilityRole="button" accessibilityLabel={`Общие данные чеклиста, заполнено ${commonFilled} из ${state.items.length}`}>
            <MaterialCommunityIcons name="clipboard-text-outline" size={24} color={colors.primary} />
            <View style={styles.rowText}>
              <AppText weight="semibold">Общие данные чеклиста</AppText>
              <AppText variant="bodySm" color={colors.onSurfaceVariant}>Значения: {commonFilled}/{state.items.length} · примечания</AppText>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={24} color={colors.outline} />
          </TouchableOpacity>
          {state.equipment.length === 0 && <AppText variant="bodySm" color={colors.onSurfaceVariant}>Добавьте оборудование, чтобы заполнить ответы по каждой единице.</AppText>}
          {state.equipment.map((entry, index) => {
            const label = entry.name.trim() || `Оборудование №${index + 1}`;
            const filled = state.items.filter(item => isChecklistAnswerFilled(item.valueType, item.answers[entry.id] ?? '')).length;
            return (
              <View key={entry.id} style={styles.equipmentRow}>
                <TouchableOpacity style={styles.equipmentOpen} onPress={() => setSelection(entry.id)} accessibilityRole="button" accessibilityLabel={`${label}, заполнено ${filled} из ${state.items.length}`}>
                  <View style={styles.rowText}>
                    <AppText weight="medium">{label}</AppText>
                    <AppText variant="bodySm" color={filled === state.items.length ? colors.success : colors.onSurfaceVariant}>Заполнено {filled}/{state.items.length}</AppText>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={24} color={colors.outline} />
                </TouchableOpacity>
                {editable && <TouchableOpacity style={styles.iconButton} disabled={!editor.canEdit} onPress={() => deleteEquipment(entry.id, label)} accessibilityRole="button" accessibilityLabel={`Удалить ${label}`}>
                  <MaterialCommunityIcons name="trash-can-outline" size={22} color={editor.canEdit ? colors.error : colors.outline} />
                </TouchableOpacity>}
              </View>
            );
          })}
          {editable && <>
            <TouchableOpacity style={[styles.button, !editor.canEdit && styles.disabled]} disabled={!editor.canEdit} accessibilityRole="button" onPress={() => {
              const id = newEquipmentId();
              editor.change(previous => addEquipment(previous, id));
              setSelection(id);
            }}><AppText variant="labelLg" color={colors.primary}>Добавить оборудование</AppText></TouchableOpacity>
            <TouchableOpacity style={[styles.saveButton, !editor.canEdit && styles.disabled]} disabled={!editor.canEdit} onPress={save} accessibilityRole="button">
              <AppText variant="labelLg" color={colors.onPrimary}>{editor.saving ? 'Сохранение…' : 'Сохранить чеклист'}</AppText>
            </TouchableOpacity>
          </>}
          {editor.error && <AppText variant="bodySm" color={colors.error} accessibilityLiveRegion="polite">{editor.error}</AppText>}
          {locked && <AppText variant="bodySm" color={colors.onSurfaceVariant}>Чеклист заблокирован: отчёт уже принят. Локальный черновик, если он есть, сохранён.</AppText>}
        </>
      )}
      <EquipmentChecklistSheet selection={selection} state={state} editable={editor.canEdit} onChange={editor.change} onClose={() => setSelection(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surfaceCard, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md },
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTargetMin, paddingVertical: spacing.sm },
  rowText: { flex: 1, gap: spacing.xs },
  equipmentRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border },
  equipmentOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, minHeight: touchTargetMin },
  iconButton: { width: touchTargetMin, minHeight: touchTargetMin, justifyContent: 'center', alignItems: 'center' },
  button: { minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, padding: spacing.sm },
  saveButton: { minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.sm },
  warning: { backgroundColor: colors.errorContainer, color: colors.onErrorContainer, padding: spacing.md, borderRadius: radius.md },
  disabled: { opacity: 0.5 },
});
