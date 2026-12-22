import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MediaFileDTO, ReportDTO } from '../api/types';

export interface DraftMediaItem {
  id: string;
  localUri: string;
  mimeType: string;
  fileName: string;
  description: string;
  isUploadedToS3: boolean;
  s3Key?: string;
  s3Name?: string;
  size?: number;
}

export interface ReportDraft {
  experienceId: number;
  workerId: number;
  reportId: number;
  updatedAt: string; // ISO format
  revision?: string; // user revision; uploading media does not change it
  doneWork: string;
  usedMaterials: string;
  futureEquipment: string;
  remainWork: string;
  isWorkDone: boolean;
  isWorkplaceClean: boolean;
  isWorkAccept: boolean;
  media: DraftMediaItem[];
  existingMedia: MediaFileDTO[];
  removedMedia: string[];
}

export function getDraftStorageKey(experienceId: number, workerId: number): string {
  return `@pulse_report_draft_${experienceId}_${workerId}`;
}

const draftOperations = new Map<string, Promise<unknown>>();
function withDraftLock<T>(key: string, action: () => Promise<T>): Promise<T> {
  const previous = draftOperations.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(action);
  draftOperations.set(key, next);
  void next.finally(() => { if (draftOperations.get(key) === next) draftOperations.delete(key); }).catch(() => {});
  return next;
}
async function readDraft(key: string): Promise<ReportDraft | null> {
  const raw = await AsyncStorage.getItem(key);
  return raw ? JSON.parse(raw) as ReportDraft : null;
}
export function saveReportDraft(draft: ReportDraft): Promise<void> {
  const key = getDraftStorageKey(draft.experienceId, draft.workerId);
  return withDraftLock(key, () => AsyncStorage.setItem(key, JSON.stringify(draft)));
}
export function getReportDraft(experienceId: number, workerId: number): Promise<ReportDraft | null> {
  const key = getDraftStorageKey(experienceId, workerId);
  return withDraftLock(key, () => readDraft(key));
}
export function updateDraftMediaS3Key(
  experienceId: number, workerId: number, mediaId: string,
  s3Result: { FileLink: string; Name: string; MimeType?: string; Size?: number },
  expectedRevision?: string,
): Promise<void> {
  const key = getDraftStorageKey(experienceId, workerId);
  return withDraftLock(key, async () => {
    const draft = await readDraft(key);
    if (!draft || !expectedRevision || (draft.revision ?? draft.updatedAt) !== expectedRevision) return;
    const item = draft.media.find(media => media.id === mediaId);
    if (!item) return;
    item.isUploadedToS3 = true;
    item.s3Key = s3Result.FileLink;
    item.s3Name = s3Result.Name;
    if (s3Result.Size != null) item.size = s3Result.Size;
    await AsyncStorage.setItem(key, JSON.stringify(draft));
  });
}
/** Queue completion passes the submitted revision; manual discard may omit it. */
export function clearReportDraft(experienceId: number, workerId: number, expectedRevision?: string): Promise<void> {
  const key = getDraftStorageKey(experienceId, workerId);
  return withDraftLock(key, async () => {
    if (expectedRevision !== undefined) {
      const draft = await readDraft(key);
      if (!draft || (draft.revision ?? draft.updatedAt) !== expectedRevision) return;
    }
    await AsyncStorage.removeItem(key);
  });
}

/**
 * Check whether a draft contains real user modifications compared to an existing report.
 */
export function hasDraftMeaningfulChanges(
  draft: ReportDraft,
  serverReport: ReportDTO | null
): boolean {
  if (!serverReport) {
    return (
      Boolean(draft.doneWork.trim()) ||
      Boolean(draft.usedMaterials.trim()) ||
      Boolean(draft.futureEquipment.trim()) ||
      Boolean(draft.remainWork.trim()) ||
      draft.isWorkDone ||
      draft.isWorkplaceClean ||
      draft.isWorkAccept ||
      draft.media.length > 0
    );
  }

  const sDone = serverReport.DoneWork ?? '';
  const sMat = serverReport.UsedMaterials ?? '';
  const sEq = serverReport.FutureEquipment ?? '';
  const sRem = serverReport.RemainWork ?? '';
  const sDoneOk = serverReport.IsWorkDone ?? false;
  const sClean = serverReport.IsWorkplaceClean ?? false;
  const sAccept = serverReport.IsWorkAccept ?? false;

  return (
    draft.doneWork.trim() !== sDone.trim() ||
    draft.usedMaterials.trim() !== sMat.trim() ||
    draft.futureEquipment.trim() !== sEq.trim() ||
    draft.remainWork.trim() !== sRem.trim() ||
    draft.isWorkDone !== sDoneOk ||
    draft.isWorkplaceClean !== sClean ||
    draft.isWorkAccept !== sAccept ||
    draft.media.length > 0 ||
    draft.removedMedia.length > 0
  );
}
