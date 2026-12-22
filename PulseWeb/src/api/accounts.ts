import { api } from './client'

export type AccountType = 'worker' | 'manager'
export interface Account {
  type: AccountType
  id: number
  name: string
  description: string
  isArchive: boolean
  adminId: number | null
  login: string | null
  isActive: boolean | null
  shiftSalary: number | null
  hourSalary: number | null
  isProtected: boolean
}
export interface AccountListQuery {
  type: AccountType | 'all'
  status: 'active' | 'archived' | 'all'
  search: string
  page: number
  pageSize: number
}
export const accountsApi = {
  getList: (query: AccountListQuery, signal?: AbortSignal) => api.get<{ items: Account[]; totalCount: number }>(
    `/Accounts?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`, { signal }),
  get: (type: AccountType, id: number, signal?: AbortSignal) => api.get<Account>(`/Accounts/${type}/${id}`, { signal }),
  getKey: (id: number, signal?: AbortSignal) => api.get<{ apiKey: string }>(`/Workers/${id}/ApiKey`, { signal }),
  getLinkCandidates: (signal?: AbortSignal) => api.get<{ adminId: number; login: string }[]>('/Accounts/LinkCandidates', { signal }),
  link: (id: number, adminId: number) => api.post<Account>(`/Managers/${id}/LinkAccount`, { adminId }),
  createCredentials: (id: number, login: string, password: string) =>
    api.post<Account>(`/Managers/${id}/Credentials`, { login, password }),
  updateCredentials: (id: number, login: string, password?: string) =>
    api.put<Account>(`/Managers/${id}/Credentials`, { login, password }),
}
