import { api } from './client'
import type { ExperienceDifficultyType } from './experiences'

export interface DashboardDTO {
  totalClients: number
  totalWorkers: number
  totalRequests: number
  totalExperiences: number
  experiencesToday: number
  experiencesThisWeek: number
  requestsWithoutFiles: number
  experiencesWithoutWorkers: number
  uncheckedReportsCount: number
  experiencesWithoutReport: number
  requestsByMonth: MonthlyEntry[]
  experiencesByMonth: MonthlyEntry[]
  newClientsByMonth: MonthlyEntry[]
  requestStatusBreakdown: StatusBreakdownEntry[]
  topWorkers: TopWorkerEntry[]
  recentRequests: RecentRequestDTO[]
  recentExperiences: RecentExperienceDTO[]
}

export interface MonthlyEntry {
  year: number
  month: number
  count: number
}

export interface StatusBreakdownEntry {
  status: string
  count: number
}

export interface TopWorkerEntry {
  workerId: number
  name: string
  experienceCount: number
}

export interface RecentRequestDTO {
  requestId: number
  date: string
  clientName: string
  status: string
  reasonRequest: string
}

export interface RecentExperienceDTO {
  experienceId: number
  date: string
  clientName: string
  workPlan: string
  workers: string
}

export interface WorkerDashboardStats {
  totalVisits: number
  workedMinutes: number
  failedVisits: number
  cleanVisits: number
  visitsWithRemarks: number
  unassessedVisits: number
  visitsWithReports: number
  difficultyCounts: Record<number, number>
  bonus?: WorkerDashboardBonus
}

export interface WorkerDashboardBonus {
  rows: {
    difficultyType: ExperienceDifficultyType
    visitCount: number
    pointsPerVisit: number
    points: number
  }[]
  totalPoints: number
  rublesPerPoint: number
  amountRubles: number
}

export const statsApi = {
  getDashboard: (signal?: AbortSignal) => api.get<DashboardDTO>('/Stats/Dashboard', { signal }),
  getWorkerDashboard: (workerId: number, from: string, to: string, signal?: AbortSignal) => {
    const params = new URLSearchParams({ workerId: String(workerId), from, to })
    return api.get<WorkerDashboardStats>(`/Stats/Dashboard/Worker?${params}`, { signal })
  },
}
