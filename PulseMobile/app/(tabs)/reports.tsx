import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../src/store/auth';
import { useReportQueue, type ReportQueueItem } from '../../src/contexts/ReportQueueContext';
import { AppText } from '../../src/components/AppText';
import { ClientPagedList } from '../../src/components/client/ClientPagedList';
import type { FilterDef, PageParams } from '../../src/components/client/ClientPagedList';
import { experiencesApi } from '../../src/api/experiences';
import { ExperienceSort } from '../../src/api/types';
import type { ExperienceListElementDTO } from '../../src/api/types';
import { colors, radius, spacing, shadow, touchTargetMin } from '../../src/theme/tokens';
import { formatDateTimeShort } from '../../src/utils/date';

const REPORT_STATE_LABELS: Record<number, string> = {
  0: 'Без отчёта',
  1: 'Не проверен',
  2: 'Одобрен',
  3: 'Отклонён',
};

const REPORT_STATE_COLORS: Record<number, string> = {
  0: colors.outline,
  1: colors.amber,
  2: colors.success,
  3: colors.error,
};

const TABS = [
  { key: 'rework', label: 'Доработка', reportState: 3 },
  { key: 'review', label: 'На проверке', reportState: 1 },
  { key: 'all', label: 'Все', reportState: null },
];

type TabKey = (typeof TABS)[number]['key'];

const REPORT_SORTS = [
  { value: ExperienceSort.Date, label: 'По дате' },
  { value: ExperienceSort.StartTime, label: 'По времени начала' },
  { value: ExperienceSort.ReportState, label: 'По состоянию отчёта' },
];

const REPORT_FILTERS: FilterDef[] = [{ key: 'worker', title: 'Сотрудник', type: 'worker' }];

export default function ReportsScreen() {
  const router = useRouter();
  const { worker } = useAuth();
  const params = useLocalSearchParams<{ tab?: TabKey }>();
  const { queue, history, retryItem, removeItem, clearHistory } = useReportQueue();

  const [tab, setTab] = useState<TabKey>('rework');

  useEffect(() => {
    if (params.tab && TABS.some((t) => t.key === params.tab)) {
      setTab(params.tab);
    }
  }, [params.tab]);

  const activeTab = TABS.find((t) => t.key === tab) ?? TABS[0];

  const fetchReports = useCallback(
    async (pageParams: PageParams): Promise<[ExperienceListElementDTO[], number]> => {
      const selected = pageParams.filter.worker as { Id: number; Name: string } | null | undefined;
      const { Item1, Item2 } = await experiencesApi.getList({
        Page: pageParams.page,
        PageEntityCount: 25,
        SortField: pageParams.sortField as ExperienceSort,
        SortAscending: pageParams.sortAsc,
        ExperienceFilter: {
          ...(activeTab.reportState != null ? { ReportState: activeTab.reportState } : {}),
          ...(selected ? { Workers: [selected] } : {}),
          SearchText: pageParams.search,
          SearchMode: 0,
        },
      }, pageParams.signal);
      return [Item1, Item2];
    },
    [activeTab.reportState],
  );

  const initialFilter = worker ? { worker: { Id: worker.Id, Name: worker.Name } } : {};

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <AppText variant="headlineMd" color={colors.onSurface}>
          Отчёты
        </AppText>
      </View>

      <View style={styles.tabsRow}>
        {TABS.map((t) => (
          <TabButton
            key={t.key}
            active={tab === t.key}
            label={t.label}
            onPress={() => setTab(t.key)}
          />
        ))}
      </View>

      {/* На вкладке "Все" отображаем очередь и историю отправок */}
      {tab === 'all' && (queue.length > 0 || history.length > 0) && (
        <QueueAndHistorySection
          queue={queue}
          history={history}
          onRetry={retryItem}
          onRemove={removeItem}
          onClearHistory={clearHistory}
          router={router}
        />
      )}

      <ClientPagedList<ExperienceListElementDTO>
        key={tab}
        queryKey={['experiences', 'reportsList', activeTab.reportState]}
        noun="выезды"
        keyExtractor={(e, i) => String(e.ExperienceId ?? i)}
        renderItem={renderExperienceItem(router)}
        sorts={REPORT_SORTS}
        filters={REPORT_FILTERS}
        initialFilter={initialFilter}
        fetcher={fetchReports}
      />
    </SafeAreaView>
  );
}

