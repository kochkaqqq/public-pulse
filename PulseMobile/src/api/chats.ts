import { apiRequest } from './client';

// HTTP responses are recursively normalized by client.ts. Realtime/push are not.
export interface ChatAuthor { AdminId: number; DisplayName: string }
export interface ChatAttachment { Id: string; FileName: string; ContentType: string; Size: number }
export interface ChatMessage {
  Id: string; ChatId: string; Sequence: string; ClientMessageId: string;
  Author: ChatAuthor; Text: string | null; Attachments: ChatAttachment[];
  ReplyTo: { Id: string; Sequence: string; Author: ChatAuthor; Preview: string | null; IsDeleted: boolean } | null;
  CreatedAt: string; EditedAt: string | null; DeletedAt: string | null; Version: string;
}
export interface Chat {
  Id: string; Kind: string; Title: string; MemberCount: number; Revision: string;
  LastReadSequence: string; UnreadCount: number; IsMuted: boolean; ReadOnlyReason: string | null;
  Permissions: { CanSend: boolean; CanManageMembers: boolean; CanLeave: boolean; CanTransferOwnership: boolean };
  LastMessage: { Id: string; Sequence: string; Preview: string; CreatedAt: string; AuthorAdminId: number } | null;
}
export interface ChatUser { AdminId: number; DisplayName: string; IsManagement: boolean }
export interface Page<T> { Items: T[]; NextCursor: string | null }
export interface MessagePage { Items: ChatMessage[]; HasOlder: boolean; HasNewer: boolean; OldestSequence: string | null; NewestSequence: string | null }
export interface SendMessage { clientMessageId: string; text: string; replyToMessageId: null; attachmentIds: string[] }
export interface ChatEvent { eventId: string; chatId: string; revision: string; reason?: string; messageId?: string; hasAccess?: boolean }
export interface ChatPush { chatId?: string; messageId?: string; eventId?: string }
const query = (values: Record<string, string | number | undefined>) => '?' + Object.entries(values).filter(([,v]) => v !== undefined).map(([k,v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
export const chatsApi = {
  list: (cursor?: string, signal?: AbortSignal) => apiRequest<Page<Chat>>('/chats' + query({ cursor, limit: 30 }), { signal }),
  users: (search: string, cursor?: string, signal?: AbortSignal) => apiRequest<Page<ChatUser>>('/chats/users' + query({ search, cursor, limit: 30 }), { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<Chat>(`/chats/${id}`, { signal }),
  history: (id: string, beforeSequence?: string, signal?: AbortSignal) => apiRequest<MessagePage>(`/chats/${id}/messages` + query({ limit: 50, beforeSequence }), { signal }),
  direct: (peerAdminId: number) => apiRequest<Chat>('/chats/direct', { method: 'POST', body: { peerAdminId }, retries: 0 }),
  experience: (id: number) => apiRequest<Chat>(`/chats/experiences/${id}`, { method: 'POST', retries: 0 }),
  send: (id: string, body: SendMessage) => apiRequest<ChatMessage>(`/chats/${id}/messages`, { method: 'POST', body, retries: 0 }),
  read: (id: string, lastReadSequence: string) => apiRequest<{ LastReadSequence: string; UnreadCount: number }>(`/chats/${id}/read`, { method: 'PUT', body: { lastReadSequence } }),
  preferences: (id: string, isMuted: boolean) => apiRequest<void>(`/chats/${id}/preferences`, { method: 'PUT', body: { isMuted } }),
  device: (id: string, token: string) => apiRequest<void>(`/notification-devices/${id}`, { method: 'PUT', body: { platform: 'android', provider: 'fcm', token }, retries: 0 }),
  revokeDevice: (id: string) => apiRequest<void>(`/notification-devices/${id}`, { method: 'DELETE', retries: 0, timeoutMs: 4000 }),
};
