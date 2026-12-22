import React, { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import { useAuth } from '../store/auth';
import { getValidAccessToken } from '../api/client';
import { API_BASE_URL } from '../config';
import { isTransientError, retryDelay } from './policy';
import { affectedFamilies, subscribeDataChanges } from './changes';
import { attachChatConnection, emitChatEvent } from '../chat/bridge';
import type { ChatEvent } from '../api/chats';

function SessionQueries({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: (attempt, error) => attempt < 1 && isTransientError(error),
      },
      mutations: { retry: false },
    },
  }));

  useEffect(() => {
    let disposed = false;
    const pendingFamilies = new Set<string>();
    let invalidateTimer: ReturnType<typeof setTimeout> | undefined;
    const invalidate = (family: string) => {
      affectedFamilies(family).forEach(value => pendingFamilies.add(value));
      if (invalidateTimer) return;
      invalidateTimer = setTimeout(() => {
        invalidateTimer = undefined;
        const families = [...pendingFamilies];
        pendingFamilies.clear();
        void client.invalidateQueries({ predicate: query => families.includes(String(query.queryKey[0])) });
      }, 150);
    };
    const unsubscribe = subscribeDataChanges(invalidate);
    const refresh = () => { void client.invalidateQueries(); };
    const connection = new HubConnectionBuilder()
      .withUrl(`${API_BASE_URL.replace(/\/$/, '')}/hubs/pulse`, {
        accessTokenFactory: async () => await getValidAccessToken() ?? '',
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(LogLevel.Error)
      .build();
    const detachChat = attachChatConnection(connection);
    for (const name of ['ChatChanged', 'ChatReadChanged', 'ChatAccessChanged']) {
      connection.on(name, (event: ChatEvent) => { if (!disposed) emitChatEvent(name,event); });
    }
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    focusManager.setFocused(AppState.currentState === 'active');
    const scheduleStart = (error?: unknown) => {
      if (disposed || retryTimer || !isTransientError(error)) return;
      retryTimer = setTimeout(() => { retryTimer = undefined; void start(); }, retryDelay(failures++));
    };
    const start = async () => {
      if (disposed || status !== 'signedIn' || AppState.currentState !== 'active' || !onlineManager.isOnline()) return;
      if (connection.state !== HubConnectionState.Disconnected) return;
      try {
        await connection.start();
        if (!disposed) { failures = 0; refresh(); }
      } catch (error) {
        scheduleStart(error);
      }
    };
    connection.on('ReceiveEntityChange', (event: { entityType?: string }) => {
      if (!disposed && event.entityType) invalidate(event.entityType);
    });
    connection.onreconnected(() => { failures = 0; refresh(); });
    connection.onclose(scheduleStart);

    const appSubscription = AppState.addEventListener('change', state => {
      focusManager.setFocused(state === 'active');
      if (state === 'active') { clearTimeout(retryTimer); retryTimer = undefined; refresh(); void start(); }
      else { void connection.stop(); }
    });
    const updateNetwork = (state: Network.NetworkState) => {
      if (disposed) return;
      const online = state.isConnected !== false && state.isInternetReachable !== false;
      const wasOnline = onlineManager.isOnline();
      onlineManager.setOnline(online);
      if (online && !wasOnline) { clearTimeout(retryTimer); retryTimer = undefined; refresh(); void start(); }
      if (!online) void connection.stop();
    };
    const networkSubscription = Network.addNetworkStateListener(updateNetwork);
    void Network.getNetworkStateAsync().then(updateNetwork).catch(() => {});
    if (status === 'signedIn') void start();
    return () => {
      disposed = true;
      detachChat();
      clearTimeout(retryTimer);
      clearTimeout(invalidateTimer);
      unsubscribe();
      appSubscription.remove();
      networkSubscription.remove();
      void connection.stop();
      void client.cancelQueries();
      client.clear();
    };
  }, [client, status]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** A fresh in-memory cache for every login, even for the same worker. */
export function MobileQueryProvider({ children }: { children: React.ReactNode }) {
  const { sessionId } = useAuth();
  return <SessionQueries key={sessionId}>{children}</SessionQueries>;
}
