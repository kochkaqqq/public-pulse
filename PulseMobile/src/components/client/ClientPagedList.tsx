import { useChatWindow } from '../../chat/useChatWindow';
import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import { useAuth } from '../../store/auth';
import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AppText } from '../AppText';
import { Spinner } from '../Loading';
import { WorkerPickerModal } from '../WorkerPickerModal';
import { ClientPickerModal } from '../ClientPickerModal';
import { CalendarModal } from '../CalendarModal';
import { ApiError } from '../../api/client';
import { colors, radius, spacing, touchTargetMin } from '../../theme/tokens';
import { fontFamily } from '../../theme/fonts';
import { formatDateShort, toIsoLocal } from '../../utils/date';

export interface SingleOptionDef {
  key: string;
  title: string;
  type: 'single';
  options: { label: string; value: number | boolean | null }[];
}

export interface WorkerDef {
  key: string;
  title: string;
  type: 'worker';
}

export interface ClientDef {
  key: string;
  title: string;
  type: 'client';
}

export interface PeriodDef {
  key: string;
  title: string;
  type: 'period';
}

export type FilterDef = SingleOptionDef | WorkerDef | ClientDef | PeriodDef;

export interface SortDef {
  value: number;
  label: string;
}

export interface PageParams {
  page: number;
  search: string;
  sortField: number;
  sortAsc: boolean;
  /** Raw filter values keyed by FilterDef.key (null/undefined => not applied). */
  filter: Record<string, unknown>;
  signal?: AbortSignal;
}

export interface ClientPagedListProps<T> {
  /** Noun used for empty/error texts (e.g. "заявки"). */
  noun: string;
  queryKey: QueryKey;
  fetcher: (params: PageParams) => Promise<[T[], number]>;
  keyExtractor: (item: T, index: number) => string;
  renderItem: (item: T) => React.ReactElement;
  sorts: SortDef[];
  filters: FilterDef[];
  /** Filters applied on mount (e.g. a default worker). */
  initialFilter?: Record<string, unknown>;
}

const PAGE_SIZE = 25;

