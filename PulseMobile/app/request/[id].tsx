import { useFetch } from '../../src/hooks/useFetch';
import React, { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from '../../src/components/AppText';
import { Monogram } from '../../src/components/Monogram';
import { ScreenLoader } from '../../src/components/Loading';
import { ClientPagedList } from '../../src/components/client/ClientPagedList';
import type { FilterDef } from '../../src/components/client/ClientPagedList';
import { ApiError } from '../../src/api/client';
import { requestsApi } from '../../src/api/requests';
import { experiencesApi } from '../../src/api/experiences';
import { ExperienceSort } from '../../src/api/types';
import type {
  ExperienceListElementDTO,
  RequestDetailsDTO,
} from '../../src/api/types';
import { colors, radius, spacing, shadow } from '../../src/theme/tokens';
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

const EXPERIENCE_SORTS = [
  { value: ExperienceSort.Date, label: 'По дате' },
  { value: ExperienceSort.StartTime, label: 'По времени начала' },
  { value: ExperienceSort.ReportState, label: 'По состоянию отчёта' },
];

const EXPERIENCE_FILTERS: FilterDef[] = [
  {
    key: 'reportState',
    title: 'Состояние отчёта',
    type: 'single',
    options: [
      { label: 'Без отчёта', value: 0 },
      { label: 'Не проверен', value: 1 },
      { label: 'Одобрен', value: 2 },
      { label: 'Отклонён', value: 3 },
    ],
  },
  { key: 'worker', title: 'Сотрудник', type: 'worker' },
  { key: 'period', title: 'Период', type: 'period' },
];

export default function RequestDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const requestId = Number(id);

  const { data: request, loading, error, errorObject, refetch: loadRequest } = useFetch(
    signal => requestsApi.getRequest(requestId, signal),
    ['requests', 'detail', requestId],
  );
  const sessionExpired = errorObject instanceof ApiError && errorObject.status === 401;

  const fetchExperiences = async (params: {
    page: number;
    search: string;
    sortField: number;
    sortAsc: boolean;
    filter: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<[ExperienceListElementDTO[], number]> => {
    const reportState = params.filter.reportState as number | null | undefined;
    const worker = params.filter.worker as { Id: number; Name: string } | null | undefined;
    const period = params.filter.period as { From?: string; To?: string } | null | undefined;
    const { Item1, Item2 } = await experiencesApi.getList({
      Page: params.page,
      PageEntityCount: 25,
      SortField: params.sortField as ExperienceSort,
      SortAscending: params.sortAsc,
      ExperienceFilter: {
        Request: { RequestId: requestId, Name: '' },
        ...(reportState != null ? { ReportState: reportState } : {}),
        ...(worker ? { Workers: [worker] } : {}),
        ...(period?.From ? { FromDate: period.From } : {}),
        ...(period?.To ? { ToDate: period.To } : {}),
        SearchText: params.search,
        SearchMode: 0,
      },
    }, params.signal);
    return [Item1, Item2];
  };

  if (loading && !request) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <AppHeader requestId={requestId} router={router} />
        <ScreenLoader label="Загрузка заявки…" />
      </SafeAreaView>
    );
  }

  if (!request) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <AppHeader requestId={requestId} router={router} />
        <View style={styles.center}>
          <MaterialCommunityIcons
            name={sessionExpired ? 'lock-alert-outline' : 'clipboard-alert-outline'}
            size={40}
            color={colors.error}
          />
          <AppText variant="bodyMd" color={colors.error} center style={styles.centerText}>
            {sessionExpired ? 'Сессия истекла. Войдите заново.' : error ?? 'Заявка не найдена'}
          </AppText>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => (sessionExpired ? router.replace('/login') : void loadRequest())}
            activeOpacity={0.8}
          >
            <AppText variant="labelLg" color={colors.onPrimary}>
              {sessionExpired ? 'Войти заново' : 'Повторить'}
            </AppText>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <AppHeader requestId={requestId} router={router} />

      <RequestInfoCard request={request} router={router} />

      <View style={styles.sectionRow}>
        <AppText variant="labelLg" color={colors.onSurface} weight="semibold">
          Выезды
        </AppText>
      </View>

      <ClientPagedList<ExperienceListElementDTO>
        key="experiences"
        noun="выезды"
        keyExtractor={(e, i) => String(e.ExperienceId ?? i)}
        renderItem={renderExperienceItem(router)}
        sorts={EXPERIENCE_SORTS}
        filters={EXPERIENCE_FILTERS}
        queryKey={['experiences', 'request', requestId]}
        fetcher={fetchExperiences}
      />
    </SafeAreaView>
  );
}

function AppHeader({ requestId, router }: { requestId: number; router: ReturnType<typeof useRouter> }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.backBtn}
        onPress={() => router.back()}
        activeOpacity={0.7}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <MaterialCommunityIcons name="chevron-left" size={28} color={colors.onSurface} />
      </TouchableOpacity>
      <AppText variant="titleMd" color={colors.onSurface} numberOfLines={1}>
        Заявка #{requestId}
      </AppText>
    </View>
  );
}

