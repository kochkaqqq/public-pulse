import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View, type ViewToken } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { chatsApi, type ChatMessage } from '../../src/api/chats';
import { ApiError, getSessionEpoch } from '../../src/api/client';
import { useAuth } from '../../src/store/auth';
import { AppText } from '../../src/components/AppText';
import { useToast } from '../../src/components/ToastProvider';
import { emptyRoom, useChatHistory, useChatSession, type Pending } from '../../src/chat/ChatProvider';
import { chatKeys, compareSequence, mergeMessages, textLength, type History } from '../../src/chat/model';
import { ChatButton, ChatError, day, styles, time } from '../../src/chat/ui';
import { colors, radius, spacing, touchTargetMin } from '../../src/theme/tokens';
import { hasChatOverlay, setVisibleChat, subscribeOverlays } from '../../src/chat/navigation';
import { installationId, useChatPush } from '../../src/chat/PushProvider';
import { setActiveChat } from '../../src/chat/bridge';
import { openChatAttachment } from '../../src/chat/files';

type Row = { key:string; message?:ChatMessage; pending?:Pending };
export default function ChatScreen() {
  const params = useLocalSearchParams<{ id:string }>();
  const id = params.id;
  const router = useRouter(); const client = useQueryClient(); const toast = useToast();
  const { adminId } = useAuth(); const session = useChatSession(); const push = useChatPush();
  const denied = session.denied.has(id);
  const detail = useQuery({ queryKey:chatKeys.detail(id),queryFn:({ signal }) => chatsApi.detail(id,signal),enabled:!!id && !denied,retry:false });
  const history = useChatHistory(id);
  const room = session.rooms[id] ?? emptyRoom;
  const [focused,setFocused] = useState(false);
  const [appActive,setAppActive] = useState(AppState.currentState === 'active');
  const [overlay,setOverlay] = useState(hasChatOverlay());
  const [older,setOlder] = useState(false);
  const [newMessages,setNewMessages] = useState(false);
  const [muteBusy,setMuteBusy] = useState(false);
  const list = useRef<FlatList<Row>>(null);
  const bottom = useRef(true);
  const visibleSequence = useRef<string | null>(null);
  const newest = useRef<string | null>(null);
  useEffect(() => { visibleSequence.current = null; newest.current = null; bottom.current = true; setNewMessages(false); },[id]);
  const readable = focused && appActive && !overlay && !denied;
  const latest = useRef({ readable,read:session.read,id }); latest.current = { readable,read:session.read,id };
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); },[id]));
  useEffect(() => {
    const app = AppState.addEventListener('change',state => setAppActive(state === 'active'));
    const stop = subscribeOverlays(() => setOverlay(hasChatOverlay()));
    return () => { app.remove(); stop(); };
  },[]);
  useEffect(() => {
    if (!readable) return;
    setVisibleChat(id);
    let installation:string | undefined; let active = true;
    const heartbeat = async () => {
      if (!active) return;
      installation = await installationId();
      if (active && push.enabled) await setActiveChat(installation,id);
    };
    void heartbeat().catch(() => {});
    const interval = setInterval(() => { void heartbeat().catch(() => {}); },20_000);
    const receipts = setInterval(() => { if (visibleSequence.current && latest.current.readable) latest.current.read(id,visibleSequence.current); },600);
    return () => { active = false; setVisibleChat(null); clearInterval(interval); clearInterval(receipts); if (installation) void setActiveChat(installation,null).catch(() => {}); };
  },[id,readable,push.enabled]);
  const viewable = useRef(({ viewableItems }: { viewableItems:ViewToken<Row>[] }) => {
    const values = viewableItems.filter(item => item.isViewable).flatMap(item => item.item.message ? [item.item.message.Sequence] : []);
    visibleSequence.current = values.sort(compareSequence).at(-1) ?? null;
    if (latest.current.readable && visibleSequence.current) latest.current.read(latest.current.id,visibleSequence.current);
  }).current;
  const rows: Row[] = [
    ...(history.data?.messages ?? []).map(message => ({ key:message.Id,message })),
    ...room.pending.map(pending => ({ key:pending.request.clientMessageId,pending })),
  ].reverse();
  useEffect(() => {
    const last = history.data?.messages.at(-1)?.Sequence ?? null;
    if (last && newest.current && compareSequence(last,newest.current) > 0) {
      if (bottom.current) requestAnimationFrame(() => list.current?.scrollToOffset({ offset:0,animated:true }));
      else setNewMessages(true);
    }
    newest.current = last;
  },[history.data]);
  const loadOlder = async () => {
    const data = history.data; if (!data?.oldest || older) return;
    const epoch = getSessionEpoch(); setOlder(true);
    try {
      const page = await chatsApi.history(id,data.oldest);
      if (epoch !== getSessionEpoch() || session.isDenied(id)) return;
      client.setQueryData<History>(chatKeys.history(id),current => current ? { messages:mergeMessages([...page.Items,...current.messages]),hasOlder:page.HasOlder,oldest:page.OldestSequence } : current);
    } catch (error) {
      if (epoch !== getSessionEpoch()) return;
      if (error instanceof ApiError && [403,404].includes(error.status)) session.revoke(id);
      else toast.error('История',String(error));
    }
    finally { if (epoch === getSessionEpoch()) setOlder(false); }
  };
  const mute = async () => {
    if (!detail.data || muteBusy) return;
    const epoch = getSessionEpoch(); setMuteBusy(true);
    try {
      await chatsApi.preferences(id,!detail.data.IsMuted);
      if (epoch !== getSessionEpoch()) return;
      void client.invalidateQueries({ queryKey:chatKeys.detail(id) }); void client.invalidateQueries({ queryKey:chatKeys.lists });
    } catch (error) { if (epoch === getSessionEpoch()) toast.error('Уведомления',String(error)); }
    finally { if (epoch === getSessionEpoch()) setMuteBusy(false); }
  };
  const back = () => router.canGoBack() ? router.back() : router.replace('/chats');
  if (denied) return <SafeAreaView style={styles.screen}><ChatButton title="‹ Назад" onPress={back} /><AppText center>Чат недоступен. Данные удалены с устройства.</AppText><ChatButton title="Проверить доступ" onPress={() => session.retryAccess(id)} /></SafeAreaView>;
  const draftLength = textLength(room.draft);
  const sendDisabled = !room.draft.trim() || draftLength > 4096;
  return <SafeAreaView style={styles.screen} edges={['top','bottom']}><KeyboardAvoidingView style={{ flex:1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <View style={styles.header}><ChatButton title="‹" onPress={back} /><View style={{ flex:1 }}><AppText weight="semibold" numberOfLines={1}>{detail.data?.Title ?? 'Чат'}</AppText>{detail.data && <AppText variant="caption">Участников: {detail.data.MemberCount}</AppText>}</View>{detail.data && <ChatButton title={detail.data.IsMuted ? 'Вкл. звук' : 'Без звука'} disabled={muteBusy} onPress={() => { void mute(); }} />}</View>
    {(detail.isPending || history.isPending) && <ActivityIndicator style={{ padding:16 }} />}
    {detail.isError && <ChatError error={detail.error} retry={() => { void detail.refetch(); }} />}
    {history.isError && <ChatError error={history.error} retry={() => { void history.refetch(); }} />}
    <FlatList ref={list} inverted data={rows} keyExtractor={row => row.key} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      maintainVisibleContentPosition={{ minIndexForVisible:0,autoscrollToTopThreshold:60 }}
      contentContainerStyle={{ padding:12,flexGrow:1 }} onViewableItemsChanged={viewable} viewabilityConfig={{ itemVisiblePercentThreshold:50,minimumViewTime:150 }}
      onScroll={event => { bottom.current = event.nativeEvent.contentOffset.y < 70; if (bottom.current) setNewMessages(false); }} scrollEventThrottle={100}
      ListEmptyComponent={!history.isPending && !history.isError ? <AppText center style={{ padding:24 }}>Начните переписку</AppText> : null}
      ListFooterComponent={history.data?.hasOlder ? <ChatButton title={older ? 'Загрузка…' : 'Загрузить предыдущие'} disabled={older} onPress={() => { void loadOlder(); }} /> : null}
      renderItem={({ item,index }) => {
        const message = item.message; const pending = item.pending;
        const own = !!pending || message?.Author.AdminId === adminId;
        const created = message?.CreatedAt ?? pending!.createdAt;
        const next = rows[index+1]; const priorDate = next?.message?.CreatedAt ?? next?.pending?.createdAt;
        return <View>
          {(!priorDate || day(created) !== day(priorDate)) && <AppText center variant="caption" style={{ margin:12 }}>{day(created)}</AppText>}
          <View style={{ alignSelf:own ? 'flex-end' : 'flex-start',maxWidth:'88%',marginVertical:4,padding:12,borderRadius:14,backgroundColor:own ? colors.surfaceContainer : colors.surfaceCard,gap:4 }}>
            {!own && <AppText variant="labelSm" color={colors.primary}>{message?.Author.DisplayName}</AppText>}
            {message?.DeletedAt ? <AppText color={colors.onSurfaceVariant}>Сообщение удалено</AppText> : <>
              {message?.ReplyTo && <View style={{ borderLeftWidth:2,borderLeftColor:colors.primary,paddingLeft:8 }}><AppText variant="labelSm">{message.ReplyTo.Author.DisplayName}</AppText><AppText variant="caption" numberOfLines={2}>{message.ReplyTo.IsDeleted ? 'Сообщение удалено' : message.ReplyTo.Preview}</AppText></View>}
              {!!(message?.Text ?? pending?.request.text) && <AppText selectable>{message?.Text ?? pending?.request.text}</AppText>}
              {message?.Attachments.map(file => <ChatButton key={file.Id} title={`↓ ${file.FileName}`} onPress={() => {
                const epoch = getSessionEpoch();
                void openChatAttachment(id,file).catch(async error => {
                  if (epoch !== getSessionEpoch()) return;
                  if (error instanceof ApiError && [403,404].includes(error.status)) {
                    try { await chatsApi.detail(id); }
                    catch (accessError) {
                      if (epoch === getSessionEpoch() && accessError instanceof ApiError && [403,404].includes(accessError.status)) { session.revoke(id); return; }
                    }
                  }
                  if (epoch === getSessionEpoch()) toast.error('Файл',String(error));
                });
              }} />)}
            </>}
            <AppText variant="caption" color={colors.onSurfaceVariant}>{time(created)}{message?.EditedAt ? ' · изменено' : ''}{pending?.state === 'sending' ? ' · отправка…' : ''}</AppText>
            {pending?.state === 'failed' && <><AppText variant="caption" color={colors.error}>{pending.error || 'Не отправлено'}</AppText><ChatButton title="Повторить" disabled={!detail.data?.Permissions.CanSend} onPress={() => { void session.send(id,pending); }} /></>}
          </View>
        </View>;
      }} />
    {newMessages && <ChatButton title="Новые сообщения ↓" onPress={() => { list.current?.scrollToOffset({ offset:0,animated:true }); bottom.current = true; setNewMessages(false); }} />}
    <ChatButton title="Обновить" onPress={() => { void detail.refetch(); void history.refetch(); }} />
    {detail.data?.Permissions.CanSend ? <View style={composerStyles.container}>
      <View style={styles.horizontal}>
        <TextInput
          multiline
          value={room.draft}
          onChangeText={text => session.draft(id,text)}
          placeholder="Сообщение"
          accessibilityLabel="Сообщение"
          style={[styles.input, composerStyles.input]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Отправить"
          accessibilityState={{ disabled: sendDisabled }}
          disabled={sendDisabled}
          onPress={() => { void session.send(id); }}
          style={({ pressed }) => [
            composerStyles.sendButton,
            pressed && composerStyles.sendPressed,
            sendDisabled && composerStyles.sendDisabled,
          ]}
        >
          <MaterialCommunityIcons name="send" size={22} color={colors.onPrimary} accessible={false} />
        </Pressable>
      </View>
      <AppText variant="caption" color={draftLength > 4096 ? colors.error : colors.onSurfaceVariant}>
        {draftLength} / 4096
      </AppText>
    </View> : detail.data && <AppText center style={{ padding:16 }}>Чат доступен только для чтения</AppText>}
  </KeyboardAvoidingView></SafeAreaView>;
}

const composerStyles = StyleSheet.create({
  container: { padding: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, minHeight: touchTargetMin, maxHeight: 140 },
  sendButton: {
    alignSelf: 'flex-end',
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendPressed: { backgroundColor: colors.primaryDeep },
  sendDisabled: { opacity: 0.5 },
});
