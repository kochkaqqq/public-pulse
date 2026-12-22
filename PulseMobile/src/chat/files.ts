import { Directory, File, Paths } from 'expo-file-system';
import { downloadAsync, getContentUriAsync } from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import * as Crypto from 'expo-crypto';
import { API_BASE_URL } from '../config';
import { ApiError, getSessionEpoch, getValidAccessToken } from '../api/client';
import type { ChatAttachment } from '../api/chats';
import { beginNativeOperation } from './navigation';
const revoked = new Set<string>();
const generations = new Map<string, number>();
let cleaned = false;
export function cleanPreviousChatFiles() {
  if (cleaned) return;
  cleaned = true;
  try {
    for (const entry of new Directory(Paths.cache).list()) {
      if (entry instanceof Directory && /^pulse-chat-\d+$/.test(entry.name)) entry.delete();
    }
  } catch { /* The OS also evicts the cache directory. */ }
}
const directory = (epoch: number, id?: string) => new Directory(Paths.cache, `pulse-chat-${epoch}`, ...(id ? [id] : []));
export function allowChatFiles(epoch: number, id: string) { revoked.delete(`${epoch}:${id}`); }
export function clearChatFiles(epoch: number, id?: string) {
  const key = `${epoch}:${id ?? '*'}`;
  generations.set(key,(generations.get(key) ?? 0)+1);
  revoked.add(`${epoch}:${id ?? '*'}`);
  try { const dir = directory(epoch,id); if (dir.exists) dir.delete(); } catch { /* Cache cleanup can be retried on next launch. */ }
}
export async function openChatAttachment(chatId: string, attachment: ChatAttachment) {
  const epoch = getSessionEpoch();
  const generation = generations.get(`${epoch}:${chatId}`) ?? 0;
  const valid = () => epoch === getSessionEpoch() && !revoked.has(`${epoch}:*`) && !revoked.has(`${epoch}:${chatId}`) && generation === (generations.get(`${epoch}:${chatId}`) ?? 0);
  if (!valid()) throw new Error('Доступ к файлу закрыт');
  const token = await getValidAccessToken();
  if (!token || !valid()) throw new Error('Сессия изменилась');
  const dir = directory(epoch,chatId);
  dir.create({ intermediates: true, idempotent: true });
  const name = attachment.FileName.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_');
  const file = new File(dir,`${Crypto.randomUUID()}-${name || 'file'}`);
  let end: (() => void) | undefined;
  try {
    // The status-bearing API lets the caller distinguish access revocation from
    // an I/O failure; File.downloadFileAsync only returns the destination File.
    const result = await downloadAsync(`${API_BASE_URL}/chats/${chatId}/attachments/${attachment.Id}/content`, file.uri, { headers: { Authorization: `Bearer ${token}` } });
    if (result.status >= 400) throw new ApiError(result.status === 404 || result.status === 403 ? 'Файл недоступен' : 'Не удалось скачать файл',result.status);
    if (!valid()) throw new Error('Доступ к файлу закрыт');
    end = beginNativeOperation();
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: await getContentUriAsync(file.uri), type: attachment.ContentType, flags: 1 | 268435456 });
    } catch {
      if (!valid()) throw new Error('Сессия изменилась');
      if (!await Sharing.isAvailableAsync()) throw new Error('Нет приложения для открытия файла');
      await Sharing.shareAsync(file.uri, { mimeType: attachment.ContentType });
    }
  } catch (error) {
    try { if (file.exists) file.delete(); } catch { }
    throw error;
  } finally { end?.(); }
}
