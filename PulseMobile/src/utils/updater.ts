import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/**
 * Compares two semantic version strings (e.g. "1.0.1" and "1.0.0").
 * Returns:
 *   1 if v1 > v2 (v1 is newer)
 *  -1 if v1 < v2 (v1 is older)
 *   0 if v1 === v2
 */
export function compareSemVer(v1: string, v2: string): number {
  const clean1 = (v1 || '').replace(/^v/i, '').trim();
  const clean2 = (v2 || '').replace(/^v/i, '').trim();

  const parts1 = clean1.split('.').map((p) => parseInt(p, 10) || 0);
  const parts2 = clean2.split('.').map((p) => parseInt(p, 10) || 0);

  const length = Math.max(parts1.length, parts2.length);

  for (let i = 0; i < length; i++) {
    const num1 = parts1[i] ?? 0;
    const num2 = parts2[i] ?? 0;

    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }

  return 0;
}

/**
 * Returns true if remoteVersion is strictly newer than currentVersion.
 */
export function isNewerVersion(remoteVersion: string, currentVersion: string): boolean {
  return compareSemVer(remoteVersion, currentVersion) > 0;
}

/**
 * Formats byte count into human-readable string (e.g. "32.5 МБ").
 */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 Б';
  const k = 1024;
  const sizes = ['Б', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * Downloads the APK from downloadUrl and launches the Android PackageInstaller.
 */
export async function downloadAndInstallApk(
  downloadUrl: string,
  fileName: string = 'PulseUpdate.apk',
  onProgress?: (percent: number, bytesWritten: number, totalBytes: number) => void
): Promise<void> {
  const sanitizedName = fileName.replace(/[^\w.\-]/g, '_') || 'PulseUpdate.apk';
  const targetDir = new FileSystem.Directory(FileSystem.Paths.cache, 'pulse-updates');

  if (!targetDir.exists) {
    targetDir.create({ idempotent: true });
  }

  const targetFile = new FileSystem.File(targetDir, sanitizedName);

  // If previous APK exists with this name, clean it up
  try {
    if (targetFile.exists) {
      targetFile.delete();
    }
  } catch {
    // ignore
  }

  const downloadTask = FileSystem.File.createDownloadTask(downloadUrl, targetFile, {
    onProgress: (data) => {
      const total = data.totalBytes > 0 ? data.totalBytes : 1;
      const progress = Math.min(Math.max(data.bytesWritten / total, 0), 1);
      const percent = Math.round(progress * 100);
      onProgress?.(percent, data.bytesWritten, data.totalBytes);
    },
  });

  await downloadTask.downloadAsync();

  if (Platform.OS === 'android') {
    // Android requires content:// URI via FileProvider instead of raw file:// URI
    const { getContentUriAsync } = await import('expo-file-system/legacy');
    const contentUri = await getContentUriAsync(targetFile.uri);

    // Intent flags:
    // FLAG_GRANT_READ_URI_PERMISSION = 1 (0x00000001)
    // FLAG_ACTIVITY_NEW_TASK = 268435456 (0x10000000)
    const flags = 1 | 268435456;

    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags,
      });
    } catch {
      // Fallback: if IntentLauncher fails, open via Sharing sheet
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(targetFile.uri, {
          mimeType: 'application/vnd.android.package-archive',
          dialogTitle: 'Установка обновления',
        });
      }
    }
  } else {
    // For iOS / other platforms, open share sheet
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(targetFile.uri, {
        mimeType: 'application/vnd.android.package-archive',
      });
    } else {
      throw new Error('Установка APK поддерживается только на устройствах Android');
    }
  }
}
