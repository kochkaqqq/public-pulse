import { useLocalSearchParams, useRouter } from 'expo-router';
import { ExperienceChatButton } from '../../src/chat/ExperienceChatButton';
import { getWorkerLocationWithAddress } from '../../src/utils/location';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../src/store/auth';
import { ScreenLoader } from '../../src/components/Loading';
import { AppText } from '../../src/components/AppText';
import { Monogram } from '../../src/components/Monogram';
import { MediaThumb } from '../../src/components/MediaThumb';
import { MediaViewer } from '../../src/components/MediaViewer';
import { ReportFormSheet } from '../../src/components/ReportFormSheet';
import { ExperienceChecklist } from '../../src/components/ExperienceChecklist';
import { DowntimeModal } from '../../src/components/DowntimeModal';
import { useToast } from '../../src/components/ToastProvider';
import { useReportQueue } from '../../src/contexts/ReportQueueContext';
import { useFetch } from '../../src/hooks/useFetch';
import { experiencesApi } from '../../src/api/experiences';
import { reportsApi } from '../../src/api/reports';
import { downtimesApi } from '../../src/api/downtimes';
import { formatDurationMinutes, formatElapsedSeconds, formatTimeHM, toLocalIso } from '../../src/utils/date';
import { mediaKind, mimeFromExtension, type MediaEntry } from '../../src/utils/media';
import { openExternalFile } from '../../src/utils/openExternal';
import { reportState } from '../../src/utils/reportState';
import { colors, radius, spacing, touchTargetMin } from '../../src/theme/tokens';
import { ExperienceDifficultyType, type DocumentDTO, type ExperienceDTO, type ReportDTO } from '../../src/api/types';

type BusyAction = 'start' | 'finish' | 'downtime' | null;

const difficultyLabels: Record<ExperienceDifficultyType, string> = {
  [ExperienceDifficultyType.Simple]: 'Простая',
  [ExperienceDifficultyType.Medium]: 'Средняя',
  [ExperienceDifficultyType.Complex]: 'Сложная',
  [ExperienceDifficultyType.Commissioning]: 'ПНР',
};

