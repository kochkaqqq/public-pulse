import { api } from './client'

export interface LoginResponse {
  accessToken: string
  refreshToken: string
}

export const TOKEN_KEY = 'access_token'
export const REFRESH_KEY = 'refresh_token'
let sessionEpoch = 0
export function getAuthSessionEpoch() { return sessionEpoch }
export function synchronizeAuthSession() { sessionEpoch++ }

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY)
}

export function storeTokens(accessToken: string, refreshToken: string, rotation = false) {
  if (!rotation) sessionEpoch++
  localStorage.setItem(TOKEN_KEY, accessToken)
  localStorage.setItem(REFRESH_KEY, refreshToken)
}

export function clearTokens() {
  sessionEpoch++
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

export const authApi = {
  login: (login: string, password: string) =>
    api.post<LoginResponse>('/auth/login', { login, password }),
  refresh: (accessToken: string, refreshToken: string) =>
    api.post<LoginResponse>('/auth/refresh', { accessToken, refreshToken }),
}
