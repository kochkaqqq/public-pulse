import * as ImagePicker from 'expo-image-picker';
import { useChatWindow } from '../chat/useChatWindow';
import { beginNativeOperation } from '../chat/navigation';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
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
import { FormInput } from './FormInput';
import { MediaThumb } from './MediaThumb';
import { useToast } from './ToastProvider';
import { useReportQueue } from '../contexts/ReportQueueContext';
import {
  clearReportDraft,
  getReportDraft,
  hasDraftMeaningfulChanges,
  saveReportDraft,
  type DraftMediaItem,
  type ReportDraft,
} from '../store/reportDrafts';
import { DraftConflictSheet } from './DraftConflictSheet';
import type { MediaFileDTO, ReportDTO } from '../api/types';
import { colors, radius, spacing, touchTargetMin } from '../theme/tokens';
import { formatTimeHM } from '../utils/date';

export interface ReportFormSheetProps {
  visible: boolean;
  experienceId: number;
  workerId: number | null;
  /** Existing report, or null when a new one must be created. */
  report: ReportDTO | null;
  onClose: () => void;
  onSaved: (report?: ReportDTO) => void;
}

interface FormMediaItem {
  id: string;
  uri: string;
  mimeType: string;
  fileName: string;
  description: string;
  isUploadedToS3?: boolean;
  s3Key?: string;
  s3Name?: string;
  size?: number;
}

function CheckRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <TouchableOpacity style={styles.checkRow} activeOpacity={0.7} onPress={() => onChange(!value)}>
      <MaterialCommunityIcons
        name={value ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={24}
        color={value ? colors.primary : colors.onSurfaceVariant}
      />
      <AppText variant="bodyMd" style={styles.checkLabel} weight={value ? 'semibold' : 'regular'}>
        {label}
      </AppText>
    </TouchableOpacity>
  );
}

