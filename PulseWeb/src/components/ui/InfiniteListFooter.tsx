import type { RefObject } from 'react'
import Button from './Button'
import type { InfiniteListResult } from './useInfiniteList'

interface InfiniteListFooterProps {
  endRef: RefObject<HTMLDivElement | null>
  list: InfiniteListResult<unknown>
}

export default function InfiniteListFooter({ endRef, list }: InfiniteListFooterProps) {
  return (
    <div className="infinite-list-footer" ref={endRef}>
      {list.data.length > 0 && list.loading && <span role="status">Загрузка…</span>}
      {!list.loading && list.error && (
        <>
          {list.data.length > 0 && <span role="status">Не удалось обновить список</span>}
          <Button type="button" variant="secondary" size="sm" onClick={list.retry}>Повторить</Button>
        </>
      )}
    </div>
  )
}
