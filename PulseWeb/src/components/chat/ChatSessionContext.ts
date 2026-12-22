import { createContext, useContext } from 'react'
import type { SendChatBody } from '../../api/chats'

export interface PendingMessage { body: SendChatBody; createdAt: string; status: 'sending' | 'failed'; error?: string }
export interface RoomState { draft: string; pending: PendingMessage[] }
export interface ChatSessionValue {
  rooms: Record<string, RoomState>
  denied: ReadonlySet<string>
  draft: (id: string, value: string) => void
  send: (id: string, text: string) => void
  retry: (id: string, pending: PendingMessage) => void
  markRead: (id: string, sequence: string) => void
  forget: (id: string) => void
}
export const ChatSessionContext = createContext<ChatSessionValue | null>(null)
export function useChatSession() {
  const context = useContext(ChatSessionContext)
  if (!context) throw new Error('ChatSessionProvider is required')
  return context
}
