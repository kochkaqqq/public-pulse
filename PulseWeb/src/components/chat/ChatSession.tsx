import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { v4 as uuidv4 } from 'uuid'
import { chatsApi, type ChatDetails, type ChatPage } from '../../api/chats'
import { getAuthSessionEpoch } from '../../api/auth'
import { useAuth } from '../../contexts/AuthContext'
import { useSignalR } from '../../contexts/SignalRContext'
import { chatKeys, compareSequence, historyMessages, newest, type ChatHistory } from './chatData'
import { ChatSessionContext, type RoomState, type PendingMessage } from './ChatSessionContext'
const empty: RoomState = { draft: '', pending: [] }

export function ChatSessionProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const { user } = useAuth()
  const { subscribeChat } = useSignalR()
  const [rooms, setRooms] = useState<Record<string, RoomState>>({})
  const [denied, setDenied] = useState<ReadonlySet<string>>(new Set())
  const blocked = useRef(new Set<string>())
  const alive = useRef(true)
  const epoch = useRef(getAuthSessionEpoch())
  const inFlight = useRef(new Set<string>())
  const reads = useRef(new Map<string, { wanted: string; ack: string; running: boolean }>())
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const current = useCallback(() => alive.current && epoch.current === getAuthSessionEpoch(), [])

  const update = useCallback((id: string, action: (room: RoomState) => RoomState) => {
    if (!current() || blocked.current.has(id)) return
    setRooms(previous => ({ ...previous, [id]: action(previous[id] ?? empty) }))
  }, [current])
  const draft = useCallback((id: string, value: string) => update(id, r => ({ ...r, draft: value })), [update])
  const forget = useCallback((id: string) => {
    blocked.current.add(id)
    setDenied(new Set(blocked.current))
    setRooms(previous => { const next = { ...previous }; delete next[id]; return next })
    reads.current.delete(id)
    const filters = { predicate: (q: { queryKey: readonly unknown[]; state: { data: unknown } }) =>
      q.queryKey[0] === 'business' && q.queryKey[1] === 'chats'
      && (q.queryKey.includes(id) || (q.queryKey[2] === 'entity' && (q.state.data as ChatDetails | undefined)?.id === id)) }
    void client.cancelQueries(filters)
    client.removeQueries(filters)
    void client.cancelQueries({ queryKey: chatKeys.lists }).then(() => {
      if (current()) void client.invalidateQueries({ queryKey: chatKeys.lists })
    })
    client.setQueriesData<InfiniteData<ChatPage<ChatDetails>>>({ queryKey: chatKeys.lists }, old => old && ({ ...old,
      pages: old.pages.map(page => ({ ...page, items: page.items.filter(c => c.id !== id) })) }))
  }, [client, current])

  const transmit = useCallback(async (id: string, pending: PendingMessage) => {
    if (!current() || blocked.current.has(id) || inFlight.current.has(pending.body.clientMessageId)) return
    inFlight.current.add(pending.body.clientMessageId)
    update(id, r => ({ ...r, pending: r.pending.map(p => p.body.clientMessageId === pending.body.clientMessageId ? { ...p, status: 'sending', error: undefined } : p) }))
    try {
      const message = await chatsApi.send(id, pending.body)
      if (!current() || blocked.current.has(id)) return
      client.setQueryData<ChatHistory>(chatKeys.history(id), old => {
        if (!old?.pages.length) return old
        const pages = [...old.pages]
        const head = pages[0]
        pages[0] = { ...head, items: [...head.items.filter(m => m.id !== message.id), message]
          .sort((a, b) => compareSequence(a.sequence, b.sequence)) }
        return { pages }
      })
      update(id, r => ({ ...r, pending: r.pending.filter(p => p.body.clientMessageId !== pending.body.clientMessageId) }))
      void client.invalidateQueries({ queryKey: chatKeys.detail(id) })
      void client.invalidateQueries({ queryKey: chatKeys.lists })
    } catch (error) {
      if (!current() || blocked.current.has(id) || (error as Error).name === 'AbortError') return
      const status = (error as { status?: number }).status
      if (status === 404 || status === 403) { forget(id); return }
      update(id, r => ({ ...r, pending: r.pending.map(p => p.body.clientMessageId === pending.body.clientMessageId
        ? { ...p, status: 'failed', error: error instanceof Error ? error.message : 'Сообщение не отправлено.' } : p) }))
      // Read-only can change while a send is in flight. Refresh permissions without retrying the write.
      if (status === 409) void client.invalidateQueries({ queryKey: chatKeys.detail(id) })
    } finally { inFlight.current.delete(pending.body.clientMessageId) }
  }, [client, current, forget, update])
  const send = useCallback((id: string, text: string) => {
    const normalized = text.replace(/\r\n/g, '\n')
    if (!user || !normalized.trim() || Array.from(normalized).length > 4096 || blocked.current.has(id)) return
    const pending: PendingMessage = { body: { clientMessageId: uuidv4(), text: normalized, replyToMessageId: null, attachmentIds: [] },
      createdAt: new Date().toISOString(), status: 'sending' }
    update(id, r => ({ draft: '', pending: [...r.pending, pending] }))
    void transmit(id, pending)
  }, [transmit, update, user])

  const markRead = useCallback((id: string, sequence: string) => {
    if (!current() || blocked.current.has(id)) return
    const cached = client.getQueryData<ChatDetails>(chatKeys.detail(id))?.lastReadSequence ?? '0'
    const state = reads.current.get(id) ?? { wanted: '0', ack: cached, running: false }
    state.ack = newest(state.ack, cached)
    state.wanted = newest(state.wanted, sequence)
    reads.current.set(id, state)
    if (state.running || compareSequence(state.wanted, state.ack) <= 0) return
    state.running = true
    void (async () => {
      try {
        while (current() && !blocked.current.has(id) && compareSequence(state.wanted, state.ack) > 0) {
          const result = await chatsApi.read(id, state.wanted)
          if (!current() || blocked.current.has(id)) return
          state.ack = newest(state.ack, result.lastReadSequence)
          client.setQueryData<ChatDetails>(chatKeys.detail(id), old => old && ({ ...old,
            lastReadSequence: newest(old.lastReadSequence, result.lastReadSequence), unreadCount: result.unreadCount }))
          client.setQueriesData<InfiniteData<ChatPage<ChatDetails>>>({ queryKey: chatKeys.lists }, old => old && ({ ...old,
            pages: old.pages.map(page => ({ ...page, items: page.items.map(c => c.id === id
              ? { ...c, lastReadSequence: newest(c.lastReadSequence, result.lastReadSequence), unreadCount: result.unreadCount } : c) })) }))
        }
      } catch (error) {
        if (current() && [403, 404].includes((error as { status: number }).status)) forget(id)
      } finally { state.running = false }
    })()
  }, [client, current, forget])

  useEffect(() => client.getQueryCache().subscribe(event => {
    if (event.type !== 'updated' || event.action.type !== 'success' || !current()) return
    const key = event.query.queryKey
    if (key[0] !== 'business' || key[1] !== 'chats') return
    if (key[2] === 'lists') {
      const allowed = (event.query.state.data as InfiniteData<ChatPage<ChatDetails>> | undefined)?.pages.flatMap(p => p.items) ?? []
      let changed = false
      for (const chat of allowed) if (blocked.current.delete(chat.id)) changed = true
      if (changed) setDenied(new Set(blocked.current))
      return
    }
    if (key[2] !== 'history') return
    const id = key[3] as string
    const confirmed = new Set(historyMessages(event.query.state.data as ChatHistory).filter(m => m.author.adminId === user?.adminId).map(m => m.clientMessageId))
    if (!confirmed.size) return
    setRooms(previous => {
      const room = previous[id]
      if (!room?.pending.some(p => confirmed.has(p.body.clientMessageId))) return previous
      return { ...previous, [id]: { ...room, pending: room.pending.filter(p => !confirmed.has(p.body.clientMessageId)) } }
    })
  }), [client, current, user?.adminId])

  useEffect(() => {
    const pending = new Map<string, { history: boolean; detail: boolean }>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = subscribeChat((kind, event) => {
      if (!current() || !event.chatId) return
      if (kind === 'ChatAccessChanged' && event.hasAccess === false) { forget(event.chatId); return }
      if (kind === 'ChatAccessChanged' && event.hasAccess === true) {
        blocked.current.delete(event.chatId); setDenied(new Set(blocked.current))
        void client.invalidateQueries({ queryKey: ['business', 'chats', 'entity'] })
      }
      if (event.reason === 'assistantRunChanged') {
        void client.invalidateQueries({ queryKey: ['business', 'chats', 'run', event.chatId] })
      }
      const previous = pending.get(event.chatId)
      pending.set(event.chatId, { detail: true,
        history: previous?.history === true || (kind === 'ChatChanged' && (!event.reason || event.reason.startsWith('message'))) })
      if (timer) return
      timer = setTimeout(() => {
        timer = undefined
        if (!current()) return
        void client.invalidateQueries({ queryKey: chatKeys.lists })
        for (const [id, change] of pending) {
          if (blocked.current.has(id)) continue
          void client.invalidateQueries({ queryKey: chatKeys.detail(id) })
          if (change.history) void client.invalidateQueries({ queryKey: chatKeys.history(id) })
        }
        pending.clear()
      }, 150)
    })
    return () => { stop(); if (timer) clearTimeout(timer) }
  }, [client, current, forget, subscribeChat])

  const value = useMemo(() => ({ rooms, denied, draft, send, retry: (id: string, pending: PendingMessage) => { void transmit(id, pending) }, markRead, forget }),
    [rooms, denied, draft, send, transmit, markRead, forget])
  return <ChatSessionContext.Provider value={value}>{children}</ChatSessionContext.Provider>
}