export default function ExperienceDetailScreen() {
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const experienceId = Number(id);
  const { worker } = useAuth();
  const { getItemByExperienceId, openSheet: openQueueSheet } = useReportQueue();
  const queuedItem = getItemByExperienceId(experienceId);

  const experienceFetch = useFetch<ExperienceDTO>(
    (signal) => experiencesApi.getExperience(experienceId, signal),
    ['experiences', 'detail', experienceId],
  );
  const reportFetch = useFetch<ReportDTO | null>(
    (signal) => reportsApi.getByExperience(experienceId, signal),
    ['reports', 'byExperience', experienceId],
  );
  const filesFetch = useFetch<DocumentDTO[]>(
    (signal) => experiencesApi.getFiles(experienceId, signal),
    ['experiences', 'files', experienceId],
  );

  const experience = experienceFetch.data;
  const difficultyLabel = experience?.DifficultyType == null ? undefined : difficultyLabels[experience.DifficultyType];
  const report = reportFetch.data;
  const referenceFiles = filesFetch.data ?? [];

  const [busy, setBusy] = useState<BusyAction>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [downtimeModalOpen, setDowntimeModalOpen] = useState(false);
  const [showDowntimesList, setShowDowntimesList] = useState(false);
  const [now, setNow] = useState<number>(Date.now());
  const [viewer, setViewer] = useState<{ items: MediaEntry[]; index: number } | null>(null);

  const openMediaGroup = (items: MediaEntry[], index: number) => setViewer({ items, index });

  const handleMediaTap = (entry: MediaEntry, group: MediaEntry[], index: number) => {
    if (mediaKind(entry.mimeType, entry.name) === 'other') {
      openExternalFile({ fileName: entry.key, name: entry.name, mimeType: entry.mimeType }).catch((e) =>
        toast.error('Не удалось открыть файл', e instanceof Error ? e.message : undefined),
      );
      return;
    }
    openMediaGroup(group, index);
  };

  const myWorkerId = worker?.Id ?? 0;

  const refreshAll = () => {
    void experienceFetch.refetch();
    void reportFetch.refetch();
    void filesFetch.refetch();
  };

  const isOwn = (experience?.Workers ?? []).some((w) => w.WorkerId === myWorkerId);
  const isApproved = experience?.ReportState === 2;
  const canEdit = isOwn && !isApproved;
  const myInfo =
    experience?.WorkerReportInfos?.find((wri) => wri.WorkerId === myWorkerId) ??
    report?.WorkerReportInfos?.find((wri) => wri.WorkerId === myWorkerId);
  const hasStarted = !!myInfo?.TimeStart;
  const hasFinished = !!myInfo?.TimeEnd;

  const myDowntimes = useMemo(() => myInfo?.Downtimes ?? [], [myInfo?.Downtimes]);
  const activeDowntime = useMemo(
    () => myDowntimes.find((d) => !d.TimeEnd),
    [myDowntimes]
  );
  const completedDowntimes = useMemo(
    () => myDowntimes.filter((d) => !!d.TimeEnd),
    [myDowntimes]
  );

  const totalDowntimeMinutes = useMemo(() => {
    let total = 0;
    for (const d of completedDowntimes) {
      if (typeof d.DurationMinutes === 'number' && d.DurationMinutes > 0) {
        total += d.DurationMinutes;
      } else if (d.TimeStart && d.TimeEnd) {
        const diff = (new Date(d.TimeEnd).getTime() - new Date(d.TimeStart).getTime()) / 60000;
        total += Math.max(0, Math.round(diff));
      }
    }
    return total;
  }, [completedDowntimes]);

  const activeDowntimeSeconds = useMemo(() => {
    if (!activeDowntime?.TimeStart) return 0;
    const startMs = new Date(activeDowntime.TimeStart).getTime();
    return Math.max(0, Math.floor((now - startMs) / 1000));
  }, [activeDowntime, now]);

  useEffect(() => {
    if (!activeDowntime) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeDowntime]);

  const funds = useMemo(() => {
    const raw = experience?.Request?.NecessaryFunds;
    if (!raw) return [];
    return raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  }, [experience?.Request?.NecessaryFunds]);

  const startWork = async () => {
    setBusy('start');
    const { latitude, longitude, location } = await getWorkerLocationWithAddress();
    try {
      await reportsApi.addWorkerReportInfo({
        ExperienceId: experienceId,
        WorkerId: myWorkerId,
        TimeStart: toLocalIso(new Date()),
        Latitude: latitude,
        Longitude: longitude,
        Location: location,
      });
      toast.success('Работа начата');
      refreshAll();
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось начать работу');
    } finally {
      setBusy(null);
    }
  };

  const finishWork = async () => {
    setBusy('finish');
    try {
      await reportsApi.fillWorkerReportInfo({
        ExperienceId: experienceId,
        WorkerId: myWorkerId,
        TimeEnd: toLocalIso(new Date()),
      });
      toast.success('Работы закончены');
      refreshAll();
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось завершить работы');
    } finally {
      setBusy(null);
    }
  };

  const handleStartDowntime = async (reason: string, comment?: string) => {
    setBusy('downtime');
    try {
      await downtimesApi.start({
        ExperienceId: experienceId,
        WorkerId: myWorkerId,
        Reason: reason,
        Comment: comment,
        TimeStart: toLocalIso(new Date()),
      });
      setDowntimeModalOpen(false);
      toast.success('Простой зафиксирован');
      refreshAll();
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось начать простой');
    } finally {
      setBusy(null);
    }
  };

  const handleEndDowntime = async () => {
    setBusy('downtime');
    try {
      await downtimesApi.end({
        ExperienceId: experienceId,
        WorkerId: myWorkerId,
        DowntimeId: activeDowntime?.Id,
        TimeEnd: toLocalIso(new Date()),
      });
      toast.success('Простой завершён');
      refreshAll();
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось завершить простой');
    } finally {
      setBusy(null);
    }
  };

  const state = reportState(experience?.ReportState);

  if (experienceFetch.loading && !experience) {
    return <ScreenLoader label="Загрузка выезда…" />;
  }

  if (!experience) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <Header onBack={() => router.back()} title={`Выезд №${experienceId}`} />
        <View style={styles.center}>
          <MaterialCommunityIcons name="alert-circle-outline" size={40} color={colors.error} />
          <AppText variant="bodyMd" color={colors.error} center style={styles.centerText}>
            {experienceFetch.error ?? 'Выезд не найден'}
          </AppText>
          <TouchableOpacity style={styles.retryBtn} onPress={() => void refreshAll()} activeOpacity={0.8}>
            <AppText variant="labelLg" color={colors.onPrimary}>
              Повторить
            </AppText>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const timeStart = experience.TimeStart ?? myInfo?.TimeStart ?? report?.StartTime ?? null;
  const timeEnd = experience.TimeEnd ?? myInfo?.TimeEnd ?? report?.EndTime ?? null;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Header onBack={() => router.back()} title={`Выезд №${experience.ExperienceId}`} />
      <ExperienceChatButton id={experienceId} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Статус и время */}
        <View style={[styles.statusCard, { borderLeftColor: activeDowntime ? colors.pending : state.accent }]}>
          <View style={styles.statusRow}>
            <View style={[styles.statusBadge, { backgroundColor: state.badgeBg }]}>
              <MaterialCommunityIcons name={state.icon} size={16} color={state.badgeText} />
              <AppText variant="labelMd" color={state.badgeText}>
                {state.label}
              </AppText>
            </View>
            <View style={styles.timeRow}>
              <MaterialCommunityIcons name="clock-outline" size={16} color={colors.onSurfaceVariant} />
              <AppText variant="labelSm" color={colors.onSurfaceVariant}>
                {formatTimeHM(timeStart)} — {formatTimeHM(timeEnd) || 'не завершён'}
              </AppText>
            </View>
          </View>

          {/* Активный простой */}
          {activeDowntime && (
            <View style={styles.activeDowntimeBox}>
              <View style={styles.activeDowntimeHeader}>
                <View style={styles.activeDowntimeBadge}>
                  <View style={styles.pulsingDot} />
                  <AppText variant="labelSm" color={colors.pending} weight="bold">
                    В простое · {formatElapsedSeconds(activeDowntimeSeconds)}
                  </AppText>
                </View>
                <TouchableOpacity
                  style={styles.endDowntimeQuickBtn}
                  onPress={() => void handleEndDowntime()}
                  disabled={busy === 'downtime'}
                  activeOpacity={0.8}
                >
                  <AppText variant="caption" color={colors.onPrimary} weight="bold">
                    Возобновить
                  </AppText>
                </TouchableOpacity>
              </View>
              <AppText variant="bodySm" weight="semibold" color={colors.onSurface} style={styles.downtimeReasonText}>
                {activeDowntime.Reason}
              </AppText>
              {!!activeDowntime.Comment && (
                <AppText variant="caption" color={colors.onSurfaceVariant} style={styles.downtimeCommentText}>
                  {activeDowntime.Comment}
                </AppText>
              )}
            </View>
          )}

          {/* Завершенные простои */}
          {!activeDowntime && completedDowntimes.length > 0 && (
            <TouchableOpacity
              style={styles.completedDowntimesToggle}
              onPress={() => setShowDowntimesList((prev) => !prev)}
              activeOpacity={0.7}
            >
              <View style={styles.completedDowntimesLeft}>
                <MaterialCommunityIcons name="pause-circle-outline" size={15} color={colors.onSurfaceVariant} />
                <AppText variant="caption" color={colors.onSurfaceVariant}>
                  Простои: {formatDurationMinutes(totalDowntimeMinutes)} ({completedDowntimes.length})
                </AppText>
              </View>
              <MaterialCommunityIcons
                name={showDowntimesList ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={colors.onSurfaceVariant}
              />
            </TouchableOpacity>
          )}

          {/* Список завершенных простоев при раскрытии */}
          {!activeDowntime && showDowntimesList && completedDowntimes.length > 0 && (
            <View style={styles.downtimesHistoryList}>
              {completedDowntimes.map((d, idx) => (
                <View key={d.Id || idx} style={styles.downtimeHistoryItem}>
                  <View style={styles.downtimeHistoryTimeRow}>
                    <AppText variant="labelSm" color={colors.onSurface}>
                      {formatTimeHM(d.TimeStart)} — {formatTimeHM(d.TimeEnd)}
                    </AppText>
                    <AppText variant="caption" color={colors.onSurfaceVariant}>
                      {formatDurationMinutes(
                        d.DurationMinutes ||
                          Math.max(
                            0,
                            Math.round(
                              (new Date(d.TimeEnd!).getTime() - new Date(d.TimeStart).getTime()) / 60000,
                            ),
                          ),
                      )}
                    </AppText>
                  </View>
                  <AppText variant="caption" color={colors.onSurfaceVariant}>
                    {d.Reason}
                    {d.Comment ? ` · ${d.Comment}` : ''}
                  </AppText>
                </View>
              ))}
            </View>
          )}

          {state.label === 'Отклонено' && !!report?.ReportReview?.Comment && (
            <View style={styles.statusComment}>
              <MaterialCommunityIcons name="comment-alert-outline" size={16} color={colors.onErrorContainer} />
              <AppText variant="bodySm" color={colors.onErrorContainer} style={styles.paragraph}>
                {report.ReportReview.Comment}
              </AppText>
            </View>
          )}
        </View>

        {/* Клиент и заявка */}
        <Section title="Заявка">
          <TouchableOpacity
            style={styles.linkRow}
            activeOpacity={0.6}
            onPress={() => {
              const client = experience.Request?.Client;
              if (client) router.push(`/client/${client.ClientId}`);
            }}
            disabled={!experience.Request?.Client}
          >
            <Monogram name={experience.Request?.Client?.Name ?? 'Клиент'} size={28} />
            <AppText variant="headlineMd" style={styles.linkRowText}>
              {experience.Request?.Client?.Name ?? 'Клиент'}
            </AppText>
            <MaterialCommunityIcons name="chevron-right" size={20} color={colors.outline} />
          </TouchableOpacity>
          {!!experience.Request?.RequestId && (
            <TouchableOpacity
              style={styles.requestLink}
              activeOpacity={0.6}
              onPress={() => router.push(`/request/${experience.Request!.RequestId}`)}
            >
              <MaterialCommunityIcons name="file-document-outline" size={18} color={colors.secondary} />
              <AppText variant="bodyMd" color={colors.secondary} style={styles.requestLinkText}>
                Заявка №{experience.Request.RequestId}
              </AppText>
              <MaterialCommunityIcons name="chevron-right" size={18} color={colors.outline} />
            </TouchableOpacity>
          )}
          {!!experience.Request?.ReasonRequest && (
            <AppText variant="bodyMd" color={colors.onSurfaceVariant} style={styles.paragraph}>
              {experience.Request.ReasonRequest}
            </AppText>
          )}
          {!!experience.WorkPlan && (
            <AppText variant="bodySm" color={colors.onSurfaceVariant} style={styles.paragraph}>
              <AppText variant="bodySm" weight="semibold">План работ: </AppText>
              {experience.WorkPlan}
            </AppText>
          )}
          {difficultyLabel && (
            <AppText variant="bodySm" color={colors.onSurfaceVariant} style={styles.paragraph}>
              <AppText variant="bodySm" weight="semibold">Категория сложности: </AppText>
              {difficultyLabel}
            </AppText>
          )}
        </Section>

        {/* Команда */}
        {(experience.Workers?.length ?? 0) > 0 && (
          <Section title="Команда">
            <View style={styles.team}>
              {(experience.Workers ?? []).map((w) => (
                <View key={w.WorkerId} style={styles.memberRow}>
                  <Monogram name={w.Name} size={32} />
                  <View style={styles.memberInfo}>
                    <AppText variant="bodyMd" weight="semibold">
                      {w.Name}
                    </AppText>
                    {!!w.Description && (
                      <AppText variant="caption" color={colors.onSurfaceVariant} numberOfLines={2}>
                        {w.Description}
                      </AppText>
                    )}
                  </View>
                  {w.WorkerId === myWorkerId && (
                    <View style={styles.meBadge}>
                      <AppText variant="labelSm" color={colors.primary}>
                        это вы
                      </AppText>
                    </View>
                  )}
                </View>
              ))}
            </View>
          </Section>
        )}

        {/* Необходимые средства */}
        {funds.length > 0 && (
          <Section title="Необходимые средства">
            <View style={styles.chips}>
              {funds.map((f) => (
                <View key={f} style={styles.chip}>
                  <AppText variant="labelSm" color={colors.onSurface}>
                    {f}
                  </AppText>
                </View>
              ))}
            </View>
          </Section>
        )}

        {/* Референс-медиа */}
        {referenceFiles.length > 0 && (
          <Section title="Материалы заявки">
            <View style={styles.tray}>
              {referenceFiles.map((file, i) => {
                const mime = mimeFromExtension(file.Extension);
                const entry: MediaEntry = { key: file.FileLink, name: file.Title || file.FileLink, mimeType: mime };
                return (
                  <MediaThumb
                    key={file.FileLink}
                    fileName={file.FileLink}
                    mimeType={mime}
                    onPress={() => handleMediaTap(entry, referenceFiles.map((f) => ({ key: f.FileLink, name: f.Title || f.FileLink, mimeType: mimeFromExtension(f.Extension) })), i)}
                  />
                );
              })}
            </View>
          </Section>
        )}

        {/* Чеклист */}
        {experience.CheckList ? (
          <ExperienceChecklist
            key={`${experienceId}:${myWorkerId}`}
            experienceId={experienceId}
            workerId={myWorkerId}
            checklist={experience.CheckList}
            editable={canEdit}
            locked={isApproved && isOwn}
            onSaved={updated => experienceFetch.setData(previous => previous ? { ...previous, CheckList: updated } : previous)}
          />
        ) : (
          <AppText variant="bodySm" color={colors.onSurfaceVariant} center style={styles.noChecklist}>
            Чеклист не назначен
          </AppText>
        )}

        {/* Отчёт */}
        {queuedItem && (
          <TouchableOpacity
            style={[
              styles.queueBanner,
              queuedItem.status === 'failed' ? styles.queueBannerFailed : styles.queueBannerActive,
            ]}
            onPress={openQueueSheet}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons
              name={queuedItem.status === 'failed' ? 'alert-circle-outline' : 'cloud-sync-outline'}
              size={20}
              color={queuedItem.status === 'failed' ? colors.onErrorContainer : '#ffffff'}
            />
            <View style={styles.queueBannerText}>
              <AppText
                variant="labelSm"
                color={queuedItem.status === 'failed' ? colors.onErrorContainer : '#ffffff'}
                weight="bold"
              >
                {queuedItem.status === 'failed' ? 'Ошибка отправки отчёта' : 'Отчёт в очереди на отправку'}
              </AppText>
              <AppText
                variant="caption"
                color={queuedItem.status === 'failed' ? colors.onErrorContainer : 'rgba(255,255,255,0.9)'}
                numberOfLines={1}
              >
                {queuedItem.progress.stepText}
              </AppText>
            </View>
            <MaterialCommunityIcons
              name="chevron-right"
              size={20}
              color={queuedItem.status === 'failed' ? colors.onErrorContainer : 'rgba(255,255,255,0.9)'}
            />
          </TouchableOpacity>
        )}

        {report && (
          <Section title={`Отчёт №${report.ReportId}`}>
            {!!report.ReportReview?.Comment && (
              <View style={styles.reworkBanner}>
                <MaterialCommunityIcons name="alert-circle-outline" size={20} color={colors.onErrorContainer} />
                <AppText variant="bodySm" color={colors.onErrorContainer} style={styles.paragraph}>
                  {report.ReportReview.Comment}
                </AppText>
              </View>
            )}
            {[
              { label: 'Выполненная работа', value: report.DoneWork },
              { label: 'Использованные материалы', value: report.UsedMaterials },
              { label: 'Необходимые средства на будущее', value: report.FutureEquipment },
              { label: 'Остаток работы', value: report.RemainWork },
            ].map(
              (row) =>
                !!row.value && (
                  <View key={row.label} style={styles.infoRow}>
                    <AppText variant="labelSm" color={colors.onSurfaceVariant}>
                      {row.label}
                    </AppText>
                    <AppText variant="bodyMd">{row.value}</AppText>
                  </View>
                ),
            )}
            <View style={styles.infoRow}>
              <AppText variant="labelSm" color={colors.onSurfaceVariant}>
                Отметки
              </AppText>
              <AppText variant="bodyMd">
                {[report.IsWorkDone && 'работа выполнена', report.IsWorkplaceClean && 'место убрано', report.IsWorkAccept && 'работа принята']
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </AppText>
            </View>
            {(report.MediaFiles?.length ?? 0) > 0 && (
              <View style={styles.tray}>
                {report.MediaFiles!.map((f, i) => {
                  const entry: MediaEntry = { key: f.FileLink, name: f.Description || f.FileLink, mimeType: f.MimeType };
                  const group: MediaEntry[] = (report.MediaFiles ?? []).map((x) => ({
                    key: x.FileLink,
                    name: x.Description || x.FileLink,
                    mimeType: x.MimeType,
                  }));
                  return (
                    <MediaThumb
                      key={f.FileLink}
                      fileName={f.FileLink}
                      mimeType={f.MimeType}
                      onPress={() => handleMediaTap(entry, group, i)}
                    />
                  );
                })}
              </View>
            )}
          </Section>
        )}

        {!report && (
          <AppText variant="bodySm" color={colors.onSurfaceVariant} center style={styles.noReport}>
            Отчёт ещё не заполнен
          </AppText>
        )}

        <View style={styles.bottomSpace} />
      </ScrollView>

      {/* Нижние действия */}
      {isOwn && (
        <View style={styles.actionsContainer}>
          {!hasStarted ? (
            <View style={styles.actions}>
              <ActionButton
                primary
                icon="play"
                label="Начать работу"
                loading={busy === 'start'}
                onPress={() => void startWork()}
              />
              <ActionButton
                label={report ? 'Редактировать отчёт' : 'Заполнить отчёт'}
                onPress={() => setSheetOpen(true)}
              />
            </View>
          ) : !hasFinished ? (
            activeDowntime ? (
              <View style={styles.actions}>
                <ActionButton
                  primary
                  icon="play"
                  label={`Возобновить (${formatElapsedSeconds(activeDowntimeSeconds)})`}
                  loading={busy === 'downtime'}
                  onPress={() => void handleEndDowntime()}
                />
                <ActionButton
                  label={report ? 'Редактировать отчёт' : 'Заполнить отчёт'}
                  onPress={() => setSheetOpen(true)}
                />
              </View>
            ) : (
              <>
                <View style={styles.actionsHeaderRow}>
                  <TouchableOpacity
                    style={styles.downtimeTriggerBtn}
                    onPress={() => setDowntimeModalOpen(true)}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons name="pause-circle-outline" size={16} color={colors.pending} />
                    <AppText variant="labelSm" color={colors.pending} weight="semibold">
                      Зафиксировать простой
                    </AppText>
                  </TouchableOpacity>
                </View>
                <View style={styles.actions}>
                  <ActionButton
                    primary
                    icon="flag-checkered"
                    label="Работы закончены"
                    loading={busy === 'finish'}
                    onPress={() => void finishWork()}
                  />
                  <ActionButton
                    label={report ? 'Редактировать отчёт' : 'Заполнить отчёт'}
                    onPress={() => setSheetOpen(true)}
                  />
                </View>
              </>
            )
          ) : (
            <View style={styles.actions}>
              <ActionButton
                primary
                icon={report ? 'pencil' : 'file-document-edit-outline'}
                label={report ? 'Редактировать отчёт' : 'Заполнить отчёт'}
                onPress={() => setSheetOpen(true)}
                fullWidth
              />
            </View>
          )}
        </View>
      )}

      <ReportFormSheet
        visible={sheetOpen}
        experienceId={experienceId}
        workerId={myWorkerId}
        report={report}
        onClose={() => setSheetOpen(false)}
        onSaved={() => refreshAll()}
      />

      <DowntimeModal
        visible={downtimeModalOpen}
        onClose={() => setDowntimeModalOpen(false)}
        onStart={handleStartDowntime}
        loading={busy === 'downtime'}
      />

      <MediaViewer
        visible={!!viewer}
        items={viewer?.items ?? []}
        initialIndex={viewer?.index ?? 0}
        onClose={() => setViewer(null)}
      />
    </SafeAreaView>
  );
}

