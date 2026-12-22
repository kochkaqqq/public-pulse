import { api } from './client'
import type { ReportCheckList, WorkerReportInfo } from './reports'

export const ExperienceDifficultyType = {
  Simple: 0,
  Medium: 1,
  Complex: 2,
  Commissioning: 3,
  NoSurcharge: 4,
} as const

export type ExperienceDifficultyType = typeof ExperienceDifficultyType[keyof typeof ExperienceDifficultyType]

export const EXPERIENCE_DIFFICULTY_OPTIONS = [
  { value: ExperienceDifficultyType.NoSurcharge, label: 'Без добавки' },
  { value: ExperienceDifficultyType.Simple, label: 'Простая' },
  { value: ExperienceDifficultyType.Medium, label: 'Средняя' },
  { value: ExperienceDifficultyType.Complex, label: 'Сложная' },
  { value: ExperienceDifficultyType.Commissioning, label: 'ПНР' },
]

export const WorkAssessmentReasonType = {
  DisciplineViolation: 1,
  NotReadyForWork: 2,
  Other: 3,
} as const

export type WorkAssessmentReasonType = typeof WorkAssessmentReasonType[keyof typeof WorkAssessmentReasonType]

export const WORK_ASSESSMENT_REASON_OPTIONS = [
  { value: WorkAssessmentReasonType.DisciplineViolation, label: 'Нарушение дисциплины' },
  { value: WorkAssessmentReasonType.NotReadyForWork, label: 'Не готов к работе' },
  { value: WorkAssessmentReasonType.Other, label: 'Другое' },
]

export const WorkAssessmentFilter = {
  Unassessed: 1,
  NoRemarks: 2,
  HasRemarks: 3,
} as const

export type WorkAssessmentFilter = typeof WorkAssessmentFilter[keyof typeof WorkAssessmentFilter]

export interface WorkAssessmentReason {
  type: WorkAssessmentReasonType
  workerIds: number[]
  otherText: string | null
}

export interface WorkAssessment {
  hasRemarks: boolean
  reasons: WorkAssessmentReason[]
}

export function canManageWorkAssessments(roles: string[] = []) {
  return roles.some(role => ['admin', 'manager', 'superadmin'].includes(role.toLowerCase()))
}

export interface ExperiencePlanTableDTO {
  experienceId: number
  date: string
  clientName: string
  startTime: string | null
  workerList: string
  reasonRequest: string
  workPlan: string
  reportState: number
}

export interface ExperienceGantDTO {
  experienceId: number
  workerIds: number[]
  timeStart: string | null
  timeEnd: string | null
}

export interface WorkerDTO {
  isArchive?: boolean
  id: number
  name: string
}

export interface Worker {
  workerId: number
  name: string
  description: string
  shiftSalary: number
  hourSalary: number
  isArchive: boolean
}

export interface UpdateExperiencePayload {
  experienceId: number
  difficultyType?: ExperienceDifficultyType
  workersId?: number[]
  date?: string
  garant?: boolean
  isSubcontractWork?: boolean
  workPlan?: string
  doneWork?: string
  usedMaterials?: string
  isWorkDone?: boolean
  remainWork?: string
  isWorkPlaceClean?: boolean
  isTaskAccepted?: boolean
  timeStart?: string | null
  timeEnd?: string | null
  reportState?: number
}

export interface AdditionalWork {
  additionalWorkId: number
  experienceId: number
  description: string
  usedMaterials: string
  isSignedByHead: boolean
}

export interface ExperienceEmailLog {
  experienceEmailLogId: number
  experienceId: number
  sentAt: string
  managerId?: number | null
  manager?: { managerId: number; name: string } | null
  recipientEmail: string
  recipientName?: string | null
}

export interface ExperienceFull {
  experienceId: number
  difficultyType: ExperienceDifficultyType
  request: any
  workers: { workerId: number; name: string; isArchive?: boolean }[]
  date: string
  garant: boolean
  isSubcontractWork?: boolean
  workPlan: string
  doneWork: string
  usedMaterials: string
  isWorkDone: boolean
  remainWork: string
  isWorkPlaceClean: boolean
  isTaskAccepted: boolean
  timeStart: string | null
  timeEnd: string | null
  reportState: number
  reportId: number | null
  isArchive: boolean
  checkList?: ReportCheckList | null
  additionalWork?: AdditionalWork | null
  workerReportInfos?: WorkerReportInfo[]
  emailLogs?: ExperienceEmailLog[]
}

export interface ExperienceSelectionDTO {
  experienceId: number
  clientName: string
  date: string
  requestTitle: string
}