export function ClientPagedList<T>({
  noun,
  queryKey,
  fetcher,
  keyExtractor,
  renderItem,
  sorts,
  filters,
  initialFilter,
}: ClientPagedListProps<T>) {
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState(sorts[0]?.value ?? 0);
  const [sortAsc, setSortAsc] = useState(false);
  const [filter, setFilter] = useState<Record<string, unknown>>(initialFilter ?? {});
  const [toolbar, setToolbar] = useState<'sort' | 'filter' | null>(null);

  const { status } = useAuth();
  const queryResult = useInfiniteQuery({
    queryKey: [...queryKey, 'infinite', { searchQuery, sortField, sortAsc, filter }],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => fetcher({
      page: pageParam, search: searchQuery, sortField, sortAsc, filter, signal,
    }),
    getNextPageParam: (last, pages) => pages.reduce((sum, page) => sum + page[0].length, 0) < last[1]
      && last[0].length > 0 ? pages.length + 1 : undefined,
    enabled: status === 'signedIn',
  });
  const seen = new Set<string>();
  const items = (queryResult.data?.pages.flatMap(page => page[0]) ?? []).filter((item, index) => {
    const key = keyExtractor(item, index);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const total = queryResult.data?.pages[0]?.[1] ?? 0;
  const initialLoading = queryResult.isPending && queryResult.fetchStatus === 'fetching';
  const refreshing = queryResult.isRefetching && !queryResult.isFetchingNextPage;
  const loadingMore = queryResult.isFetchingNextPage;
  const error = queryResult.error?.message ?? (queryResult.fetchStatus === 'paused' && !queryResult.data ? 'Нет подключения к сети. Повторите после подключения.' : null);
  const sessionExpired = queryResult.error instanceof ApiError && queryResult.error.status === 401;
  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);
  const handleRefresh = () => { void queryResult.refetch(); };
  const handleEndReached = () => {
    if (!queryResult.isFetching && queryResult.hasNextPage) void queryResult.fetchNextPage();
  };

  const activeFilterCount = Object.values(filter).filter((v) => v != null).length;
  const sortLabel = sorts.find((s) => s.value === sortField)?.label ?? 'Сортировка';

  const toolbarRow = (
    <View style={styles.toolbar}>
      <View style={styles.searchField}>
        <MaterialCommunityIcons name="magnify" size={20} color={colors.onSurfaceVariant} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Поиск…"
          placeholderTextColor={colors.outlineVariant}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialCommunityIcons name="close-circle" size={18} color={colors.onSurfaceVariant} />
          </TouchableOpacity>
        )}
      </View>

      <TouchableOpacity style={styles.toolBtn} onPress={() => setToolbar('filter')} activeOpacity={0.75}>
        {activeFilterCount > 0 ? (
          <View style={styles.filterBadge}>
            <AppText variant="labelSm" color={colors.onPrimary}>
              {activeFilterCount}
            </AppText>
          </View>
        ) : (
          <MaterialCommunityIcons name="filter-variant" size={18} color={colors.primary} />
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.toolBtn} onPress={() => setToolbar('sort')} activeOpacity={0.75}>
        <MaterialCommunityIcons name="sort" size={18} color={colors.primary} />
        <AppText variant="labelMd" color={colors.primary} numberOfLines={1} style={styles.toolLabel}>
          {sortLabel}
        </AppText>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      {toolbarRow}
      <FlatList
        data={items}
        keyExtractor={keyExtractor}
        renderItem={({ item }) => renderItem(item)}
        contentContainerStyle={[styles.listContent, items.length === 0 && styles.emptyContent]}
        ListEmptyComponent={
          initialLoading ? null : (
            <View style={styles.empty}>
              <MaterialCommunityIcons name="inbox-outline" size={40} color={colors.onSurfaceVariant} />
              <AppText variant="bodyMd" color={colors.onSurfaceVariant} center style={styles.emptyText}>
                {Object.values(filter).some((v) => v != null) || query.trim()
                  ? 'Ничего не найдено'
                  : `${noun[0].toUpperCase()}${noun.slice(1)} не найдены`}
              </AppText>
            </View>
          )
        }
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.4}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListFooterComponent={
          loadingMore ? (
            <View style={styles.footer}>
              <Spinner size="small" />
            </View>
          ) : null
        }
      />

      {initialLoading ? (
        <View style={styles.loaderOverlay}>
          <Spinner size="large" />
        </View>
      ) : null}

      {error !== null && items.length === 0 ? (
        <View style={styles.errorBlock}>
          <MaterialCommunityIcons
            name={sessionExpired ? 'lock-alert-outline' : 'alert-circle-outline'}
            size={40}
            color={colors.error}
          />
          <AppText variant="bodyMd" color={colors.error} center style={styles.emptyText}>
            {sessionExpired ? 'Сессия истекла. Войдите заново.' : error}
          </AppText>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => (sessionExpired ? router.replace('/login') : handleRefresh())}
            activeOpacity={0.8}
          >
            <AppText variant="labelLg" color={colors.onPrimary}>
              {sessionExpired ? 'Войти заново' : 'Повторить'}
            </AppText>
          </TouchableOpacity>
        </View>
      ) : null}

      <SortSheet
        visible={toolbar === 'sort'}
        sorts={sorts}
        field={sortField}
        ascending={sortAsc}
        onPickField={(v) => {
          setSortField(v);
          setToolbar(null);
        }}
        onToggleAsc={() => setSortAsc((v) => !v)}
        onClose={() => setToolbar(null)}
      />

      <FilterSheet
        visible={toolbar === 'filter'}
        filters={filters}
        value={filter}
        onApply={(next) => {
          setFilter(next);
          setToolbar(null);
        }}
        onClose={() => setToolbar(null)}
      />
    </View>
  );
}

/* ------------------------------------------------------------------- *
 * Sort bottom sheet                                                   *
 * ------------------------------------------------------------------- */
