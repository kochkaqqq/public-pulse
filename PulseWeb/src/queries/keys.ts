import type { QueryKey } from '@tanstack/react-query'

/** A session-local namespace. List and infinite representations must differ. */
export const businessKey = (...parts: readonly unknown[]): QueryKey => ['business', ...parts]

export function invalidationRoots(entityType?: string): readonly string[][] {
  switch (entityType) {
    case 'manager_tasks': return [['business', 'managerTasks']]
    case 'checklist_templates': return [['business', 'checklistTemplates'], ['business', 'experiences']]
    case 'planned_maintenances': return [['business', 'plannedMaintenance'], ['business', 'clients']]
    default: return [['business']]
  }
}
