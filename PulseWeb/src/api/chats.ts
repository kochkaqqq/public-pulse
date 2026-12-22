import { api } from './client'

export interface ChatPage<T> { items: T[]; nextCursor: string | null }
export interface ChatUser { adminId: number; displayName: string; isManagement: boolean }
export interface ChatAttachment { id: string; fileName: string; contentType: string; size: number }
export interface ChatAuthor { adminId: number | null; displayName: string; kind?: 'user' | 'assistant' }
export interface AssistantReference {
  entityType: 'client' | 'request' | 'experience'; entityId: number; title: string; isArchive: boolean
  parentExperienceId: number | null; url: string; evidence: string
}
export interface AssistantRun {
  id: string; chatId: string; questionMessageId: string; answerMessageId: string | null
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'; attempts: number; errorCode: string | null
  createdAt: string; finishedAt: string | null
}
export interface AssistantEntity { reference: AssistantReference; data: Record<string, unknown> }
export interface ChatMessage {
  id: string
  chatId: string
  sequence: string
  clientMessageId: string
  author: ChatAuthor
  text: string | null
  attachments: ChatAttachment[]
  replyTo: { id: string; sequence: string; author: ChatAuthor; preview: string | null; isDeleted: boolean } | null
  createdAt: string
  editedAt: string | null
  deletedAt: string | null
  version: string
  assistantRunId?: string | null
  references?: AssistantReference[] | null
}
export interface ChatDetails {
  id: string
  kind: 'direct' | 'group' | 'general' | 'managerTask' | 'experience' | 'assistant'
  title: string
  context: { type: string; id: number; isDeleted: boolean } | null
  lastMessage: { id: string; sequence: string; authorAdminId: number | null; authorKind?: 'user' | 'assistant'; preview: string; createdAt: string } | null
  unreadCount: number
  lastReadSequence: string
  isMuted: boolean
  revision: string
  permissions: { canSend: boolean; canManageMembers: boolean; canLeave: boolean; canTransferOwnership: boolean }
  readOnlyReason: string | null
  createdAt: string
  ownerAdminId: number | null
  memberCount: number
}
export interface MessagePage { items: ChatMessage[]; hasOlder: boolean; hasNewer: boolean; oldestSequence: string | null; newestSequence: string | null }
export interface SendChatBody { clientMessageId: string; text: string; replyToMessageId: null; attachmentIds: string[] }
export interface ChatReadState { lastReadSequence: string; unreadCount: number }
export interface ChatSignal { eventId: string; chatId: string; revision: string; reason?: string; messageId?: string; hasAccess?: boolean }
export type ChatSignalKind = 'ChatChanged' | 'ChatReadChanged' | 'ChatAccessChanged'

// ASP.NET routes are case-insensitive. Uppercase API URLs keep /chats SPA navigation separate.
const root = '/Chats'
const suffix = (cursor?: string | null) => cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
export const chatsApi = {
  list: (cursor?: string | null, signal?: AbortSignal) => api.get<ChatPage<ChatDetails>>(root + suffix(cursor), { signal }),
  detail: (id: string, signal?: AbortSignal) => api.get<ChatDetails>(`${root}/${id}`, { signal }),
  users: (search: string, cursor?: string | null, signal?: AbortSignal) =>
    api.get<ChatPage<ChatUser>>(`${root}/users?search=${encodeURIComponent(search)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { signal }),
  messages: (id: string, before?: string | null, signal?: AbortSignal) =>
    api.get<MessagePage>(`${root}/${id}/messages?limit=50${before ? `&beforeSequence=${encodeURIComponent(before)}` : ''}`, { signal }),
  assistant: () => api.postAction<ChatDetails>(`${root}/assistant`, undefined),
  assistantRun: (chatId: string, runId: string, signal?: AbortSignal) => api.get<AssistantRun>(`${root}/${chatId}/assistant-runs/${runId}`, { signal }),
  retryAssistant: (chatId: string, runId: string) => api.postAction<AssistantRun>(`${root}/${chatId}/assistant-runs/${runId}/retry`, undefined),
  assistantEntity: (type: AssistantReference['entityType'], id: number, signal?: AbortSignal) => api.get<AssistantEntity>(`${root}/assistant/entities/${type}/${id}`, { signal }),
  direct: (peerAdminId: number) => api.postAction<ChatDetails>(`${root}/direct`, { peerAdminId }),
  entity: (kind: 'managerTask' | 'experience', id: number, signal?: AbortSignal) =>
    api.postAction<ChatDetails>(`${root}/${kind === 'managerTask' ? 'manager-tasks' : 'experiences'}/${id}`, undefined, { signal }),
  send: (id: string, body: SendChatBody) => api.postAction<ChatMessage>(`${root}/${id}/messages`, body),
  read: (id: string, lastReadSequence: string) => api.putAction<ChatReadState>(`${root}/${id}/read`, { lastReadSequence }),
  download: (chatId: string, attachmentId: string) => api.downloadBlob(`${root}/${chatId}/attachments/${attachmentId}/content`),
}
