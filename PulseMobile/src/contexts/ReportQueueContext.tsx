import { isQueueOperationCurrent } from '../data/queuePolicy';
import { useAuth } from '../store/auth';
import { getSessionEpoch } from '../api/client';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { reportsApi } from '../api/reports';
import type { MediaFileDTO } from '../api/types';
import { toLocalIso } from '../utils/date';
import { clearReportDraft, updateDraftMediaS3Key } from '../store/reportDrafts';
import { useToast } from '../components/ToastProvider';

const QUEUE_STORAGE_KEY = '@pulse_report_upload_queue';
const queueStorageWrites = new Map<string, Promise<unknown>>();
function writeQueueStorage(key: string, value: string) {
  const previous = queueStorageWrites.get(key) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(() => AsyncStorage.setItem(key, value));
  queueStorageWrites.set(key, next);
  void next.finally(() => { if (queueStorageWrites.get(key) === next) queueStorageWrites.delete(key); }).catch(() => {});
  return next;
}
const HISTORY_STORAGE_KEY = '@pulse_report_upload_history';

export interface QueueMediaItem {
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

export type QueueItemStatus =
  | 'pending'
  | 'compressing'
  | 'uploading_media'
  | 'saving_report'
  | 'failed'
  | 'success';

export interface ReportQueueItem {
  id: string;
  experienceId: number;
  workerId: number;
  reportId: number;
  draftRevision?: string;
  createdAt: string;
  updatedAt: string;
  status: QueueItemStatus;
  progress: {
    current: number;
    total: number;
    stepText: string;
  };
  lastError: string | null;
  retryCount: number;
  payload: {
    doneWork: string;
    usedMaterials: string;
    futureEquipment: string;
    remainWork: string;
    isWorkDone: boolean;
    isWorkplaceClean: boolean;
    isWorkAccept: boolean;
    media: QueueMediaItem[];
    existingMedia: MediaFileDTO[];
    removedMedia: string[];
    startTime?: string | null;
    endTime?: string | null;
  };
}

export interface ReportQueueContextValue {
  queue: ReportQueueItem[];
  history: ReportQueueItem[];
  activeItem: ReportQueueItem | null;
  isProcessing: boolean;
  isSheetOpen: boolean;
  openSheet: () => void;
  closeSheet: () => void;
  enqueueReport: (
    item: Omit<
      ReportQueueItem,
      'id' | 'createdAt' | 'updatedAt' | 'status' | 'progress' | 'lastError' | 'retryCount'
    >
  ) => Promise<string>;
  retryItem: (id: string) => void;
  retryAllFailed: () => void;
  removeItem: (id: string) => void;
  clearHistory: () => void;
  getItemByExperienceId: (experienceId: number) => ReportQueueItem | undefined;
}

const ReportQueueContext = createContext<ReportQueueContextValue | null>(null);

export function ReportQueueProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const { worker, status } = useAuth();
  const ownerId = worker?.Id;
  const queueStorageKey = `${QUEUE_STORAGE_KEY}_${ownerId ?? 'signedOut'}`;
  const historyStorageKey = `${HISTORY_STORAGE_KEY}_${ownerId ?? 'signedOut'}`;
  const aliveRef = useRef(true);
  const ownerRef = useRef({ ownerId, status });
  ownerRef.current = { ownerId, status };
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  const [queue, setQueue] = useState<ReportQueueItem[]>([]);
  const [history, setHistory] = useState<ReportQueueItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const queueRef = useRef<ReportQueueItem[]>([]);
  queueRef.current = queue;

  const isProcessingRef = useRef(false);
  const restorePromiseRef = useRef<Promise<void>>(Promise.resolve());
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateQueueState = (updater: (prev: ReportQueueItem[]) => ReportQueueItem[]) => {
    if (!aliveRef.current) return Promise.resolve();
    const next = updater(queueRef.current);
    queueRef.current = next;
    setQueue(next);
    const persisted = writeQueueStorage(queueStorageKey, JSON.stringify(next));
    void persisted.catch(error => console.warn('Failed to save queue:', error));
    return persisted;
  };

  const saveHistoryToStorage = (items: ReportQueueItem[]) =>
    writeQueueStorage(historyStorageKey, JSON.stringify(items)).catch(error => console.warn('Failed to save history:', error));

  const pushToHistory = (item: ReportQueueItem) => {
    setHistory((prev) => {
      const filtered = prev.filter((h) => h.id !== item.id);
      const next = [item, ...filtered].slice(0, 20);
      void saveHistoryToStorage(next);
      return next;
    });
  };

