import { apiRequest } from './client';
import type { MediaFileDTO, ReportDTO, UploadMediaResult } from './types';

export interface GetReportByExperienceResult {
  data: ReportDTO | null;
}

export interface UpdateReportPayload {
  Id: number; // 0 => creates a new report for ExperienceId
  ExperienceId: number;
  StartTime?: string | null;
  EndTime?: string | null;
  DoneWork?: string;
  UsedMaterials?: string;
  FutureEquipment?: string;
  RemainWork?: string;
  IsWorkDone?: boolean;
  IsWorkplaceClean?: boolean;
  IsWorkAccept?: boolean;
  UpdateOn: string;
  Files?: MediaFileDTO[];
  FilesToRemove?: string[];
  UpdateMediaFiles?: Array<{ Name: string; Description?: string | null }>;
}

export interface AddWorkerReportInfoPayload {
  ExperienceId: number;
  WorkerId: number;
  TimeStart: string;
  Latitude?: number | null;
  Longitude?: number | null;
  Location?: string | null;
}

export interface FillWorkerReportInfoPayload {
  ExperienceId?: number;
  ReportId?: number;
  WorkerId: number;
  TimeStart?: string | null;
  TimeEnd?: string | null;
}

export const reportsApi = {
  /** Report for a visit (null when none yet). */
  getByExperience: async (experienceId: number, signal?: AbortSignal): Promise<ReportDTO | null> => {
    const report = await apiRequest<ReportDTO | null | undefined>(
      `/reports/GetReportByExperience?experienceId=${experienceId}`, { signal },
    );
    return report ?? null;
  },

  /** Create/update the report for a visit. */
  updateReport: (payload: UpdateReportPayload) =>
    apiRequest<ReportDTO>('/reports/UpdateReport', {
      changeFamily: 'reports',
      method: 'PUT',
      body: payload,
    }),

  /** "Start work" — records per-worker start time + geolocation. */
  addWorkerReportInfo: (payload: AddWorkerReportInfoPayload) =>
    apiRequest<void>('/reports/AddWorkerReportInfo', {
      changeFamily: 'reports',
      method: 'POST',
      body: payload,
    }),

  /** "Finish visit" — records the per-worker end time. */
  fillWorkerReportInfo: (payload: FillWorkerReportInfoPayload) =>
    apiRequest<void>('/reports/FillWorkerReportInfo', {
      changeFamily: 'reports',
      method: 'POST',
      body: payload,
    }),

  /** Upload a media file (multipart) and return the S3 reference. */
  uploadMedia: (formData: FormData) =>
    apiRequest<UploadMediaResult>('/reports/UploadMedia', {
      method: 'POST',
      body: formData,
      timeoutMs: 120000,
    }),

  /** Native multipart upload from local URI via expo-file-system (avoids FormData bugs in React Native). */
  uploadMediaFile: async (uri: string, mimeType?: string): Promise<UploadMediaResult> => {
    const { File, UploadType } = await import('expo-file-system');
    const { API_BASE_URL } = await import('../config');
    const { getValidAccessToken, refreshTokens, getAccessToken, getSessionEpoch, ApiError } = await import('./client');

    const uploadEpoch = getSessionEpoch();
    let token = await getValidAccessToken();
    const file = new File(uri);

    const doUpload = async (authToken: string | null) => {
      if (uploadEpoch !== getSessionEpoch()) throw new ApiError('Сессия изменилась', 401);
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      return await file.upload(`${API_BASE_URL}/reports/UploadMedia`, {
        httpMethod: 'POST',
        uploadType: UploadType.MULTIPART,
        fieldName: 'file',
        mimeType: mimeType || undefined,
        headers,
      });
    };

    let result = await doUpload(token);

    if (uploadEpoch !== getSessionEpoch()) throw new ApiError('Сессия изменилась', 401);
    if (result.status === 401) {
      const refreshed = await refreshTokens();
      if (refreshed) {
        token = getAccessToken();
        result = await doUpload(token);
      } else {
        throw new ApiError('Сессия истекла, войдите снова', 401);
      }
    }

    if (result.status >= 400) {
      throw new ApiError(`Ошибка загрузки файла (${result.status}): ${result.body}`, result.status);
    }

    const data = JSON.parse(result.body);
    return {
      Name: data.name ?? data.Name,
      Description: data.description ?? data.Description,
      MimeType: data.mimeType ?? data.MimeType,
      FileLink: data.fileLink ?? data.FileLink,
      Size: data.size ?? data.Size,
    };
  },

  /** Resolve a presigned URL to render a stored media file. */
  getPresignedDownloadUrl: (fileName: string) =>
    apiRequest<{ DownloadUrl: string }>(
      `/reports/GetMediaPresignedDownloadUrl?fileName=${encodeURIComponent(fileName)}`
    ),
};

export default reportsApi;
