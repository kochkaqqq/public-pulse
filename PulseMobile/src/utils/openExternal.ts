import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { reportsApi } from '../api/reports';
import { buildName } from './media';

/**
 * Скачивает файл по presigned-URL во временную папку и открывает его.
 * - Android: через системный интент (дефолтная программа для типа файла).
 * - iOS/запасной: share-лист «Открыть в…» (произвольный file:// открыть напрямую нельзя).
 */
export async function openExternalFile(opts: {
  /** S3 key → будет резолвлен presigned-URL; либо готовый URL. */
  fileName?: string;
  url?: string;
  mimeType?: string;
  name?: string;
}): Promise<void> {
  const url = opts.url ?? (opts.fileName ? await resolveUrl(opts.fileName) : null);
  if (!url) throw new Error('Не удалось получить ссылку на файл');

  const name = sanitizeName(opts.name ?? buildName(opts.fileName));
  const dir = new FileSystem.Directory(FileSystem.Paths.cache, 'pulse-media');
  if (!dir.exists) dir.create({ idempotent: true });

  const file = new FileSystem.File(dir, `${Date.now()}-${name}`);
  await FileSystem.File.downloadFileAsync(url, file, { idempotent: true });

  if (Platform.OS === 'android') {
    const { getContentUriAsync } = await import('expo-file-system/legacy');
    const contentUri = await getContentUriAsync(file.uri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: opts.mimeType,
      flags: 1 | 268435456 /* FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK */,
    });
    return;
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: opts.mimeType });
  } else {
    throw new Error('На этом устройстве нет приложения для открытия файлов');
  }
}

function resolveUrl(fileName: string): Promise<string> {
  return reportsApi.getPresignedDownloadUrl(fileName).then((res) => res.DownloadUrl);
}

function sanitizeName(name: string): string {
  const base = name.split('?')[0].split('/').pop() || 'file';
  return base.replace(/[^\w.\-]/g, '_');
}