import { api } from './client'

export interface PlannedMaintenanceMonthDTO {
  month: number
  hasMaintenance: boolean
  itemId?: number | null
  workDescription?: string | null
}

export interface ClientMaintenanceGridDTO {
  clientId: number
  clientName: string
  clientAddress?: string | null
  year: number
  months: PlannedMaintenanceMonthDTO[]
}

export interface PlannedMaintenanceItemDTO {
  plannedMaintenanceItemId: number
  plannedMaintenanceId: number
  month: number
  workDescription: string
}

export interface ClientPlannedMaintenanceDTO {
  plannedMaintenanceId: number
  clientId: number
  year: number
  items: PlannedMaintenanceItemDTO[]
}

export interface UpsertPlannedMaintenanceItemPayload {
  clientId: number
  year: number
  month: number
  workDescription: string
}

export interface UpdatePlannedMaintenanceItemPayload {
  itemId: number
  workDescription: string
}

export const plannedMaintenanceApi = {
  getGrid: async (year?: number, search?: string, showWithoutMaintenance?: boolean, signal?: AbortSignal): Promise<ClientMaintenanceGridDTO[]> => {
    const params = new URLSearchParams()
    if (year) params.append('year', String(year))
    if (search) params.append('search', search)
    if (showWithoutMaintenance !== undefined) params.append('showWithoutMaintenance', String(showWithoutMaintenance))
    return api.get<ClientMaintenanceGridDTO[]>(`/PlannedMaintenance/GetGrid?${params.toString()}`, { signal })
  },

  getClientMaintenances: async (clientId: number, year?: number, signal?: AbortSignal): Promise<ClientPlannedMaintenanceDTO[]> => {
    const params = new URLSearchParams()
    if (year) params.append('year', String(year))
    return api.get<ClientPlannedMaintenanceDTO[]>(`/PlannedMaintenance/GetClientMaintenances/${clientId}?${params.toString()}`, { signal })
  },

  upsertItem: async (payload: UpsertPlannedMaintenanceItemPayload): Promise<PlannedMaintenanceItemDTO> => {
    return api.post<PlannedMaintenanceItemDTO>('/PlannedMaintenance/UpsertItem', payload)
  },

  updateItem: async (payload: UpdatePlannedMaintenanceItemPayload): Promise<PlannedMaintenanceItemDTO> => {
    return api.put<PlannedMaintenanceItemDTO>('/PlannedMaintenance/UpdateItemDescription', payload)
  },

  deleteItem: async (itemId: number): Promise<boolean> => {
    return api.delete<boolean>(`/PlannedMaintenance/DeleteItem/${itemId}`)
  },
}