function SortSheet({
  visible,
  sorts,
  field,
  ascending,
  onPickField,
  onToggleAsc,
  onClose,
}: {
  visible: boolean;
  sorts: SortDef[];
  field: number;
  ascending: boolean;
  onPickField: (v: number) => void;
  onToggleAsc: () => void;
  onClose: () => void;
}) {
  useChatWindow(visible,onClose);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <SafeAreaView style={styles.sheet} edges={['bottom']}>
        <View style={styles.sheetHandle} />
        <View style={styles.sheetHeader}>
          <AppText variant="titleMd" color={colors.onSurface}>
            Сортировка
          </AppText>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialCommunityIcons name="close" size={24} color={colors.onSurfaceVariant} />
          </TouchableOpacity>
        </View>
        {sorts.map((s) => {
          const active = s.value === field;
          return (
            <TouchableOpacity key={s.value} style={styles.optionRow} activeOpacity={0.7} onPress={() => onPickField(s.value)}>
              <AppText variant="bodyMd" color={active ? colors.primary : colors.onSurface} weight={active ? 'semibold' : 'regular'}>
                {s.label}
              </AppText>
              {active && <MaterialCommunityIcons name="check" size={20} color={colors.primary} />}
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity style={styles.optionRow} activeOpacity={0.7} onPress={onToggleAsc}>
          <View>
            <AppText variant="bodyMd" color={colors.onSurface}>
              Направление
            </AppText>
            <AppText variant="bodySm" color={colors.onSurfaceVariant}>
              {ascending ? 'По возрастанию (А–Я, старые → новые)' : 'По убыванию (Я–А, новые → старые)'}
            </AppText>
          </View>
          <MaterialCommunityIcons
            name={ascending ? 'sort-ascending' : 'sort-descending'}
            size={20}
            color={colors.primary}
          />
        </TouchableOpacity>
      </SafeAreaView>
    </Modal>
  );
}

/* ------------------------------------------------------------------- *
 * Filter bottom sheet                                                 *
 * ------------------------------------------------------------------- */
type Draft = Record<string, unknown>;

function FilterSheet({
  visible,
  filters,
  value,
  onApply,
  onClose,
}: {
  visible: boolean;
  filters: FilterDef[];
  value: Record<string, unknown>;
  onApply: (next: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  useChatWindow(visible,onClose);
  const [draft, setDraft] = useState<Draft>(value);
  const [pickerKey, setPickerKey] = useState<string | null>(null);
  const [calKey, setCalKey] = useState<string | null>(null);
  const [calSide, setCalSide] = useState<'from' | 'to'>('from');

  useEffect(() => {
    if (visible) {
      setDraft(value);
      setPickerKey(null);
      setCalKey(null);
    }
  }, [visible, value]);

  const set = (key: string, next: unknown) => setDraft((d) => ({ ...d, [key]: next }));

  const workerDef = filters.find((f) => f.type === 'worker') as WorkerDef | undefined;
  const clientDef = filters.find((f) => f.type === 'client') as ClientDef | undefined;
  const periodDef = filters.find((f) => f.type === 'period') as PeriodDef | undefined;
  const workerValue = workerDef
    ? (draft[workerDef.key] as { Id: number; Name: string } | null | undefined)
    : undefined;
  const clientValue = clientDef
    ? (draft[clientDef.key] as { ClientId: number; Name: string } | null | undefined)
    : undefined;
  const calPeriod = calKey
    ? (draft[calKey] as { From?: string; To?: string } | null | undefined)
    : undefined;
  const calValue = calKey
    ? calSide === 'from'
      ? calPeriod?.From
        ? new Date(calPeriod.From)
        : new Date()
      : calPeriod?.To
      ? new Date(calPeriod.To)
      : new Date()
    : new Date();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <SafeAreaView style={styles.sheet} edges={['bottom']}>
        <View style={styles.sheetHandle} />
        <View style={styles.sheetHeader}>
          <AppText variant="titleMd" color={colors.onSurface}>
            Фильтры
          </AppText>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialCommunityIcons name="close" size={24} color={colors.onSurfaceVariant} />
          </TouchableOpacity>
        </View>

        {filters.map((f) => {
          if (f.type === 'single') {
            return (
              <View key={f.key} style={styles.filterSection}>
                <AppText variant="labelLg" color={colors.onSurface}>
                  {f.title}
                </AppText>
                {f.options.map((opt) => {
                  const active = draft[f.key] === opt.value;
                  return (
                    <TouchableOpacity
                      key={String(opt.value)}
                      style={styles.optionRow}
                      activeOpacity={0.7}
                      onPress={() => set(f.key, active ? null : opt.value)}
                    >
                      <AppText variant="bodyMd" color={active ? colors.primary : colors.onSurface} weight={active ? 'semibold' : 'regular'}>
                        {opt.label}
                      </AppText>
                      {active && <MaterialCommunityIcons name="check" size={20} color={colors.primary} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            );
          }

          if (f.type === 'worker') {
            const active = workerValue != null;
            return (
              <View key={f.key} style={styles.filterSection}>
                <AppText variant="labelLg" color={colors.onSurface}>
                  {f.title}
                </AppText>
                <TouchableOpacity style={styles.optionRow} activeOpacity={0.7} onPress={() => set(f.key, null)}>
                  <AppText variant="bodyMd" color={!active ? colors.primary : colors.onSurface} weight={!active ? 'semibold' : 'regular'}>
                    Все сотрудники
                  </AppText>
                  {!active && <MaterialCommunityIcons name="check" size={20} color={colors.primary} />}
                </TouchableOpacity>
                <TouchableOpacity style={styles.optionRow} activeOpacity={0.7} onPress={() => setPickerKey(f.key)}>
                  <MaterialCommunityIcons name="account-circle-outline" size={20} color={colors.onSurfaceVariant} />
                  <View style={styles.optionBody}>
                    <AppText variant="bodyMd" color={active ? colors.primary : colors.onSurface} weight={active ? 'semibold' : 'regular'}>
                      {active ? workerValue!.Name : 'Выбрать сотрудника…'}
                    </AppText>
                    <AppText variant="bodySm" color={colors.onSurfaceVariant}>
                      {active ? 'тап для смены' : 'откроется список'}
                    </AppText>
                  </View>
                  {active && <MaterialCommunityIcons name="check" size={20} color={colors.primary} />}
                </TouchableOpacity>
              </View>
            );
          }

          if (f.type === 'client') {
            const active = clientValue != null;
            return (
              <View key={f.key} style={styles.filterSection}>
                <AppText variant="labelLg" color={colors.onSurface}>
                  {f.title}
                </AppText>
                <TouchableOpacity style={styles.optionRow} activeOpacity={0.7} onPress={() => set(f.key, null)}>
                  <AppText variant="bodyMd" color={!active ? colors.primary : colors.onSurface} weight={!active ? 'semibold' : 'regular'}>
                    Все клиенты
                  </AppText>
                  {!active && <MaterialCommunityIcons name="check" size={20} color={colors.primary} />}
                </TouchableOpacity>
                <TouchableOpacity style={styles.optionRow} activeOpacity={0.7} onPress={() => setPickerKey(f.key)}>
                  <MaterialCommunityIcons name="account-circle-outline" size={20} color={colors.onSurfaceVariant} />
                  <View style={styles.optionBody}>
                    <AppText variant="bodyMd" color={active ? colors.primary : colors.onSurface} weight={active ? 'semibold' : 'regular'}>
                      {active ? clientValue!.Name : 'Выбрать клиента…'}
                    </AppText>
                    <AppText variant="bodySm" color={colors.onSurfaceVariant}>
                      {active ? 'тап для смены' : 'откроется список'}
                    </AppText>
                  </View>
                  {active && <MaterialCommunityIcons name="check" size={20} color={colors.primary} />}
                </TouchableOpacity>
              </View>
            );
          }

          const period = draft[f.key] as { From?: string; To?: string } | null | undefined;
          return (
            <View key={f.key} style={styles.filterSection}>
              <AppText variant="labelLg" color={colors.onSurface}>
                {f.title}
              </AppText>
              <View style={styles.periodRow}>
                <TouchableOpacity style={styles.periodBtn} activeOpacity={0.7} onPress={() => { setCalKey(f.key); setCalSide('from'); }}>
                  <AppText variant="labelMd" color={period?.From ? colors.onSurface : colors.onSurfaceVariant}>
                    С: {period?.From ? formatDateShort(new Date(period.From)) : '—'}
                  </AppText>
                </TouchableOpacity>
                <TouchableOpacity style={styles.periodBtn} activeOpacity={0.7} onPress={() => { setCalKey(f.key); setCalSide('to'); }}>
                  <AppText variant="labelMd" color={period?.To ? colors.onSurface : colors.onSurfaceVariant}>
                    По: {period?.To ? formatDateShort(new Date(period.To)) : '—'}
                  </AppText>
                </TouchableOpacity>
                {(period?.From || period?.To) && (
                  <TouchableOpacity onPress={() => set(f.key, null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <MaterialCommunityIcons name="close-circle" size={18} color={colors.onSurfaceVariant} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}

        <View style={styles.filterActions}>
          <TouchableOpacity style={styles.actionBtn} onPress={() => setDraft({})} activeOpacity={0.8}>
            <AppText variant="labelLg" color={colors.primary}>
              Сбросить
            </AppText>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.applyBtn]} onPress={() => onApply(draft)} activeOpacity={0.85}>
            <AppText variant="labelLg" color={colors.onPrimary}>
              Применить
            </AppText>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {workerDef && (
        <WorkerPickerModal
          visible={pickerKey !== null}
          value={pickerKey === workerDef.key ? (workerValue?.Id ?? null) : null}
          onChange={(id, name) => {
            if (pickerKey === null) return;
            set(pickerKey, id === null ? null : { Id: id, Name: name ?? '' });
            setPickerKey(null);
          }}
          onClose={() => setPickerKey(null)}
        />
      )}

      {clientDef && (
        <ClientPickerModal
          visible={pickerKey !== null}
          value={pickerKey === clientDef.key ? (clientValue?.ClientId ?? null) : null}
          onChange={(id, name) => {
            if (pickerKey === null) return;
            set(pickerKey, id === null ? null : { ClientId: id, Name: name ?? '' });
            setPickerKey(null);
          }}
          onClose={() => setPickerKey(null)}
        />
      )}

      {periodDef && (
        <CalendarModal
          visible={calKey !== null}
          value={calValue}
          onClose={() => setCalKey(null)}
          onSelect={(d) => {
            if (calKey === null) return;
            const current = calPeriod ?? {};
            set(calKey, calSide === 'from' ? { ...current, From: toIsoLocal(d) } : { ...current, To: toIsoLocal(d) });
            setCalKey(null);
          }}
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.marginMobile,
    paddingVertical: spacing.sm,
  },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    paddingVertical: spacing.sm,
    color: colors.onSurface,
    fontFamily: fontFamily.regular,
    fontSize: 15,
    lineHeight: 20,
  },
  toolBtn: {
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  toolLabel: { flexShrink: 1, maxWidth: 90 },
  filterBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  listContent: { padding: spacing.marginMobile, gap: spacing.md, flexGrow: 1 },
  emptyContent: { flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl },
  emptyText: { marginTop: spacing.md },
  footer: { paddingVertical: spacing.lg, alignItems: 'center' },
  loaderOverlay: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  errorBlock: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    padding: spacing.xxl,
  },
  retryBtn: {
    minHeight: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    marginTop: spacing.lg,
  },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(18,28,40,0.4)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.marginMobile,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: touchTargetMin,
    paddingVertical: spacing.sm,
  },
  optionBody: { flex: 1 },
  filterSection: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  periodBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  filterActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  actionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surfaceCard,
  },
  applyBtn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
});