function TabButton({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.tabBtn} onPress={onPress} activeOpacity={0.7}>
      <AppText
        variant="labelLg"
        color={active ? colors.primary : colors.onSurfaceVariant}
        weight={active ? 'semibold' : 'regular'}
      >
        {label}
      </AppText>
      <View style={[styles.tabIndicator, active && styles.tabIndicatorActive]} />
    </TouchableOpacity>
  );
}

function QueueAndHistorySection({
  queue,
  history,
  onRetry,
  onRemove,
  onClearHistory,
  router,
}: {
  queue: ReportQueueItem[];
  history: ReportQueueItem[];
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
  onClearHistory: () => void;
  router: ReturnType<typeof useRouter>;
}) {
  const [expanded, setExpanded] = useState(true);

  if (queue.length === 0 && history.length === 0) {
    return null;
  }

  const activeCount = queue.length;

  return (
    <View style={styles.queueSection}>
      <TouchableOpacity
        style={styles.queueSectionHeader}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.8}
      >
        <View style={styles.queueHeaderLeft}>
          <MaterialCommunityIcons
            name={activeCount > 0 ? 'cloud-sync' : 'history'}
            size={20}
            color={activeCount > 0 ? colors.primary : colors.onSurfaceVariant}
          />
          <AppText variant="titleSm" color={colors.onSurface} weight="semibold">
            {activeCount > 0
              ? `Очередь отправок (${activeCount})`
              : `История отправок (${history.length})`}
          </AppText>
        </View>

        <MaterialCommunityIcons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.onSurfaceVariant}
        />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.queueListWrap}>
          {/* Активная очередь */}
          {queue.map((item) => (
            <View key={item.id} style={styles.queueCard}>
              <View style={styles.queueCardTop}>
                <TouchableOpacity
                  onPress={() => router.push(`/experience/${item.experienceId}`)}
                  style={{ flex: 1 }}
                >
                  <AppText variant="labelMd" color={colors.primary} weight="bold">
                    Выезд №{item.experienceId}
                  </AppText>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => onRemove(item.id)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialCommunityIcons name="close" size={18} color={colors.outline} />
                </TouchableOpacity>
              </View>

              <View
                style={[
                  styles.queueStatusRow,
                  item.status === 'failed' ? styles.queueStatusFailed : styles.queueStatusActive,
                ]}
              >
                {item.status === 'failed' ? (
                  <MaterialCommunityIcons
                    name="alert-circle-outline"
                    size={16}
                    color={colors.onErrorContainer}
                  />
                ) : (
                  <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 4 }} />
                )}
                <AppText
                  variant="caption"
                  color={item.status === 'failed' ? colors.onErrorContainer : '#ffffff'}
                  weight="semibold"
                  style={{ flex: 1 }}
                  numberOfLines={2}
                >
                  {item.status === 'failed' ? item.lastError || 'Ошибка сети' : item.progress.stepText}
                </AppText>
              </View>

              {item.status === 'failed' && (
                <TouchableOpacity style={styles.retryRowBtn} onPress={() => onRetry(item.id)}>
                  <MaterialCommunityIcons name="reload" size={14} color={colors.onPrimary} />
                  <AppText variant="labelSm" color={colors.onPrimary}>
                    Повторить отправку
                  </AppText>
                </TouchableOpacity>
              )}
            </View>
          ))}

          {/* История завершённых */}
          {history.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.historyCard}
              onPress={() => router.push(`/experience/${item.experienceId}`)}
              activeOpacity={0.8}
            >
              <View style={styles.historyLeft}>
                <MaterialCommunityIcons name="check-circle" size={18} color={colors.success} />
                <View>
                  <AppText variant="labelMd" color={colors.onSurface} weight="semibold">
                    Выезд №{item.experienceId} · Отправлен
                  </AppText>
                  <AppText variant="caption" color={colors.onSurfaceVariant}>
                    {formatDateTimeShort(item.updatedAt)}
                  </AppText>
                </View>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={18} color={colors.outlineVariant} />
            </TouchableOpacity>
          ))}

          {history.length > 0 && (
            <TouchableOpacity style={styles.clearHistoryBtn} onPress={onClearHistory}>
              <AppText variant="caption" color={colors.outline}>
                Очистить историю
              </AppText>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

function renderExperienceItem(router: ReturnType<typeof useRouter>) {
  return (item: ExperienceListElementDTO) => (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push(`/experience/${item.ExperienceId}`)}
    >
      <View style={styles.cardBody}>
        <AppText variant="bodySm" color={colors.onSurfaceVariant}>
          {item.Date ? formatDateTimeShort(new Date(item.Date)) : '—'}
          {item.StartTime ? ` · ${formatTimeHM(item.StartTime)}` : ''}
        </AppText>
        {!!item.ClientName && (
          <AppText variant="bodySm" color={colors.onSurfaceVariant} numberOfLines={1}>
            {item.ClientName}
          </AppText>
        )}
        {!!item.ReasonRequest && (
          <AppText variant="bodyMd" color={colors.onSurface} numberOfLines={2} style={styles.cardText}>
            {item.ReasonRequest}
          </AppText>
        )}
        {!!item.WorkerList && (
          <AppText variant="bodySm" color={colors.onSurfaceVariant} numberOfLines={1}>
            {item.WorkerList}
          </AppText>
        )}
        <StatusBadge
          value={item.ReportState ?? 0}
          labels={REPORT_STATE_LABELS}
          colorsMap={REPORT_STATE_COLORS}
        />
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.outline} />
    </Pressable>
  );
}

