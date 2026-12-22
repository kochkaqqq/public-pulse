import { api } from './client'

export interface ManagerDTO {
  id: number
  name: string
  description: string
  isArchive?: boolean
  adminId?: number
}

export const managersApi = {
  getList: (includeArchived = false, signal?: AbortSignal) =>
    api.get<ManagerDTO[]>(`/Managers/GetList?includeArchived=${includeArchived}`, { signal }),
  add: (payload: { name: string; description: string; login: string; password: string }) =>
    api.post<{ managerId: number }>('/Managers/AddManager', payload),
  update: (payload: { id: number; name: string; description: string }) =>
    api.put('/Managers/UpdateManager', payload),
  remove: (id: number) => api.delete<void>(`/Managers/DeleteManager?id=${id}`),
}
