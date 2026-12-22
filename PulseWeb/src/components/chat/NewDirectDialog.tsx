import { useEffect, useState } from 'react'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { chatsApi, type ChatDetails } from '../../api/chats'
import { useAuth } from '../../contexts/AuthContext'
import Modal from '../ui/Modal'
import { chatError, chatKeys } from './chatData'

export function NewDirectDialog({ onClose, onChoose }: { onClose: () => void; onChoose: (chat: ChatDetails) => void }) {
  const client = useQueryClient()
  const { user } = useAuth()
  const [input, setInput] = useState(''), [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false), [error, setError] = useState('')
  useEffect(() => { const timer = setTimeout(() => setSearch(input.trim()), 250); return () => clearTimeout(timer) }, [input])
  const query = useInfiniteQuery({ queryKey: chatKeys.users(search), initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => chatsApi.users(search, pageParam, signal), getNextPageParam: last => last.nextCursor, meta: { quiet: true } })
  const users = [...new Map((query.data?.pages.flatMap(p => p.items) ?? []).filter(u => u.adminId !== user?.adminId).map(u => [u.adminId, u])).values()]
  const choose = async (id: number) => {
    if (creating) return
    setCreating(true); setError('')
    try {
      const chat = await chatsApi.direct(id)
      client.setQueryData(chatKeys.detail(chat.id), chat); void client.invalidateQueries({ queryKey: chatKeys.lists })
      onChoose(chat); onClose()
    } catch (e) { if ((e as Error).name !== 'AbortError') setError(chatError(e)) }
    finally { setCreating(false) }
  }
  return <Modal open onClose={onClose} title="Написать пользователю"><div className="chat-user-picker">
    <label htmlFor="chat-user-search">Поиск по имени</label>
    <input id="chat-user-search" type="search" autoComplete="off" value={input} onChange={e => setInput(e.target.value)} placeholder="Имя сотрудника или менеджера" />
    {(error || query.error) && <div className="chat-notice" role="alert">{error || chatError(query.error)}
      {query.error && <button className="chat-button" onClick={() => void query.refetch()}>Повторить</button>}</div>}
    {query.isPending ? <p role="status">Загрузка пользователей…</p> : !users.length && !query.error ? <p>Пользователи не найдены.</p> : null}
    {creating && <p role="status">Открытие диалога…</p>}
    <div className="chat-user-list">{users.map(u => <button key={u.adminId} className="chat-user" onClick={() => void choose(u.adminId)} disabled={creating}>
      <span>{u.displayName}</span><small>{u.isManagement ? 'Менеджер' : 'Сотрудник'}</small></button>)}</div>
    {query.hasNextPage && <button className="chat-button" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>Показать ещё</button>}
  </div></Modal>
}