export interface ExperienceListElementDTO {
  experienceId: number
  date: string
  clientName: string
  reasonRequest: string
  startTime: string | null
  workerList: string
  workPlan: string
  doneWork: string
  reportState: number
  usedMaterials: string
  isAnyMediaFiles: boolean
}

export interface ExperienceFilter {
  difficultyTypes?: ExperienceDifficultyType[]
  includeUnspecifiedDifficulty?: boolean
  client?: { clientId: number; name: string } | null
  request?: { requestId: number; name: string } | null
  workers?: { id: number; name: string }[]
  fromDate?: string | null
  toDate?: string | null
  garant?: boolean | null
  isSubcontractWork?: boolean | null
  workPlan?: string
  doneWork?: string
  usedMaterials?: string
  isWorkDone?: boolean | null
  remainWork?: string
  isWorkPlaceClean?: boolean | null
  isTaskAccepted?: boolean | null
  reportState?: number | null
  hasReport?: boolean
  workAssessment?: WorkAssessmentFilter
  workAssessmentReasons?: WorkAssessmentReasonType[]
  additionalWorkFilter?: number | null
  searchText?: string
  searchMode?: number
}

export interface GetExperienceListPayload {
  page: number
  pageEntityCount: number
  experienceFilter: ExperienceFilter
}

export interface AssignWorkersPayload {
  clientId: number
  allClient: boolean
  allChildren: boolean
  workerIds: number[]
  dateFrom?: string | null
  dateTo?: string | null
}

export interface CreateExperiencePayload {
  difficultyType?: ExperienceDifficultyType
  requestId?: number | null
  workersId?: number[]
  date: string
  garant?: boolean
  isSubcontractWork?: boolean
  workPlan?: string
  doneWork?: string
  usedMaterials?: string
  isWorkDone?: boolean
  remainWork?: string
  isWorkPlaceClean?: boolean
  isTaskAccepted?: boolean
  timeStart?: string | null
  timeEnd?: string | null
}

export const experiencesApi = {
  getWorkAssessment: (id: number, includeArchive: boolean, signal?: AbortSignal) =>
    api.get<{ assessment: WorkAssessment | null; isArchived: boolean }>(
      `/Experiences/${id}/work-assessment?includeArchive=${includeArchive}`, { signal }),

  saveWorkAssessment: (id: number, assessment: WorkAssessment) =>
    api.put<WorkAssessment>(`/Experiences/${id}/work-assessment`, assessment),

  deleteWorkAssessment: (id: number) =>
    api.delete<void>(`/Experiences/${id}/work-assessment`),

  addExperience: (payload: CreateExperiencePayload) =>
    api.post<ExperienceFull>('/Experiences/AddExperience', payload),

  getPlanList: (date: string, signal?: AbortSignal) =>
    api.readPost<ExperiencePlanTableDTO[]>('/Experiences/GetPlanListDTO', { date }, { signal }),

  getGanttList: (day: number, month: number, year: number, signal?: AbortSignal) =>
    api.get<ExperienceGantDTO[]>(
      `/Experiences/GetExperienceGantDTOList?day=${day}&month=${month}&year=${year}`, { signal }
    ),

  updateExperience: (payload: UpdateExperiencePayload) =>
    api.put<ExperienceFull>('/Experiences/UpdateExperience', payload),

  getExperience: (id: number, signal?: AbortSignal, includeArchive = false) =>
    api.get<ExperienceFull>(`/Experiences/GetExperience?id=${id}${includeArchive ? '&includeArchive=true' : ''}`, { signal }),

  getSelectionList: (signal?: AbortSignal) =>
    api.get<ExperienceSelectionDTO[]>('/Experiences/GetSelectionList', { signal }),

  getList: (payload: GetExperienceListPayload, signal?: AbortSignal) =>
    api.readPost<{ item1: ExperienceListElementDTO[]; item2: number }>('/Experiences/GetList', payload, { signal }),

  assignWorkersToClientExperiences: (payload: AssignWorkersPayload) =>
    api.put<boolean>('/Experiences/AssignWorkersToClientExperiences', payload),

  deleteExperience: (id: number) =>
    api.delete<void>(`/Experiences/DeleteExperience?id=${id}`),

  updateReportState: (payload: { experienceId: number; reportStatus: number }) =>
    api.put<void>('/Experiences/UpdateReportState', payload),

  upsertAdditionalWork: (payload: { experienceId: number; description: string; usedMaterials: string; isSignedByHead?: boolean }) =>
    api.post<AdditionalWork>('/Experiences/UpsertAdditionalWork', payload),

  deleteAdditionalWork: (experienceId: number) =>
    api.delete<void>(`/Experiences/DeleteAdditionalWork?experienceId=${experienceId}`),
}
