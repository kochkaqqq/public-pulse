import { useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { chatsApi } from '../api/chats'
import { useTabs } from '../contexts/TabsContext'
import { useTabParams } from '../contexts/TabRouteContext'
import { ChatView } from '../components/chat/ChatView'
import { NewDirectDialog } from '../components/chat/NewDirectDialog'
import { AssistantEntry } from '../components/chat/AssistantEntry'
import { chatError, chatKeys } from '../components/chat/chatData'
import '../components/chat/chat.css'

export default function ChatsPage() {
  const { id } = useTabParams<{ id: string }>()
  const { openTab } = useTabs()
  const [compose, setCompose] = useState(false)
  const list = useInfiniteQuery({ queryKey: chatKeys.lists, initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => chatsApi.list(pageParam, signal), getNextPageParam: last => last.nextCursor, meta: { quiet: true } })
  const chats = [...new Map((list.data?.pages.flatMap(p => p.items) ?? []).map(chat => [chat.id, chat])).values()]
  return <section className={`chats-page${id ? ' chats-page-selected' : ''}`} aria-label="Чаты">
    <aside className="chat-sidebar">
      <div className="chat-list-header"><h1>Чаты</h1><button className="chat-button chat-button-primary" onClick={() => setCompose(true)}>Написать</button></div>
      {list.isPending && <div className="chat-state" role="status">Загрузка чатов…</div>}
      {list.error && <div className="chat-state" role="alert"><p>{chatError(list.error)}</p><button className="chat-button" onClick={() => void list.refetch()}>Повторить</button></div>}
      {!list.isPending && !list.error && !chats.length && <div className="chat-state">Чатов пока нет.</div>}
      <nav className="chat-list" aria-label="Список чатов">
        <AssistantEntry selectedId={id} listed={chats.find(chat => chat.kind === 'assistant')} onChoose={chat => openTab(`/chats/${chat.id}`)} />
        {chats.filter(chat => chat.kind !== 'assistant').map(chat => <button className={`chat-list-item${id === chat.id ? ' chat-list-item-selected' : ''}`}
        key={chat.id} aria-current={id === chat.id ? 'page' : undefined} onClick={() => openTab(`/chats/${chat.id}`, chat.title)}>
        <span className="chat-list-item-title">{chat.title}</span>
        <time>{new Date(chat.lastMessage?.createdAt ?? chat.createdAt).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}</time>
        <span className="chat-list-preview">{chat.lastMessage?.preview ?? 'Нет сообщений'}</span>
        {chat.unreadCount > 0 && <span className="chat-unread" aria-label={`Непрочитанных: ${chat.unreadCount}`}>{chat.unreadCount}</span>}
      </button>)}</nav>
      {list.hasNextPage && <button className="chat-button chat-more" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
        {list.isFetchingNextPage ? 'Загрузка…' : 'Показать ещё'}</button>}
    </aside>
    <main className="chat-main">{id ? <ChatView key={id} chatId={id} onBack={() => openTab('/chats')} />
      : <div className="chat-state chat-empty-selection">Выберите чат или начните новый диалог.</div>}</main>
    {compose && <NewDirectDialog onClose={() => setCompose(false)} onChoose={chat => openTab(`/chats/${chat.id}`, chat.title)} />}
  </section>
}
