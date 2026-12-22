import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { developerTicketsApi, ticketPriorities, type DeveloperTicketStatus } from '../api/developerTickets'
import DeveloperTicketDialog from '../components/developerTickets/DeveloperTicketDialog'
import { Button } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { businessKey } from '../queries/keys'
import './DeveloperTicketsPage.css'

const groups: { status: DeveloperTicketStatus; label: string }[] = [
  { status: 'waitingApprove', label: 'Ждут подтверждения' },
  { status: 'open', label: 'Открытые' },
  { status: 'Archive', label: 'Архивные' },
]

export default function DeveloperTicketsPage({ isActive }: { isActive: boolean }) {
  const { user } = useAuth()
  if (!user?.roles.includes('SuperAdmin')) {
    return <div className="developer-tickets-page">Раздел доступен только SuperAdmin.</div>
  }
  return <DeveloperTickets isActive={isActive} />
}

function DeveloperTickets({ isActive }: { isActive: boolean }) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<number | 'new' | null>(null)
  const queryClient = useQueryClient()
  const { data, error, isPending, refetch } = useQuery({
    queryKey: businessKey('developerTickets', 'list'),
    queryFn: ({ signal }) => developerTicketsApi.list(signal),
    enabled: isActive,
    staleTime: 0,
  })

  useEffect(() => {
    if (!isActive) return
    // TanStack Query handles visibility changes. Focus also covers returning from another app.
    const refresh = () => { void refetch({ cancelRefetch: false }) }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [isActive, refetch])

  const term = search.trim().toLocaleLowerCase('ru')
  const tickets = (data ?? []).filter(ticket => !term || [ticket.title, ticket.description]
    .some(text => text.toLocaleLowerCase('ru').includes(term)))

  function onChanged() {
    setSelected(null)
    void queryClient.invalidateQueries({ queryKey: businessKey('developerTickets') })
  }

  return (
    <div className="developer-tickets-page">
      <div className="developer-tickets-heading">
        <h1>Сообщение разработчику</h1>
        <Button onClick={() => setSelected('new')}>Создать тикет</Button>
      </div>
      <input type="search" className="search-input developer-tickets-search" aria-label="Поиск тикетов"
        placeholder="Поиск по заголовку или описанию" value={search} onChange={e => setSearch(e.target.value)} />
      {isPending && <p role="status">Загрузка тикетов…</p>}
      {error && (
        <div className="developer-tickets-feedback" role="alert">
          <span>{error.message}</span>
          <Button variant="secondary" onClick={() => void refetch()}>Повторить загрузку</Button>
        </div>
      )}
      {data && groups.map(({ status, label }) => {
        const group = tickets.filter(ticket => ticket.status === status)
        return (
          <details key={status} className="developer-tickets-group" open>
            <summary>{label} <span className="developer-tickets-count">{group.length}</span></summary>
            {group.length ? (
              <ul>
                {group.map(ticket => (
                  <li key={ticket.id}>
                    <button className="developer-tickets-row" onClick={() => setSelected(ticket.id)}>
                      <span>{ticket.title}</span>
                      <span className="developer-tickets-priority">{ticketPriorities[ticket.priority]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p>{term ? 'Тикеты не найдены' : 'Нет тикетов'}</p>}
          </details>
        )
      })}
      {isActive && selected !== null && (
        <DeveloperTicketDialog key={selected} id={selected === 'new' ? null : selected}
          onClose={() => setSelected(null)} onChanged={onChanged} />
      )}
    </div>
  )
}
