import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from '../../src/components/AppText';
import { ClientPagedList } from '../../src/components/client/ClientPagedList';
import type { FilterDef } from '../../src/components/client/ClientPagedList';
import { requestsApi } from '../../src/api/requests';
import { RequestSort } from '../../src/api/types';
import type { RequestListElementDTO } from '../../src/api/types';
import { colors, radius, spacing, shadow } from '../../src/theme/tokens';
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
  { key: 'client', title: 'Клиент', type: 'client' },
  { key: 'period', title: 'Период', type: 'period' },
];

async function fetchRequests(params: {
  page: number;
  search: string;
  sortField: number;
  sortAsc: boolean;
  filter: Record<string, unknown>;
  signal?: AbortSignal;
}): Promise<[RequestListElementDTO[], number]> {
  const status = params.filter.status as number | null | undefined;
  const client = params.filter.client as { ClientId: number; Name: string } | null | undefined;
  const period = params.filter.period as { From?: string; To?: string } | null | undefined;
  const { Item1, Item2 } = await requestsApi.getList({
    Page: params.page,
    PageEntitiesCount: 25,
    SortField: params.sortField as RequestSort,
    SortAscending: params.sortAsc,
    RequestFilter: {
      ...(client ? { ClientId: client.ClientId } : {}),
      ...(status != null ? { Status: status } : {}),
      ...(period?.From ? { FromDate: period.From } : {}),
      ...(period?.To ? { ToDate: period.To } : {}),
      SearchText: params.search,
      SearchMode: 0,
    },
  }, params.signal);
  return [Item1, Item2];
}

export default function RequestsScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <AppText variant="headlineMd" color={colors.onSurface}>
          Заявки
        </AppText>
      </View>

      <ClientPagedList<RequestListElementDTO>
        key="requests"
        queryKey={['requests', 'list']}
        noun="заявки"
        keyExtractor={(r, i) => String(r.RequestId ?? i)}
        renderItem={renderRequestItem(router)}
        sorts={REQUEST_SORTS}
        filters={REQUEST_FILTERS}
        fetcher={fetchRequests}
      />
    </SafeAreaView>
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
        <StatusBadge value={item.Status ?? 0} labels={STATUS_LABELS} colorsMap={STATUS_COLORS} />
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.marginMobile,
    paddingVertical: spacing.md,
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