export function ReportFormSheet({
  visible,
  experienceId,
  workerId,
  report,
  onClose,
  onSaved,
}: ReportFormSheetProps) {
  const toast = useToast();
  const { enqueueReport } = useReportQueue();

  const [doneWork, setDoneWork] = useState('');
  const [usedMaterials, setUsedMaterials] = useState('');
  const [futureEquipment, setFutureEquipment] = useState('');
  const [remainWork, setRemainWork] = useState('');
  const [isWorkDone, setIsWorkDone] = useState(false);
  const [isWorkplaceClean, setIsWorkplaceClean] = useState(false);
  const [isWorkAccept, setIsWorkAccept] = useState(false);

  const [existing, setExisting] = useState<MediaFileDTO[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [pending, setPending] = useState<FormMediaItem[]>([]);

  const [confirmTarget, setConfirmTarget] = useState<
    { kind: 'pending'; id: string } | { kind: 'existing'; file: MediaFileDTO } | null
  >(null);

  // Drafts & Conflict State
  const [conflictDraft, setConflictDraft] = useState<ReportDraft | null>(null);
  const [hasAvailableDraft, setHasAvailableDraft] = useState(false);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [lastDraftSavedTime, setLastDraftSavedTime] = useState<string | null>(null);

  const isFormLoadedRef = useRef(false);
  const [draftReady, setDraftReady] = useState(false);
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const baselineRef = useRef('');
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const signature = (values: { doneWork: string; usedMaterials: string; futureEquipment: string; remainWork: string;
    isWorkDone: boolean; isWorkplaceClean: boolean; isWorkAccept: boolean; existing: MediaFileDTO[]; removed: string[]; pending: FormMediaItem[] }) => JSON.stringify(values);
  const formSignature = signature({ doneWork, usedMaterials, futureEquipment, remainWork,
    isWorkDone, isWorkplaceClean, isWorkAccept, existing, removed, pending });
  const hydrateReport = (source: ReportDTO | null) => {
    const next = {
      doneWork: source?.DoneWork ?? '', usedMaterials: source?.UsedMaterials ?? '',
      futureEquipment: source?.FutureEquipment ?? '', remainWork: source?.RemainWork ?? '',
      isWorkDone: source?.IsWorkDone ?? false, isWorkplaceClean: source?.IsWorkplaceClean ?? false,
      isWorkAccept: source?.IsWorkAccept ?? false, existing: source?.MediaFiles ?? [],
      removed: [] as string[], pending: [] as FormMediaItem[],
    };
    baselineRef.current = signature(next);
    setDoneWork(next.doneWork); setUsedMaterials(next.usedMaterials);
    setFutureEquipment(next.futureEquipment); setRemainWork(next.remainWork);
    setIsWorkDone(next.isWorkDone); setIsWorkplaceClean(next.isWorkplaceClean); setIsWorkAccept(next.isWorkAccept);
    setExisting(next.existing); setRemoved([]); setPending([]);
  };

  // Restore finishes before autosave is allowed. Refetching cannot reinitialize an edited form.
  useEffect(() => {
    let cancelled = false;
    isFormLoadedRef.current = false;
    setDraftReady(false);
    if (!visible) return;
    hydrateReport(report);
    setConfirmTarget(null); setLastDraftSavedTime(null); setHasAvailableDraft(false);
    void (async () => {
      try {
        const draft = workerId ? await getReportDraft(experienceId, workerId) : null;
        if (cancelled) return;
        setConflictDraft(draft && hasDraftMeaningfulChanges(draft, report) ? draft : null);
        setHasAvailableDraft(Boolean(draft && hasDraftMeaningfulChanges(draft, report)));
      } catch (error) {
        if (!cancelled) toast.error('Не удалось прочитать черновик');
      } finally {
        if (!cancelled) { isFormLoadedRef.current = true; setDraftReady(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [visible, experienceId, workerId]);

  useEffect(() => {
    if (visible && draftReady && !hasAvailableDraft && formSignature === baselineRef.current) hydrateReport(report);
  }, [report, visible, draftReady, hasAvailableDraft]);

  // Apply draft data into form
  const applyDraft = (draftToApply: ReportDraft) => {
    setDoneWork(draftToApply.doneWork);
    setUsedMaterials(draftToApply.usedMaterials);
    setFutureEquipment(draftToApply.futureEquipment);
    setRemainWork(draftToApply.remainWork);
    setIsWorkDone(draftToApply.isWorkDone);
    setIsWorkplaceClean(draftToApply.isWorkplaceClean);
    setIsWorkAccept(draftToApply.isWorkAccept);
    setRemoved(draftToApply.removedMedia ?? []);
    setExisting(draftToApply.existingMedia ?? []);
    setPending(
      draftToApply.media.map((m) => ({
        id: m.id,
        uri: m.localUri,
        mimeType: m.mimeType,
        fileName: m.fileName,
        description: m.description,
        isUploadedToS3: m.isUploadedToS3,
        s3Key: m.s3Key,
        s3Name: m.s3Name,
        size: m.size,
      }))
    );
    setLastDraftSavedTime(formatTimeHM(draftToApply.updatedAt));
    setHasAvailableDraft(false);
    setConflictModalOpen(false);
    isFormLoadedRef.current = true;
    toast.info('Черновик восстановлен');
  };

  const discardDraft = () => {
    if (workerId) {
      void clearReportDraft(experienceId, workerId).catch(() => toast.error('Не удалось удалить черновик'));
    }
    setHasAvailableDraft(false);
    setConflictDraft(null);
    setConflictModalOpen(false);
    isFormLoadedRef.current = true;
    toast.info('Черновик сброшен');
  };

  // 2. Autosave to draft on any changes (debounced 500ms)
  const flushDraft = async () => {
    if (!draftReady || !isFormLoadedRef.current || !workerId) throw new Error('Дождитесь загрузки черновика отчёта');
    if (submittingRef.current) throw new Error('Дождитесь завершения сохранения отчёта');
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    if (formSignature === baselineRef.current) return;
    const now = new Date().toISOString();
    await saveReportDraft({
      experienceId, workerId, reportId: report?.ReportId ?? 0, updatedAt: now,
      revision: `${now}-${Math.random().toString(36).slice(2)}`,
      doneWork, usedMaterials, futureEquipment, remainWork, isWorkDone, isWorkplaceClean, isWorkAccept,
      media: pending.map(p => ({ id:p.id,localUri:p.uri,mimeType:p.mimeType,fileName:p.fileName,description:p.description,
        isUploadedToS3:p.isUploadedToS3 ?? false,s3Key:p.s3Key,s3Name:p.s3Name,size:p.size })),
      existingMedia:existing, removedMedia:removed,
    });
    setLastDraftSavedTime(formatTimeHM(now));
  };
  useChatWindow(visible, () => { setConfirmTarget(null); setConflictModalOpen(false); onClose(); }, flushDraft);
  useEffect(() => {
    if (!visible || !draftReady || !isFormLoadedRef.current || !workerId || formSignature === baselineRef.current) return;

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);

    autosaveTimerRef.current = setTimeout(() => {
      const nowIso = new Date().toISOString();
      const draftMedia: DraftMediaItem[] = pending.map((p) => ({
        id: p.id,
        localUri: p.uri,
        mimeType: p.mimeType,
        fileName: p.fileName,
        description: p.description,
        isUploadedToS3: p.isUploadedToS3 ?? false,
        s3Key: p.s3Key,
        s3Name: p.s3Name,
        size: p.size,
      }));

      const draft: ReportDraft = {
        experienceId,
        workerId,
        reportId: report?.ReportId ?? 0,
        updatedAt: nowIso,
        revision: `${nowIso}-${Math.random().toString(36).slice(2)}`,
        doneWork,
        usedMaterials,
        futureEquipment,
        remainWork,
        isWorkDone,
        isWorkplaceClean,
        isWorkAccept,
        media: draftMedia,
        existingMedia: existing,
        removedMedia: removed,
      };

      void saveReportDraft(draft).catch(() => toast.error('Не удалось сохранить черновик'));
      setLastDraftSavedTime(formatTimeHM(nowIso));
    }, 500);

    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [
    draftReady,
    visible,
    experienceId,
    workerId,
    report?.ReportId,
    doneWork,
    usedMaterials,
    futureEquipment,
    remainWork,
    isWorkDone,
    isWorkplaceClean,
    isWorkAccept,
    pending,
    existing,
    removed,
  ]);

  const pickMedia = async () => {
    Alert.alert('Добавить файлы в отчёт', 'Выберите способ добавления (фото и видео до 3 мин):', [
      {
        text: 'Сделать фото',
        onPress: () => void captureMedia('photo'),
      },
      {
        text: 'Записать видео (до 3 мин)',
        onPress: () => void captureMedia('video'),
      },
      {
        text: 'Галерея (фото и видео)',
        onPress: () => void pickFromLibrary(),
      },
      { text: 'Отмена', style: 'cancel' },
    ]);
  };

  const captureMedia = async (type: 'photo' | 'video') => {
    const endNative = beginNativeOperation();
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        toast.error('Нет доступа', 'Разрешите доступ к камере в настройках');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: type === 'video' ? ['videos'] : ['images'],
        quality: 0.8,
        videoMaxDuration: 180,
      });
      if (result.canceled || !result.assets.length) return;
      const newPending: FormMediaItem[] = result.assets.map((asset, idx) => ({
        id: `${Date.now()}-${idx}`,
        uri: asset.uri,
        mimeType: asset.mimeType ?? (type === 'video' ? 'video/mp4' : 'image/jpeg'),
        fileName: asset.fileName ?? (type === 'video' ? `video_${Date.now()}.mp4` : `photo_${Date.now()}.jpg`),
        description: '',
        isUploadedToS3: false,
      }));
      setPending((p) => [...p, ...newPending]);
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось сделать фото/видео');
    } finally { setTimeout(endNative,0); }
  };

  const pickFromLibrary = async () => {
    const endNative = beginNativeOperation();
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        toast.error('Нет доступа', 'Разрешите доступ к галерее в настройках');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        quality: 0.8,
        videoMaxDuration: 180,
      });
      if (result.canceled || !result.assets.length) return;
      const newPending: FormMediaItem[] = result.assets.map((asset, idx) => {
        const isVideo = asset.type === 'video' || (asset.mimeType && asset.mimeType.startsWith('video/'));
        return {
          id: `${Date.now()}-${idx}`,
          uri: asset.uri,
          mimeType: asset.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
          fileName: asset.fileName ?? (isVideo ? `video_${Date.now()}_${idx}.mp4` : `photo_${Date.now()}_${idx}.jpg`),
          description: '',
          isUploadedToS3: false,
        };
      });
      setPending((p) => [...p, ...newPending]);
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось выбрать файлы');
    } finally { setTimeout(endNative,0); }
  };

  const confirmRemove = () => {
    if (!confirmTarget) return;
    if (confirmTarget.kind === 'pending') {
      setPending((list) => list.filter((x) => x.id !== confirmTarget.id));
    } else {
      const file = confirmTarget.file;
      setExisting((list) => list.filter((f) => f !== file));
      setRemoved((r) => [...r, file.FileLink]);
    }
    setConfirmTarget(null);
  };

  // 3. Submit through Persistent Queue
  const submit = async () => {
    if (!draftReady || submittingRef.current) return;
    if (!workerId) {
      toast.error('Ошибка', 'Не удалось определить сотрудника');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const queueMedia = pending.map((p) => ({
        id: p.id,
        localUri: p.uri,
        mimeType: p.mimeType,
        fileName: p.fileName,
        description: p.description,
        isUploadedToS3: p.isUploadedToS3 ?? false,
        s3Key: p.s3Key,
        s3Name: p.s3Name,
        size: p.size,
      }));

      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      const revision = `${new Date().toISOString()}-${Math.random().toString(36).slice(2)}`;
      await saveReportDraft({
        experienceId, workerId, reportId: report?.ReportId ?? 0,
        updatedAt: new Date().toISOString(), revision,
        doneWork, usedMaterials, futureEquipment, remainWork,
        isWorkDone, isWorkplaceClean, isWorkAccept,
        media: queueMedia, existingMedia: existing, removedMedia: removed,
      });
      await enqueueReport({
        draftRevision: revision,
        experienceId,
        workerId,
        reportId: report?.ReportId ?? 0,
        payload: {
          doneWork,
          usedMaterials,
          futureEquipment,
          remainWork,
          isWorkDone,
          isWorkplaceClean,
          isWorkAccept,
          media: queueMedia,
          existingMedia: existing,
          removedMedia: removed,
          startTime: report?.StartTime ?? undefined,
          endTime: report?.EndTime ?? undefined,
        },
      });

      toast.info('Отчёт добавлен в очередь', 'Отправка выполняется в фоновом режиме');
      onSaved();
      onClose();
    } catch (e) {
      toast.error('Ошибка сохранения', e instanceof Error ? e.message : 'Не удалось добавить отчёт в очередь');
    } finally {
      submittingRef.current = false; setSubmitting(false);
    }
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.backdrop}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <SafeAreaView style={styles.sheet} edges={['bottom']}>
            <View style={styles.handle} />
              <View style={styles.header}>
                <View style={styles.titleWrap}>
                  <AppText variant="headlineMd">Отчёт о выезде</AppText>
                  <View style={styles.subHeader}>
                    <AppText variant="caption" color={colors.onSurfaceVariant}>
                      {report ? `Отчёт №${report.ReportId}` : 'Новый отчёт'}
                    </AppText>
                    {!!lastDraftSavedTime && (
                      <View style={styles.draftBadge}>
                        <MaterialCommunityIcons name="check" size={12} color={colors.primary} />
                        <AppText variant="caption" color={colors.primary}>
                          Черновик {lastDraftSavedTime}
                        </AppText>
                      </View>
                    )}
                  </View>
                </View>
                <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <MaterialCommunityIcons name="close" size={24} color={colors.onSurfaceVariant} />
                </TouchableOpacity>
              </View>

              {/* Баннер обнаруженного черновика */}
              {hasAvailableDraft && (
                <TouchableOpacity
                  style={styles.draftNoticeBanner}
                  onPress={() => setConflictModalOpen(true)}
                  activeOpacity={0.85}
                >
                  <MaterialCommunityIcons name="file-document-edit-outline" size={18} color={colors.primary} />
                  <AppText variant="labelSm" color={colors.primary} weight="semibold" style={styles.draftNoticeText}>
                    Есть сохранённый черновик (показать)
                  </AppText>
                  <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primary} />
                </TouchableOpacity>
              )}

              {!!report?.ReportReview?.Comment && (
                <View style={styles.reworkBanner}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={20} color={colors.onErrorContainer} />
                  <AppText variant="bodySm" color={colors.onErrorContainer} style={styles.bannerText}>
                    {report.ReportReview.Comment}
                  </AppText>
                </View>
              )}

              <ScrollView
                style={styles.formScroll}
                contentContainerStyle={styles.form}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
              >
                <FormInput label="Выполненные работы" value={doneWork} onChangeText={setDoneWork} multiline />
                <FormInput label="Использованные материалы" value={usedMaterials} onChangeText={setUsedMaterials} multiline />
                <FormInput label="Необходимые средства" value={futureEquipment} onChangeText={setFutureEquipment} multiline />
                <FormInput label="Что осталось сделать" value={remainWork} onChangeText={setRemainWork} multiline />

                <View style={styles.checkGroup}>
                  <CheckRow label="Работа выполнена полностью" value={isWorkDone} onChange={setIsWorkDone} />
                  <CheckRow label="Рабочее место убрано" value={isWorkplaceClean} onChange={setIsWorkplaceClean} />
                  <CheckRow label="Работа принята" value={isWorkAccept} onChange={setIsWorkAccept} />
                </View>

                <View style={styles.mediaHeader}>
                  <AppText variant="labelSm" color={colors.onSurfaceVariant}>
                    Фото и видео отчёта ({existing.length + pending.length})
                  </AppText>
                  <TouchableOpacity style={styles.addPhotoBtn} onPress={() => void pickMedia()} activeOpacity={0.8}>
                    <MaterialCommunityIcons name="camera-plus-outline" size={18} color={colors.primary} />
                    <AppText variant="labelMd" color={colors.primary}>
                      Добавить
                    </AppText>
                  </TouchableOpacity>
                </View>

                {(pending.length > 0 || existing.length > 0) && (
                  <View style={styles.mediaList}>
                    {existing.map((f) => (
                      <View key={f.FileLink} style={styles.mediaCard}>
                        <View style={styles.mediaThumbWrap}>
                          <MediaThumb fileName={f.FileLink} mimeType={f.MimeType} />
                          {f.MimeType?.startsWith('video/') && (
                            <View style={styles.videoBadge}>
                              <MaterialCommunityIcons name="video" size={14} color="#ffffff" />
                            </View>
                          )}
                        </View>
                        <View style={styles.mediaInfoWrap}>
                          <TextInput
                            style={styles.mediaCaptionInput}
                            placeholder="Подпись к файлу..."
                            placeholderTextColor={colors.onSurfaceVariant}
                            value={f.Description ?? ''}
                            onChangeText={(text) =>
                              setExisting((list) =>
                                list.map((x) => (x.FileLink === f.FileLink ? { ...x, Description: text } : x))
                              )
                            }
                          />
                        </View>
                        <TouchableOpacity
                          style={styles.mediaCardRemove}
                          onPress={() => setConfirmTarget({ kind: 'existing', file: f })}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <MaterialCommunityIcons name="close-circle" size={22} color={colors.error} />
                        </TouchableOpacity>
                      </View>
                    ))}

                    {pending.map((p) => (
                      <View key={p.id} style={styles.mediaCard}>
                        <View style={styles.mediaThumbWrap}>
                          <Image source={{ uri: p.uri }} style={styles.mediaThumb} resizeMode="cover" />
                          {p.mimeType.startsWith('video/') && (
                            <View style={styles.videoBadge}>
                              <MaterialCommunityIcons name="video" size={14} color="#ffffff" />
                            </View>
                          )}
                          {p.isUploadedToS3 && (
                            <View style={styles.s3UploadedBadge}>
                              <MaterialCommunityIcons name="check" size={10} color="#ffffff" />
                            </View>
                          )}
                        </View>
                        <View style={styles.mediaInfoWrap}>
                          <TextInput
                            style={styles.mediaCaptionInput}
                            placeholder="Подпись к новому файлу..."
                            placeholderTextColor={colors.onSurfaceVariant}
                            value={p.description}
                            onChangeText={(text) =>
                              setPending((list) => list.map((x) => (x.id === p.id ? { ...x, description: text } : x)))
                            }
                          />
                        </View>
                        <TouchableOpacity
                          style={styles.mediaCardRemove}
                          onPress={() => setConfirmTarget({ kind: 'pending', id: p.id })}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <MaterialCommunityIcons name="close-circle" size={22} color={colors.error} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

                <Pressable
                  style={({ pressed }) => [styles.submitBtn, pressed && styles.submitPressed]}
                  disabled={!draftReady || submitting}
                  onPress={() => void submit()}
                >
                  <MaterialCommunityIcons name="cloud-upload-outline" size={20} color={colors.onPrimary} />
                  <AppText variant="labelLg" color={colors.onPrimary}>
                    Сохранить отчёт
                  </AppText>
                </Pressable>
              </ScrollView>

              {confirmTarget && (
                <Modal visible transparent animationType="fade" onRequestClose={() => setConfirmTarget(null)}>
                  <View style={styles.confirmBackdrop}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirmTarget(null)} />
                    <SafeAreaView style={styles.confirmSheet} edges={['bottom']}>
                      <View style={styles.confirmIcon}>
                        <MaterialCommunityIcons name="image-off-outline" size={24} color={colors.error} />
                      </View>
                      <AppText variant="headlineMd" center>
                        Удалить файл?
                      </AppText>
                      <AppText variant="bodySm" color={colors.onSurfaceVariant} center style={styles.confirmText}>
                        Это действие отменит прикрепление файла к отчёту.
                      </AppText>
                      <TouchableOpacity style={styles.confirmDelete} onPress={confirmRemove} activeOpacity={0.85}>
                        <AppText variant="labelLg" color={colors.onError}>
                          Удалить
                        </AppText>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.confirmCancel} onPress={() => setConfirmTarget(null)} activeOpacity={0.85}>
                        <AppText variant="labelLg" color={colors.onSurface}>
                          Отмена
                        </AppText>
                      </TouchableOpacity>
                    </SafeAreaView>
                  </View>
                </Modal>
              )}
            </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Модальное окно разрешения конфликта черновика */}
      <DraftConflictSheet
        visible={conflictModalOpen}
        draft={conflictDraft}
        serverReport={report}
        onApplyDraft={() => {
          if (conflictDraft) applyDraft(conflictDraft);
        }}
        onDiscardDraft={discardDraft}
        onClose={() => {
          setConflictModalOpen(false);
          isFormLoadedRef.current = true;
        }}
      />
    </>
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
    maxHeight: '92%',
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
    marginBottom: 8,
  },
  titleWrap: { flex: 1 },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 2,
  },
  draftBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  draftNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  draftNoticeText: {
    flex: 1,
  },
  reworkBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  bannerText: { flex: 1 },
  form: { gap: spacing.md },
  formScroll: { flexShrink: 1 },
  checkGroup: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTargetMin,
    gap: spacing.sm,
  },
  checkLabel: { flex: 1 },
  mediaHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  addPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mediaList: {
    gap: spacing.sm,
  },
  mediaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  mediaThumbWrap: {
    position: 'relative',
    width: 64,
    height: 64,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  mediaThumb: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceContainerHigh,
  },
  videoBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  s3UploadedBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: colors.success,
    borderRadius: 8,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaInfoWrap: {
    flex: 1,
  },
  mediaCaptionInput: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    fontSize: 14,
    color: colors.onSurface,
  },
  mediaCardRemove: {
    padding: 4,
  },
  submitBtn: {
    flexDirection: 'row',
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  submitPressed: { opacity: 0.9 },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,28,40,0.4)',
    justifyContent: 'flex-end',
  },
  confirmSheet: {
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 16,
    alignItems: 'center',
  },
  confirmIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.errorContainer,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  confirmText: { marginTop: 4, marginBottom: 16 },
  confirmDelete: {
    width: '100%',
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancel: {
    width: '100%',
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
});
