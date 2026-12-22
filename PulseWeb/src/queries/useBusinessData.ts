import { useCallback, useRef, type SetStateAction } from 'react'
import { hashKey, useQuery, useQueryClient, type QueryFunction, type QueryKey } from '@tanstack/react-query'

export function useBusinessData<T>(queryKey: QueryKey, queryFn: QueryFunction<T>, empty: T, enabled = true) {
  const client = useQueryClient()
  const fallback = useRef(empty)
  const keyRef = useRef(queryKey)
  if (hashKey(keyRef.current) !== hashKey(queryKey)) keyRef.current = queryKey
  const key = keyRef.current
  const query = useQuery<T>({ queryKey: key, queryFn, enabled })
  const setData = useCallback((update: SetStateAction<T>) => {
    client.setQueryData<T>(key, old => typeof update === 'function'
      ? (update as (value: T) => T)(old ?? fallback.current) : update)
  }, [client, key])
  const unavailable = (query.error as { status?: number } | null)?.status === 404
  return { ...query, data: unavailable ? fallback.current : query.data ?? fallback.current, setData,
    loading: enabled && query.isPending }
}
