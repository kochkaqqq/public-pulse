import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { chatsApi, type ChatAttachment } from '../../api/chats'
import { getAuthSessionEpoch } from '../../api/auth'
import { getSessionQueryClient } from '../../queries/runtime'
import { useAuth } from '../../contexts/AuthContext'
import { useSignalR } from '../../contexts/SignalRContext'
import { useChatSession } from './ChatSessionContext'
import { chatError, chatKeys, compareSequence, fetchHistory, historyMessages, type ChatHistory } from './chatData'
import { useChatLayoutVisible, useChatVisibility } from './useChatVisibility'
import { AssistantReferences } from './AssistantReferences'
import './chat.css'

const time = (value: string) => new Date(value).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
const day = (value: string) => new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
const memberWords: Record<string, string> = { one: 'участник', few: 'участника' }
const memberWord = (count: number) => memberWords[new Intl.PluralRules('ru').select(count)] ?? 'участников'

export function ChatView({ chatId, onBack }: { chatId: string; onBack?: () => void }) {
  const client = useQueryClient()
  const { user } = useAuth()
  const { status } = useSignalR()
  const session = useChatSession()
  const { forget } = session
  const rootRef = useRef<HTMLDivElement>(null)
  const layoutVisible = useChatLayoutVisible(rootRef)
  const scrollRef = useRef<HTMLDivElement>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const stick = useRef(true)
  const anchor = useRef<{ id: string; offset: number } | null>(null)
  const lastTail = useRef<string | null>(null)
  const olderAbort = useRef<AbortController | null>(null)
  const [olderLoading, setOlderLoading] = useState(false)
  const [newMessages, setNewMessages] = useState(false)
  const [actionError, setActionError] = useState('')
  const [downloading, setDownloading] = useState<string | null>(null)
  const denied = session.denied.has(chatId)
  const detail = useQuery({ queryKey: chatKeys.detail(chatId), queryFn: ({ signal }) => chatsApi.detail(chatId, signal),
    enabled: !denied, meta: { quiet: true } })
  const history = useQuery({ queryKey: chatKeys.history(chatId), queryFn: ({ signal }) => fetchHistory(client, chatId, signal),
    enabled: !denied && !!detail.data, meta: { quiet: true } })
  const messages = useMemo(() => historyMessages(history.data), [history.data])
  const room = session.rooms[chatId]
  const pending = useMemo(() => (room?.pending ?? []).filter(p => !messages.some(m => m.clientMessageId === p.body.clientMessageId && m.author.adminId === user?.adminId)),
    [room?.pending, messages, user?.adminId])
  const text = room?.draft ?? ''
  const length = Array.from(text).length
  const isAssistant = detail.data?.kind === 'assistant'
  const runId = [...messages].reverse().find(message => message.author.kind !== 'assistant' && message.assistantRunId)?.assistantRunId
  const run = useQuery({ queryKey: chatKeys.run(chatId, runId ?? ''),
    queryFn: ({ signal }) => chatsApi.assistantRun(chatId, runId!, signal),
    enabled: isAssistant && !!runId && !denied && layoutVisible, meta: { quiet: true },
    refetchInterval: query => ['queued', 'running'].includes(query.state.data?.status ?? '') ? 2000 : false })
  const assistantBusy = isAssistant && (pending.some(p => p.status === 'sending')
    || !!runId && (run.isPending || run.isError || ['queued', 'running'].includes(run.data?.status ?? '')))
  const retryRun = useMutation({ mutationFn: () => chatsApi.retryAssistant(chatId, runId!), onSuccess: result => {
    client.setQueryData(chatKeys.run(chatId, runId!), result)
  } })
  useEffect(() => {
    if (run.data?.status !== 'completed') return
    void client.invalidateQueries({ queryKey: chatKeys.history(chatId) })
    void client.invalidateQueries({ queryKey: chatKeys.detail(chatId) })
    void client.invalidateQueries({ queryKey: chatKeys.lists })
  }, [client, chatId, run.data?.status, run.data?.answerMessageId])

  useEffect(() => {
    if ([detail.error, history.error].some(e => [403, 404].includes((e as { status?: number } | null)?.status ?? 0)) && !denied)
      forget(chatId)
  }, [detail.error, history.error, denied, forget, chatId])
  useEffect(() => () => olderAbort.current?.abort(), [])

  const remember = () => {
    const scroll = scrollRef.current
    if (!scroll) return
    stick.current = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 64
    if (stick.current) setNewMessages(false)
    const bounds = scroll.getBoundingClientRect()
    const first = [...scroll.querySelectorAll<HTMLElement>('[data-message-id]')].find(row => row.getBoundingClientRect().bottom > bounds.top)
    anchor.current = first ? { id: first.dataset.messageId!, offset: first.getBoundingClientRect().top - bounds.top } : null
  }
  useLayoutEffect(() => {
    const scroll = scrollRef.current
    if (!scroll || !rootRef.current?.getClientRects().length) return
    const tail = messages.at(-1)?.sequence ?? null
    if (stick.current) scroll.scrollTop = scroll.scrollHeight
    else {
      const saved = anchor.current
      const row = saved && [...scroll.querySelectorAll<HTMLElement>('[data-message-id]')].find(el => el.dataset.messageId === saved.id)
      if (row && saved) scroll.scrollTop += row.getBoundingClientRect().top - scroll.getBoundingClientRect().top - saved.offset
      if (tail && lastTail.current && compareSequence(tail, lastTail.current) > 0) setNewMessages(true)
    }
    lastTail.current = tail
    remember()
  }, [messages, pending, layoutVisible])
  useLayoutEffect(() => {
    const input = textarea.current
    if (!input) return
    input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 128)}px`
  }, [text])
  useChatVisibility(chatId, rootRef, scrollRef, session.markRead, !denied && !!history.data && !!detail.data)

  const loadOlder = async () => {
    const before = history.data?.pages.at(-1)?.oldestSequence
    if (!before || olderLoading) return
    remember(); setOlderLoading(true); setActionError('')
    const controller = new AbortController(); olderAbort.current = controller
    const epoch = getAuthSessionEpoch()
    try {
      const page = await chatsApi.messages(chatId, before, controller.signal)
      if (controller.signal.aborted || epoch !== getAuthSessionEpoch() || client !== getSessionQueryClient()) return
      client.setQueryData<ChatHistory>(chatKeys.history(chatId), old => old?.pages.at(-1)?.oldestSequence === before
        ? { pages: [...old.pages, page] } : old)
      if (client.getQueryState(chatKeys.history(chatId))?.fetchStatus === 'fetching')
        void client.invalidateQueries({ queryKey: chatKeys.history(chatId) })
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        if ([403, 404].includes((error as { status: number }).status)) session.forget(chatId)
        else setActionError(chatError(error))
      }
    } finally { if (!controller.signal.aborted) setOlderLoading(false) }
  }
  const download = async (file: ChatAttachment) => {
    if (downloading) return
    setDownloading(file.id); setActionError('')
    try {
      const blob = await chatsApi.download(chatId, file.id)
      const url = URL.createObjectURL(blob), link = document.createElement('a')
      link.href = url; link.download = file.fileName; link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) { if ((error as Error).name !== 'AbortError') setActionError(chatError(error)) }
    finally { setDownloading(null) }
  }
  const submit = () => {
    if (!detail.data?.permissions.canSend || !history.data || !text.trim() || length > 4096 || denied || assistantBusy || retryRun.isPending) return
    stick.current = true; setNewMessages(false); session.send(chatId, text); textarea.current?.focus()
  }
  const jumpToEnd = () => { const scroll = scrollRef.current; if (scroll) { stick.current = true; scroll.scrollTop = scroll.scrollHeight; remember() } }
  const error = (!detail.data ? detail.error : null) ?? (!history.data ? history.error : null)

  return <div className="chat-view" ref={rootRef} data-chat-id={chatId}>
    <header className="chat-header">
      {onBack && <button className="chat-button chat-back" onClick={onBack} aria-label="К списку чатов">←</button>}
      <div className="chat-heading"><h2>{denied ? 'Чат недоступен' : detail.data?.title ?? 'Чат'}</h2>
        {detail.data && !denied && <span>{isAssistant ? 'Поиск по клиентам, заявкам и выездам' : `${detail.data.memberCount} ${memberWord(detail.data.memberCount)}`}</span>}</div>
      <button className="chat-button" aria-label="Обновить чат" onClick={() => {
        void detail.refetch(); if (detail.data && !denied) void history.refetch()
      }} disabled={denied || detail.isFetching || history.isFetching}>Обновить</button>
    </header>
    {denied ? <div className="chat-state" role="status">Чат больше недоступен.</div>
      : error ? <div className="chat-state" role="alert"><p>{chatError(error)}</p><button className="chat-button" onClick={() => {
        void detail.refetch(); if (detail.data) void history.refetch()
      }}>Повторить</button></div>
      : !detail.data || !history.data ? <div className="chat-state" role="status">Загрузка переписки…</div>
      : <>
        {status !== 'connected' && <div className="chat-notice" role="status">Нет связи с обновлениями. Историю можно обновить вручную.</div>}
        {(detail.error || history.error) && <div className="chat-notice" role="alert">{chatError(detail.error ?? history.error)}</div>}
        <div className="chat-timeline" ref={scrollRef} onScroll={remember} aria-label="Сообщения">
          {history.data.pages.at(-1)?.hasOlder && <div className="chat-older"><button className="chat-button" onClick={() => void loadOlder()} disabled={olderLoading}>
            {olderLoading ? 'Загрузка…' : 'Загрузить предыдущие'}</button></div>}
          {!isAssistant && !messages.length && !pending.length && <div className="chat-state">Сообщений пока нет. Начните переписку.</div>}
          {isAssistant && !messages.length && !pending.length && <div className="chat-assistant-intro"><h3>Что найти в Pulse?</h3>
            <p>Опишите клиента, дату, сотрудников или выполненные работы. Я найду подходящие записи, в том числе в архиве.</p>
            <button className="chat-button" onClick={() => { session.draft(chatId, 'Найди выезд у ТЦ Ромашка примерно два месяца назад. Были Иванов и Кузнецов, меняли фильтры.'); textarea.current?.focus() }}>Попробовать пример запроса</button></div>}
          {messages.map((message, index) => <Fragment key={message.id}>
            {(!index || day(messages[index - 1].createdAt) !== day(message.createdAt)) && <div className="chat-day">{day(message.createdAt)}</div>}
            <article className={`chat-message${message.author.adminId === user?.adminId ? ' chat-message-own' : ''}`}
              data-message-id={message.id} data-sequence={message.sequence}>
              <div className="chat-author">{message.author.displayName}</div>
              {message.deletedAt ? <p className="chat-deleted">Сообщение удалено</p> : <>
                {message.replyTo && <blockquote className="chat-reply"><strong>{message.replyTo.author.displayName}</strong>
                  <span>{message.replyTo.isDeleted ? 'Сообщение удалено' : message.replyTo.preview}</span></blockquote>}
                {message.text && !(message.author.kind === 'assistant' && message.references?.length) && <p className="chat-text">{message.text}</p>}
                {!!message.references?.length && <AssistantReferences references={message.references} />}
                {message.attachments.map(file => <button key={file.id} className="chat-attachment" onClick={() => void download(file)} disabled={!!downloading}>
                  <span>{file.fileName}</span><small>{downloading === file.id ? 'Скачивание…' : `${Math.max(1, Math.ceil(file.size / 1024))} КБ · Скачать`}</small></button>)}
              </>}
              <div className="chat-message-meta">{message.editedAt && !message.deletedAt && <span>изменено</span>}<time dateTime={message.createdAt}>{time(message.createdAt)}</time></div>
            </article>
          </Fragment>)}
          {pending.map(p => <article className="chat-message chat-message-own chat-message-pending" key={p.body.clientMessageId} data-message-id={p.body.clientMessageId}>
            <div className="chat-author">Вы</div><p className="chat-text">{p.body.text}</p>
            <div className="chat-message-meta">{time(p.createdAt)} · {p.status === 'sending' ? 'Отправляется…' : 'Не отправлено'}</div>
            {p.status === 'failed' && <div className="chat-send-error" role="alert"><span>{p.error}</span>
              <button className="chat-button" onClick={() => session.retry(chatId, p)} disabled={!detail.data?.permissions.canSend}>Повторить</button></div>}
          </article>)}
        </div>
        {isAssistant && assistantBusy && <div className="chat-notice chat-agent-status" role="status">{run.isError ? 'Не удалось проверить состояние запроса.' : 'ИИ-помощник ищет записи…'}
          {run.isError && <button className="chat-button" onClick={() => void run.refetch()}>Проверить снова</button>}</div>}
        {isAssistant && run.data?.status === 'failed' && <div className="chat-notice chat-agent-status" role="alert"><span>ИИ-помощник не смог обработать запрос. Повторите попытку или отправьте новый вопрос.</span>
          <button className="chat-button" disabled={retryRun.isPending} onClick={() => retryRun.mutate()}>{retryRun.isPending ? 'Повторяем…' : 'Повторить запрос'}</button></div>}
        {isAssistant && run.data?.status === 'cancelled' && <div className="chat-notice" role="status">Обработка запроса отменена.</div>}
        {isAssistant && retryRun.error && <div className="chat-notice" role="alert">{chatError(retryRun.error)}</div>}
        {newMessages && <button className="chat-new-messages chat-button" onClick={jumpToEnd}>Новые сообщения ↓</button>}
        {actionError && <div className="chat-notice" role="alert">{actionError}</div>}
        {detail.data.permissions.canSend ? <form className="chat-composer" onSubmit={e => { e.preventDefault(); submit() }}>
          <textarea ref={textarea} aria-label="Сообщение" placeholder={isAssistant ? 'Что найти в базе Pulse?' : 'Написать сообщение…'} rows={1} value={text}
            onChange={e => session.draft(chatId, e.target.value)} onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); submit() }
            }} />
          <button className="chat-button chat-button-primary" type="submit" disabled={!text.trim() || length > 4096 || assistantBusy || retryRun.isPending}>Отправить</button>
          {length > 4000 && <small className={length > 4096 ? 'chat-limit-error' : ''}>{length} / 4096</small>}
        </form> : <div className="chat-notice">{detail.data.readOnlyReason === 'contextDeleted' ? 'Выезд удалён. Переписка доступна только для чтения.' : 'Чат доступен только для чтения.'}</div>}
      </>}
  </div>
}
