import { QueryClient, QueryCache } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { invalidationRoots } from './keys'

let activeClient: QueryClient | null = null

export function createSessionQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: (error, query) => {
      if (error.name !== 'AbortError' && query.meta?.quiet !== true) toast.error(error.message || 'Не удалось обновить данные', { id: query.queryHash })
    } }),
    defaultOptions: {
      queries: {
        staleTime: 30_000, gcTime: 5 * 60_000,
        retry: (failures, error) => {
          const status = (error as { status?: number }).status
          return failures < 1 && error.name !== 'AbortError' &&
            (status === undefined || status === 0 || status === 408 || status === 429 || status >= 500)
        },
      },
      mutations: { retry: false, gcTime: 0 },
    },
  })
}

export function setSessionQueryClient(client: QueryClient | null) { activeClient = client }
export function getSessionQueryClient() { return activeClient }

export async function invalidateBusiness(client: QueryClient, entityType?: string) {
  return invalidateChanges(client, [entityType])
}

export async function invalidateChanges(client: QueryClient, types: (string | undefined)[]) {
  const roots = types.flatMap(invalidationRoots)
  const unique = roots.some(root => root.length === 1) ? [['business']]
    : [...new Map(roots.map(root => [JSON.stringify(root), root])).values()]
  await Promise.all(unique.map(queryKey => client.invalidateQueries({ queryKey })))
}
const writes = new WeakMap<QueryClient, Set<string | undefined>>()

/** Successful writes invalidate their originating session, never a later login. */
export function notifySuccessfulWrite(client: QueryClient | null, url: string) {
  if (!client || activeClient !== client) return
  const family = url.startsWith('/ManagerTasks/') ? 'manager_tasks'
    : url.startsWith('/CheckListTemplates/') ? 'checklist_templates'
    : url.startsWith('/PlannedMaintenance') ? 'planned_maintenances' : undefined
  const existing = writes.get(client)
  if (existing) { existing.add(family); return }
  const families = new Set([family])
  writes.set(client, families)
  setTimeout(() => {
    writes.delete(client)
    if (activeClient === client) void invalidateChanges(client, [...families])
  }, 150)
}
