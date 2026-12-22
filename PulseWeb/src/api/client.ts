import { getStoredToken, getStoredRefreshToken, storeTokens, clearTokens, TOKEN_KEY, getAuthSessionEpoch } from './auth'
import { getSessionQueryClient, notifySuccessfulWrite } from '../queries/runtime'

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  constructor(message: string, status: number, code?: string) { super(message); this.name = 'ApiError'; this.status = status; this.code = code }
}

let isRefreshing = false
let refreshPromise: Promise<boolean> | null = null
let refreshEpoch = -1

let signalRConnectionId: string | null = null

export function setSignalRConnectionId(id: string | null) {
  signalRConnectionId = id
}

async function refreshTokens(originEpoch: number): Promise<boolean> {
  const refreshToken = getStoredRefreshToken()
  const accessToken = getStoredToken()
  if (!refreshToken || !accessToken) return false

  try {
    const res = await fetch('/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessToken, refreshToken }),
    })
    if (!res.ok || originEpoch !== getAuthSessionEpoch()) return false
    const data = await res.json()
    if (originEpoch !== getAuthSessionEpoch()) return false
    storeTokens(data.accessToken, data.refreshToken, true)
    return true
  } catch {
    return false
  }
}

async function authFetch(url: string, options?: RequestInit, bodyType?: 'json' | 'form' | 'none'): Promise<Response> {
  const originEpoch = getAuthSessionEpoch()
  const originClient = getSessionQueryClient()
  const assertCurrentSession = () => {
    if (originEpoch !== getAuthSessionEpoch() || originClient !== getSessionQueryClient()) {
      throw new DOMException('Сессия изменилась', 'AbortError')
    }
  }
  const accessToken = getStoredToken()
  const headers: Record<string, string> = {}
  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`
  }
  if (signalRConnectionId) {
    headers['X-SignalR-Connection-Id'] = signalRConnectionId
  }
  if (bodyType === 'json') {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(url, {
    ...options,
    headers: { ...headers, ...options?.headers },
  })
  assertCurrentSession()

  if (res.status === 401 && accessToken) {
    if (!isRefreshing || refreshEpoch !== originEpoch) {
      isRefreshing = true
      refreshEpoch = originEpoch
      const pending = refreshTokens(originEpoch).finally(() => {
        if (refreshPromise === pending) {
          isRefreshing = false
          refreshPromise = null
        }
      })
      refreshPromise = pending
    }

    const refreshed = await refreshPromise
    assertCurrentSession()
    if (refreshed) {
      const newToken = localStorage.getItem(TOKEN_KEY)
      const retryHeaders: Record<string, string> = {}
      if (newToken) {
        retryHeaders['Authorization'] = `Bearer ${newToken}`
      }
      if (signalRConnectionId) {
        retryHeaders['X-SignalR-Connection-Id'] = signalRConnectionId
      }
      if (bodyType === 'json') {
        retryHeaders['Content-Type'] = 'application/json'
      }
      const retry = await fetch(url, {
        ...options,
        headers: { ...retryHeaders, ...options?.headers },
      })
      assertCurrentSession()
      return retry
    }

    clearTokens()
    window.location.href = '/login'
    throw new Error('Session expired')
  }

  return res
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

async function request<T>(url: string, options?: RequestInit, invalidates = true): Promise<T> {
  const originClient = getSessionQueryClient()
  const originEpoch = getAuthSessionEpoch()
  const assertCurrent = () => {
    if (originEpoch !== getAuthSessionEpoch() || originClient !== getSessionQueryClient())
      throw new DOMException('Сессия изменилась', 'AbortError')
  }
  const res = await authFetch(url, options, options?.body instanceof FormData ? 'form' : 'json')

  if (!res.ok) {
    const errText = await res.text()
    assertCurrent()
    let code: string | undefined
    try { const parsed = JSON.parse(errText); if (typeof parsed?.code === 'string') code = parsed.code } catch { /* Plain transport error. */ }
    throw new ApiError(extractErrorMessage(errText, res.statusText || `Ошибка сервера (${res.status})`), res.status, code)
  }

  const text = await res.text()
  assertCurrent()
  if (invalidates && options?.method && options.method !== 'GET' && !url.startsWith('/auth/')) {
    notifySuccessfulWrite(originClient, url)
  }
  if (!text) return undefined as T

  if (text.trim().startsWith('<')) {
    throw new Error(`Некорректный ответ сервера для ${url}: получен HTML вместо JSON. Проверьте настройки прокси или адрес сервера.`)
  }

  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`Ошибка разбора ответа сервера для ${url}`)
  }
}

async function downloadBlob(url: string): Promise<Blob> {
  const epoch = getAuthSessionEpoch()
  const client = getSessionQueryClient()
  const res = await authFetch(url, undefined, 'none')
  if (!res.ok) {
    const body = await res.text()
    if (epoch !== getAuthSessionEpoch() || client !== getSessionQueryClient()) throw new DOMException('Сессия изменилась', 'AbortError')
    throw new ApiError(extractErrorMessage(body, res.statusText), res.status)
  }
  const blob = await res.blob()
  if (epoch !== getAuthSessionEpoch() || client !== getSessionQueryClient()) throw new DOMException('Сессия изменилась', 'AbortError')
  return blob
}

export const api = {
  get: <T>(url: string, options?: RequestInit) => request<T>(url, options),
  post: <T>(url: string, body: unknown, options?: RequestInit) =>
    request<T>(url, { ...options, method: 'POST', body: JSON.stringify(body) }),
  readPost: <T>(url: string, body: unknown, options?: RequestInit) =>
    request<T>(url, { ...options, method: 'POST', body: JSON.stringify(body) }, false),
  postAction: <T>(url: string, body: unknown, options?: RequestInit) =>
    request<T>(url, { ...options, method: 'POST', body: JSON.stringify(body) }, false),
  put: <T>(url: string, body: unknown, options?: RequestInit) =>
    request<T>(url, { ...options, method: 'PUT', body: JSON.stringify(body) }),
  putAction: <T>(url: string, body: unknown, options?: RequestInit) =>
    request<T>(url, { ...options, method: 'PUT', body: JSON.stringify(body) }, false),
  delete: <T>(url: string, options?: RequestInit) =>
    request<T>(url, { ...options, method: 'DELETE' }),
  postFormData: <T>(url: string, formData: FormData) =>
    request<T>(url, { method: 'POST', body: formData }),
  putFormData: <T>(url: string, formData: FormData) =>
    request<T>(url, { method: 'PUT', body: formData }),
  downloadBlob,
}
