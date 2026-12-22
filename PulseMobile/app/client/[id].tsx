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
import { CollapsibleInfoCard } from '../../src/components/CollapsibleInfoCard';
import { ClientPagedList } from '../../src/components/client/ClientPagedList';
import type { FilterDef } from '../../src/components/client/ClientPagedList';
import { ApiError } from '../../src/api/client';
import { clientsApi } from '../../src/api/clients';
import { requestsApi } from '../../src/api/requests';
import { experiencesApi } from '../../src/api/experiences';
import { RequestSort, ExperienceSort } from '../../src/api/types';
import type {
  ClientDetailsDTO,
  ExperienceListElementDTO,
  RequestListElementDTO,
} from '../../src/api/types';
import { colors, radius, spacing, shadow, touchTargetMin } from '../../src/theme/tokens';
import { formatDateTimeShort } from '../../src/utils/date';

const STATUS_LABELS: Record<number, string> = {
  0: 'Нет',
  1: 'Завершён',
  2: 'Отложен',
  3: 'В работе',
};

const STATUS_COLORS: Record<number, string> = {
  0: colors.outline,
  1: colors.success,
  2: colors.amber,
  3: colors.primary,
};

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

const REQUEST_SORTS = [
  { value: RequestSort.Date, label: 'По дате' },
  { value: RequestSort.ReasonRequest, label: 'По причине' },
  { value: RequestSort.Status, label: 'По статусу' },
];

const REQUEST_FILTERS: FilterDef[] = [
  {
    key: 'status',
    title: 'Статус',
    type: 'single',
    options: [
      { label: 'Завершён', value: 1 },
      { label: 'Отложен', value: 2 },
      { label: 'В работе', value: 3 },
    ],
  },
  { key: 'period', title: 'Период', type: 'period' },
];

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

