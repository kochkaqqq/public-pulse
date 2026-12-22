import { useWorkersSelection } from '../../src/hooks/useWorkersSelection';
import { useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getWorkerLocationWithAddress } from '../../src/utils/location';
import { useAuth } from '../../src/store/auth';
import { ScreenLoader } from '../../src/components/Loading';
import { AppText } from '../../src/components/AppText';
import { Monogram } from '../../src/components/Monogram';
import { ExperienceCard } from '../../src/components/ExperienceCard';
import { WorkerPickerModal } from '../../src/components/WorkerPickerModal';
import { CalendarModal } from '../../src/components/CalendarModal';
import { DowntimeModal } from '../../src/components/DowntimeModal';
import { ReportFormSheet } from '../../src/components/ReportFormSheet';
import { useToast } from '../../src/components/ToastProvider';
import { useFetch } from '../../src/hooks/useFetch';
import { ApiError } from '../../src/api/client';
import { experiencesApi } from '../../src/api/experiences';
import { downtimesApi } from '../../src/api/downtimes';
import { reportsApi } from '../../src/api/reports';
import { DAY_MS, formatDateTitle, toIsoLocal, toLocalIso } from '../../src/utils/date';
import { colors, radius, spacing, touchTargetMin } from '../../src/theme/tokens';
import type { ExperienceListElementDTO, ReportDTO } from '../../src/api/types';

