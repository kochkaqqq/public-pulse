import { useCallback } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { useAuth } from '../store/auth';

/** Server state compatibility shape; UI drafts remain outside this hook. */
export function useFetch<T>(fetchFn: (signal: AbortSignal) => Promise<T>, key: QueryKey, enabled = true) {
  const client = useQueryClient();
  const { status } = useAuth();
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchFn(signal),
    enabled: enabled && status === 'signedIn',
  });
  const setData = useCallback((value: React.SetStateAction<T | null>) => {
    client.setQueryData<T | null>(key, previous => typeof value === 'function'
      ? (value as (previous: T | null) => T | null)(previous ?? null) : value);
  }, [client, key]);
  return {
    data: query.error instanceof ApiError && query.error.status === 404 ? null : query.data ?? null,
    loading: query.isPending && query.fetchStatus === 'fetching',
    error: query.error instanceof Error ? query.error.message : query.fetchStatus === 'paused' && !query.data ? 'Нет подключения к сети. Повторите после подключения.' : null,
    errorObject: query.error,
    refetch: async () => { await query.refetch(); },
    setData,
  };
}
