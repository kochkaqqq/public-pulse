import { api } from './client'

export interface ClientFilter {
  name?: string
  address?: string
  contact?: string
  email?: string
  phone?: string
  fromDate?: string | null
  toDate?: string | null
  experienceName?: string
  requestName?: string
  workerIds?: number[]
  parentId?: number
}

export interface GetClientListPayload {
  page: number
  pageEntitiesCount: number
  clientFilter: ClientFilter
}

export interface ClientListElement {
  clientId: number
  name: string
  contact: string
  parentId: number | null
  isArchive: boolean
}

export interface ClientFull {
  clientId: number
  name: string
  address: string
  contact: string
  email: string
  phone: string
  internalInfo?: string | null
  additionalInfo?: string | null
  createdDate: string
  parentId: number | null
  parent: { clientId: number; name: string } | null
  children: { clientId: number; name: string }[]
  isArchive: boolean
}

export interface CreateClientPayload {
  name: string
  address?: string
  contact?: string
  email?: string
  phone?: string
  internalInfo?: string
  additionalInfo?: string
  parentId?: number | null
}

export interface UpdateClientPayload {
  clientId: number
  name?: string
  address?: string
  contact?: string
  phone?: string
  email?: string
  internalInfo?: string
  additionalInfo?: string
  parentId?: number | null
}

export interface ClientExperienceStats {
  totalExperiences: number
  completedWorkCount: number
  uncompletedWorkCount: number
  acceptedTaskCount: number
  unacceptedTaskCount: number
  garantCount: number
  regularCount: number
  approvedReportCount: number
  rejectedReportCount: number
  noReportCount: number
  notCheckedReportCount: number
  averageDurationMinutes: number
  uniqueWorkersCount: number
  monthlyBreakdown: ClientExpMonthlyBreakdown[]
  reportStateBreakdown: ClientExpReportStateBreakdown[]
}

export interface ClientExpMonthlyBreakdown {
  year: number
  month: number
  count: number
}

export interface ClientExpReportStateBreakdown {
  state: string
  count: number
}

export interface ClientRequestStats {
  totalRequests: number
  finishedCount: number
  postponedCount: number
  atWorkCount: number
  noneCount: number
  actResultCount: number
  productionResultCount: number
  withFileCount: number
  withoutFileCount: number
  monthlyBreakdown: ClientReqMonthlyBreakdown[]
  statusBreakdown: ClientReqStatusBreakdown[]
}

export interface ClientReqMonthlyBreakdown {
  year: number
  month: number
  count: number
}

export interface ClientReqStatusBreakdown {
  status: string
  count: number
}

export const clientsApi = {
  getList: (payload: GetClientListPayload, signal?: AbortSignal) =>
    api.readPost<{ item1: ClientListElement[]; item2: number }>('/Clients/GetList', payload, { signal }),

  getClient: (id: number, signal?: AbortSignal, includeArchive = false) =>
    api.get<ClientFull>(`/Clients/GetClient?id=${id}${includeArchive ? '&includeArchive=true' : ''}`, { signal }),

  addClient: (payload: CreateClientPayload) =>
    api.post<ClientFull>('/Clients/AddClient', payload),

  updateClient: (payload: UpdateClientPayload) =>
    api.put<ClientFull>('/Clients/UpdateClient', payload),

  deleteClient: (id: number) =>
    api.delete<void>(`/Clients/DeleteClient?id=${id}`),

  getSelectionList: (signal?: AbortSignal) =>
    api.get<{ clientId: number; name: string }[]>('/Clients/GetSelectionDTOList', { signal }),

  getParentSelectionList: (signal?: AbortSignal) =>
    api.get<{ clientId: number; name: string }[]>('/Clients/GetParentSelectionList', { signal }),

  getExperienceStats: (clientId: number, fromDate?: string, toDate?: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ clientId: String(clientId) })
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    return api.get<ClientExperienceStats>(`/Clients/GetExperienceStats?${params}`, { signal })
  },

  getRequestStats: (clientId: number, fromDate?: string, toDate?: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ clientId: String(clientId) })
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    return api.get<ClientRequestStats>(`/Clients/GetRequestStats?${params}`, { signal })
  },

  getLaborStats: (clientId: number, fromDate?: string, toDate?: string, workerId?: number, signal?: AbortSignal) => {
    const params = new URLSearchParams({ clientId: String(clientId) })
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    if (workerId !== undefined && workerId !== null) params.set('workerId', String(workerId))
    return api.get<ClientLaborStats>(`/Clients/GetLaborStats?${params}`, { signal })
  },
}

export interface WorkerLaborStatItem {
  workerId: number
  workerName: string
  totalMinutes: number
  totalHours: number
  experienceCount: number
  percentage: number
}

export interface DailyLaborStatItem {
  dateString: string
  day: number
  month: number
  year: number
  totalManMinutes: number
  totalManHours: number
  experienceCount: number
}

export interface ExperienceLaborItem {
  experienceId: number
  date: string
  requestId?: number | null
  workPlan: string
  startTime?: string | null
  endTime?: string | null
  durationMinutes: number
  hasValidTime: boolean
  workerCount: number
  workerNames: string[]
  totalManMinutes: number
  totalManHours: number
}

export interface ClientLaborStats {
  totalManMinutes: number
  totalManHours: number
  totalExperiences: number
  uniqueWorkersCount: number
  missingTimeExperiencesCount: number
  averageExperienceDurationMinutes: number
  workerBreakdown: WorkerLaborStatItem[]
  dailyBreakdown: DailyLaborStatItem[]
  experienceItems: ExperienceLaborItem[]
}