export default function PlanScreen() {
  const { worker } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [date, setDate] = useState(() => new Date());
  const [workerId, setWorkerId] = useState<number | null>(worker?.Id ?? null);
  const { data: workers } = useWorkersSelection();
  const workerName = workerId === null ? undefined
    : workers?.find(item => item.Id === workerId)?.Name
      ?? (workerId === worker?.Id ? worker.Name : `Сотрудник #${workerId}`);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  // Card action states
  const [busyExperienceId, setBusyExperienceId] = useState<number | null>(null);
  const [busyAction, setBusyAction] = useState<'start' | 'finish' | 'downtime' | 'report' | null>(null);
  const [downtimeTarget, setDowntimeTarget] = useState<{ experienceId: number } | null>(null);
  const [reportTarget, setReportTarget] = useState<{ experienceId: number } | null>(null);

  const reportTargetFetch = useFetch<ReportDTO | null>(
    signal => reportsApi.getByExperience(reportTarget!.experienceId, signal),
    ['reports', 'byExperience', reportTarget?.experienceId], Boolean(reportTarget),
  );
  const dateKey = toIsoLocal(date);
  const workerKey = workerId ?? 'all';

  const { data, loading, error, errorObject, refetch } = useFetch<ExperienceListElementDTO[]>(
    (signal) => experiencesApi.getMobileList({
      Date: dateKey,
      WorkerId: workerId,
      CurrentWorkerId: worker?.Id ?? null,
    }, signal),
    ['experiences', 'mobile', dateKey, workerKey, worker?.Id],
  );

  const sessionExpired = errorObject instanceof ApiError && errorObject.status === 401;

  const shiftDay = (delta: number) => setDate((d) => new Date(d.getTime() + delta * DAY_MS));

  const handleWorkerChange = (id: number | null, _name?: string) => {
    setWorkerId(id);
    setPickerOpen(false);
  };

  const handleStartWork = async (experienceId: number) => {
    if (!worker?.Id) {
      toast.error('Ошибка', 'Сотрудник не определен');
      return;
    }
    setBusyExperienceId(experienceId);
    setBusyAction('start');
    const { latitude, longitude, location } = await getWorkerLocationWithAddress();
    try {
      await reportsApi.addWorkerReportInfo({
        ExperienceId: experienceId,
        WorkerId: worker.Id,
        TimeStart: toLocalIso(new Date()),
        Latitude: latitude,
        Longitude: longitude,
        Location: location,
      });
      toast.success('Работа начата');
      await refetch();
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось начать работу');
    } finally {
      setBusyExperienceId(null);
      setBusyAction(null);
    }
  };

  const handleFinishWork = async (experienceId: number) => {
    if (!worker?.Id) {
      toast.error('Ошибка', 'Сотрудник не определен');
      return;
    }
    setBusyExperienceId(experienceId);
    setBusyAction('finish');
    try {
      await reportsApi.fillWorkerReportInfo({
        ExperienceId: experienceId,
        WorkerId: worker.Id,
        TimeEnd: toLocalIso(new Date()),
      });
      toast.success('Работы закончены');
      await refetch();
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось завершить работы');
    } finally {
      setBusyExperienceId(null);
      setBusyAction(null);
    }
  };

  const handleOpenDowntime = (experienceId: number) => {
    setDowntimeTarget({ experienceId });
  };

  const handleStartDowntime = async (reason: string, comment?: string) => {
    if (!downtimeTarget || !worker?.Id) return;
    setBusyExperienceId(downtimeTarget.experienceId);
    setBusyAction('downtime');
    try {
      await downtimesApi.start({
        ExperienceId: downtimeTarget.experienceId,
        WorkerId: worker.Id,
        Reason: reason,
        Comment: comment,
        TimeStart: toLocalIso(new Date()),
      });
      setDowntimeTarget(null);
      toast.success('Простой зафиксирован');
      await refetch();
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось начать простой');
    } finally {
      setBusyExperienceId(null);
      setBusyAction(null);
    }
  };

  const handleEndDowntime = async (experienceId: number, downtimeId?: number | null) => {
    if (!worker?.Id) return;
    setBusyExperienceId(experienceId);
    setBusyAction('downtime');
    try {
      await downtimesApi.end({
        ExperienceId: experienceId,
        WorkerId: worker.Id,
        DowntimeId: downtimeId ?? undefined,
        TimeEnd: toLocalIso(new Date()),
      });
      toast.success('Простой завершён');
      await refetch();
    } catch (e) {
      toast.error('Ошибка', e instanceof Error ? e.message : 'Не удалось завершить простой');
    } finally {
      setBusyExperienceId(null);
      setBusyAction(null);
    }
  };

  const handleOpenReport = async (experienceId: number, _reportId?: number | null) => {
    setBusyExperienceId(experienceId);
    setBusyAction('report');
    try {
      await queryClient.fetchQuery({
        queryKey: ['reports', 'byExperience', experienceId],
        queryFn: ({ signal }) => reportsApi.getByExperience(experienceId, signal),
      });
      setReportTarget({ experienceId });
    } catch (error) {
      toast.error('Не удалось открыть отчёт', error instanceof Error ? error.message : undefined);
    } finally {
      setBusyExperienceId(null); setBusyAction(null);
    }
  };

  const renderHeader = () => (
    <View style={styles.controls}>
      <View style={styles.dateRow}>
        <TouchableOpacity
          style={styles.chevronBtn}
          onPress={() => shiftDay(-1)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <MaterialCommunityIcons name="chevron-left" size={24} color={colors.onSurfaceVariant} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.dateCenter}
          onPress={() => setCalendarOpen(true)}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8 }}
        >
          <View style={styles.dateLabelRow}>
            <MaterialCommunityIcons name="calendar-month" size={18} color={colors.primary} />
            <AppText variant="labelLg" color={colors.onSurface}>
              {formatDateTitle(date)}
            </AppText>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.chevronBtn}
          onPress={() => shiftDay(1)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <MaterialCommunityIcons name="chevron-right" size={24} color={colors.onSurfaceVariant} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.workerBtn}
        onPress={() => setPickerOpen(true)}
        activeOpacity={0.75}
      >
        {workerName ? (
          <Monogram name={workerName} size={26} />
        ) : (
          <View style={styles.allBadge}>
            <MaterialCommunityIcons name="account-group" size={16} color={colors.onPrimary} />
          </View>
        )}
        <AppText variant="labelMd" color={colors.onSurface} style={styles.workerLabel} numberOfLines={1}>
          {workerName ?? 'Все сотрудники'}
        </AppText>
        <MaterialCommunityIcons name="chevron-down" size={20} color={colors.onSurfaceVariant} />
      </TouchableOpacity>
    </View>
  );

  if (loading && !data) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        {renderHeader()}
        <ScreenLoader label="Загрузка плана…" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      {renderHeader()}

      {error && !data ? (
        <View style={styles.center}>
          <MaterialCommunityIcons
            name={sessionExpired ? 'lock-alert-outline' : 'alert-circle-outline'}
            size={40}
            color={colors.error}
          />
          <AppText variant="bodyMd" color={colors.error} center style={styles.centerText}>
            {sessionExpired ? 'Сессия истекла. Войдите заново.' : error}
          </AppText>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => (sessionExpired ? router.replace('/login') : void refetch())}
            activeOpacity={0.8}
          >
            <AppText variant="labelLg" color={colors.onPrimary}>
              {sessionExpired ? 'Войти заново' : 'Повторить'}
            </AppText>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => String(item.ExperienceId)}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <ExperienceCard
              experience={item}
              onPress={() => router.push(`/experience/${item.ExperienceId}`)}
              onStartWork={handleStartWork}
              onFinishWork={handleFinishWork}
              onOpenDowntime={handleOpenDowntime}
              onEndDowntime={handleEndDowntime}
              onOpenReport={handleOpenReport}
              busyAction={busyExperienceId === item.ExperienceId ? busyAction : null}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <MaterialCommunityIcons name="calendar-blank" size={40} color={colors.onSurfaceVariant} />
              <AppText variant="bodyMd" color={colors.onSurfaceVariant} center style={styles.centerText}>
                Нет выездов на этот день
              </AppText>
            </View>
          }
          refreshing={loading}
          onRefresh={() => void refetch()}
        />
      )}

      <WorkerPickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        value={workerId}
        onChange={handleWorkerChange}
      />

      <CalendarModal
        visible={calendarOpen}
        value={date}
        onClose={() => setCalendarOpen(false)}
        onSelect={setDate}
      />

      {downtimeTarget && (
        <DowntimeModal
          visible={downtimeTarget !== null}
          onClose={() => setDowntimeTarget(null)}
          onStart={handleStartDowntime}
          loading={busyAction === 'downtime'}
        />
      )}

      {reportTarget && (
        <ReportFormSheet
          visible={reportTarget !== null}
          experienceId={reportTarget.experienceId}
          workerId={worker?.Id ?? null}
          report={reportTargetFetch.data}
          onClose={() => setReportTarget(null)}
          onSaved={() => {
            setReportTarget(null);
            void refetch();
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  controls: {
    paddingHorizontal: spacing.marginMobile,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  chevronBtn: {
    width: touchTargetMin,
    height: touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerLow,
  },
  dateCenter: {
    flex: 1,
    alignItems: 'center',
  },
  dateLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  workerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
  },
  workerLabel: { flexShrink: 1 },
  allBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: spacing.marginMobile,
    gap: spacing.md,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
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
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
});