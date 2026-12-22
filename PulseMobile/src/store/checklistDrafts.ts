import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ChecklistState } from '../utils/checklistState';

export interface ChecklistDraft {
  version: 1;
  experienceId: number;
  workerId: number;
  checklistId: number;
  revision: string;
  baseFingerprint: string;
  state: ChecklistState;
}

export function checklistDraftKey(experienceId: number, workerId: number): string {
  return `@pulse_checklist_draft_${experienceId}_${workerId}`;
}

// Serialize writes and removals across screen instances. A late write must never
// resurrect a successfully submitted draft, or overwrite a newer screen's input.
const operations = new Map<string, Promise<unknown>>();
function ordered<T>(key: string, action: () => Promise<T>): Promise<T> {
  const next = (operations.get(key) ?? Promise.resolve()).catch(() => {}).then(action);
  operations.set(key, next);
  void next.finally(() => { if (operations.get(key) === next) operations.delete(key); }).catch(() => {});
  return next;
}

function isState(value: unknown): value is ChecklistState {
  if (!value || typeof value !== 'object') return false;
  const state = value as ChecklistState;
  if (!Array.isArray(state.equipment) || !Array.isArray(state.items)) return false;
  return state.equipment.every(entry => entry && typeof entry.id === 'string' && typeof entry.name === 'string') &&
    new Set(state.equipment.map(entry => entry.id)).size === state.equipment.length &&
    state.items.every(item => item && Number.isInteger(item.id) && typeof item.name === 'string' &&
      typeof item.valueType === 'string' && typeof item.value === 'string' && typeof item.notes === 'string' &&
      item.answers && typeof item.answers === 'object' && !Array.isArray(item.answers) &&
      Object.values(item.answers).every(answer => typeof answer === 'string'));
}

export function readChecklistDraft(experienceId: number, workerId: number): Promise<ChecklistDraft | null> {
  const key = checklistDraftKey(experienceId, workerId);
  return ordered(key, async () => {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw) as ChecklistDraft;
    if (!draft || draft.version !== 1 || draft.experienceId !== experienceId || draft.workerId !== workerId ||
      !Number.isInteger(draft.checklistId) || typeof draft.revision !== 'string' ||
      typeof draft.baseFingerprint !== 'string' || !isState(draft.state)) {
      throw new Error('Не удалось прочитать черновик чеклиста. Локальная копия сохранена.');
    }
    return draft;
  });
}

export function writeChecklistDraft(draft: ChecklistDraft): Promise<void> {
  const key = checklistDraftKey(draft.experienceId, draft.workerId);
  return ordered(key, () => AsyncStorage.setItem(key, JSON.stringify(draft)));
}

export function clearChecklistDraft(experienceId: number, workerId: number, submittedRevision: string | null): Promise<void> {
  const key = checklistDraftKey(experienceId, workerId);
  return ordered(key, async () => {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return;
    const draft = JSON.parse(raw) as ChecklistDraft;
    // Another screen may have reopened and edited while the request was in
    // flight. Only remove the exact copy which was submitted.
    if (draft.revision === submittedRevision) await AsyncStorage.removeItem(key);
  });
}