  // Restore queue and history on startup
  useEffect(() => {
    restorePromiseRef.current = (async () => {
      try {
        // Previous login may still be finishing a native storage write.
        await queueStorageWrites.get(queueStorageKey)?.catch(() => {});
        let [rawQueue, rawHistory] = await Promise.all([
          AsyncStorage.getItem(queueStorageKey),
          AsyncStorage.getItem(historyStorageKey),
        ]);

        // Migrate only this worker's legacy items; other workers' stored items remain intact.
        if (ownerId && status === 'signedIn') {
          if (!rawQueue) {
            const legacy = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
            rawQueue = JSON.stringify(legacy ? (JSON.parse(legacy) as ReportQueueItem[]).filter(it => it.workerId === ownerId) : []);
            await AsyncStorage.setItem(queueStorageKey, rawQueue);
          }
          if (!rawHistory) {
            const legacy = await AsyncStorage.getItem(HISTORY_STORAGE_KEY);
            rawHistory = JSON.stringify(legacy ? (JSON.parse(legacy) as ReportQueueItem[]).filter(it => it.workerId === ownerId) : []);
            await AsyncStorage.setItem(historyStorageKey, rawHistory);
          }
        }
        if (!aliveRef.current) return;
        if (rawQueue) {
          const items = (JSON.parse(rawQueue) as ReportQueueItem[]).filter(it => it.workerId === ownerId);
          const sanitized = items.map((it) => {
            if (it.status === 'compressing' || it.status === 'uploading_media' || it.status === 'saving_report') {
              return { ...it, status: 'pending' as const };
            }
            return it;
          });
          queueRef.current = sanitized;
          setQueue(sanitized);
        }

        if (rawHistory) {
          setHistory((JSON.parse(rawHistory) as ReportQueueItem[]).filter(it => it.workerId === ownerId));
        }
      } catch (e) {
        console.warn('Failed to restore report queue/history:', e);
      }
    })();
  }, []);

