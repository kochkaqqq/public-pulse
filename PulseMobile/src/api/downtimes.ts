import { apiRequest } from './client';
import type { WorkerDowntimeDTO } from './types';

export interface StartDowntimePayload {
  ExperienceId: number;
  WorkerId: number;
  Reason: string;
  Comment?: string;
  TimeStart?: string;
}

export interface EndDowntimePayload {
  ExperienceId: number;
  WorkerId: number;
  DowntimeId?: number;
  TimeEnd?: string;
}

export const downtimesApi = {
  start: (payload: StartDowntimePayload) =>
    apiRequest<WorkerDowntimeDTO>('/WorkerDowntimes/Start', {
      method: 'POST',
      changeFamily: 'reports',
      body: payload,
    }),

  end: (payload: EndDowntimePayload) =>
    apiRequest<WorkerDowntimeDTO>('/WorkerDowntimes/End', {
      method: 'POST',
      changeFamily: 'reports',
      body: payload,
    }),

  getActive: (experienceId: number, workerId: number) =>
    apiRequest<WorkerDowntimeDTO | null>(
      `/WorkerDowntimes/GetActive?experienceId=${experienceId}&workerId=${workerId}`
    ),

  getList: (experienceId: number, workerId?: number) =>
    apiRequest<WorkerDowntimeDTO[]>(
      `/WorkerDowntimes/GetList?experienceId=${experienceId}${workerId ? `&workerId=${workerId}` : ''}`
    ),
};

export default downtimesApi;
