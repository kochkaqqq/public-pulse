import { API_BASE_URL } from '../config';
import { apiRequest } from './client';

export interface AppUpdateInfo {
  LatestVersion: string;
  VersionCode: number;
  MinSupportedVersion: string;
  ReleaseNotes: string;
  DownloadUrl: string;
  HasApkFile: boolean;
  FileSizeBytes: number;
}

export const appUpdateApi = {
  /** Check if there is an update available on the server */
  checkUpdate: () => apiRequest<AppUpdateInfo>('/api/app-update/check', { auth: false }),

  /** Get absolute download URL for the APK */
  getDownloadUrl: (relativePath?: string) => {
    const path = relativePath || '/api/app-update/download';
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }
    return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
  },
};

export default appUpdateApi;
