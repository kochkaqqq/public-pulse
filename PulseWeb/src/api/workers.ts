import { api } from './client'
import type { WorkerDTO, Worker } from './experiences'
export type { WorkerDTO, Worker }

export interface WorkerSkip {
  workerId: number
  dateTime: string
  skipReason: number
}

export type WorkerSkipReason = 'Sick' | 'Vacation' | 'PersonalHoliday'

export interface CreateWorkerSkipPayload {
  workerId: number
  date: string
  workerSkipReason: WorkerSkipReason
}

export interface WorkerFull extends Worker {
  apiKey?: string
  fcmToken: string | null
  experiencies?: any[]
  isArchive: boolean
}

export interface WorkerStats {
  experienceCount: number
  requestCount: number
  clientCount: number
}

export interface UpdateWorkerPayload {
  id: number
  name?: string | null
  description?: string | null
  shiftSalary?: number | null
  hourSalary?: number | null
}

export interface WorkerFinancialStats {
  shiftSalary: number
  hourSalary: number
  totalShifts: number
  totalWorkedMinutes: number
  salaryEarned: number
  guaranteeVisitCount: number
  regularVisitCount: number
  monthlyBreakdown: FinancialMonthlyBreakdown[]
}

export interface FinancialMonthlyBreakdown {
  year: number
  month: number
  shifts: number
  workedMinutes: number
  salary: number
}

export interface WorkerExperienceStats {
  totalExperiences: number
  completedWorkCount: number
  uncompletedWorkCount: number
  acceptedTaskCount: number
  unacceptedTaskCount: number
  cleanWorkplaceCount: number
  approvedReportCount: number
  rejectedReportCount: number
  noReportCount: number
  notCheckedReportCount: number
  averageDurationMinutes: number
  monthlyBreakdown: ExperienceMonthlyBreakdown[]
  reportStateBreakdown: ReportStateBreakdown[]
}

export interface ExperienceMonthlyBreakdown {
  year: number
  month: number
  count: number
}

export interface ReportStateBreakdown {
  state: string
  count: number
}

export interface WorkerSkipStats {
  totalSkips: number
  sickCount: number
  vacationCount: number
  personalHolidayCount: number
  monthlyBreakdown: SkipMonthlyBreakdown[]
}

export interface SkipMonthlyBreakdown {
  year: number
  month: number
  count: number
  reason: string
}

export interface WorkerReviewStats {
  totalReviews: number
  approvedCount: number
  revisionCount: number
  monthlyBreakdown: ReviewMonthlyBreakdown[]
}

export interface ReviewMonthlyBreakdown {
  year: number
  month: number
  count: number
}

export interface CreateWorkerPayload {
  name?: string
  description?: string
  shiftSalary?: number
  hourSalary?: number
}

export const workersApi = {
  addWorker: (payload: CreateWorkerPayload) =>
    api.post<WorkerFull>('/Workers/AddWorker', payload),

  getWorkerDTOList: (includeArchived = false, signal?: AbortSignal) =>
    api.get<WorkerDTO[]>(`/Workers/GetWorkerDTOList?includeArchived=${includeArchived}`, { signal }),

  getFreeWorkersByDate: (date: string, signal?: AbortSignal) =>
    api.get<Worker[]>(`/Workers/GetFreeWorkersByDate?date=${date}`, { signal }),

  getWorkerSkips: (dateTime: string, signal?: AbortSignal) =>
    api.readPost<WorkerSkip[]>('/WorkersSkip/workerSkips', { dateTime }, { signal }),

  createWorkerSkip: (payload: CreateWorkerSkipPayload) =>
    api.post<void>('/WorkersSkip/create', payload),

  deleteWorkerSkip: (workerId: number, date: string) =>
    api.post<void>('/WorkersSkip/delete', { workerId, date }),

  getList: (signal?: AbortSignal) =>
    api.readPost<WorkerFull[]>('/Workers/GetList', {}, { signal }),

  getWorker: (id: number, signal?: AbortSignal) =>
    api.get<WorkerFull>(`/Workers/GetWorker?id=${id}`, { signal }),

  updateWorker: (payload: UpdateWorkerPayload) =>
    api.put<WorkerFull>('/Workers/UpdateWorker', payload),

  getStats: (workerId: number, signal?: AbortSignal) =>
    api.get<WorkerStats>(`/Workers/GetStats?workerId=${workerId}`, { signal }),

  deleteWorker: (id: number) =>
    api.delete<void>(`/Workers/DeleteWorker?id=${id}`),

  getFinancialStats: (workerId: number, fromDate?: string, toDate?: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ workerId: String(workerId) })
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    return api.get<WorkerFinancialStats>(`/Workers/GetFinancialStats?${params}`, { signal })
  },

  getExperienceStats: (workerId: number, fromDate?: string, toDate?: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ workerId: String(workerId) })
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    return api.get<WorkerExperienceStats>(`/Workers/GetExperienceStats?${params}`, { signal })
  },

  getSkipStats: (workerId: number, fromDate?: string, toDate?: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ workerId: String(workerId) })
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    return api.get<WorkerSkipStats>(`/Workers/GetSkipStats?${params}`, { signal })
  },

  getReviewStats: (workerId: number, fromDate?: string, toDate?: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ workerId: String(workerId) })
    if (fromDate) params.set('fromDate', fromDate)
    if (toDate) params.set('toDate', toDate)
    return api.get<WorkerReviewStats>(`/Workers/GetReviewStats?${params}`, { signal })
  },
}
