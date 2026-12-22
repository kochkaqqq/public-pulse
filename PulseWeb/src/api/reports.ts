import { api } from './client'

export interface WorkerDowntime {
  id: number
  experienceId: number
  workerId: number
  timeStart: string
  timeEnd: string | null
  reason: string
  comment?: string | null
  durationMinutes?: number
}

export interface WorkerReportInfo {
  workerId: number
  latitude: number
  longitude: number
  location?: string | null
  timeStart: string
  timeEnd: string
  downtimes?: WorkerDowntime[]
}

export interface MediaFile {
  name: string
  description: string
  mimeType: string
  fileLink: string
}

export interface Report {
  reportId: number
  experienceId: number
  date: string
  startTime: string | null
  endTime: string | null
  usedMaterials: string
  doneWork: string
  isWorkDone: boolean
  remainWork: string
  futureEquipment?: string | null
  isWorkplaceClean: boolean
  isWorkAccept: boolean
  managerComment: string | null
  status: number
  mediaIds: string[]
  mediaFiles: MediaFile[]
  workerReportInfos: WorkerReportInfo[]
  reportReview?: ReportReview | null
  checkList?: ReportCheckList | null
}

export interface ReportReview {
  reportReviewId: number
  reportId: number
  status: 'Approved' | 'Revision' | null
  comment: string
  createdAt: string
}

export type CheckListValueType = 'Bool' | 'Float' | 'String'

export interface ReportCheckListItem {
  checkListItemId: number
  name: string
  valueType: CheckListValueType
  value?: string | null
  notes?: string | null
  equipmentValues?: (string | null)[]
}

export interface ReportCheckList {
  checkListId: number
  equipmentWorkedCount?: number
  equipmentNames?: string[]
  items: ReportCheckListItem[]
}

export interface CheckListTemplateItem {
  checkListTemplateItemId: number
  name: string
  valueType: CheckListValueType
}

export interface CheckListTemplate {
  checkListTemplateId: number
  name: string
  items: CheckListTemplateItem[]
}

export interface UpsertCheckListItemPayload {
  id?: number
  name: string
  valueType: CheckListValueType
  value?: string | null
  notes?: string | null
  equipmentValues?: (string | null)[]
}

export interface UpsertCheckListPayload {
  experienceId: number
  equipmentWorkedCount?: number
  equipmentNames?: string[]
  items: UpsertCheckListItemPayload[]
}

export interface UpsertReportReviewPayload {
  reportId: number
  experienceId: number
  status?: 'Approved' | 'Revision' | null
  comment?: string
}

export interface UpdateReportPayload {
  id: number
  experienceId: number
  startTime?: string | null
  endTime?: string | null
  usedMaterials?: string | null
  doneWork?: string | null
  isWorkDone?: boolean | null
  remainWork?: string | null
  futureEquipment?: string | null
  isWorkplaceClean?: boolean | null
  isWorkAccept?: boolean | null
  managerComment?: string | null
  files?: MediaFile[]
  filesToRemove?: string[]
  updateMediaFiles?: Array<{ name: string; description?: string }>
  updateOn: string
}

export interface UpdateWorkerReportInfoPayload {
  experienceId?: number
  reportId?: number
  workerId: number
  timeStart?: string | null
  timeEnd?: string | null
}

export const reportsApi = {
  getByExperience: (experienceId: number, signal?: AbortSignal, includeArchive = false) =>
    api.get<Report>(`/Reports/GetReportByExperience?experienceId=${experienceId}${includeArchive ? '&includeArchive=true' : ''}`, { signal }),

  updateReport: (payload: UpdateReportPayload) =>
    api.put<Report>('/Reports/UpdateReport', payload),

  upsertReview: (payload: UpsertReportReviewPayload) =>
    api.post('/Reports/UpsertReportReview', payload),

  exportReport: async (reportId: number, format: 'pdf' | 'doc' | 'xlsx') => {
    const extMap: Record<string, string> = {
      pdf: 'pdf',
      doc: 'docx',
      xlsx: 'xlsx',
    }
    const blob = await api.downloadBlob(`/Reports/Export/${reportId}?format=${format}`)
    triggerDownload(blob, `report-${reportId}.${extMap[format]}`)
  },

  updateWorkerReportInfo: (payload: UpdateWorkerReportInfoPayload) =>
    api.post('/Reports/FillWorkerReportInfo', payload),

  uploadMedia: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return api.postFormData<MediaFile>('/Reports/UploadMedia', formData)
  },

  getMediaPresignedDownloadUrl: (fileName: string, signal?: AbortSignal) =>
    api.get<{ downloadUrl: string }>(`/Reports/GetMediaPresignedDownloadUrl?fileName=${encodeURIComponent(fileName)}`, { signal }),

  downloadMediaBlob: (fileName: string) =>
    api.downloadBlob(`/Reports/DownloadMediaFile?fileName=${encodeURIComponent(fileName)}`),

  generateAct: async (reportId: number) => {
    const blob = await api.downloadBlob(`/Reports/GenerateAct/${reportId}`)
    triggerDownload(blob, `act-${reportId}.docx`)
  },

  generateActByExperience: async (experienceId: number) => {
    const blob = await api.downloadBlob(`/Reports/GenerateActByExperience/${experienceId}`)
    triggerDownload(blob, `act-${experienceId}.docx`)
  },

  sendActToClient: (experienceId: number) =>
    api.post<{ message: string }>(`/Reports/SendActToClient/${experienceId}`, {}),
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
