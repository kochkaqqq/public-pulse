import { useChatWindow } from '../chat/useChatWindow';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReportDTO } from '../api/types';
import type { ReportDraft } from '../store/reportDrafts';
import { AppText } from './AppText';
import { colors, radius, spacing } from '../theme/tokens';
import { formatDateTimeShort } from '../utils/date';
import { useToast } from './ToastProvider';

export interface DraftConflictSheetProps {
  visible: boolean;
  draft: ReportDraft | null;
  serverReport: ReportDTO | null;
  onApplyDraft: () => void;
  onDiscardDraft: () => void;
  onClose: () => void;
}

export function DraftConflictSheet({
  visible,
  draft,
  serverReport,
  onApplyDraft,
  onDiscardDraft,
  onClose,
}: DraftConflictSheetProps) {
  useChatWindow(visible, onClose);
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'draft' | 'server'>('draft');

  if (!draft) return null;

  const isServerNewer =
    serverReport?.Date &&
    new Date(serverReport.Date).getTime() > new Date(draft.updatedAt).getTime();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.titleWrap}>
              <AppText variant="headlineMd">Черновик отчёта</AppText>
              <AppText variant="caption" color={colors.onSurfaceVariant}>
                Сохранён на этом устройстве {formatDateTimeShort(draft.updatedAt)}
              </AppText>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MaterialCommunityIcons name="close" size={24} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          </View>

          {isServerNewer && (
            <View style={styles.warningBanner}>
              <MaterialCommunityIcons name="alert" size={20} color={colors.onErrorContainer} />
              <AppText variant="bodySm" color={colors.onErrorContainer} style={styles.warningText}>
                На сервере отчёт был обновлён другим сотрудником ({formatDateTimeShort(serverReport?.Date ?? '')}).
              </AppText>
            </View>
          )}

          {/* Переключатель версий */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'draft' && styles.tabBtnActive]}
              onPress={() => setActiveTab('draft')}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name="cellphone"
                size={18}
                color={activeTab === 'draft' ? colors.primary : colors.onSurfaceVariant}
              />
              <AppText
                variant="labelMd"
                color={activeTab === 'draft' ? colors.primary : colors.onSurfaceVariant}
                weight={activeTab === 'draft' ? 'semibold' : 'regular'}
              >
                Ваш черновик
              </AppText>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'server' && styles.tabBtnActive]}
              onPress={() => setActiveTab('server')}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name="cloud-outline"
                size={18}
                color={activeTab === 'server' ? colors.primary : colors.onSurfaceVariant}
              />
              <AppText
                variant="labelMd"
                color={activeTab === 'server' ? colors.primary : colors.onSurfaceVariant}
                weight={activeTab === 'server' ? 'semibold' : 'regular'}
              >
                Актуальная версия
              </AppText>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {activeTab === 'draft' ? (
              <View style={styles.fieldList}>
                <FieldBlock label="Выполненные работы" value={draft.doneWork} />
                <FieldBlock label="Использованные материалы" value={draft.usedMaterials} />
                <FieldBlock label="Необходимые средства" value={draft.futureEquipment} />
                <FieldBlock label="Что осталось сделать" value={draft.remainWork} />
                <FieldBlock
                  label="Фото и видео"
                  value={
                    draft.media.length > 0
                      ? `${draft.media.length} новых файлов прикреплено`
                      : 'Нет новых файлов'
                  }
                />
              </View>
            ) : (
              <View style={styles.fieldList}>
                <FieldBlock label="Выполненные работы" value={serverReport?.DoneWork ?? 'Пусто'} />
                <FieldBlock label="Использованные материалы" value={serverReport?.UsedMaterials ?? 'Пусто'} />
                <FieldBlock label="Необходимые средства" value={serverReport?.FutureEquipment ?? 'Пусто'} />
                <FieldBlock label="Что осталось сделать" value={serverReport?.RemainWork ?? 'Пусто'} />
                <FieldBlock
                  label="Фото и видео"
                  value={
                    (serverReport?.MediaFiles?.length ?? 0) > 0
                      ? `${serverReport?.MediaFiles?.length} файлов на сервере`
                      : 'Нет файлов'
                  }
                />
              </View>
            )}
          </ScrollView>

          {/* Кнопки действий */}
          <View style={styles.actions}>
            <TouchableOpacity style={styles.applyBtn} activeOpacity={0.85} onPress={onApplyDraft}>
              <MaterialCommunityIcons name="check" size={20} color={colors.onPrimary} />
              <AppText variant="labelLg" color={colors.onPrimary}>
                Восстановить черновик
              </AppText>
            </TouchableOpacity>

            <TouchableOpacity style={styles.discardBtn} activeOpacity={0.85} onPress={onDiscardDraft}>
              <MaterialCommunityIcons name="delete-outline" size={18} color={colors.error} />
              <AppText variant="labelMd" color={colors.error}>
                Удалить черновик (оставить актуальный)
              </AppText>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function FieldBlock({ label, value }: { label: string; value: string }) {
  const displayVal = value.trim() || '—';
  return (
    <View style={styles.fieldBlock}>
      <AppText variant="caption" color={colors.onSurfaceVariant}>
        {label}
      </AppText>
      <AppText variant="bodyMd" color={colors.onSurface} style={styles.fieldVal}>
        {displayVal}
      </AppText>
    </View>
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
    maxHeight: '90%',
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
  titleWrap: { flex: 1 },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  warningText: { flex: 1 },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
    marginBottom: spacing.md,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.sm,
  },
  tabBtnActive: {
    backgroundColor: colors.surfaceCard,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 1 },
  },
  scroll: {
    flexShrink: 1,
  },
  content: {
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  fieldList: {
    gap: spacing.sm,
  },
  fieldBlock: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fieldVal: {
    marginTop: 2,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    minHeight: 48,
    borderRadius: radius.md,
  },
  discardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radius.md,
  },
});
