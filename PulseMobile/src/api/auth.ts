import { apiRequest } from './client';
import type { WorkerDTO } from './types';

export interface WorkerLoginResponse {
  AccessToken: string;
  RefreshToken: string;
  Worker: WorkerDTO;
}

/** Mobile/field login by the worker's API key -> issues a JWT + worker profile. */
export const authApi = {
  loginWorker: (apiKey: string) =>
    apiRequest<WorkerLoginResponse>('/Auth/login-worker', {
      method: 'POST',
      auth: false, // anonymous endpoint
      body: { ApiKey: apiKey },
    }),
};

export default authApi;