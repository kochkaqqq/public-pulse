import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ExperienceCheckListDTO } from '../api/types';
import { experiencesApi } from '../api/experiences';
import { clearChecklistDraft, readChecklistDraft, writeChecklistDraft } from '../store/checklistDrafts';
import { checklistFingerprint, checklistFromServer, checklistPayload, newEquipmentId, type ChecklistState } from '../utils/checklistState';

export function useChecklistEditor(
  experienceId: number,
  workerId: number,
  server: ExperienceCheckListDTO,
  editable: boolean,
  onSaved: (checklist: ExperienceCheckListDTO) => void,
) {
  const client = useQueryClient();
  const serverRef = useRef(server);
  serverRef.current = server;
  const editableRef = useRef(editable);
  editableRef.current = editable;
  const [state, setState] = useState(() => checklistFromServer(server));
  const stateRef = useRef(state);
  const baseRef = useRef(checklistFingerprint(server));
  const checklistIdRef = useRef(server.CheckListId);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const writeRevision = useRef(0);
  const draftRevisionRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [storageStatus, setStorageStatus] = useState<'server' | 'writing' | 'local' | 'error'>('server');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setReady(false);
    setLoadError(null);
    void readChecklistDraft(experienceId, workerId).then(draft => {
      if (!active) return;
      const currentServer = serverRef.current;
      const next = draft?.state ?? checklistFromServer(currentServer);
      stateRef.current = next;
      baseRef.current = draft?.baseFingerprint ?? checklistFingerprint(currentServer);
      checklistIdRef.current = draft?.checklistId ?? currentServer.CheckListId;
      draftRevisionRef.current = draft?.revision ?? null;
      dirtyRef.current = Boolean(draft);
      setState(next);
      setStorageStatus(draft ? 'local' : 'server');
      setReady(true);
    }).catch(reason => {
      if (active) setLoadError(reason instanceof Error ? reason.message : 'Не удалось прочитать локальный черновик');
    });
    return () => { active = false; };
  }, [experienceId, workerId, loadAttempt]);

  const fingerprint = checklistFingerprint(server);
  useEffect(() => {
    if (!ready || dirtyRef.current || savingRef.current) return;
    const next = checklistFromServer(serverRef.current);
    stateRef.current = next;
    baseRef.current = fingerprint;
    checklistIdRef.current = serverRef.current.CheckListId;
    setState(next);
  }, [fingerprint, server.CheckListId, ready]);

  const persist = (next: ChecklistState) => {
    const revision = ++writeRevision.current;
    const draftRevision = newEquipmentId();
    draftRevisionRef.current = draftRevision;
    setStorageStatus('writing');
    void writeChecklistDraft({
      version: 1, experienceId, workerId, checklistId: checklistIdRef.current, revision: draftRevision,
      baseFingerprint: baseRef.current, state: next,
    }).then(() => {
      if (mountedRef.current && revision === writeRevision.current) setStorageStatus('local');
    }).catch(() => {
      if (mountedRef.current && revision === writeRevision.current) setStorageStatus('error');
    });
  };

  const change = (update: (previous: ChecklistState) => ChecklistState) => {
    if (!ready || !editableRef.current || savingRef.current) return;
    const next = update(stateRef.current);
    stateRef.current = next;
    dirtyRef.current = true;
    setState(next);
    setError(null);
    // Start persistence from the input event, rather than a debounced effect
    // which could be lost when the sheet/screen unmounts immediately afterwards.
    persist(next);
  };

  const save = async (): Promise<boolean> => {
    if (!ready || !editableRef.current || savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const submittedState = stateRef.current;
      const submittedRevision = draftRevisionRef.current;
      const payload = checklistPayload(submittedState);
      const updated = await experiencesApi.upsertCheckList(experienceId, payload.items, payload.count, payload.names);
      if (!updated) throw new Error('Сервер не подтвердил сохранение чеклиста');
      // A command invalidates queries. Cancel any fetch of the older snapshot
      // before putting the command's confirmed result into the cache.
      await client.cancelQueries({ queryKey: ['experiences', 'detail', experienceId], exact: true });
      const next = checklistFromServer(updated);
      stateRef.current = next;
      baseRef.current = checklistFingerprint(updated);
      checklistIdRef.current = updated.CheckListId;
      dirtyRef.current = false;
      ++writeRevision.current;
      onSaved(updated);
      if (mountedRef.current) setState(next);
      try {
        await clearChecklistDraft(experienceId, workerId, submittedRevision);
        if (mountedRef.current) setStorageStatus('server');
      } catch {
        // Server save succeeded, but an old draft remains on disk. Do not claim
        // that cleanup succeeded or silently restore this copy on next entry.
        if (mountedRef.current) {
          setStorageStatus('error');
          setError('На сервере сохранено. Не удалось удалить локальный черновик; повторите сохранение перед выходом.');
        }
      }
      return true;
    } catch (reason) {
      if (mountedRef.current) setError(reason instanceof Error ? reason.message : 'Не удалось сохранить чеклист');
      return false;
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  const flushDraft = async () => {
    if (!ready || savingRef.current) throw new Error('Дождитесь готовности чеклиста');
    if (!dirtyRef.current) return;
    const revision = newEquipmentId();
    draftRevisionRef.current = revision;
    await writeChecklistDraft({ version:1,experienceId,workerId,checklistId:checklistIdRef.current,
      revision,baseFingerprint:baseRef.current,state:stateRef.current });
    if (mountedRef.current) setStorageStatus('local');
  };

  return {
    state, ready, loadError, saving, storageStatus, error, change, save, flushDraft,
    canEdit: editable && ready && !saving,
    serverChanged: dirtyRef.current && (baseRef.current !== fingerprint || checklistIdRef.current !== server.CheckListId),
    retryStorage: () => persist(stateRef.current),
    retryLoad: () => setLoadAttempt(previous => previous + 1),
  };
}
