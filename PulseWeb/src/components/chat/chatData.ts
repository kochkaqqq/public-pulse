import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { chatsApi, type ChatDetails, type ChatPage, type ChatMessage, type MessagePage } from '../../api/chats'

export const chatKeys = {
  root: ['business', 'chats'] as const,
  lists: ['business', 'chats', 'lists'] as const,
  entityBadges: ['business', 'chats', 'lists', 'entityBadges'] as const,
  assistant: ['business', 'chats', 'assistant'] as const,
  run: (id: string, runId: string) => ['business', 'chats', 'run', id, runId] as const,
  assistantEntity: (type: string, id: number) => ['business', 'chats', 'assistantEntity', type, id] as const,
  detail: (id: string) => ['business', 'chats', 'detail', id] as const,
  history: (id: string) => ['business', 'chats', 'history', id] as const,
  users: (search: string) => ['business', 'chats', 'users', search] as const,
  entity: (kind: string, id: number) => ['business', 'chats', 'entity', kind, id] as const,
}

// A shared read-only lookup for entity cards. Walk all pages so badges also work
// for chats outside the first page; resolving an entity would create chats on render.
export async function fetchEntityChatBadges(signal: AbortSignal): Promise<InfiniteData<ChatPage<ChatDetails>>> {
  const pages: ChatPage<ChatDetails>[] = []
  const pageParams: (string | null)[] = []
  const cursors = new Set<string>()
  let cursor: string | null = null
  do {
    pageParams.push(cursor)
    const page = await chatsApi.list(cursor, signal)
    pages.push(page)
    cursor = page.nextCursor
    if (cursor && cursors.has(cursor)) throw new Error('Не удалось загрузить счётчики чатов.')
    if (cursor) cursors.add(cursor)
  } while (cursor)
  return { pages, pageParams }
}
export interface ChatHistory { pages: MessagePage[] }
export const compareSequence = (a: string, b: string) => BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0
export const newest = (a: string, b: string) => compareSequence(a, b) >= 0 ? a : b
export function historyMessages(data?: ChatHistory): ChatMessage[] {
  const messages = new Map<string, ChatMessage>()
  for (const page of data?.pages ?? []) for (const m of page.items) messages.set(m.id, m)
  return [...messages.values()].sort((a, b) => compareSequence(a.sequence, b.sequence))
}

// Refetch the full previously loaded range, including edits/deletions. A burst of new messages
// can add pages but must not evict the oldest messages a person is currently reading.
export async function fetchHistory(client: QueryClient, id: string, signal: AbortSignal): Promise<ChatHistory> {
  const target = client.getQueryData<ChatHistory>(chatKeys.history(id))?.pages.at(-1)?.oldestSequence
  const pages = [await chatsApi.messages(id, undefined, signal)]
  while (target && pages.at(-1)!.hasOlder && pages.at(-1)!.oldestSequence
    && compareSequence(pages.at(-1)!.oldestSequence!, target) > 0) {
    const before = pages.at(-1)!.oldestSequence!
    const page = await chatsApi.messages(id, before, signal)
    if (!page.oldestSequence || compareSequence(page.oldestSequence, before) >= 0) break
    pages.push(page)
  }
  return { pages }
}

export function chatError(error: unknown): string {
  if ((error as { code?: string })?.code === 'assistant_disabled') return 'ИИ-помощник пока не включён. Попробуйте позже.'
  const status = (error as { status?: number })?.status
  if (status === 503) return 'Чаты пока недоступны. Попробуйте позже.'
  if (status === 404 || status === 403) return 'Чат больше недоступен.'
  return error instanceof Error ? error.message : 'Не удалось загрузить чат.'
}
