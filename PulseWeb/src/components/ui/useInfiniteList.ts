import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'

interface UseInfiniteListProps<T> {
  enabled: boolean
  active: boolean
  family: 'requests' | 'experiences' | 'clients'
  pageSize: number
  rootRef?: RefObject<HTMLDivElement | null>
  endRef?: RefObject<HTMLDivElement | null>
  resetKey: unknown
  fetch: (page: number, signal?: AbortSignal) => Promise<{ item1: T[]; item2: number }>
}
export interface InfiniteListResult<T> {
  data: T[]
  total: number
  loading: boolean
  hasMore: boolean
  error: Error | null
  reload: () => void
  retry: () => void
}
export function useInfiniteList<T>({ enabled, active, family, pageSize, rootRef, endRef, resetKey, fetch }: UseInfiniteListProps<T>): InfiniteListResult<T> {
  const query = useInfiniteQuery({
    queryKey: ['business', family, 'infinite', resetKey, pageSize],
    queryFn: ({ pageParam, signal }) => fetch(pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last, _pages, page) =>
      last.item1.length > 0 && page * pageSize < last.item2 ? page + 1 : undefined,
    enabled,
  })
  const canLoadMore = enabled && active && query.hasNextPage && !query.isFetching && !query.isError
  const nextRef = useRef(() => {})
  nextRef.current = () => {
    if (canLoadMore) void query.fetchNextPage({ cancelRefetch: false })
  }
  useEffect(() => { rootRef?.current?.scrollTo({ top: 0 }) }, [resetKey, rootRef])
  useEffect(() => {
    if (!enabled || !active) return
    const element = rootRef?.current
    if (!element) return
    const onScroll = () => {
      if (element.scrollHeight - element.scrollTop - element.clientHeight < 120) nextRef.current()
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => element.removeEventListener('scroll', onScroll)
  })
  useEffect(() => {
    if (!rootRef || !canLoadMore) return
    const frame = requestAnimationFrame(() => {
      const element = rootRef.current
      if (element && element.scrollHeight - element.clientHeight < 40) nextRef.current()
    })
    return () => cancelAnimationFrame(frame)
  })
  useEffect(() => {
    const end = endRef?.current
    if (!end || !canLoadMore) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) nextRef.current()
    })
    observer.observe(end)
    return () => observer.disconnect()
  }, [endRef, canLoadMore, query.data])
  const seen = new Set<unknown>()
  const data = (query.data?.pages.flatMap(page => page.item1) ?? []).filter(item => {
    const record = item as Record<string, unknown>
    const id = record.experienceId ?? record.requestId ?? record.clientId
    if (id === undefined) return true
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
  return {
    data,
    total: query.data?.pages[0]?.item2 ?? 0,
    loading: enabled && query.isFetching,
    hasMore: query.hasNextPage,
    error: query.error,
    reload: () => { void query.refetch() },
    retry: () => {
      if (query.isFetchNextPageError) void query.fetchNextPage({ cancelRefetch: false })
      else void query.refetch()
    },
  }
}
