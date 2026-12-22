import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { ApiError, getSessionEpoch } from '../api/client';
import { chatsApi, type Chat, type Page, type SendMessage } from '../api/chats';
import { chatKeys, compareSequence, fetchRange, mergeMessages, textLength, type History } from './model';
import { subscribeChatEvents } from './bridge';
import { clearChatFiles, allowChatFiles, cleanPreviousChatFiles } from './files';
import { activeChatId, hasChatOverlay } from './navigation';
import { AppState } from 'react-native';

export interface Pending { request: SendMessage; createdAt: string; state: 'sending' | 'failed'; error?: string }
interface Room { draft: string; pending: Pending[] }
interface State {
  rooms: Record<string, Room>; denied: Set<string>;
  draft: (id: string, text: string) => void;
  send: (id: string, pending?: Pending) => Promise<void>;
  read: (id: string, sequence: string) => void;
  revoke: (id: string) => void;
  retryAccess: (id: string) => void;
  isDenied: (id: string) => boolean;
}
const Context = createContext<State | null>(null);
export const emptyRoom: Room = { draft: '', pending: [] };
export function ChatProvider({ children }: { children: React.ReactNode }) {
  const client = useQueryClient();
  const epoch = useRef(getSessionEpoch()).current;
  const alive = useRef(true);
  const current = () => alive.current && epoch === getSessionEpoch();
  const [rooms, setRooms] = useState<Record<string, Room>>({});
  const roomsRef = useRef(rooms);
  const [denied, setDenied] = useState(new Set<string>());
  const deniedRef = useRef(denied);
  const running = useRef(new Set<string>());
  const reads = useRef(new Map<string, { wanted: string; acknowledged: string; busy: boolean; timer?: ReturnType<typeof setTimeout> }>());
  const updateRoom = (id: string, update: (room: Room) => Room) => {
    if (!current()) return;
    const next = { ...roomsRef.current, [id]: update(roomsRef.current[id] ?? emptyRoom) };
    roomsRef.current = next; setRooms(next);
  };
  const updateChat = (id: string, update: (chat: Chat) => Chat) => {
    client.setQueryData<Chat>(chatKeys.detail(id), old => old ? update(old) : old);
    client.setQueriesData<InfiniteData<Page<Chat>>>({ queryKey: chatKeys.lists }, old => old ? {
      ...old, pages: old.pages.map(page => ({ ...page, Items: page.Items.map(chat => chat.Id === id ? update(chat) : chat) })),
    } : old);
  };
  const revoke = (id: string) => {
    if (!current()) return;
    deniedRef.current = new Set(deniedRef.current).add(id); setDenied(deniedRef.current);
    updateRoom(id, () => emptyRoom);
    void client.cancelQueries({ queryKey: chatKeys.detail(id) });
    void client.cancelQueries({ queryKey: chatKeys.history(id) });
    client.removeQueries({ queryKey: chatKeys.detail(id) });
    client.removeQueries({ queryKey: chatKeys.history(id) });
    client.setQueriesData<InfiniteData<Page<Chat>>>({ queryKey: chatKeys.lists }, old => old ? { ...old, pages: old.pages.map(page => ({ ...page, Items: page.Items.filter(chat => chat.Id !== id) })) } : old);
    clearChatFiles(epoch,id);
    const read = reads.current.get(id); clearTimeout(read?.timer); reads.current.delete(id);
  };
  useEffect(() => {
    alive.current = true;
    cleanPreviousChatFiles();
    const unsubscribe = subscribeChatEvents((name,event) => {
      if (!current() || !event) return;
      const id = event.chatId;
      if (name === 'ChatAccessChanged' && event.hasAccess === false) { revoke(id); return; }
      if (name === 'ChatAccessChanged' && event.hasAccess === true) {
        deniedRef.current = new Set(deniedRef.current); deniedRef.current.delete(id); setDenied(deniedRef.current);
      }
      void client.invalidateQueries({ queryKey: chatKeys.lists });
      void client.invalidateQueries({ queryKey: chatKeys.detail(id) });
      if (name !== 'ChatReadChanged') void client.invalidateQueries({ queryKey: chatKeys.history(id) });
    });
    const cacheStop = client.getQueryCache().subscribe(event => {
      if (!current() || event.type !== 'updated') return;
      const key = event.query.queryKey;
      if (key[0] !== 'chats') return;
      if (key[1] === 'detail' && event.query.state.status === 'success') allowChatFiles(epoch,String(key[2]));
      const error = event.query.state.error;
      if ((key[1] === 'detail' || key[1] === 'history') && error instanceof ApiError && [403,404].includes(error.status)) {
        if (!deniedRef.current.has(String(key[2]))) revoke(String(key[2]));
      }
      if (key[1] === 'history') {
        const id = String(key[2]);
        const history = event.query.state.data as History | undefined;
        const confirmed = new Set(history?.messages.map(message => message.ClientMessageId));
        if (roomsRef.current[id]?.pending.some(p => confirmed.has(p.request.clientMessageId))) {
          updateRoom(id, room => ({ ...room, pending: room.pending.filter(p => !confirmed.has(p.request.clientMessageId)) }));
        }
      }
    });
    return () => {
      alive.current = false; unsubscribe(); cacheStop();
      reads.current.forEach(read => clearTimeout(read.timer));
      clearChatFiles(epoch);
    };
  }, [client,epoch]);
  const send = async (id: string, retry?: Pending) => {
    if (!current() || deniedRef.current.has(id)) return;
    const text = roomsRef.current[id]?.draft ?? '';
    if (!retry && (!text.trim() || textLength(text) > 4096)) return;
    const pending: Pending = retry ?? { request: { clientMessageId: Crypto.randomUUID(), text, replyToMessageId: null, attachmentIds: [] }, createdAt: new Date().toISOString(), state: 'sending' };
    const key = pending.request.clientMessageId;
    if (running.current.has(key)) return;
    running.current.add(key);
    updateRoom(id, room => ({ draft: retry ? room.draft : '', pending: [...room.pending.filter(p => p.request.clientMessageId !== key), { ...pending, state: 'sending', error: undefined }] }));
    try {
      const message = await chatsApi.send(id,pending.request);
      if (!current() || deniedRef.current.has(id)) return;
      client.setQueryData<History>(chatKeys.history(id), old => old ? { ...old, messages: mergeMessages([...old.messages,message]) } : old);
      updateRoom(id, room => ({ ...room, pending: room.pending.filter(p => p.request.clientMessageId !== key) }));
      void client.invalidateQueries({ queryKey: chatKeys.detail(id) });
      void client.invalidateQueries({ queryKey: chatKeys.lists });
    } catch (error) {
      if (!current() || deniedRef.current.has(id)) return;
      if (error instanceof ApiError && [403,404].includes(error.status)) { revoke(id); return; }
      updateRoom(id, room => ({ ...room, pending: room.pending.map(p => p.request.clientMessageId === key ? { ...p, state: 'failed', error: error instanceof Error ? error.message : 'Не удалось отправить' } : p) }));
    } finally { running.current.delete(key); }
  };
  const read = (id: string, sequence: string) => {
    if (!current() || deniedRef.current.has(id)) return;
    const known = client.getQueryData<Chat>(chatKeys.detail(id))?.LastReadSequence ?? '0';
    const state = reads.current.get(id) ?? { wanted: known, acknowledged: known, busy: false };
    reads.current.set(id,state);
    if (compareSequence(sequence,state.wanted) > 0) state.wanted = sequence;
    if (state.busy || state.timer || compareSequence(state.wanted,state.acknowledged) <= 0) return;
    state.timer = setTimeout(async () => {
      state.timer = undefined;
      if (!current() || deniedRef.current.has(id) || activeChatId !== id || hasChatOverlay() || AppState.currentState !== 'active') return;
      state.busy = true;
      const position = state.wanted;
      try {
        const result = await chatsApi.read(id,position);
        if (!current() || deniedRef.current.has(id)) return;
        state.acknowledged = result.LastReadSequence;
        updateChat(id, chat => ({ ...chat, LastReadSequence: result.LastReadSequence, UnreadCount: result.UnreadCount }));
        void client.invalidateQueries({ queryKey: chatKeys.lists });
      } catch { /* Retry on the next visibility update, never in a tight loop. */ }
      finally { state.busy = false; }
      if (current() && compareSequence(state.wanted,position) > 0) read(id,state.wanted);
    },400);
  };
  return <Context.Provider value={{ rooms, denied, isDenied:id => deniedRef.current.has(id), draft: (id,text) => updateRoom(id, room => ({ ...room,draft:text })), send, read, revoke,
    retryAccess: id => { deniedRef.current = new Set(deniedRef.current); deniedRef.current.delete(id); setDenied(deniedRef.current); } }}>{children}</Context.Provider>;
}
export function useChatSession() { const value = useContext(Context); if (!value) throw new Error('Missing ChatProvider'); return value; }
export function useChatHistory(id: string) {
  const client = useQueryClient();
  const { denied } = useChatSession();
  return useQuery({ queryKey: chatKeys.history(id), enabled: !!id && !denied.has(id), retry: false,
    queryFn: ({ signal }) => fetchRange(before => chatsApi.history(id,before,signal), client.getQueryData<History>(chatKeys.history(id))?.oldest) });
}
