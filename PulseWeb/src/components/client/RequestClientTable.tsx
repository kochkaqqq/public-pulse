import { QueryError } from '../ui/QueryError'
import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { requestsApi, RequestType } from '../../api'
import type { RequestListElement } from '../../api'
import { Table, Select } from '../ui'
import type { Column } from '../ui/Table'
import { usePreferences } from '../../contexts/PreferencesContext'
import { useEntityModal } from '../../contexts/EntityModalContext'

const PAGE_SIZES = [5, 10, 25, 50]

const statusLabels: Record<number, string> = {
  0: 'Нет',
  1: 'Завершён',
  2: 'Отложен',
  3: 'В работе',
}

const statusClasses: Record<number, string> = {
  0: 'status-none',
  1: 'status-finished',
  2: 'status-postponed',
  3: 'status-at-work',
}

interface RequestClientTableProps {
  clientId: number
  clientName?: string
}

export function RequestClientTable({ clientId, clientName }: RequestClientTableProps) {
  const navigate = useNavigate()
  const { getDisplayMode } = usePreferences()
  const { open } = useEntityModal()

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const payload = { page, pageEntitiesCount: pageSize, requestFilter: { clientId } }
  const query = useQuery({
    queryKey: ['business', 'requests', 'list', payload],
    queryFn: ({ signal }) => requestsApi.getList(payload, signal),
  })
  const data = query.data?.item1 ?? []
  const totalCount = query.data?.item2 ?? 0
  const loading = query.isPending

  useEffect(() => { setPage(1) }, [clientId, pageSize])

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  useEffect(() => {
    if (query.isSuccess && page > totalPages) setPage(totalPages)
  }, [query.isSuccess, page, totalPages])
  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, totalCount)

  const handleRowClick = (item: RequestListElement) => {
    const mode = getDisplayMode('requests')
    if (mode === 'page') {
      navigate(`/requests/${item.requestId}`)
    } else {
      open('requests', item.requestId, 'Клиент: ' + (clientName || ''))
    }
  }

  const columns: Column<RequestListElement>[] = [
    {
      key: 'date',
      label: 'Дата',
      render: (item) => {
        const d = new Date(item.date)
        return d.toLocaleDateString('ru-RU')
      },
    },
    {
      key: 'reasonRequest',
      label: 'Причина',
      render: (item) => item.reasonRequest,
    },
    {
      key: 'status',
      label: 'Статус',
      render: (item) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className={`status-badge ${statusClasses[item.status] || 'status-none'}`}>
            {statusLabels[item.status] || 'Неизвестно'}
          </span>
          {item.isFileAttached && item.requestType !== RequestType.Production && (
            <span style={{
              padding: '2px 6px',
              borderRadius: 4,
              background: '#6c757d',
              color: '#ffffff',
              fontSize: '0.72rem',
              fontWeight: 600,
            }}>
              Архив
            </span>
          )}
          {item.requestType === RequestType.Guarantee && (
            <span style={{
              padding: '2px 6px',
              borderRadius: 4,
              background: '#f59e0b',
              color: '#ffffff',
              fontSize: '0.72rem',
              fontWeight: 600,
            }}>
              Гарантия
            </span>
          )}
          {item.requestType === RequestType.Production && (
            <span style={{
              padding: '2px 6px',
              borderRadius: 4,
              background: '#6366f1',
              color: '#ffffff',
              fontSize: '0.72rem',
              fontWeight: 600,
            }}>
              Производство
            </span>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="client-sub-table">
      <QueryError error={query.error} retry={() => { void query.refetch() }} />
      <div className="client-sub-table-header">
        <div className="pagination-info">
          {loading ? 'Загрузка...' : totalCount > 0 ? `${from}–${to} из ${totalCount}` : '0 из 0'}
        </div>
        <div className="clients-table-actions">
          <Select
            options={PAGE_SIZES.map(s => ({ value: String(s), label: String(s) }))}
            value={String(pageSize)}
            onChange={e => { setPageSize(Number(e.target.value)); setPage(1) }}
          />
          <div className="pagination-buttons">
            <button
              className="page-btn"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              ←
            </button>
            <span className="page-indicator">{page} / {totalPages}</span>
            <button
              className="page-btn"
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            >
              →
            </button>
          </div>
        </div>
      </div>
      <Table
        columns={columns}
        data={data}
        keyExtractor={r => r.requestId}
        emptyMessage="Заявки не найдены"
        onRowClick={handleRowClick}
      />
    </div>
  )
}
