import { api } from './client'
import type { CheckListTemplate, CheckListValueType, UpsertCheckListPayload } from './reports'

export interface CheckListTemplateItemPayload {
  name: string
  valueType: CheckListValueType
}

export interface CreateCheckListTemplatePayload {
  name: string
  items: CheckListTemplateItemPayload[]
}

export interface UpdateCheckListTemplatePayload {
  id: number
  name?: string
  items?: CheckListTemplateItemPayload[]
}

export const checkListsApi = {
  getTemplates: (signal?: AbortSignal) =>
    api.get<CheckListTemplate[]>('/CheckListTemplates/GetList', { signal }),

  getTemplate: (id: number, signal?: AbortSignal) =>
    api.get<CheckListTemplate>(`/CheckListTemplates/Get?Id=${id}`, { signal }),

  createTemplate: (payload: CreateCheckListTemplatePayload) =>
    api.post<CheckListTemplate>('/CheckListTemplates/Create', payload),

  updateTemplate: (payload: UpdateCheckListTemplatePayload) =>
    api.put<CheckListTemplate>('/CheckListTemplates/Update', payload),

  deleteTemplate: (id: number) =>
    api.delete(`/CheckListTemplates/Delete?Id=${id}`),

  upsertCheckList: (payload: UpsertCheckListPayload) =>
    api.post('/Experiences/UpsertCheckList', payload),
}