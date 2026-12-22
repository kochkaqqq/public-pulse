import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { chatsApi, type ChatDetails } from '../../api/chats'
import { chatError, chatKeys } from './chatData'

export function AssistantEntry({ selectedId, listed, onChoose }: { selectedId?: string; listed?: ChatDetails; onChoose: (chat: ChatDetails) => void }) {
  const client = useQueryClient()
  const cached = useQuery({ queryKey: chatKeys.assistant, queryFn: chatsApi.assistant, enabled: false, meta: { quiet: true } })
  const known = listed ?? cached.data
  const detail = useQuery({ queryKey: chatKeys.detail(known?.id ?? ''), queryFn: ({ signal }) => chatsApi.detail(known!.id, signal),
    enabled: !!known, meta: { quiet: true } })
  const chat = detail.data ?? known
  const resolve = useMutation({ mutationFn: chatsApi.assistant, onSuccess: room => {
    client.setQueryData(chatKeys.assistant, room)
    client.setQueryData(chatKeys.detail(room.id), room)
    void client.invalidateQueries({ queryKey: chatKeys.lists })
    onChoose(room)
  } })
  return <div className="chat-assistant-entry">
    <button type="button" className={`chat-list-item chat-list-item-assistant${chat && chat.id === selectedId ? ' chat-list-item-selected' : ''}`}
      aria-current={chat && chat.id === selectedId ? 'page' : undefined} aria-label="ИИ-помощник, закреплённый чат" disabled={resolve.isPending}
      onClick={() => { if (chat) onChoose(chat); else resolve.mutate() }}>
      <span className="chat-assistant-title"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" /></svg>ИИ-помощник</span>
      <span className="chat-pinned-label">Закреплён</span>
      <span className="chat-list-preview">{resolve.isPending ? 'Открываем диалог…' : chat?.lastMessage?.preview ?? 'Поиск по клиентам, заявкам и выездам'}</span>
      {!!chat?.unreadCount && <span className="chat-unread" aria-label={`Непрочитанных: ${chat.unreadCount}`}>{chat.unreadCount}</span>}
    </button>
    {resolve.error && <div className="chat-assistant-entry-error" role="alert">{chatError(resolve.error)}
      <button className="chat-button" onClick={() => resolve.mutate()}>Повторить</button></div>}
  </div>
}
