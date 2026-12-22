import { publishDataChange } from '../data/changes';
import { API_BASE_URL } from '../config';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/* ------------------------------------------------------------------ *
 * Auth session singleton. The auth store keeps the working JWT pair and
 * registers them here so every request can attach Bearer + auto-refresh.
 * ------------------------------------------------------------------ */
export interface AuthSession {
  accessToken: string;
  refreshToken: string;
}

let session: AuthSession | null = null;
let sessionEpoch = 0;
export function getSessionEpoch() { return sessionEpoch; }
let onSessionExpired: (() => void) | null = null;
let onTokenPersist: ((next: AuthSession) => Promise<void> | void) | null = null;

export function setAuthSession(next: AuthSession | null): void {
  sessionEpoch++;
  session = next;
}

/** Called by the auth store so the client can log out on an expired session. */
export function registerSessionExpired(cb: () => void): void {
  onSessionExpired = cb;
}

/** Called after each successful token rotation so the auth store can persist the new pair. */
export function registerTokenPersist(cb: ((next: AuthSession) => Promise<void> | void) | null): void {
  onTokenPersist = cb;
}

export function getAccessToken(): string | null {
  return session?.accessToken ?? null;
}

export function tokenAdminId(token: string | null): number | null {
  try {
    const payload = token?.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
    if (!payload) return null;
    const id = Number(JSON.parse(decodeBase64(payload)).adminId);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch { return null; }
}

const endingHandlers = new Set<() => Promise<void>>();
export function onSessionEnding(handler: () => Promise<void>) {
  endingHandlers.add(handler);
  return () => { endingHandlers.delete(handler); };
}
export async function prepareSessionEnd() {
  await Promise.allSettled([...endingHandlers].map(handler => handler()));
}

function decodeBase64(str: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  let output = '';
  str = str.replace(/=+$/, '');
  if (str.length % 4 === 1) return '';
  for (let bc = 0, bs = 0, buffer: number, idx = 0; (buffer = str.charCodeAt(idx++)); ) {
    const charIndex = chars.indexOf(String.fromCharCode(buffer));
    if (~charIndex) {
      bs = bc % 4 ? bs * 64 + charIndex : charIndex;
      if (bc++ % 4) {
        output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6)));
      }
    }
  }
  return output;
}

export function isTokenExpiring(token: string | null, thresholdSeconds = 120): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return true;
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    const decoded = typeof atob === 'function' ? atob(base64) : decodeBase64(base64);
    const { exp } = JSON.parse(decoded);
    if (!exp) return false;
    return Date.now() >= (exp - thresholdSeconds) * 1000;
  } catch {
    return false;
  }
}

export async function getValidAccessToken(): Promise<string | null> {
  if (!session) return null;
  const tokenEpoch = sessionEpoch;
  if (isTokenExpiring(session.accessToken, 120)) {
    const ok = await refreshTokens();
    if (tokenEpoch !== sessionEpoch) throw new ApiError('Сессия изменилась', 401);
    if (!ok) {
      onSessionExpired?.();
      return null;
    }
  }
  return session?.accessToken ?? null;
}

/* ------------------------------------------------------------------ */
/* Request options & retry policy                                      */
const DEFAULT_TIMEOUT = 15000; // simple requests
export const LONG_TIMEOUT = 120000; // heavy ops (uploads, exports)
const DEFAULT_RETRIES = 2;
const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

export interface RequestOptions {
  signal?: AbortSignal;
  changeFamily?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  /** Do not attach an Authorization header (e.g. login/refresh). */
  auth?: boolean;
  /** Per-request timeout in ms. Override for heavy requests. */
  timeoutMs?: number;
  /** Max extra attempts after the first failure. */
  retries?: number;
  /** Legacy API-key header support (unused by the new JWT flow). */
  apiKey?: string | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const backoff = (attempt: number) => Math.min(200 * 2 ** attempt, 8000);

/* The backend serializes JSON in camelCase; the app's DTOs use PascalCase
   (mirroring the C# models). Normalize keys so response objects always match. */
function normalizeKeys<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => normalizeKeys(v)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k[0]?.toUpperCase() + k.slice(1)] = normalizeKeys(v);
    }
    return out as T;
  }
  return value;
}

async function doFetch(path: string, options: RequestOptions, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const cancel = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener('abort', cancel, { once: true });
  const isFormData = options.body instanceof FormData;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options.apiKey ? { apikey: options.apiKey } : {}),
    ...options.headers,
  };

  const token = getAccessToken();
  if (options.auth !== false && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      signal: controller.signal,
      body: isFormData
        ? (options.body as FormData)
        : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
    });
  } catch (e) {
    if (options.signal?.aborted) throw e;
    if (e instanceof Error && e.name === 'AbortError') {
      throw new ApiError('Сервер не ответил вовремя', 0);
    }
    throw e; // network failure → status 0
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', cancel);
  }
}

