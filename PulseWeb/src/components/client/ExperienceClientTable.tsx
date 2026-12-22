import { QueryError } from '../ui/QueryError'
import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { experiencesApi } from '../../api'
import type { ExperienceListElementDTO } from '../../api'
import { Table, Select, Badge } from '../ui'
import type { Column } from '../ui/Table'
import { usePreferences } from '../../contexts/PreferencesContext'
import { useEntityModal } from '../../contexts/EntityModalContext'

const PAGE_SIZES = [5, 10, 25, 50]

interface ExperienceClientTableProps {
  clientId: number
  clientName: string
}

export function ExperienceClientTable({ clientId, clientName }: ExperienceClientTableProps) {
  const navigate = useNavigate()
  const { getDisplayMode } = usePreferences()
  const { open } = useEntityModal()

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const payload = { page, pageEntityCount: pageSize, experienceFilter: { client: { clientId, name: clientName } } }
  const query = useQuery({
    queryKey: ['business', 'experiences', 'list', payload],
    queryFn: ({ signal }) => experiencesApi.getList(payload, signal),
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

  const handleRowClick = (item: ExperienceListElementDTO) => {
    const mode = getDisplayMode('experiences')
    if (mode === 'page') {
      navigate(`/experiences/${item.experienceId}`)
    } else {
      open('experiences', item.experienceId, 'Клиент: ' + (clientName || ''))
    }
  }

  const columns: Column<ExperienceListElementDTO>[] = [
    {
      key: 'startTime',
      label: 'Время',
      render: (item) =>
        item.startTime
          ? new Date(item.startTime).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
          : '—',
    },
    {
      key: 'workerList',
      label: 'Сотрудники',
      render: (item) => item.workerList || '—',
    },
    {
      key: 'reasonRequest',
      label: 'Заявка',
      render: (item) => item.reasonRequest,
    },
    {
      key: 'workPlan',
      label: 'План работ',
      render: (item) => item.workPlan,
    },
    {
      key: 'reportState',
      label: 'Статус',
      render: (item) => <Badge state={item.reportState} />,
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
        keyExtractor={e => e.experienceId}
        emptyMessage="Выезды не найдены"
        onRowClick={handleRowClick}
      />
    </div>
  )
}
