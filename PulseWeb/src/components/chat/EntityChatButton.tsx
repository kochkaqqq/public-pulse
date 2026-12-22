import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { chatsApi } from '../../api/chats'
import Modal from '../ui/Modal'
import { ChatView } from './ChatView'
import { chatError, chatKeys, fetchEntityChatBadges } from './chatData'
import { useChatLayoutVisible } from './useChatVisibility'
import './chat.css'

export function EntityChatButton({ kind, entityId, disabled = false, showUnread = false }: {
  kind: 'managerTask' | 'experience'; entityId: number; disabled?: boolean; showUnread?: boolean
}) {
  const [open, setOpen] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const visible = useChatLayoutVisible(host)
  const badges = useQuery({ queryKey: chatKeys.entityBadges, queryFn: ({ signal }) => fetchEntityChatBadges(signal),
    enabled: showUnread && !disabled && entityId > 0, meta: { quiet: true }, retry: false })
  const unread = showUnread ? badges.data?.pages.flatMap(page => page.items)
    .find(item => item.context?.type === kind && item.context.id === entityId)?.unreadCount ?? 0 : 0
  const chat = useQuery({ queryKey: chatKeys.entity(kind, entityId), queryFn: ({ signal }) => chatsApi.entity(kind, entityId, signal),
    enabled: open && visible && !disabled && entityId > 0, meta: { quiet: true } })
  return <div ref={host} className="chat-entity-entry" onDragStart={event => event.stopPropagation()}>
    <button className="chat-button chat-entity-button" type="button" draggable={false}
      aria-label={unread > 0 ? `Чат, непрочитанных сообщений: ${unread}` : 'Чат'}
      onClick={event => { event.stopPropagation(); setOpen(true) }} disabled={disabled || entityId <= 0}>
      Чат{unread > 0 && <span className="chat-unread" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {createPortal(<Modal open={open && visible} onClose={() => setOpen(false)} title={kind === 'experience' ? 'Чат выезда' : 'Чат задания'}>
      <div className="chat-dialog">{chat.error ? <div className="chat-state" role="alert"><p>{chatError(chat.error)}</p>
        <button className="chat-button" onClick={() => void chat.refetch()}>Повторить</button></div>
        : chat.data ? <ChatView key={chat.data.id} chatId={chat.data.id} /> : <div className="chat-state" role="status">Загрузка чата…</div>}</div>
    </Modal>, document.body)}
  </div>
}