function Header({ onBack, title }: { onBack: () => void; title: string }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <MaterialCommunityIcons name="arrow-left" size={24} color={colors.onSurface} />
      </TouchableOpacity>
      <AppText variant="headlineMd" style={styles.headerTitle} numberOfLines={1}>
        {title}
      </AppText>
      <View style={styles.backBtn} />
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <AppText variant="labelSm" color={colors.onSurfaceVariant} style={styles.sectionTitle}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

function ActionButton({
  label,
  primary = false,
  icon,
  loading = false,
  onPress,
  fullWidth = false,
}: {
  label: string;
  primary?: boolean;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  loading?: boolean;
  onPress: () => void;
  fullWidth?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.actionBtn, primary && styles.actionPrimary, fullWidth && styles.actionFull]}
      onPress={onPress}
      disabled={loading}
      activeOpacity={0.85}
    >
      {loading ? (
        <MaterialCommunityIcons
          name="loading"
          size={20}
          color={primary ? colors.onPrimary : colors.primary}
          style={{ flexShrink: 0 }}
        />
      ) : (
        icon && (
          <MaterialCommunityIcons
            name={icon}
            size={18}
            color={primary ? colors.onPrimary : colors.primary}
            style={{ flexShrink: 0 }}
          />
        )
      )}
      <AppText
        variant="labelMd"
        color={primary ? colors.onPrimary : colors.primary}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {label}
      </AppText>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  backBtn: {
    width: touchTargetMin,
    height: touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, textAlign: 'center' },
  content: { paddingHorizontal: spacing.marginMobile, gap: spacing.md, paddingBottom: spacing.md },
  statusCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    padding: spacing.md,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  statusComment: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  card: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionTitle: { textTransform: 'uppercase', letterSpacing: 0.06, marginBottom: spacing.xs },
  paragraph: { marginTop: spacing.xs },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  linkRowText: { flex: 1 },
  requestLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  requestLinkText: { flex: 1 },
  team: { gap: spacing.md },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  memberInfo: { flex: 1 },
  meBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceContainerLow,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  reworkBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.errorContainer,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  infoRow: { gap: 2 },
  noReport: { paddingVertical: spacing.lg },
  noChecklist: { paddingVertical: spacing.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  centerText: { marginTop: spacing.md },
  retryBtn: {
    minHeight: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    marginTop: spacing.lg,
  },
  actionsContainer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceCard,
  },
  actionsHeaderRow: {
    paddingHorizontal: spacing.marginMobile,
    paddingTop: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  downtimeTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.pending,
  },
  activeDowntimeBox: {
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 4,
  },
  activeDowntimeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  activeDowntimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceContainerLow,
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.pending,
  },
  endDowntimeQuickBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.pending,
  },
  downtimeReasonText: {
    marginTop: 2,
  },
  downtimeCommentText: {
    fontStyle: 'italic',
  },
  completedDowntimesToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  completedDowntimesLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  downtimesHistoryList: {
    marginTop: spacing.xs,
    paddingLeft: spacing.sm,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    gap: spacing.xs,
  },
  downtimeHistoryItem: {
    gap: 2,
  },
  downtimeHistoryTimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.marginMobile,
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceCard,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  actionPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  actionFull: { flex: undefined, width: '100%' },
  queueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  queueBannerActive: {
    backgroundColor: colors.primary,
  },
  queueBannerFailed: {
    backgroundColor: colors.errorContainer,
  },
  queueBannerText: {
    flex: 1,
  },
  bottomSpace: { height: spacing.md },
});
