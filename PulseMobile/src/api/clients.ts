import { apiRequest } from './client';
import type {
  ClientDetailsDTO,
  ClientGetListResponse,
  ClientSelectionDTO,
  ClientSort,
} from './types';

export interface ClientFilterPayload {
  Name?: string;
  Address?: string;
  Contact?: string;
  EMail?: string;
  Phone?: string;
  FromDate?: string | null;
  ToDate?: string | null;
  ExperienceName?: string;
  RequestName?: string;
  WorkerIds?: number[];
  ParentId?: number;
}

export interface GetClientListPayload {
  Page: number;
  PageEntitiesCount: number;
  SortField: ClientSort;
  SortAscending?: boolean;
  ClientFilter: ClientFilterPayload;
}

/** Paged client list. Returns [items, total] (serialized .NET Tuple). */
export const clientsApi = {
  getList: (payload: GetClientListPayload, signal?: AbortSignal) =>
    apiRequest<ClientGetListResponse>('/Clients/GetList', {
      signal,
      method: 'POST',
      body: {
        Page: payload.Page,
        PageEntitiesCount: payload.PageEntitiesCount ?? 25,
        SortField: payload.SortField,
        SortAscending: payload.SortAscending ?? false,
        ClientFilter: payload.ClientFilter,
      },
    }),

  /** Full client details (name/address/contact/email/phone/parent/children). */
  getClient: (id: number, signal?: AbortSignal) => apiRequest<ClientDetailsDTO>(`/Clients/GetClient?id=${id}`, { signal }),

  /** Lightweight selection list for pickers (id + name only). */
  getSelectionList: (signal?: AbortSignal) => apiRequest<ClientSelectionDTO[]>('/Clients/GetSelectionDTOList', { signal }),
};

export default clientsApi;