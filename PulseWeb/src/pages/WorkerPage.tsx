import { useBusinessData } from '../queries/useBusinessData'
import { businessKey } from '../queries/keys'
import { useTabParams } from '../contexts/TabRouteContext'
import { accountsApi } from '../api/accounts'
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { workersApi, experiencesApi, requestsApi, clientsApi, notificationsApi } from '../api'
import type { WorkerFull, UpdateWorkerPayload, ExperienceListElementDTO, RequestListElement, ClientListElement, WorkerStats } from '../api'
import { Button, Card, Modal, Select, Table, Badge } from '../components/ui'
import type { Column } from '../components/ui/Table'
import { WorkerInfo, WorkersApplyModal } from '../components/worker'
import { useEntityModal } from '../contexts/EntityModalContext'

const PAGE_SIZES = [10, 25, 50, 100]
const statusLabels: Record<number, string> = { 0: 'Нет', 1: 'Завершён', 2: 'Отложен', 3: 'В работе' }
const statusClasses: Record<number, string> = { 0: 'status-none', 1: 'status-finished', 2: 'status-postponed', 3: 'status-at-work' }

export default function WorkerPage({ workerId: detailWorkerId }: { workerId?: number } = {}) {
  const { id: routeId } = useTabParams<{ id: string }>()
  const id = detailWorkerId === undefined ? routeId : String(detailWorkerId)
  const navigate = useNavigate()
  const { open } = useEntityModal()


  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [applyOpen, setApplyOpen] = useState(false)

  /* Detail tabs */
  const [tab, setTab] = useState<'experiences' | 'requests' | 'clients'>('experiences')

  const [expPage, setExpPage] = useState(1)
  const [expPageSize, setExpPageSize] = useState(5)

  const [reqPage, setReqPage] = useState(1)
  const [reqPageSize, setReqPageSize] = useState(5)

  const [cliPage, setCliPage] = useState(1)
  const [cliPageSize, setCliPageSize] = useState(5)

  const [apiKey, setApiKey] = useState('')

  const [notifOpen, setNotifOpen] = useState(false)
  const [notifMessage, setNotifMessage] = useState('')
  const [sendingNotif, setSendingNotif] = useState(false)
  const [statsLoading, setStatsLoading] = useState(false)
  const [salaryLoading, setSalaryLoading] = useState(false)

  const workerId = id ? Number(id) : null

  const { data: worker, setData: setWorker, loading: workerLoading } = useBusinessData<WorkerFull | null>(
    businessKey('workers', 'detail', Number(id)), ({ signal }) => workersApi.getWorker(Number(id), signal), null, !!id)
  const { data: stats } = useBusinessData<WorkerStats | null>(businessKey('workers', 'stats', Number(id)), ({ signal }) => workersApi.getStats(Number(id), signal), null, !!id)
  const { data: allWorkers, refetch: loadList, isSuccess: listLoaded } = useBusinessData<WorkerFull[]>(businessKey('workers', 'list'), ({ signal }) => workersApi.getList(signal), [], !id)
  const filtered = allWorkers.filter(w => !search || w.name.toLowerCase().includes(search.toLowerCase()) || w.description.toLowerCase().includes(search.toLowerCase()))
  const totalCount = filtered.length, list = filtered.slice((page - 1) * pageSize, page * pageSize)
  const expPayload = { page: expPage, pageEntityCount: expPageSize, experienceFilter: { workers: [{ id: workerId!, name: '' }] } }
  const { data: expResult, loading: expLoading } = useBusinessData(businessKey('experiences', 'list', expPayload), ({ signal }) => experiencesApi.getList(expPayload, signal), { item1: [] as ExperienceListElementDTO[], item2: 0 }, !!workerId)
  const expData = expResult.item1, expTotal = expResult.item2
  const reqPayload = { page: reqPage, pageEntitiesCount: reqPageSize, requestFilter: { workerId } }
  const { data: reqResult, loading: reqLoading } = useBusinessData(businessKey('requests', 'list', reqPayload), ({ signal }) => requestsApi.getList(reqPayload, signal), { item1: [] as RequestListElement[], item2: 0 }, !!workerId)
  const reqData = reqResult.item1, reqTotal = reqResult.item2
  const cliPayload = { page: cliPage, pageEntitiesCount: cliPageSize, clientFilter: { workerIds: [workerId!] } }
  const { data: cliResult, loading: cliLoading } = useBusinessData(businessKey('clients', 'list', cliPayload), ({ signal }) => clientsApi.getList(cliPayload, signal), { item1: [] as ClientListElement[], item2: 0 }, !!workerId)
  const cliData = cliResult.item1, cliTotal = cliResult.item2
  useEffect(() => { setApiKey('') }, [id])
  useEffect(() => { setPage(1) }, [search])
  useEffect(() => { setExpPage(1) }, [workerId, expPageSize])
  useEffect(() => { setReqPage(1) }, [workerId, reqPageSize])
  useEffect(() => { setCliPage(1) }, [workerId, cliPageSize])

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  useEffect(() => { if (listLoaded && page > totalPages) setPage(totalPages) }, [listLoaded, page, totalPages])
  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, totalCount)
  const allSelected = list.length > 0 && list.every(r => selectedIds.has(r.workerId))

  const handleHeaderCheckbox = () => {
    if (allSelected) { setSelectedIds(new Set()) }
    else { setSelectedIds(new Set(list.map(r => r.workerId))) }
  }

  const handleRowCheckbox = (workerId: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(workerId)) next.delete(workerId)
      else next.add(workerId)
      return next
    })
  }

  const handleRowClick = (item: WorkerFull) => {
    open('workers', item.workerId, 'Список сотрудников')
  }

  const handleSaveWorker = async (payload: UpdateWorkerPayload) => {
    const updated = await workersApi.updateWorker(payload)
    setWorker(prev => prev ? { ...prev, ...updated } : null)
  }

  const handleSendNotification = async () => {
    if (!workerId || !notifMessage.trim()) return
    setSendingNotif(true)
    try {
      await notificationsApi.sendToWorkers([workerId], 'Уведомление', notifMessage.trim())
      toast.success('Уведомление отправлено')
      setNotifOpen(false)
      setNotifMessage('')
    } catch {
      toast.error('Ошибка при отправке')
    } finally {
      setSendingNotif(false)
    }
  }

  /* ─── Detail view ─── */
  if (id) {
    const expTotalPages = Math.max(1, Math.ceil(expTotal / expPageSize))
    const expFrom = expTotal === 0 ? 0 : (expPage - 1) * expPageSize + 1
    const expTo = Math.min(expPage * expPageSize, expTotal)

    const reqTotalPages = Math.max(1, Math.ceil(reqTotal / reqPageSize))
    const reqFrom = reqTotal === 0 ? 0 : (reqPage - 1) * reqPageSize + 1
    const reqTo = Math.min(reqPage * reqPageSize, reqTotal)

    const cliTotalPages = Math.max(1, Math.ceil(cliTotal / cliPageSize))
    const cliFrom = cliTotal === 0 ? 0 : (cliPage - 1) * cliPageSize + 1
    const cliTo = Math.min(cliPage * cliPageSize, cliTotal)

    const expColumns: Column<ExperienceListElementDTO>[] = [
      { key: 'date', label: 'Дата', render: (item) => new Date(item.date).toLocaleDateString('ru-RU') },
      { key: 'clientName', label: 'Клиент', render: (item) => item.clientName },
      { key: 'reasonRequest', label: 'Причина', render: (item) => item.reasonRequest },
      { key: 'workPlan', label: 'План работ', render: (item) => item.workPlan },
      { key: 'workerList', label: 'Сотрудники', render: (item) => item.workerList || '—' },
      { key: 'reportState', label: 'Статус', render: (item) => <Badge state={item.reportState} /> },
    ]

    const reqColumns: Column<RequestListElement>[] = [
      { key: 'date', label: 'Дата', render: (item) => new Date(item.date).toLocaleDateString('ru-RU') },
      { key: 'clientName', label: 'Клиент', render: (item) => item.clientName },
      { key: 'reasonRequest', label: 'Причина', render: (item) => item.reasonRequest },
      {
        key: 'status', label: 'Статус',
        render: (item) => (
          <span className={`status-badge ${statusClasses[item.status] || 'status-none'}`}>
            {statusLabels[item.status] || 'Неизвестно'}
          </span>
        ),
      },
    ]

    const cliColumns: Column<ClientListElement>[] = [
      { key: 'name', label: 'Название', render: (item) => item.name },
      { key: 'contact', label: 'Контакты', render: (item) => item.contact || '—' },
    ]

    const handleDetailRowOpen = (type: 'experiences' | 'requests' | 'clients') => (item: any) => {
      const entityId = type === 'requests' ? item.requestId : type === 'experiences' ? item.experienceId : item.clientId
      open(type, entityId, `Список ${type === 'requests' ? 'заявок' : type === 'experiences' ? 'выездов' : 'клиентов'}`)
    }

    return (
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <div className="page-header">
          <button className="back-btn" onClick={() => navigate(-1)}>← Назад</button>
          <h1 className="page-title">{worker ? `Сотрудник #${worker.workerId}` : 'Загрузка...'}</h1>
        </div>

        {workerLoading ? (
          <div className="loading">Загрузка...</div>
        ) : worker ? (
          <div className="worker-detail-layout">
            <div className="worker-detail-left">
              <Card title="Информация о сотруднике">
                <WorkerInfo worker={worker} onSave={handleSaveWorker} />
              </Card>

              <Card title="Связанные данные" noPadding>
                <div style={{ padding: '12px 16px' }}>
                  {/* Tabs */}
                  <div className="client-modal-tabs" style={{ marginBottom: 12 }}>
                    <button className={`client-modal-tab ${tab === 'experiences' ? 'active' : ''}`} onClick={() => setTab('experiences')}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><line x1="3" y1="9" x2="21" y2="9" /><line x1="9" y1="21" x2="9" y2="9" />
                      </svg>
                      Выезды <span className="client-modal-tab-count">{stats?.experienceCount ?? expTotal}</span>
                    </button>
                    <button className={`client-modal-tab ${tab === 'requests' ? 'active' : ''}`} onClick={() => setTab('requests')}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
                      </svg>
                      Заявки <span className="client-modal-tab-count">{stats?.requestCount ?? reqTotal}</span>
                    </button>
                    <button className={`client-modal-tab ${tab === 'clients' ? 'active' : ''}`} onClick={() => setTab('clients')}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
                      </svg>
                      Клиенты <span className="client-modal-tab-count">{stats?.clientCount ?? cliTotal}</span>
                    </button>
                  </div>

                  {/* Tab content */}
                  {tab === 'experiences' && (
                    <div className="client-sub-table">
                      <div className="client-sub-table-header" style={{ padding: '0 0 8px' }}>
                        <span className="pagination-info">{expLoading ? 'Загрузка...' : expTotal > 0 ? `${expFrom}–${expTo} из ${expTotal}` : '0 из 0'}</span>
                        <div className="clients-table-actions">
                          <Select options={[5, 10, 25, 50].map(s => ({ value: String(s), label: String(s) }))} value={String(expPageSize)} onChange={e => { setExpPageSize(Number(e.target.value)); setExpPage(1) }} />
                          <div className="pagination-buttons">
                            <button className="page-btn" disabled={expPage <= 1} onClick={() => setExpPage(p => Math.max(1, p - 1))}>←</button>
                            <span className="page-indicator">{expPage}/{expTotalPages}</span>
                            <button className="page-btn" disabled={expPage >= expTotalPages} onClick={() => setExpPage(p => Math.min(expTotalPages, p + 1))}>→</button>
                          </div>
                        </div>
                      </div>
                      <Table columns={expColumns} data={expData} keyExtractor={r => r.experienceId} emptyMessage="Выезды не найдены" onRowClick={handleDetailRowOpen('experiences')} />
                    </div>
                  )}
                  {tab === 'requests' && (
                    <div className="client-sub-table">
                      <div className="client-sub-table-header" style={{ padding: '0 0 8px' }}>
                        <span className="pagination-info">{reqLoading ? 'Загрузка...' : reqTotal > 0 ? `${reqFrom}–${reqTo} из ${reqTotal}` : '0 из 0'}</span>
                        <div className="clients-table-actions">
                          <Select options={[5, 10, 25, 50].map(s => ({ value: String(s), label: String(s) }))} value={String(reqPageSize)} onChange={e => { setReqPageSize(Number(e.target.value)); setReqPage(1) }} />
                          <div className="pagination-buttons">
                            <button className="page-btn" disabled={reqPage <= 1} onClick={() => setReqPage(p => Math.max(1, p - 1))}>←</button>
                            <span className="page-indicator">{reqPage}/{reqTotalPages}</span>
                            <button className="page-btn" disabled={reqPage >= reqTotalPages} onClick={() => setReqPage(p => Math.min(reqTotalPages, p + 1))}>→</button>
                          </div>
                        </div>
                      </div>
                      <Table columns={reqColumns} data={reqData} keyExtractor={r => r.requestId} emptyMessage="Заявки не найдены" onRowClick={handleDetailRowOpen('requests')} />
                    </div>
                  )}
                  {tab === 'clients' && (
                    <div className="client-sub-table">
                      <div className="client-sub-table-header" style={{ padding: '0 0 8px' }}>
                        <span className="pagination-info">{cliLoading ? 'Загрузка...' : cliTotal > 0 ? `${cliFrom}–${cliTo} из ${cliTotal}` : '0 из 0'}</span>
                        <div className="clients-table-actions">
                          <Select options={[5, 10, 25, 50].map(s => ({ value: String(s), label: String(s) }))} value={String(cliPageSize)} onChange={e => { setCliPageSize(Number(e.target.value)); setCliPage(1) }} />
                          <div className="pagination-buttons">
                            <button className="page-btn" disabled={cliPage <= 1} onClick={() => setCliPage(p => Math.max(1, p - 1))}>←</button>
                            <span className="page-indicator">{cliPage}/{cliTotalPages}</span>
                            <button className="page-btn" disabled={cliPage >= cliTotalPages} onClick={() => setCliPage(p => Math.min(cliTotalPages, p + 1))}>→</button>
                          </div>
                        </div>
                      </div>
                      <Table columns={cliColumns} data={cliData} keyExtractor={r => r.clientId} emptyMessage="Клиенты не найдены" onRowClick={handleDetailRowOpen('clients')} />
                    </div>
                  )}
                </div>
              </Card>
            </div>

            <div className="worker-detail-right">
              <Card title="Действия" noPadding>
                <div className="action-buttons">
                  <Button variant="secondary" style={{ width: '100%' }} disabled={statsLoading} onClick={async () => {
                    setStatsLoading(true)
                    await new Promise(r => setTimeout(r, 500))
                    toast('Статистика пока не реализована')
                    setStatsLoading(false)
                  }}>
                    {statsLoading ? '...' : 'Получить статистику'}
                  </Button>
                  <Button variant="secondary" style={{ width: '100%' }} onClick={() => setNotifOpen(true)}>
                    Отправить уведомление
                  </Button>
                  <Button variant="secondary" style={{ width: '100%' }} disabled={salaryLoading} onClick={async () => {
                    setSalaryLoading(true)
                    await new Promise(r => setTimeout(r, 500))
                    toast('Расчёт зарплаты пока не реализован')
                    setSalaryLoading(false)
                  }}>
                    {salaryLoading ? '...' : 'Расчёт зарплаты'}
                  </Button>
                </div>
              </Card>

              <Card title="Дополнительно" noPadding>
                <div className="action-buttons">
                  <div className="filter-field">
                    <span>API ключ</span>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                      {apiKey || <Button variant="ghost" onClick={async () => { try { setApiKey((await accountsApi.getKey(worker.workerId)).apiKey) } catch { toast.error('Не удалось загрузить ключ') } }}>Показать ключ входа</Button>}
                    </div>
                  </div>
                  <div className="filter-field">
                    <span>Архивный</span>
                    <div style={{ fontSize: '0.9rem', color: 'var(--text)' }}>
                      {worker.isArchive ? 'Да' : 'Нет'}
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        ) : (
          <div className="loading">Сотрудник не найден</div>
        )}

        <Modal open={notifOpen} onClose={() => { setNotifOpen(false); setNotifMessage('') }} title="Отправить уведомление" wide>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 360 }}>
            <textarea
              className="client-modal-info-input"
              rows={5}
              value={notifMessage}
              onChange={e => setNotifMessage(e.target.value)}
              placeholder="Текст уведомления..."
              style={{ resize: 'vertical' }}
            />
            <div className="filter-actions">
              <Button variant="ghost" onClick={() => { setNotifOpen(false); setNotifMessage('') }}>Отмена</Button>
              <Button onClick={handleSendNotification} disabled={!notifMessage.trim() || sendingNotif}>
                {sendingNotif ? 'Отправка...' : 'Отправить'}
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    )
  }

  /* ─── List view ─── */
  const columns: Column<WorkerFull>[] = [
    {
      key: 'checkbox',
      label: '',
      width: '48px',
      headerRender: () => (
        <input type="checkbox" checked={allSelected} onChange={handleHeaderCheckbox} onClick={e => e.stopPropagation()} className="row-checkbox" />
      ),
      render: (item) => (
        <input type="checkbox" checked={selectedIds.has(item.workerId)} onChange={() => handleRowCheckbox(item.workerId)} onClick={e => e.stopPropagation()} className="row-checkbox" />
      ),
    },
    { key: 'name', label: 'Имя', render: (item) => item.name },
    { key: 'description', label: 'Описание', render: (item) => item.description || '—' },
    { key: 'shiftSalary', label: 'За смену', render: (item) => `${item.shiftSalary} ₽` },
    { key: 'hourSalary', label: 'За час', render: (item) => `${item.hourSalary} ₽` },
  ]

  const selectedCount = selectedIds.size

  return (
    <div className="worker-page" style={{ maxWidth: 'none' }}>
      <div className="clients-toolbar">
        <div className="search-bar">
          <input type="text" className="search-input" placeholder="Поиск сотрудников..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="clients-table-area">
        <div className="clients-table-header-bar">
          <div className="pagination-info">{totalCount > 0 ? `${from}–${to} из ${totalCount}` : '0 из 0'}</div>
          <div className="clients-table-actions">
            <Select options={PAGE_SIZES.map(s => ({ value: String(s), label: String(s) }))} value={String(pageSize)} onChange={e => { setPageSize(Number(e.target.value)); setPage(1) }} />
            <div className="pagination-buttons">
              <button className="page-btn" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>←</button>
              <span className="page-indicator">{page} / {totalPages}</span>
              <button className="page-btn" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>→</button>
            </div>
            {selectedCount > 0 && <Button onClick={() => setApplyOpen(true)}>Применить ({selectedCount})</Button>}
          </div>
        </div>

        <Table columns={columns} data={list} keyExtractor={r => r.workerId} emptyMessage="Сотрудники не найдены" onRowClick={handleRowClick} />
      </div>

      <WorkersApplyModal selectedIds={selectedIds} open={applyOpen} onClose={() => setApplyOpen(false)} onDone={() => { setApplyOpen(false); setSelectedIds(new Set()); loadList() }} />
    </div>
  )
}
