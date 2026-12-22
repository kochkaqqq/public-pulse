import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../config';
import { authApi } from '../api/auth';
import { setAuthSession, getSessionEpoch, registerSessionExpired, registerTokenPersist, tokenAdminId, prepareSessionEnd } from '../api/client';
import type { WorkerDTO } from '../api/types';

export interface AuthState {
  adminId: number | null;
  sessionId: number;
  apiKey: string | null;
  worker: WorkerDTO | null;
  status: 'loading' | 'signedIn' | 'signedOut';
  login: (apiKey: string) => Promise<WorkerDTO>;
  logout: () => Promise<void>;
}

let authStorageOperation: Promise<unknown> = Promise.resolve();
function writeAuthStorage(action: () => Promise<void>) {
  const next = authStorageOperation.catch(() => {}).then(action);
  authStorageOperation = next;
  return next;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [sessionId, setSessionId] = useState(0);
  const [adminId, setAdminId] = useState<number | null>(null);
  const ending = React.useRef(false);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [worker, setWorker] = useState<WorkerDTO | null>(null);
  const [status, setStatus] = useState<AuthState['status']>('loading');

  const logout = useCallback(async () => {
    if (ending.current) return;
    ending.current = true;
    await prepareSessionEnd();
    // Invalidate immediately so in-flight queue commands cannot run while storage is clearing.
    setAuthSession(null);
    setAdminId(null);
    setSessionId(value => value + 1);
    setApiKey(null); setWorker(null); setStatus('signedOut');
    try {
      await writeAuthStorage(() => AsyncStorage.multiRemove([
        STORAGE_KEYS.apiKey, STORAGE_KEYS.worker, STORAGE_KEYS.accessToken, STORAGE_KEYS.refreshToken,
      ]));
    } finally { ending.current = false; }
  }, []);

  /* On start: restore the JWT session; session validity is checked lazily
     by the first API call (401 -> refresh -> logout on failure). */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [accessToken, refreshToken, savedWorker, savedApiKey] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.accessToken),
        AsyncStorage.getItem(STORAGE_KEYS.refreshToken),
        AsyncStorage.getItem(STORAGE_KEYS.worker),
        AsyncStorage.getItem(STORAGE_KEYS.apiKey),
      ]);
      if (cancelled) return;
      if (accessToken && refreshToken) {
        setAuthSession({ accessToken, refreshToken });
        setAdminId(tokenAdminId(accessToken));
        setSessionId(value => value + 1);
        setApiKey(savedApiKey);
        setWorker(savedWorker ? (JSON.parse(savedWorker) as WorkerDTO) : null);
        setStatus('signedIn');
      } else {
        setStatus('signedOut');
      }
    })();
    registerSessionExpired(() => {
      void logout();
    });
    // Persist every rotated token pair so a restarted app restores a token that is
    // still valid instead of the previously rotated (now revoked) one.
    registerTokenPersist((next: { accessToken: string; refreshToken: string }) => {
      const epoch = getSessionEpoch();
      return writeAuthStorage(async () => {
        if (epoch !== getSessionEpoch()) return;
        await AsyncStorage.multiSet([
          [STORAGE_KEYS.accessToken, next.accessToken], [STORAGE_KEYS.refreshToken, next.refreshToken],
        ]);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [logout]);

  const login = useCallback(async (key: string) => {
    const loginEpoch = getSessionEpoch();
    const result = await authApi.loginWorker(key.trim());
    const { AccessToken, RefreshToken, Worker } = result;
    const entries = [
      [STORAGE_KEYS.apiKey, key.trim()],
      [STORAGE_KEYS.worker, Worker ? JSON.stringify(Worker) : undefined],
      [STORAGE_KEYS.accessToken, AccessToken],
      [STORAGE_KEYS.refreshToken, RefreshToken],
    ].filter((entry): entry is [string, string] => entry[1] !== undefined);
    await writeAuthStorage(async () => {
      if (loginEpoch !== getSessionEpoch()) throw new Error('Вход отменён: сессия изменилась');
      await AsyncStorage.multiSet(entries);
    });
    if (loginEpoch !== getSessionEpoch()) throw new Error('Вход отменён: сессия изменилась');
    setAuthSession({ accessToken: AccessToken, refreshToken: RefreshToken });
    setAdminId(tokenAdminId(AccessToken));
    setSessionId(value => value + 1);
    setApiKey(key.trim());
    setWorker(Worker);
    setStatus('signedIn');
    return Worker;
  }, []);

  const value = useMemo<AuthState>(
    () => ({ adminId, sessionId, apiKey, worker, status, login, logout }),
    [adminId, sessionId, apiKey, worker, status, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}
