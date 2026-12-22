import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { chatsApi } from '../../src/api/chats';
import { getSessionEpoch } from '../../src/api/client';
import { useAuth } from '../../src/store/auth';
import { AppText } from '../../src/components/AppText';
import { ActionRow } from '../../src/components/ActionRow';
import { BottomSheet } from '../../src/components/BottomSheet';
import { useToast } from '../../src/components/ToastProvider';
import { chatKeys } from '../../src/chat/model';
import { ChatButton, ChatError, styles, time } from '../../src/chat/ui';
import { useChatPush } from '../../src/chat/PushProvider';
import { colors, spacing } from '../../src/theme/tokens';

export default function Chats() {
  const router = useRouter();
  const [compose,setCompose] = useState(false);
  const push = useChatPush();
  const toast = useToast();
  const list = useInfiniteQuery({ queryKey:chatKeys.lists, initialPageParam:undefined as string | undefined,
    queryFn:({ pageParam,signal }) => chatsApi.list(pageParam,signal), getNextPageParam:page => page.NextCursor ?? undefined });
  return <SafeAreaView style={styles.screen} edges={['top']}>
    <View style={styles.header}><AppText variant="headlineLg" style={{ flex:1 }}>Чаты</AppText><ChatButton title="Написать" onPress={() => setCompose(true)} /></View>
    {!push.enabled && <ChatButton title="Включить уведомления" onPress={() => { void push.enable().catch(error => toast.error('Уведомления',String(error))); }} />}
    {list.isPending && <ActivityIndicator style={{ padding:24 }} />}
    {list.isError && <ChatError error={list.error} retry={() => { void list.refetch(); }} />}
    <FlatList data={list.data?.pages.flatMap(page => page.Items) ?? []} keyExtractor={chat => chat.Id} refreshing={list.isRefetching} onRefresh={() => { void list.refetch(); }}
      ListEmptyComponent={!list.isPending && !list.isError ? <AppText center style={{ padding:24 }}>Пока нет чатов. Начните переписку.</AppText> : null}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.push({ pathname:'/chat/[id]',params:{ id:item.Id } })} style={styles.row}>
        <View style={styles.horizontal}><AppText weight="semibold" numberOfLines={1} style={{ flex:1 }}>{item.Title}</AppText><AppText variant="caption">{item.LastMessage ? time(item.LastMessage.CreatedAt) : ''}</AppText></View>
        <View style={styles.horizontal}><AppText variant="bodySm" numberOfLines={1} style={{ flex:1 }}>{item.LastMessage?.Preview || 'Нет сообщений'}</AppText>{item.UnreadCount > 0 && <View style={styles.badge}><AppText color="white" variant="caption">{item.UnreadCount}</AppText></View>}</View>
      </Pressable>}
      ListFooterComponent={list.hasNextPage ? <ChatButton title={list.isFetchingNextPage ? 'Загрузка…' : 'Показать ещё'} disabled={list.isFetchingNextPage} onPress={() => { void list.fetchNextPage(); }} /> : null} />
    <NewDirect visible={compose} close={() => setCompose(false)} />
  </SafeAreaView>;
}
function NewDirect({ visible,close }: { visible:boolean; close:()=>void }) {
  const [search,setSearch] = useState('');
  const [debounced,setDebounced] = useState('');
  const [busy,setBusy] = useState(false);
  const { adminId } = useAuth();
  const router = useRouter(); const client = useQueryClient(); const toast = useToast();
  useEffect(() => { const timer = setTimeout(() => setDebounced(search),250); return () => clearTimeout(timer); },[search]);
  const users = useInfiniteQuery({ queryKey:chatKeys.users(debounced), enabled:visible, initialPageParam:undefined as string | undefined,
    queryFn:({ pageParam,signal }) => chatsApi.users(debounced,pageParam,signal), getNextPageParam:page => page.NextCursor ?? undefined });
  const select = async (peer:number) => {
    const epoch = getSessionEpoch(); setBusy(true);
    try {
      const chat = await chatsApi.direct(peer);
      if (epoch !== getSessionEpoch()) return;
      client.setQueryData(chatKeys.detail(chat.Id),chat); void client.invalidateQueries({ queryKey:chatKeys.lists });
      close(); router.push({ pathname:'/chat/[id]',params:{ id:chat.Id } });
    } catch (error) { if (epoch === getSessionEpoch()) toast.error('Не удалось открыть диалог',String(error)); }
    finally { if (epoch === getSessionEpoch()) setBusy(false); }
  };
  return (
    <BottomSheet visible={visible} title="Новый диалог" onClose={close}>
      <TextInput
        style={[styles.input, directStyles.search]}
        value={search}
        onChangeText={setSearch}
        placeholder="Имя пользователя"
        placeholderTextColor={colors.onSurfaceVariant}
        accessibilityLabel="Поиск пользователя"
      />
      <FlatList
        style={directStyles.list}
        keyboardShouldPersistTaps="handled"
        data={users.data?.pages.flatMap(page => page.Items).filter(user => user.AdminId !== adminId) ?? []}
        keyExtractor={user => String(user.AdminId)}
        ItemSeparatorComponent={() => <View style={directStyles.separator} />}
        renderItem={({ item }) => (
          <ActionRow
            title={item.DisplayName}
            icon={item.IsManagement ? 'account-tie-outline' : 'account-outline'}
            accessibilityLabel={`${item.DisplayName}, ${item.IsManagement ? 'менеджер' : 'сотрудник'}`}
            disabled={busy}
            onPress={() => { void select(item.AdminId); }}
          />
        )}
        ListHeaderComponent={users.isError
          ? <ChatError error={users.error} retry={() => { void users.refetch(); }} />
          : null}
        ListEmptyComponent={users.isError ? null : users.isPending
          ? <ActivityIndicator color={colors.primary} style={directStyles.status} />
          : <AppText color={colors.onSurfaceVariant} style={directStyles.status}>Пользователи не найдены</AppText>}
        ListFooterComponent={users.hasNextPage
          ? <ChatButton title="Показать ещё" disabled={users.isFetchingNextPage} onPress={() => { void users.fetchNextPage(); }} />
          : null}
      />
    </BottomSheet>
  );
}

const directStyles = StyleSheet.create({
  search: { marginBottom: spacing.md },
  list: { flexGrow: 0, flexShrink: 1 },
  separator: { height: spacing.sm },
  status: { paddingVertical: spacing.lg },
});
