import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { developerTicketsApi, ticketPriorities, type DeveloperTicketInput, type DeveloperTicketPriority, type DeveloperTicketStatus } from '../../api/developerTickets'
import { businessKey } from '../../queries/keys'
import { Button, ConfirmDialog, Modal, Select, Textarea } from '../ui'

const ticketStatuses: Record<DeveloperTicketStatus, string> = {
  open: 'Открыт',
  waitingApprove: 'Ждёт подтверждения',
  Archive: 'В архиве',
}

type Draft = Omit<DeveloperTicketInput, 'priority'> & { priority: DeveloperTicketPriority | '' }
const emptyDraft: Draft = { title: '', description: '', priority: '' }
const priorityOptions = Object.entries(ticketPriorities).map(([value, label]) => ({ value, label }))

export default function DeveloperTicketDialog({ id, onClose, onChanged }: {
  id: number | null
  onClose: () => void
  onChanged: () => void
}) {
  const { data: ticket, error: loadError, refetch } = useQuery({
    queryKey: businessKey('developerTickets', 'detail', id),
    queryFn: ({ signal }) => developerTicketsApi.get(id!, signal),
    enabled: id !== null,
    refetchOnMount: 'always',
    staleTime: 0,
    gcTime: 0,
  })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState<'close' | 'archive' | null>(null)
  const values = draft ?? ticket ?? emptyDraft
  const archived = ticket?.status === 'Archive'
  const canEdit = id === null || (!!ticket && !archived)
  const dirty = canEdit && !!draft && (draft.title !== (ticket?.title ?? '')
    || draft.description !== (ticket?.description ?? '') || draft.priority !== (ticket?.priority ?? ''))

  function close() {
    if (busy) return
    if (dirty) setConfirmation('close')
    else onClose()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !canEdit) return
    const { title, description, priority } = values
    if (!title.trim() || !priority) {
      setError(!title.trim() ? 'Введите заголовок.' : 'Выберите приоритет.')
      return
    }
    const input = { title: title.trim(), description, priority }
    await mutate(() => id === null ? developerTicketsApi.create(input) : developerTicketsApi.update(id, input))
  }

  async function mutate(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await action()
      onChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось сохранить изменения.')
      if (cause instanceof ApiError && cause.status === 409) void refetch()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal open onClose={close} title={id === null ? 'Новый тикет' : 'Тикет'}>
        {id !== null && !ticket ? (
          loadError ? (
            <div className="developer-tickets-feedback" role="alert">
              <span>{loadError.message}</span>
              <Button variant="secondary" onClick={() => void refetch()}>Повторить загрузку</Button>
            </div>
          ) : <p role="status">Загрузка тикета…</p>
        ) : (
          <form className="developer-ticket-form" onSubmit={submit}>
            {ticket && <p className="developer-ticket-status">Статус <strong>{ticketStatuses[ticket.status]}</strong></p>}
            <label>Заголовок
              <input className="search-input" value={archived ? ticket.title : values.title} required readOnly={archived}
                disabled={busy} onChange={e => setDraft({ ...values, title: e.target.value })} />
            </label>
            <label>Описание
              <Textarea value={archived ? ticket.description : values.description} readOnly={archived}
                disabled={busy} onChange={e => setDraft({ ...values, description: e.target.value })} />
            </label>
            <label>Приоритет
              {archived ? <input className="search-input" value={ticketPriorities[ticket.priority]} readOnly /> : (
                <Select options={priorityOptions} placeholder="Выберите приоритет" value={values.priority} required
                  disabled={busy} onChange={e => setDraft({ ...values, priority: e.target.value as Draft['priority'] })} />
              )}
            </label>
            {ticket && <label>Комментарий разработчика
              <Textarea value={ticket.developerComment} placeholder="Комментария пока нет" readOnly />
            </label>}
            {error && <p className="developer-ticket-error" role="alert">{error}</p>}
            {canEdit && (
              <div className="developer-ticket-actions">
                {ticket && (
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirmation('archive')}>В архив</Button>
                )}
                <Button type="button" variant="secondary" disabled={busy} onClick={close}>Отмена</Button>
                <Button type="submit" disabled={busy || (id !== null && !dirty)}>
                  {busy ? 'Сохранение…' : id === null ? 'Создать' : 'Сохранить'}
                </Button>
              </div>
            )}
          </form>
        )}
      </Modal>
      {confirmation === 'close' && (
        <ConfirmDialog open onCancel={() => setConfirmation(null)} onDiscard={onClose} />
      )}
      {confirmation === 'archive' && id !== null && (
        <ConfirmDialog open title="Отправить тикет в архив?"
          message={dirty ? 'Тикет станет доступен для просмотра. Несохранённые изменения будут потеряны.' : 'Тикет станет доступен только для просмотра.'}
          discardText="В архив" onCancel={() => setConfirmation(null)}
          onDiscard={() => { setConfirmation(null); void mutate(() => developerTicketsApi.archive(id)) }} />
      )}
    </>
  )
}
