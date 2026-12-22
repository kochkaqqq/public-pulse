import { apiRequest } from './client';
import type {
  RequestDetailsDTO,
  RequestFilterPayload,
  RequestGetListResponse,
  RequestSort,
} from './types';

export interface GetRequestListPayload {
  Page: number;
  PageEntitiesCount: number;
  SortField: RequestSort;
  SortAscending?: boolean;
  RequestFilter: RequestFilterPayload;
}

export const requestsApi = {
  /** Paged requests list (supports clientId filter, search, dates, sort). */
  getList: (payload: GetRequestListPayload, signal?: AbortSignal) =>
    apiRequest<RequestGetListResponse>('/Requests/GetList', {
      signal,
      method: 'POST',
      body: {
        Page: payload.Page,
        PageEntitiesCount: payload.PageEntitiesCount ?? 25,
        SortField: payload.SortField,
        SortAscending: payload.SortAscending ?? false,
        RequestFilter: payload.RequestFilter,
      },
    }),

  /** Full request details (client/reason/funds/internal info/files). */
  getRequest: (id: number, signal?: AbortSignal) => apiRequest<RequestDetailsDTO>(`/Requests/GetRequest?id=${id}`, { signal }),
};

export default requestsApi;