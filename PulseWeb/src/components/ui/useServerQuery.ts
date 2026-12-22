import { useEffect, useRef } from 'react'
import { useQuery, type QueryKey, type QueryFunction } from '@tanstack/react-query'

/** Apply cached server data without replacing an unsaved form draft. */
export function useServerQuery<T>({ queryKey, queryFn, enabled = true, onData, onError, setLoading, acceptData = true }: {
  queryKey: QueryKey
  queryFn: QueryFunction<T>
  enabled?: boolean
  onData: (data: T) => void
  onError?: (error: Error) => void
  setLoading?: (loading: boolean) => void
  acceptData?: boolean
}) {
  const callbacks = useRef({ onData, onError, setLoading })
  callbacks.current = { onData, onError, setLoading }
  const query = useQuery({ queryKey, queryFn, enabled })
  const applied = useRef<{ key: string; updatedAt: number } | null>(null)
  const key = JSON.stringify(queryKey)
  useEffect(() => {
    if (!enabled) { applied.current = null; return }
    if (query.data === undefined) return
    // A new entity (or an explicitly reopened form) starts a fresh draft.
    if (!acceptData && applied.current?.key === key) return
    if (applied.current?.key === key && applied.current.updatedAt === query.dataUpdatedAt) return
    applied.current = { key, updatedAt: query.dataUpdatedAt }
    callbacks.current.onData(query.data)
  }, [enabled, acceptData, key, query.data, query.dataUpdatedAt])
  useEffect(() => {
    callbacks.current.setLoading?.(enabled && query.isPending)
  }, [enabled, query.isPending])
  useEffect(() => {
    if (enabled && query.error) callbacks.current.onError?.(query.error)
  }, [enabled, query.error, query.errorUpdatedAt])
  return query
}
