import { api } from './client'
import type { ExperienceDifficultyType } from './experiences'

export const RequestType = {
  Service: 0,
  Guarantee: 1,
  Production: 2,
} as const

export type RequestType = typeof RequestType[keyof typeof RequestType]

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  [RequestType.Service]: 'Сервис',
  [RequestType.Guarantee]: 'Гарантия',
  [RequestType.Production]: 'Производство',
}

export interface RequestSelectionDTO {
  requestId: number
  clientId: number
  clientName: string
  requestTitle: string
  requestType?: RequestType
}

export interface RequestListElement {
  requestId: number
  date: string
  clientName: string
  reasonRequest: string
  status: number
  isFileAttached?: boolean
  requestType?: RequestType
  parentId?: number | null
}

export interface ClosingRequestDTO {
  requestId: number
  date: string
  clientId: number
  clientName: string
  reasonRequest: string
  managerId: number
  managerName: string
  finishedAt?: string | null
  daysSinceFinished: number
  isOverdue: boolean
  hasAdditionalWorks: boolean
  requestType: RequestType
  parentId?: number | null
}

export interface RequestFilter {
  clientId?: number | null
  reasonRequest?: string
  necessaryFunds?: string
  managerId?: number | null
  internalInfo?: string
  status?: number
  workResultType?: number
  fromDate?: string | null
  toDate?: string | null
  workerId?: number | null
  isDocAttached?: boolean | null
  isFileAttached?: boolean | null
  requestType?: number | null
  additionalWorkFilter?: number | null
  searchText?: string
  searchMode?: number
}

export interface GetRequestListPayload {
  page: number
  pageEntitiesCount: number
  requestFilter: RequestFilter
}

export interface RequestFull {
  requestId: number
  client: { clientId: number; name: string; contact?: string }
  date: string
  reasonRequest: string
  necessaryFunds: string
  manager: { managerId: number; name: string; description?: string; isArchive?: boolean }
  internalInfo: string
  status: number
  actFilePath: string
  workResultType: number
  documentId: number | null
  document: { documentId: number; title: string; extension?: string; fileLink?: string } | null
  isFileAttached: boolean
  files?: { documentId: number; title: string; extension?: string; fileLink?: string }[]
  attachments?: { documentId: number; title: string; extension?: string; fileLink?: string }[]
  parentId?: number | null
  parent?: { requestId: number; reasonRequest?: string; date?: string; client?: { clientId: number; name: string } } | null
  finishedAt?: string | null
  closedByActAt?: string | null
  requestType: RequestType
}

export interface UpdateRequestPayload {
  id: number
  date?: string | null
  reasonRequest?: string | null
  necessaryFunds?: string | null
  managerId?: number | null
  internalInfo?: string | null
  status?: number | null
  actFilePath?: string | null
  workResultType?: number | null
  isFileAttached?: boolean | null
  parentId?: number | null
  requestType?: RequestType | null
}

export interface CreateRequestPayload {
  clientId: number
  date: string
  reasonRequest?: string
  necessaryFunds?: string
  managerId: number
  internalInfo?: string
  status?: number
  actFilePath?: string
  workResultType?: number
  parentId?: number | null
  requestType?: RequestType
}

export interface CreateRequestWithExperiencePayload extends CreateRequestPayload {
  difficultyType?: ExperienceDifficultyType
  workersId?: number[]
  experienceDate?: string
  garant?: boolean
  isSubcontractWork?: boolean
  workPlan?: string
  timeStart?: string | null
  timeEnd?: string | null
  doneWork?: string
  usedMaterials?: string
}

export interface CreateRequestWithExperienceResult {
  requestId: number
  experienceId: number
}

export const requestsApi = {
  addRequest: (payload: CreateRequestPayload) =>
    api.post<RequestFull>('/Requests/AddRequest', payload),

  addRequestWithExperience: (payload: CreateRequestWithExperiencePayload) =>
    api.post<CreateRequestWithExperienceResult>('/Requests/AddRequestWithExperience', payload),

  getSelectionList: (signal?: AbortSignal) =>
    api.get<RequestSelectionDTO[]>('/Requests/GetSelectionList', { signal }),

  getList: (payload: GetRequestListPayload, signal?: AbortSignal) =>
    api.readPost<{ item1: RequestListElement[]; item2: number }>('/Requests/GetList', payload, { signal }),

  getRequest: (id: number, signal?: AbortSignal, includeArchive = false) =>
    api.get<RequestFull>(`/Requests/GetRequest?id=${id}${includeArchive ? '&includeArchive=true' : ''}`, { signal }),

  getClosingRequests: (managerId?: number, signal?: AbortSignal) =>
    api.get<ClosingRequestDTO[]>(`/Requests/GetClosingRequests${managerId ? `?managerId=${managerId}` : ''}`, { signal }),

  updateRequest: (payload: UpdateRequestPayload) =>
    api.put<RequestFull>('/Requests/UpdateRequest', payload),

  deleteRequest: (id: number) =>
    api.delete<void>(`/Requests/DeleteRequest?id=${id}`),

  addFile: (payload: { requestId: number; title: string; extension: string; fileLink: string; isAttachment?: boolean }) =>
    api.put<{ documentId: number; title: string; extension: string; fileLink: string }>('/Requests/AddFile', payload),

  removeFile: (payload: { requestId: number; documentId: number; isAttachment?: boolean }) =>
    api.put<void>('/Requests/RemoveFile', payload),

  updateDocument: (payload: { requestId: number; title: string; extension: string; fileLink: string }) =>
    api.post<RequestFull>('/Requests/UpdateRequestDocument', payload),

  removeDocument: (payload: { requestId: number }) =>
    api.put<void>('/Requests/RemoveDocument', payload),

  getPresignedDownloadUrl: (documentId: number, signal?: AbortSignal) =>
    api.get<{ downloadUrl: string }>(`/Requests/GetPresignedDownloadUrl/${documentId}`, { signal }),

  uploadFile: (requestId: number, file: File, isDocument: boolean, isAttachment = false) => {
    const formData = new FormData()
    formData.append('requestId', String(requestId))
    formData.append('isDocument', String(isDocument))
    formData.append('isAttachment', String(isAttachment))
    formData.append('file', file)
    return api.postFormData<RequestFull>('/Requests/UploadFile', formData)
  },

  generateExcelReport: async (requestId: number, fileName?: string) => {
    const blob = await api.downloadBlob(`/Requests/GenerateExcelReport/${requestId}`)
    triggerDownload(blob, fileName || `Отчет_Заявка_${requestId}.xlsx`)
  },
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

