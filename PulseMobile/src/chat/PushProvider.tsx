import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { usePathname, useRootNavigationState, useRouter } from 'expo-router';
import { onlineManager } from '@tanstack/react-query';
import { chatsApi, type ChatPush } from '../api/chats';
import { getSessionEpoch, onSessionEnding } from '../api/client';
import { workersApi } from '../api/workers';
import { useAuth } from '../store/auth';
import { getNotificationsModule, setupNotificationChannels } from '../utils/notifications';
import { prepareChatNavigation } from './navigation';
import { useToast } from '../components/ToastProvider';

let installation: Promise<string> | undefined;
export function installationId() {
  return installation ??= (async () => {
    const saved = await AsyncStorage.getItem('@pulse_installation_id');
    if (saved) return saved;
    const id = Crypto.randomUUID();
    await AsyncStorage.setItem('@pulse_installation_id',id);
    return id;
  })().catch(error => { installation = undefined; throw error; });
}
interface PushContext { enabled: boolean; enable: () => Promise<void> }
const Context = createContext<PushContext>({ enabled: false, enable: async () => {} });
export const useChatPush = () => useContext(Context);
export function PushProvider({ children }: { children: React.ReactNode }) {
  const { worker, status, sessionId } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const navigation = useRootNavigationState();
  const toast = useToast();
  const [enabled,setEnabled] = useState(false);
  const [intent,setIntent] = useState<{ id: string; chatId: string } | null>(null);
  const [wake,setWake] = useState(0);
  const owner = useRef({ epoch: getSessionEpoch(), ending: false });
  const registered = useRef('');
  const token = useRef<string | null>(null);
  const task = useRef<Promise<void> | null>(null);
  const consumed = useRef(new Set<string>());
  const routing = useRef(false);
  const current = () => !owner.current.ending && owner.current.epoch === getSessionEpoch();
  const register = async (nextToken: string) => {
    token.current = nextToken;
    if (task.current) { await task.current; if (!current() || registered.current === nextToken) return; }
    if (!worker || !current() || registered.current === nextToken) return;
    const job = (async () => {
      const id = await installationId();
      if (!current()) return;
      let deviceError: unknown;
      try { await chatsApi.device(id,nextToken); } catch (error) { deviceError = error; }
      if (!current()) return;
      await workersApi.updateFcmToken(worker.Id,nextToken);
      if (deviceError) throw deviceError;
      if (current()) { registered.current = nextToken; setEnabled(true); }
    })();
    task.current = job;
    try { await job; } finally { if (task.current === job) task.current = null; }
  };
  const enable = async (request = true) => {
    const notifications = getNotificationsModule();
    if (!notifications || Platform.OS !== 'android') {
      if (request) Alert.alert('Уведомления', 'Нужна Android development/release-сборка. Expo Go не поддерживает FCM.');
      return;
    }
    await setupNotificationChannels();
    let permission = await notifications.getPermissionsAsync();
    if (!current()) return;
    if (!permission.granted && request) permission = await notifications.requestPermissionsAsync();
    if (!permission.granted || !current()) return;
    const native = await notifications.getDevicePushTokenAsync();
    if (current() && typeof native.data === 'string') await register(native.data);
  };
  useEffect(() => {
    owner.current = { epoch: getSessionEpoch(), ending: false };
    if (status !== 'signedIn' || Platform.OS !== 'android') return;
    const notifications = getNotificationsModule();
    const receive = (response: import('expo-notifications').NotificationResponse | null) => {
      if (!current() || !response) return;
      const data = (response.notification.request.content.data ?? {}) as ChatPush;
      const id = data.eventId ?? response.notification.request.identifier;
      if (typeof data.chatId !== 'string' || !/^[\da-f-]{36}$/i.test(data.chatId) || consumed.current.has(id)) return;
      setIntent({ id,chatId: data.chatId });
    };
    const tokenSubscription = notifications?.addPushTokenListener(value => {
      if (current() && typeof value.data === 'string') void register(value.data).catch(() => {});
    });
    const responseSubscription = notifications?.addNotificationResponseReceivedListener(receive);
    receive(notifications?.getLastNotificationResponse() ?? null);
    void enable(false).catch(() => {});
    const networkStop = onlineManager.subscribe(online => {
      if (online && current()) void (token.current ? register(token.current) : enable(false)).catch(() => {});
    });
    const app = AppState.addEventListener('change', state => {
      if (state === 'active' && current()) { setWake(value => value+1); void enable(false).catch(() => {}); }
    });
    const endStop = onSessionEnding(async () => {
      owner.current.ending = true;
      setIntent(null); consumed.current.clear();
      // Await any preceding registration before revoking its result.
      await task.current?.catch(() => {});
      try {
        const id = await installationId();
        await chatsApi.revokeDevice(id).catch(() => {});
      } finally {
        await notifications?.unregisterForNotificationsAsync().catch(() => {});
        notifications?.clearLastNotificationResponse();
      }
    });
    return () => {
      owner.current.ending = true;
      tokenSubscription?.remove(); responseSubscription?.remove(); networkStop(); app.remove(); endStop();
    };
  }, [sessionId,status]);
  useEffect(() => {
    if (!intent || !navigation?.key || status !== 'signedIn' || routing.current || AppState.currentState !== 'active') return;
    routing.current = true;
    void (async () => {
      try {
        await chatsApi.detail(intent.chatId);
        if (!current()) return;
        while (current() && AppState.currentState !== 'active') await new Promise(resolve => setTimeout(resolve,100));
        if (!current()) return;
        if (!await prepareChatNavigation(current) || !current()) return;
        while (current() && AppState.currentState !== 'active') await new Promise(resolve => setTimeout(resolve,100));
        if (!current()) return;
        if (pathname !== `/chat/${intent.chatId}`) router.push({ pathname: '/chat/[id]', params: { id:intent.chatId } });
        consumed.current.add(intent.id);
        getNotificationsModule()?.clearLastNotificationResponse();
        setIntent(value => value?.id === intent.id ? null : value);
      } catch (error) {
        if (current()) {
          toast.error('Не удалось открыть чат', error instanceof Error ? error.message : 'Повторите переход из списка чатов');
          setIntent(null);
          getNotificationsModule()?.clearLastNotificationResponse();
        }
      } finally { routing.current = false; if (current()) setWake(value => value+1); }
    })();
  }, [intent,navigation?.key,status,wake,pathname]);
  return <Context.Provider value={{ enabled, enable: () => enable(true) }}>{children}</Context.Provider>;
}
