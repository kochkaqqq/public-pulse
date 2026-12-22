import { apiRequest } from './client';
import type {
  DocumentDTO,
  ExperienceCheckListDTO,
  ExperienceDTO,
  ExperienceFilterPayload,
  ExperienceGetListResponse,
  ExperienceListElementDTO,
  ExperienceSort,
} from './types';

export interface GetMobileListPayload {
  Date: string;
  WorkerId: number | null; // null = all workers
  CurrentWorkerId?: number | null;
}

export interface UpsertCheckListItemPayload {
  Id: number | null; // existing CheckListItemId, null => new item
  Name: string;
  ValueType: 'Bool' | 'Float' | 'String';
  Value: string | null;
  Notes?: string | null;
  EquipmentValues?: string[];
}

export interface GetExperienceListPayload {
  Page: number;
  PageEntityCount: number;
  SortField: ExperienceSort;
  SortAscending?: boolean;
  ExperienceFilter: ExperienceFilterPayload;
}

export const experiencesApi = {
  /** Day schedule for a worker (or all workers when WorkerId is null). */
  getMobileList: (payload: GetMobileListPayload, signal?: AbortSignal) =>
    apiRequest<ExperienceListElementDTO[]>('/Experiences/GetMobileList', {
      signal,
      method: 'POST',
      body: {
        Date: payload.Date,
        WorkerId: payload.WorkerId,
        CurrentWorkerId: payload.CurrentWorkerId,
      },
    }),

  /** Paged experiences list (supports client filter, search, dates, worker, sort). */
  getList: (payload: GetExperienceListPayload, signal?: AbortSignal) => {
    const { PageEntityCount = 25, SortAscending = false, ...rest } = payload;
    return apiRequest<ExperienceGetListResponse>('/Experiences/GetList', {
      signal,
      method: 'POST',
      body: {
        Page: rest.Page,
        PageEntityCount,
        SortField: rest.SortField,
        SortAscending,
        ExperienceFilter: rest.ExperienceFilter,
      },
    });
  },

  /** Full visit details (request/client/workers + checklist values). */
  getExperience: (id: number, signal?: AbortSignal) =>
    apiRequest<ExperienceDTO>(`/Experiences/GetExperience?id=${id}`, { signal }),

  /** Reference media attached to the request of this visit. */
  getFiles: (experienceId: number, signal?: AbortSignal) =>
    apiRequest<DocumentDTO[]>(`/Experiences/GetFiles?experienceId=${experienceId}`, { signal }),

  /** Save checklist values for a visit. */
  upsertCheckList: (
    experienceId: number,
    items: UpsertCheckListItemPayload[],
    equipmentWorkedCount: number = 0,
    equipmentNames: string[] = []
  ) =>
    apiRequest<ExperienceCheckListDTO>('/experiences/UpsertCheckList', {
      changeFamily: 'experiences',
      method: 'POST',
      body: {
        ExperienceId: experienceId,
        EquipmentWorkedCount: equipmentWorkedCount,
        EquipmentNames: equipmentNames,
        Items: items,
      },
    }),
};

export default experiencesApi;