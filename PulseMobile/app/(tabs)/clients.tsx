import { useChatWindow } from '../../src/chat/useChatWindow';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useAuth } from '../../src/store/auth';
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
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from '../../src/components/AppText';
import { Monogram } from '../../src/components/Monogram';
import { ScreenLoader, Spinner } from '../../src/components/Loading';
import { ApiError } from '../../src/api/client';
import { clientsApi } from '../../src/api/clients';
import { ClientSort } from '../../src/api/types';
import type { ClientListElementDTO } from '../../src/api/types';
import { colors, radius, spacing, shadow, touchTargetMin } from '../../src/theme/tokens';
import { fontFamily } from '../../src/theme/fonts';

const PAGE_SIZE = 25;

const SORT_FIELDS: { value: ClientSort; label: string }[] = [
  { value: ClientSort.CreatedDate, label: 'По дате' },
  { value: ClientSort.Name, label: 'По имени' },
  { value: ClientSort.Address, label: 'По адресу' },
  { value: ClientSort.Contact, label: 'По контакту' },
];

export default function ClientsScreen() {
  const router = useRouter();

  const [sortField, setSortField] = useState<ClientSort>(ClientSort.CreatedDate);
  const [sortAsc, setSortAsc] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);

  const [query, setQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const { status } = useAuth();
  const result = useInfiniteQuery({
    queryKey: ['clients', 'infinite', { sortField, sortAsc, searchQuery }],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => clientsApi.getList({
      Page: pageParam, PageEntitiesCount: PAGE_SIZE, SortField: sortField,
      SortAscending: sortAsc, ClientFilter: { Name: searchQuery },
    }, signal),
    getNextPageParam: (last, pages) => pages.reduce((sum, page) => sum + page.Item1.length, 0) < last.Item2
      && last.Item1.length > 0 ? pages.length + 1 : undefined,
    enabled: status === 'signedIn',
  });
  const seen = new Set<number>();
  const items = (result.data?.pages.flatMap(page => page.Item1) ?? []).filter(item => {
    if (seen.has(item.ClientId)) return false;
    seen.add(item.ClientId);
    return true;
  });
  const total = result.data?.pages[0]?.Item2 ?? 0;
  const initialLoading = result.isPending && result.fetchStatus === 'fetching';
  const refreshing = result.isRefetching && !result.isFetchingNextPage;
  const loadingMore = result.isFetchingNextPage;
  const error = result.error?.message ?? (result.fetchStatus === 'paused' && !result.data ? 'Нет подключения к сети. Повторите после подключения.' : null);
  const sessionExpired = result.error instanceof ApiError && result.error.status === 401;
  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);
  const handleRefresh = () => { void result.refetch(); };
  const handleEndReached = () => {
    if (!result.isFetching && result.hasNextPage) void result.fetchNextPage();
  };

  const sortLabel = SORT_FIELDS.find((f) => f.value === sortField)?.label ?? 'По дате';

  const pickField = (value: ClientSort) => {
    if (value !== sortField) {
      setSortField(value);
      setSortOpen(false);
    }
  };

  const renderHeader = () => (
    <View style={styles.controls}>
      <View style={styles.titleRow}>
        <AppText variant="headlineMd" color={colors.onSurface}>
          Клиенты
        </AppText>
        {total > 0 && (
          <AppText variant="bodySm" color={colors.onSurfaceVariant}>
            {total}
          </AppText>
        )}
        <View style={styles.sortWrap}>
          <TouchableOpacity
            style={styles.sortBtn}
            onPress={() => setSortOpen(true)}
            activeOpacity={0.75}
          >
            <MaterialCommunityIcons name="sort" size={18} color={colors.primary} />
            <AppText variant="labelMd" color={colors.primary}>
              {sortLabel}
            </AppText>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchField}>
          <MaterialCommunityIcons name="magnify" size={20} color={colors.onSurfaceVariant} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск по имени клиента"
            placeholderTextColor={colors.outlineVariant}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => setQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="close-circle" size={18} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );

  const renderItem = ({ item }: { item: ClientListElementDTO }) => (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push(`/client/${item.ClientId}`)}
    >
      <Monogram name={item.Name} size={40} />
      <View style={styles.cardBody}>
        <View style={styles.cardTitleRow}>
          <AppText variant="labelLg" color={colors.onSurface} numberOfLines={1} style={styles.cardTitle}>
            {item.Name}
          </AppText>
          {item.IsArchive && (
            <View style={styles.archiveBadge}>
              <AppText variant="labelSm" color={colors.onPrimary}>
                Архив
              </AppText>
            </View>
          )}
        </View>
        {!!item.Contact && (
          <AppText variant="bodySm" color={colors.onSurfaceVariant} numberOfLines={1}>
            {item.Contact}
          </AppText>
        )}
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.outline} />
    </Pressable>
  );

  if (initialLoading && items.length === 0) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        {renderHeader()}
        <ScreenLoader label="Загрузка клиентов…" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      {renderHeader()}

      {error !== null && items.length === 0 ? (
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
            onPress={() => (sessionExpired ? router.replace('/login') : void result.refetch())}
            activeOpacity={0.8}
          >
            <AppText variant="labelLg" color={colors.onPrimary}>
              {sessionExpired ? 'Войти заново' : 'Повторить'}
            </AppText>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.ClientId)}
          contentContainerStyle={[styles.listContent, items.length === 0 && styles.emptyContent]}
          renderItem={renderItem}
          ListEmptyComponent={
            <View style={styles.empty}>
              <MaterialCommunityIcons name="account-group" size={40} color={colors.onSurfaceVariant} />
              <AppText variant="bodyMd" color={colors.onSurfaceVariant} center style={styles.centerText}>
                {query.trim() ? 'Ничего не найдено' : 'Клиенты не найдены'}
              </AppText>
            </View>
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
      )}

      <SortModal
        visible={sortOpen}
        field={sortField}
        ascending={sortAsc}
        onPickField={pickField}
        onToggleAsc={() => setSortAsc((v) => !v)}
        onClose={() => setSortOpen(false)}
      />
    </SafeAreaView>
  );
}

/* ------------------------------------------------------------------- *
 * Sort selector bottom sheet                                            *
 * ------------------------------------------------------------------- */
function SortModal({
  visible,
  field,
  ascending,
  onPickField,
  onToggleAsc,
  onClose,
}: {
  visible: boolean;
  field: ClientSort;
  ascending: boolean;
  onPickField: (field: ClientSort) => void;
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

        {SORT_FIELDS.map((option) => {
          const active = option.value === field;
          return (
            <TouchableOpacity
              key={option.value}
              style={styles.optionRow}
              activeOpacity={0.7}
              onPress={() => onPickField(option.value)}
            >
              <AppText
                variant="bodyMd"
                color={active ? colors.primary : colors.onSurface}
                weight={active ? 'semibold' : 'regular'}
              >
                {option.label}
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  controls: {
    paddingHorizontal: spacing.marginMobile,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchRow: {
    marginTop: spacing.md,
  },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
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
    fontSize: 16,
    lineHeight: 22,
  },
  sortWrap: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
  },
  listContent: {
    padding: spacing.marginMobile,
    gap: spacing.md,
    flexGrow: 1,
  },
  emptyContent: { flexGrow: 1 },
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
  cardBody: { flex: 1, minWidth: 0 },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: { flexShrink: 1 },
  archiveBadge: {
    backgroundColor: colors.onSurfaceVariant,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  footer: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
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
  // sort modal
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(18,28,40,0.4)',
  },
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
});