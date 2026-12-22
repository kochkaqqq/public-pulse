import type { ExperienceCheckListDTO } from '../api/types';
import type { UpsertCheckListItemPayload } from '../api/experiences';

export interface ChecklistEquipment {
  id: string;
  name: string;
}

export interface ChecklistItemState {
  id: number;
  name: string;
  valueType: string;
  value: string;
  notes: string;
  answers: Record<string, string>;
}

export interface ChecklistState {
  equipment: ChecklistEquipment[];
  items: ChecklistItemState[];
}

export function newEquipmentId(): string {
  return `equipment-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Retain every received column, including legacy values without names. */
export function checklistFromServer(checklist: ExperienceCheckListDTO): ChecklistState {
  const count = Math.max(0, checklist.EquipmentWorkedCount ?? 0,
    checklist.EquipmentNames?.length ?? 0,
    ...(checklist.Items ?? []).map(item => item.EquipmentValues?.length ?? 0));
  const equipment = Array.from({ length: count }, (_, index) => ({
    id: `server-${index}`, name: checklist.EquipmentNames?.[index] ?? '',
  }));
  return {
    equipment,
    items: (checklist.Items ?? []).map(item => ({
      id: item.CheckListItemId, name: item.Name, valueType: item.ValueType,
      value: item.Value ?? '', notes: item.Notes ?? '',
      answers: Object.fromEntries(equipment.map((entry, index) => [entry.id, item.EquipmentValues?.[index] ?? ''])),
    })),
  };
}

export function addEquipment(state: ChecklistState, id = newEquipmentId()): ChecklistState {
  return {
    equipment: [...state.equipment, { id, name: '' }],
    items: state.items.map(item => ({ ...item, answers: { ...item.answers, [id]: '' } })),
  };
}

export function removeEquipment(state: ChecklistState, id: string): ChecklistState {
  return {
    equipment: state.equipment.filter(entry => entry.id !== id),
    items: state.items.map(item => {
      const answers = { ...item.answers };
      delete answers[id];
      return { ...item, answers };
    }),
  };
}

export function checklistPayload(state: ChecklistState) {
  const items: UpsertCheckListItemPayload[] = state.items.map(item => ({
    Id: item.id, Name: item.name,
    ValueType: item.valueType as UpsertCheckListItemPayload['ValueType'],
    Value: item.value || null, Notes: item.notes || null,
    EquipmentValues: state.equipment.map(entry => item.answers[entry.id] ?? ''),
  }));
  return { items, count: state.equipment.length, names: state.equipment.map(entry => entry.name) };
}

/** Compare content rather than local identities or server property order. */
export function checklistFingerprint(checklist: ExperienceCheckListDTO): string {
  return JSON.stringify(checklistPayload(checklistFromServer(checklist)));
}

export function isChecklistAnswerFilled(valueType: string, value: string): boolean {
  return valueType === 'Bool' ? value === 'true' || value === 'false' : Boolean(value.trim());
}

export function equipmentHasData(state: ChecklistState, id: string): boolean {
  return Boolean(state.equipment.find(entry => entry.id === id)?.name.trim()) ||
    state.items.some(item => Boolean(item.answers[id]?.trim()));
}
