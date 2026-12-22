import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'
import { compareSequence } from './chatData'

// Keep-alive tabs change CSS visibility without remounting their children.
export function useChatLayoutVisible(rootRef: RefObject<HTMLDivElement | null>) {
  const [visible, setVisible] = useState(false)
  useLayoutEffect(() => {
    const node = rootRef.current
    if (!node) return
    const update = () => setVisible(node.getClientRects().length > 0)
    const resize = new ResizeObserver(update)
    resize.observe(node); update()
    return () => resize.disconnect()
  }, [rootRef])
  return visible
}

export function isChatVisible(root: HTMLElement): boolean {
  if (document.visibilityState !== 'visible' || root.getClientRects().length === 0) return false
  const dialogs = [...document.querySelectorAll<HTMLElement>('[data-pulse-dialog]')].filter(el => el.getClientRects().length > 0)
  const top = dialogs.at(-1)
  return !top || top.contains(root)
}

export function useChatVisibility(chatId: string, rootRef: RefObject<HTMLDivElement | null>,
  scrollRef: RefObject<HTMLDivElement | null>, markRead: (id: string, sequence: string) => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const evaluate = () => {
      timer = undefined
      const root = rootRef.current, scroll = scrollRef.current
      if (!root || !scroll || !isChatVisible(root)) return
      const bounds = scroll.getBoundingClientRect()
      const top = Math.max(bounds.top, 0), bottom = Math.min(bounds.bottom, window.innerHeight)
      if (top >= bottom) return
      let sequence = '0'
      for (const row of scroll.querySelectorAll<HTMLElement>('[data-sequence]')) {
        const rect = row.getBoundingClientRect()
        const n = row.dataset.sequence!
        if (rect.bottom > top && rect.top < bottom && compareSequence(n, sequence) > 0) sequence = n
      }
      if (sequence !== '0') markRead(chatId, sequence)
    }
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(evaluate, 200) }
    const observer = new MutationObserver(schedule)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
    scrollRef.current?.addEventListener('scroll', schedule, { passive: true })
    const scroll = scrollRef.current
    window.addEventListener('resize', schedule)
    window.addEventListener('focus', schedule)
    window.addEventListener('online', schedule)
    document.addEventListener('visibilitychange', schedule)
    schedule()
    return () => {
      observer.disconnect(); scroll?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule); window.removeEventListener('focus', schedule)
      window.removeEventListener('online', schedule)
      document.removeEventListener('visibilitychange', schedule)
      if (timer) clearTimeout(timer)
    }
  }, [chatId, rootRef, scrollRef, markRead, enabled])
}
