import { apiRequest } from './client';
import type { WorkerDTO } from './types';

export const workersApi = {
  /** Resolve a worker from their API key. Used at login and app start. */
  getByApiKey: (apiKey: string) =>
    apiRequest<WorkerDTO>(`/Workers/GetWorkerByApiKey?apiKey=${encodeURIComponent(apiKey)}`, {
      apiKey,
    }),

  /** Full list of workers (id + name), used by the plan's worker picker. */
  getDTOList: (signal?: AbortSignal) => apiRequest<WorkerDTO[]>('/Workers/GetWorkerDTOList', { signal }),

  /** Register the device push (FCM) token for a worker. */
  updateFcmToken: (workerId: number, fcmToken: string) =>
    apiRequest<{ message: string }>('/Workers/UpdateFcmToken', {
      method: 'PUT',
      body: { WorkerId: workerId, FcmToken: fcmToken },
    }),
};

export default workersApi;