function StatusBadge({
  value,
  labels,
  colorsMap,
}: {
  value: number;
  labels: Record<number, string>;
  colorsMap: Record<number, string>;
}) {
  const bg = colorsMap[value] ?? colors.outline;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <AppText variant="labelSm" color={colors.onPrimary}>
        {labels[value] ?? '—'}
      </AppText>
    </View>
  );
}

function formatTimeHM(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.marginMobile,
    paddingVertical: spacing.md,
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.marginMobile,
    gap: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.sm,
  },
  tabBtn: {
    alignItems: 'center',
    minHeight: touchTargetMin,
    justifyContent: 'center',
  },
  tabIndicator: {
    width: '100%',
    height: 2,
    borderRadius: radius.full,
    backgroundColor: 'transparent',
    marginTop: 2,
  },
  tabIndicatorActive: {
    backgroundColor: colors.primary,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    ...shadow.card,
  },
  cardPressed: { opacity: 0.8 },
  cardBody: { flex: 1, minWidth: 0, gap: spacing.xs },
  cardText: { marginTop: 2 },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
    marginTop: spacing.xs,
  },
  queueSection: {
    marginHorizontal: spacing.marginMobile,
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  queueSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceContainer,
  },
  queueHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  queueListWrap: {
    padding: spacing.sm,
    gap: spacing.sm,
  },
  queueCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  queueCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  queueStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    gap: 4,
  },
  queueStatusActive: {
    backgroundColor: colors.primary,
  },
  queueStatusFailed: {
    backgroundColor: colors.errorContainer,
  },
  retryRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingVertical: 6,
    borderRadius: radius.sm,
    marginTop: 2,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  clearHistoryBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
});