export default function ClientDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const clientId = Number(id);

  const { data: client, loading, error, errorObject, refetch: loadClient } = useFetch(
    signal => clientsApi.getClient(clientId, signal),
    ['clients', 'detail', clientId],
  );
  const sessionExpired = errorObject instanceof ApiError && errorObject.status === 401;
  const [tab, setTab] = useState<'requests' | 'experiences'>('requests');

  const fetchRequests = async (params: {
    page: number;
    search: string;
    sortField: number;
    sortAsc: boolean;
    filter: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<[RequestListElementDTO[], number]> => {
    const status = params.filter.status as number | null | undefined;
    const period = params.filter.period as { From?: string; To?: string } | null | undefined;
    const { Item1, Item2 } = await requestsApi.getList({
      Page: params.page,
      PageEntitiesCount: 25,
      SortField: params.sortField as RequestSort,
      SortAscending: params.sortAsc,
      RequestFilter: {
        ClientId: clientId,
        ...(status != null ? { Status: status } : {}),
        ...(period?.From ? { FromDate: period.From } : {}),
        ...(period?.To ? { ToDate: period.To } : {}),
        SearchText: params.search,
        SearchMode: 0,
      },
    }, params.signal);
    return [Item1, Item2];
  };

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
        Client: client ? { ClientId: client.ClientId, Name: client.Name } : null,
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

  if (loading && !client) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <AppHeader name={null} clientId={clientId} router={router} />
        <ScreenLoader label="Загрузка клиента…" />
      </SafeAreaView>
    );
  }

  if (!client) {
    return (
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <AppHeader name={null} clientId={clientId} router={router} />
        <View style={styles.center}>
          <MaterialCommunityIcons
            name={sessionExpired ? 'lock-alert-outline' : 'account-alert-outline'}
            size={40}
            color={colors.error}
          />
          <AppText variant="bodyMd" color={colors.error} center style={styles.centerText}>
            {sessionExpired ? 'Сессия истекла. Войдите заново.' : error ?? 'Клиент не найден'}
          </AppText>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => (sessionExpired ? router.replace('/login') : void loadClient())}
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
      <AppHeader name={client.Name} clientId={clientId} router={router} />

      <ClientInfoCard client={client} router={router} />

      <View style={styles.tabsRow}>
        <TabButton
          active={tab === 'requests'}
          label="Заявки"
          onPress={() => setTab('requests')}
        />
        <TabButton
          active={tab === 'experiences'}
          label="Выезды"
          onPress={() => setTab('experiences')}
        />
      </View>

      {tab === 'requests' ? (
        <ClientPagedList<RequestListElementDTO>
          key="requests"
          noun="заявки"
          keyExtractor={(r, i) => String(r.RequestId ?? i)}
          renderItem={renderRequestItem(router)}
          sorts={REQUEST_SORTS}
          filters={REQUEST_FILTERS}
          queryKey={['requests', 'client', clientId]}
          fetcher={fetchRequests}
        />
      ) : (
        <ClientPagedList<ExperienceListElementDTO>
          key="experiences"
          noun="выезды"
          keyExtractor={(e, i) => String(e.ExperienceId ?? i)}
          renderItem={renderExperienceItem(router)}
          sorts={EXPERIENCE_SORTS}
          filters={EXPERIENCE_FILTERS}
          queryKey={['experiences', 'client', clientId]}
          fetcher={fetchExperiences}
        />
      )}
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

function ClientInfoCard({
  client,
  router,
}: {
  client: ClientDetailsDTO;
  router: ReturnType<typeof useRouter>;
}) {
  const rows: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; value: string | null }[] = [
    { icon: 'map-marker-outline', label: 'Адрес', value: client.Address || null },
    { icon: 'account-outline', label: 'Контакт', value: client.Contact || null },
    { icon: 'email-outline', label: 'Email', value: client.Email || null },
    { icon: 'phone-outline', label: 'Телефон', value: client.Phone || null },
    { icon: 'calendar-outline', label: 'Создан', value: client.CreatedDate ? formatDateTimeShort(new Date(client.CreatedDate)) : null },
  ];

  const header = (
    <View style={styles.infoHeader}>
      <Monogram name={client.Name} size={48} />
      <View style={styles.infoTitleBlock}>
        <AppText variant="titleMd" color={colors.onSurface} numberOfLines={2}>
          {client.Name}
        </AppText>
        {client.Parent ? (
          <TouchableOpacity
            style={styles.parentRow}
            onPress={() => router.push(`/client/${client.Parent!.ClientId}`)}
            activeOpacity={0.6}
          >
            <MaterialCommunityIcons name="link-variant" size={14} color={colors.secondary} />
            <AppText variant="bodySm" color={colors.secondary} numberOfLines={1}>
              Родитель: {client.Parent.Name}
            </AppText>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );

  const body = (
    <>
      <View style={styles.infoDivider} />

      {rows.map((row) =>
        row.value ? (
          <View key={row.label} style={styles.infoRow}>
            <MaterialCommunityIcons name={row.icon} size={18} color={colors.onSurfaceVariant} />
            <AppText variant="bodySm" color={colors.onSurfaceVariant} style={styles.infoLabel}>
              {row.label}
            </AppText>
            <AppText variant="bodyMd" color={colors.onSurface} style={styles.infoValue}>
              {row.value}
            </AppText>
          </View>
        ) : null
      )}

      {client.Children && client.Children.length > 0 ? (
        <View style={styles.childrenBlock}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant}>
            Дочерние клиенты
          </AppText>
          {client.Children.map((child) => (
            <TouchableOpacity
              key={child.ClientId}
              style={styles.childRow}
              onPress={() => router.push(`/client/${child.ClientId}`)}
              activeOpacity={0.6}
            >
              <AppText variant="bodyMd" color={colors.secondary} numberOfLines={1}>
                {child.Name}
              </AppText>
              <MaterialCommunityIcons name="chevron-right" size={18} color={colors.outline} />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </>
  );

  return <CollapsibleInfoCard style={styles.infoCard} header={header} body={body} />;
}

function AppHeader({ name, clientId, router }: { name: string | null; clientId: number; router: ReturnType<typeof useRouter> }) {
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
      <View style={styles.headerTitle}>
        <AppText variant="titleMd" color={colors.onSurface} numberOfLines={1}>
          {name ?? 'Клиент'}
        </AppText>
        <AppText variant="caption" color={colors.onSurfaceVariant}>
          #{clientId}
        </AppText>
      </View>
    </View>
  );
}

function renderRequestItem(router: ReturnType<typeof useRouter>) {
  return (item: RequestListElementDTO) => (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push(`/request/${item.RequestId}`)}
    >
      <View style={styles.cardBody}>
        <AppText variant="bodySm" color={colors.onSurfaceVariant}>
          {item.Date ? formatDateTimeShort(new Date(item.Date)) : '—'}
        </AppText>
        {!!item.ReasonRequest && (
          <AppText variant="bodyMd" color={colors.onSurface} numberOfLines={2} style={styles.cardText}>
            {item.ReasonRequest}
          </AppText>
        )}
        <StatusBadge value={item.Status ?? 0} labels={STATUS_LABELS} colorsMap={STATUS_COLORS} />
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.outline} />
    </Pressable>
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
  headerTitle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.marginMobile,
    gap: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.sm,
  },
  infoCard: {
    marginHorizontal: spacing.marginMobile,
    marginBottom: spacing.md,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  infoTitleBlock: { flex: 1, minWidth: 0 },
  parentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  infoDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  infoLabel: { width: 76, flexShrink: 0 },
  infoValue: { flex: 1 },
  childrenBlock: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 4,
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