function extractErrorMessage(body: string, defaultMsg: string): string {
  if (!body) return defaultMsg;
  try {
    const json = JSON.parse(body);
    if (typeof json === 'string') return json;
    if (json && typeof json === 'object') {
      if (typeof json.detail === 'string' && json.detail.trim()) return json.detail.trim();
      if (typeof json.message === 'string' && json.message.trim()) return json.message.trim();
      if (typeof json.title === 'string' && json.title.trim()) return json.title.trim();
      if (typeof json.error === 'string' && json.error.trim()) return json.error.trim();
    }
  } catch {
    // Not valid JSON
  }
  if (body.length < 300 && !body.startsWith('<')) return body;
  return defaultMsg;
}

async function parseResponse<T>(res: Response): Promise<T> {
  const text = async () => {
    try {
      return await res.text();
    } catch {
      return '';
    }
  };

  if (res.status === 401) {
    const body = (await text()).trim();
    throw new ApiError(extractErrorMessage(body, 'Не авторизован'), 401);
  }
  if (res.status === 403) {
    const body = (await text()).trim();
    throw new ApiError(extractErrorMessage(body, 'Доступ запрещён'), 403);
  }
  if (res.status >= 400) {
    const body = (await text()).trim();
    throw new ApiError(extractErrorMessage(body, `Ошибка сервера (${res.status})`), res.status);
  }
  if (res.status === 204) return undefined as T;

  const type = res.headers.get('content-type') ?? '';
  if (type.includes('application/json')) return normalizeKeys(await res.json()) as T;
  return (await res.text()) as unknown as T;
}

let pendingRefresh: Promise<boolean> | null = null;
let pendingRefreshEpoch = -1;

/** Rotate tokens. Single-flight: concurrent 401s share one refresh call so the
    refresh token is never rotated twice and one caller can't trip over a revoked token. */
export function refreshTokens(): Promise<boolean> {
  if (pendingRefresh && pendingRefreshEpoch === sessionEpoch) return pendingRefresh;
  pendingRefreshEpoch = sessionEpoch;
  const next = doRefreshTokens().finally(() => {
    if (pendingRefresh === next) pendingRefresh = null;
  });
  pendingRefresh = next;
  return next;
}

async function doRefreshTokens(): Promise<boolean> {
  if (!session?.refreshToken) return false;
  const refreshEpoch = sessionEpoch;
  const url = `${API_BASE_URL}/Auth/refresh`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        AccessToken: session.accessToken,
        RefreshToken: session.refreshToken,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const json = normalizeKeys(await res.json()) as { AccessToken?: string; RefreshToken?: string };
    if (!json.AccessToken || !json.RefreshToken) return false;
    if (refreshEpoch !== sessionEpoch) return false;
    session = { accessToken: json.AccessToken, refreshToken: json.RefreshToken };
    try {
      await onTokenPersist?.(session);
    } catch {
      // Persisting the rotation is best-effort; the in-memory session is already updated.
    }
    return true;
  } catch {
    return false;
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT;
  const maxRetries = options.retries ?? ((options.method && options.method !== 'GET') ? 0 : DEFAULT_RETRIES);
  let refreshed = false;
  const requestEpoch = sessionEpoch;

  for (let attempt = 0; ; attempt++) {
    try {
      if (requestEpoch !== sessionEpoch) throw new ApiError('Сессия изменилась', 401);
      const res = await doFetch(path, options, timeoutMs);
      if (requestEpoch !== sessionEpoch) throw new ApiError('Сессия изменилась', 401);

      // Session expired: try a single refresh, then replay the request once.
      if (res.status === 401 && options.auth !== false && !refreshed) {
        refreshed = true;
        const ok = await refreshTokens();
        if (requestEpoch !== sessionEpoch) throw new ApiError('Сессия изменилась', 401);
        if (ok) continue; // replay with the fresh token
        onSessionExpired?.();
        throw new ApiError('Сессия истекла, войдите снова', 401);
      }

      const result = await parseResponse<T>(res);
      if (requestEpoch !== sessionEpoch) throw new ApiError('Сессия изменилась', 401);
      if (options.changeFamily) publishDataChange(options.changeFamily);
      return result;
    } catch (e) {
      if (options.signal?.aborted) throw e;
      // 401 above was already handled (replayed or session expired) -> do not retry.
      if (e instanceof ApiError && (e.status === 401 || refreshed)) throw e;

      const status = e instanceof ApiError ? e.status : 0;
      const retryable = status === 0 || RETRYABLE_STATUSES.has(status);
      if (!retryable || attempt >= maxRetries) throw e;
      await sleep(backoff(attempt));
    }
  }
}