function RequestInfoCard({
  request,
  router,
}: {
  request: RequestDetailsDTO;
  router: ReturnType<typeof useRouter>;
}) {
  const [detailsExpanded, setDetailsExpanded] = useState(false);

  const clientName = request.Client?.Name ?? 'Клиент';
  const clientId = request.Client?.ClientId ?? null;

  const hasFunds = Boolean(trimmed(request.NecessaryFunds));
  const hasInternal = Boolean(trimmed(request.InternalInfo));
  const filesList = request.Files ?? [];
  const hasFiles = filesList.length > 0;
  const hasExtra = hasFunds || hasInternal || hasFiles;

  return (
    <View style={styles.topCardsWrap}>
      {/* Карточка клиента */}
      <View style={styles.clientCard}>
        <Monogram name={clientName} size={40} />
        <View style={styles.clientInfoBlock}>
          <AppText variant="caption" color={colors.onSurfaceVariant} style={styles.clientCategoryLabel}>
            Клиент
          </AppText>
          <AppText variant="titleSm" color={colors.onSurface} numberOfLines={1}>
            {clientName}
          </AppText>
        </View>

        {clientId != null && (
          <TouchableOpacity
            style={styles.clientNavBtn}
            onPress={() => router.push(`/client/${clientId}`)}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <AppText variant="labelSm" color={colors.primary} weight="semibold">
              К клиенту
            </AppText>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Карточка заявки */}
      <View style={styles.requestCard}>
        <View style={styles.reasonSection}>
          <AppText variant="caption" color={colors.onSurfaceVariant} style={styles.fieldHeading}>
            ПРИЧИНА ЗАЯВКИ
          </AppText>
          <AppText variant="bodyMd" color={colors.onSurface} style={styles.reasonText}>
            {trimmed(request.ReasonRequest) || '—'}
          </AppText>
        </View>

        {hasExtra && (
          <>
            {detailsExpanded && (
              <View style={styles.extraDetailsWrap}>
                <View style={styles.infoDivider} />

                {hasFunds && (
                  <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="wallet-outline" size={18} color={colors.onSurfaceVariant} style={styles.detailIcon} />
                    <View style={styles.detailTextWrap}>
                      <AppText variant="caption" color={colors.onSurfaceVariant} style={styles.fieldHeading}>
                        НЕОБХОДИМЫЕ СРЕДСТВА
                      </AppText>
                      <AppText variant="bodyMd" color={colors.onSurface}>
                        {request.NecessaryFunds!}
                      </AppText>
                    </View>
                  </View>
                )}

                {hasInternal && (
                  <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="information-outline" size={18} color={colors.onSurfaceVariant} style={styles.detailIcon} />
                    <View style={styles.detailTextWrap}>
                      <AppText variant="caption" color={colors.onSurfaceVariant} style={styles.fieldHeading}>
                        ВНУТРЕННЯЯ ИНФОРМАЦИЯ
                      </AppText>
                      <AppText variant="bodyMd" color={colors.onSurface}>
                        {request.InternalInfo!}
                      </AppText>
                    </View>
                  </View>
                )}

                {hasFiles && (
                  <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="paperclip" size={18} color={colors.onSurfaceVariant} style={styles.detailIcon} />
                    <View style={styles.detailTextWrap}>
                      <AppText variant="caption" color={colors.onSurfaceVariant} style={styles.fieldHeading}>
                        ФАЙЛЫ ({filesList.length})
                      </AppText>
                      <View style={styles.fileList}>
                        {filesList.slice(0, 3).map((f) => (
                          <View key={f.DocumentId} style={styles.fileRow}>
                            <MaterialCommunityIcons name="file-document-outline" size={15} color={colors.secondary} />
                            <AppText variant="bodySm" color={colors.secondary} numberOfLines={1} style={styles.fileName}>
                              {f.Title}{f.Extension ? `.${f.Extension}` : ''}
                            </AppText>
                          </View>
                        ))}
                        {filesList.length > 3 && (
                          <AppText variant="caption" color={colors.onSurfaceVariant}>
                            и ещё {filesList.length - 3} файл(ов)
                          </AppText>
                        )}
                      </View>
                    </View>
                  </View>
                )}
              </View>
            )}

            <TouchableOpacity
              style={styles.toggleDetailsBtn}
              onPress={() => setDetailsExpanded((prev) => !prev)}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons
                name={detailsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.primary}
              />
              <AppText variant="labelSm" color={colors.primary} weight="semibold">
                {detailsExpanded ? 'Скрыть детали' : 'Подробнее о заявке'}
              </AppText>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

function trimmed(value: string | null | undefined): string {
  return typeof value === 'string' && value.trim() ? value.trim() : '';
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.marginMobile,
    paddingVertical: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  topCardsWrap: {
    marginHorizontal: spacing.marginMobile,
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  clientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    ...shadow.card,
  },
  clientInfoBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  clientCategoryLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.05,
    fontSize: 11,
  },
  clientNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.surfaceContainerLow,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  requestCard: {
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    ...shadow.card,
    gap: spacing.sm,
  },
  reasonSection: {
    gap: 4,
  },
  fieldHeading: {
    textTransform: 'uppercase',
    letterSpacing: 0.05,
    fontSize: 11,
  },
  reasonText: {
    lineHeight: 20,
  },
  extraDetailsWrap: {
    gap: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  detailIcon: {
    marginTop: 2,
  },
  detailTextWrap: {
    flex: 1,
    gap: 2,
  },
  infoDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  fileList: {
    gap: 4,
    marginTop: 2,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  fileName: {
    flex: 1,
  },
  toggleDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: spacing.xs,
    paddingBottom: 2,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.marginMobile,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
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
});