  const processNextInQueue = useCallback(async () => {
    if (!aliveRef.current || ownerRef.current.status !== 'signedIn' || !ownerRef.current.ownerId || isProcessingRef.current) return;

    const currentQueue = queueRef.current;
    const targetItem = currentQueue.find(
      (it) => it.workerId === ownerRef.current.ownerId && (it.status === 'pending' || it.status === 'compressing' || it.status === 'uploading_media' || it.status === 'saving_report')
    );

    if (!targetItem) {
      setIsProcessing(false);
      isProcessingRef.current = false;
      return;
    }

    isProcessingRef.current = true;
    setIsProcessing(true);

    const itemId = targetItem.id;
    const processingEpoch = getSessionEpoch();
    const isCurrent = () => isQueueOperationCurrent({
      alive: aliveRef.current, startedEpoch: processingEpoch, currentEpoch: getSessionEpoch(),
      ownerId: ownerRef.current.ownerId, itemWorkerId: targetItem.workerId,
      itemId, queuedIds: queueRef.current.map(item => item.id),
    });
    const assertSession = () => {
      if (!isCurrent()) throw new Error('Сессия изменилась; отправка приостановлена');
    };

    try {
      // 1. Process media files
      const mediaList = targetItem.payload.media.map(media => ({ ...media }));
      const totalMedia = mediaList.length;

      for (let i = 0; i < totalMedia; i++) {
        const media = mediaList[i];
        if (media.isUploadedToS3 && media.s3Key) {
          continue; // Already in S3
        }

        // Update progress: Compressing / Uploading
        updateQueueState((prev) =>
          prev.map((it) => {
            if (it.id !== itemId) return it;
            return {
              ...it,
              status: 'uploading_media',
              progress: {
                current: i + 1,
                total: totalMedia + 1,
                stepText: `Загрузка фото ${i + 1} из ${totalMedia} в S3…`,
              },
            };
          })
        );

        let uploadUri = media.localUri;
        let uploadMime = media.mimeType;

        const isImage = !uploadMime || uploadMime.startsWith('image/');
        if (isImage) {
          try {
            const manipResult = await manipulateAsync(
              media.localUri,
              [{ resize: { width: 1920 } }],
              { compress: 0.8, format: SaveFormat.JPEG }
            );
            uploadUri = manipResult.uri;
            uploadMime = 'image/jpeg';
          } catch (err) {
            console.warn('Image compression failed, using original', err);
          }
        }

        assertSession();
        const up = await reportsApi.uploadMediaFile(uploadUri, uploadMime);
        assertSession();

        // Record S3 result in queue item and draft
        media.isUploadedToS3 = true;
        media.s3Key = up.FileLink;
        media.s3Name = up.Name;
        media.size = up.Size;

        await updateDraftMediaS3Key(targetItem.experienceId, targetItem.workerId, media.id, up, targetItem.draftRevision);
        assertSession();

        updateQueueState((prev) =>
          prev.map((it) => {
            if (it.id !== itemId) return it;
            return {
              ...it,
              updatedAt: new Date().toISOString(),
              payload: {
                ...it.payload,
                media: [...mediaList],
              },
            };
          })
        );
      }

      // 2. Save report to backend
      updateQueueState((prev) =>
        prev.map((it) => {
          if (it.id !== itemId) return it;
          return {
            ...it,
            status: 'saving_report',
            progress: {
              current: totalMedia + 1,
              total: totalMedia + 1,
              stepText: 'Сохранение отчёта на сервере…',
            },
          };
        })
      );

      const nowLocal = toLocalIso(new Date());
      const filesToAdd: MediaFileDTO[] = mediaList
        .filter((m) => m.isUploadedToS3 && m.s3Key)
        .map((m) => ({
          Name: m.s3Name || m.fileName,
          Description: m.description?.trim() || m.s3Name || m.fileName,
          MimeType: m.mimeType,
          FileLink: m.s3Key!,
        }));

      const updateMediaFiles = targetItem.payload.existingMedia.map((f) => ({
        Name: f.Name,
        Description: f.Description ?? '',
      }));

      assertSession();
      const saved = await reportsApi.updateReport({
        Id: targetItem.reportId,
        ExperienceId: targetItem.experienceId,
        StartTime: targetItem.payload.startTime ?? undefined,
        EndTime: targetItem.payload.endTime ?? undefined,
        UpdateOn: nowLocal,
        DoneWork: targetItem.payload.doneWork,
        UsedMaterials: targetItem.payload.usedMaterials,
        FutureEquipment: targetItem.payload.futureEquipment,
        RemainWork: targetItem.payload.remainWork,
        IsWorkDone: targetItem.payload.isWorkDone,
        IsWorkplaceClean: targetItem.payload.isWorkplaceClean,
        IsWorkAccept: targetItem.payload.isWorkAccept,
        Files: filesToAdd,
        FilesToRemove: targetItem.payload.removedMedia,
        UpdateMediaFiles: updateMediaFiles,
      });
      assertSession();
      // 3. Cleanup draft and mark success
      if (targetItem.draftRevision) {
        await clearReportDraft(targetItem.experienceId, targetItem.workerId, targetItem.draftRevision);
      }
      assertSession();

      toast.success('Отчёт отправлен', `Выезд №${targetItem.experienceId}`);

      const successItem: ReportQueueItem = {
        ...targetItem,
        status: 'success',
        progress: {
          current: totalMedia + 1,
          total: totalMedia + 1,
          stepText: 'Отчёт успешно сохранён',
        },
        updatedAt: new Date().toISOString(),
      };

      pushToHistory(successItem);

      updateQueueState((prev) =>
        prev.map((it) => (it.id === itemId ? successItem : it))
      );

      // Auto-remove successful item from active queue after 2.5 seconds
      setTimeout(() => {
        updateQueueState((prev) => prev.filter((it) => it.id !== itemId));
      }, 2500);
    } catch (err) {
      if (!isCurrent()) return;
      const msg = err instanceof Error ? err.message : 'Сбой сети при отправке отчёта';
      console.warn(`Report queue item ${itemId} failed:`, err);

      const failedItem: ReportQueueItem = {
        ...targetItem,
        status: 'failed',
        lastError: msg,
        retryCount: targetItem.retryCount + 1,
        updatedAt: new Date().toISOString(),
        progress: {
          ...targetItem.progress,
          stepText: `Ошибка: ${msg}`,
        },
      };

      updateQueueState((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, status: failedItem.status, lastError: msg, retryCount: it.retryCount + 1, progress: failedItem.progress } : it))
      );

      toast.error('Ошибка отправки отчёта', `Выезд №${targetItem.experienceId}: ${msg}`);

      // Schedule exponential retry (5s, 15s, 30s, max 60s)
      const nextDelay = Math.min(5000 * 2 ** targetItem.retryCount, 60000);
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = setTimeout(() => {
        if (!aliveRef.current || processingEpoch !== getSessionEpoch()) return;
        updateQueueState(prev => prev.map(item => item.id === itemId && item.status === 'failed'
          ? { ...item, status: 'pending' } : item));
      }, nextDelay);
    } finally {
      isProcessingRef.current = false;
      if (!aliveRef.current) return;
      setIsProcessing(false);
      setTimeout(() => {
        const hasMore = queueRef.current.some((it) => it.status === 'pending');
        if (hasMore) void processNextInQueue();
      }, 500);
    }
  }, [toast]);

  // Trigger processor whenever queue changes and has pending items
  useEffect(() => {
    const hasPending = queue.some((it) => it.status === 'pending');
    if (hasPending && !isProcessingRef.current) {
      void processNextInQueue();
    }
  }, [queue, processNextInQueue]);

  // Auto-retry when network state reconnects
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    try {
      const sub = Network.addNetworkStateListener((state) => {
        if (state.isConnected && state.isInternetReachable) {
          const hasFailed = queueRef.current.some((it) => it.status === 'failed');
          if (hasFailed) {
            updateQueueState((prev) =>
              prev.map((it) => (it.status === 'failed' ? { ...it, status: 'pending' } : it))
            );
          }
        }
      });
      unsubscribe = () => sub.remove();
    } catch (e) {
      console.warn('Network listener unavailable:', e);
    }

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        const hasFailed = queueRef.current.some((it) => it.status === 'failed');
        if (hasFailed) {
          updateQueueState((prev) =>
            prev.map((it) => (it.status === 'failed' ? { ...it, status: 'pending' } : it))
          );
        }
      }
    };
    const appStateSub = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      unsubscribe?.();
      appStateSub.remove();
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
    };
  }, []);

  const enqueueReport = useCallback(
    async (
      params: Omit<
        ReportQueueItem,
        'id' | 'createdAt' | 'updatedAt' | 'status' | 'progress' | 'lastError' | 'retryCount'
      >
    ): Promise<string> => {
      await restorePromiseRef.current;
      if (!aliveRef.current || ownerRef.current.status !== 'signedIn' || params.workerId !== ownerRef.current.ownerId) throw new Error('Сотрудник не соответствует текущей сессии');
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const nowIso = new Date().toISOString();
      const totalSteps = params.payload.media.length + 1;

      const newItem: ReportQueueItem = {
        ...params,
        id,
        createdAt: nowIso,
        updatedAt: nowIso,
        status: 'pending',
        progress: {
          current: 0,
          total: totalSteps,
          stepText: 'В очереди на отправку…',
        },
        lastError: null,
        retryCount: 0,
      };

      await updateQueueState((prev) => {
        const filtered = prev.filter((it) => it.experienceId !== params.experienceId);
        return [...filtered, newItem];
      });

      return id;
    },
    []
  );

  const retryItem = useCallback((id: string) => {
    updateQueueState((prev) =>
      prev.map((it) => (it.id === id ? { ...it, status: 'pending', lastError: null } : it))
    );
  }, []);

  const retryAllFailed = useCallback(() => {
    updateQueueState((prev) =>
      prev.map((it) => (it.status === 'failed' ? { ...it, status: 'pending', lastError: null } : it))
    );
  }, []);

  const removeItem = useCallback((id: string) => {
    updateQueueState((prev) => prev.filter((it) => it.id !== id));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    void writeQueueStorage(historyStorageKey, '[]').catch(error => console.warn('Failed to clear history:', error));
  }, []);

  const getItemByExperienceId = useCallback(
    (experienceId: number) => {
      return queue.find((it) => it.experienceId === experienceId);
    },
    [queue]
  );

  const activeItem = queue.find(
    (it) => it.status === 'uploading_media' || it.status === 'compressing' || it.status === 'saving_report'
  ) ?? null;

  const value: ReportQueueContextValue = {
    queue,
    history,
    activeItem,
    isProcessing,
    isSheetOpen,
    openSheet: () => setIsSheetOpen(true),
    closeSheet: () => setIsSheetOpen(false),
    enqueueReport,
    retryItem,
    retryAllFailed,
    removeItem,
    clearHistory,
    getItemByExperienceId,
  };

  return <ReportQueueContext.Provider value={value}>{children}</ReportQueueContext.Provider>;
}

export function useReportQueue(): ReportQueueContextValue {
  const ctx = useContext(ReportQueueContext);
  if (!ctx) {
    throw new Error('useReportQueue must be used within a ReportQueueProvider');
  }
  return ctx;
}
