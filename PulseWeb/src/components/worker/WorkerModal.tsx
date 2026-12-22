import { QueryError } from '../ui/QueryError'
import { useServerQuery } from '../ui/useServerQuery'
import { useAuth } from '../../contexts/AuthContext'
import { accountsApi } from '../../api/accounts'
import { useEffect, useState, useRef } from 'react'

import toast from 'react-hot-toast'
import { workersApi, experiencesApi, requestsApi, clientsApi, notificationsApi } from '../../api'
import type { WorkerFull, UpdateWorkerPayload, ExperienceListElementDTO, RequestListElement, ClientListElement } from '../../api'
import { Modal, Table, Badge, Button, ConfirmDialog, Textarea, useInfiniteList, reportStateRowClass } from '../ui'
import type { Column } from '../ui/Table'
import { useEntityModal } from '../../contexts/EntityModalContext'

const WORKER_PAGE_SIZE = 25

const statusLabels: Record<number, string> = { 0: 'Нет', 1: 'Завершён', 2: 'Отложен', 3: 'В работе' }
const statusClasses: Record<number, string> = { 0: 'status-none', 1: 'status-finished', 2: 'status-postponed', 3: 'status-at-work' }

interface WorkerModalProps {
  workerId: number | null
  onClose: () => void
  onSaved?: (worker: any) => void
  onDeleted?: () => void
}

export function WorkerModal({ workerId, onClose, onSaved }: WorkerModalProps) {
  const { user } = useAuth()
  const [apiKey, setApiKey] = useState('')
  const { open: openEntity } = useEntityModal()

  const [worker, setWorker] = useState<WorkerFull | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [shiftSalary, setShiftSalary] = useState('')
  const [hourSalary, setHourSalary] = useState('')
  const [confirmClose, setConfirmClose] = useState(false)

  const [tab, setTab] = useState<'experiences' | 'requests' | 'clients'>('experiences')

  const [notifOpen, setNotifOpen] = useState(false)
  const [notifMessage, setNotifMessage] = useState('')
  const [sendingNotif, setSendingNotif] = useState(false)
  const [statsLoading, setStatsLoading] = useState(false)
  const [salaryLoading, setSalaryLoading] = useState(false)

  const bodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => { setApiKey('') }, [workerId])

  const canEdit = !!user?.roles.includes('SuperAdmin') && !!worker && !worker.isArchive
  const isDirty = Boolean(canEdit && worker && (
    name !== worker.name
    || description !== worker.description
    || shiftSalary !== String(worker.shiftSalary)
    || hourSalary !== String(worker.hourSalary)
  ))

  useServerQuery({
    queryKey: ['business', 'workers', 'detail', workerId],
    queryFn: ({ signal }) => workersApi.getWorker(workerId!, signal),
    enabled: !!workerId,
    acceptData: !isDirty && !saving,
    setLoading,
    onError: error => {
      if ((error as { status?: number }).status === 404) setWorker(null)
      else toast.error(error.message || 'Не удалось обновить данные')
    },
    onData: w => {
        setWorker(w)
        setName(w.name)
        setDescription(w.description)
        setShiftSalary(String(w.shiftSalary))
        setHourSalary(String(w.hourSalary))
      },
  })

  const handleSave = async () => {
    if (!worker || !canEdit || !isDirty) return
    setSaving(true)
    try {
      const payload: UpdateWorkerPayload = { id: worker.workerId }
      if (name !== worker.name) payload.name = name
      if (description !== worker.description) payload.description = description
      if (shiftSalary !== String(worker.shiftSalary)) payload.shiftSalary = Number(shiftSalary)
      if (hourSalary !== String(worker.hourSalary)) payload.hourSalary = Number(hourSalary)
      const updated = await workersApi.updateWorker(payload)
      setWorker(prev => prev ? { ...prev, ...updated } : null)
      if (onSaved) onSaved(updated)
      toast.success('Сотрудник сохранён')
    } catch {
      toast.error('Ошибка при сохранении')
    } finally {
      setSaving(false)
    }
  }

  const handleClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  const handleRevert = () => {
    if (!worker) return
    setName(worker.name)
    setDescription(worker.description)
    setShiftSalary(String(worker.shiftSalary))
    setHourSalary(String(worker.hourSalary))
  }

  const handleConfirmSave = async () => {
    await handleSave()
    setConfirmClose(false)
    onClose()
  }

  const handleConfirmDiscard = () => {
    setConfirmClose(false)
    onClose()
  }

  /* ─── Experiences sub-table ─── */
  const expInfinite = useInfiniteList<ExperienceListElementDTO>({
    family: 'experiences',
    enabled: !!workerId,
    active: tab === 'experiences',
    pageSize: WORKER_PAGE_SIZE,
    rootRef: bodyRef,
    resetKey: `w-exp-${workerId ?? 0}`,
    fetch: (page, signal) => experiencesApi.getList({
      page,
      pageEntityCount: WORKER_PAGE_SIZE,
      experienceFilter: { workers: [{ id: workerId as number, name: '' }] },
    }, signal),
  })

  const expColumns: Column<ExperienceListElementDTO>[] = [
    {
      key: 'date', label: 'Дата',
      render: (item) => new Date(item.date).toLocaleDateString('ru-RU'),
    },
    { key: 'clientName', label: 'Клиент', render: (item) => item.clientName },
    { key: 'reasonRequest', label: 'Причина', render: (item) => item.reasonRequest },
    { key: 'workPlan', label: 'План работ', render: (item) => item.workPlan },
    { key: 'workerList', label: 'Сотрудники', render: (item) => item.workerList || '—' },
    { key: 'reportState', label: 'Статус', render: (item) => <Badge state={item.reportState} /> },
  ]

  /* ─── Requests sub-table ─── */
  const reqInfinite = useInfiniteList<RequestListElement>({
    family: 'requests',
    enabled: !!workerId,
    active: tab === 'requests',
    pageSize: WORKER_PAGE_SIZE,
    rootRef: bodyRef,
    resetKey: `w-req-${workerId ?? 0}`,
    fetch: (page, signal) => requestsApi.getList({
      page,
      pageEntitiesCount: WORKER_PAGE_SIZE,
      requestFilter: { workerId },
    }, signal),
  })

  const reqColumns: Column<RequestListElement>[] = [
    {
      key: 'date', label: 'Дата',
      render: (item) => new Date(item.date).toLocaleDateString('ru-RU'),
    },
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

  /* ─── Clients sub-table ─── */
  const cliInfinite = useInfiniteList<ClientListElement>({
    family: 'clients',
    enabled: !!workerId,
    active: tab === 'clients',
    pageSize: WORKER_PAGE_SIZE,
    rootRef: bodyRef,
    resetKey: `w-cli-${workerId ?? 0}`,
    fetch: (page, signal) => clientsApi.getList({
      page,
      pageEntitiesCount: WORKER_PAGE_SIZE,
      clientFilter: { workerIds: [workerId as number] },
    }, signal),
  })

  const cliColumns: Column<ClientListElement>[] = [
    { key: 'name', label: 'Название', render: (item) => item.name },
    { key: 'contact', label: 'Контакты', render: (item) => item.contact || '—' },
  ]

  const handleRowOpen = (type: 'experiences' | 'requests' | 'clients') => (item: any) => {
    const id = type === 'requests' ? item.requestId : type === 'experiences' ? item.experienceId : item.clientId
    openEntity(type, id)
  }

  const handleSendNotification = async () => {
    if (!workerId || !notifMessage.trim()) return
    setSendingNotif(true)
    try {
      await notificationsApi.sendToWorkers(
        [workerId],
        'Уведомление',
        notifMessage.trim(),
      )
      toast.success('Уведомление отправлено')
      setNotifOpen(false)
      setNotifMessage('')
    } catch {
      toast.error('Ошибка при отправке')
    } finally {
      setSendingNotif(false)
    }
  }

  if (!workerId) return null

  return (
    <>
      <Modal open={!!workerId} onClose={handleClose} title="" wide noHeader>
        {loading ? (
          <div className="loading-container"><div className="loading-spinner" /><p className="loading-text">Загрузка...</p></div>
        ) : worker ? (
          <div className="mw-modal">
            <div className="mw-header">
              <button className="mw-back" onClick={handleClose}>←</button>
              <span className="mw-source">Сотрудник #{worker.workerId}</span>
              <div className="mw-actions">
                <button className="mw-action-btn" title="Получить статистику" disabled={statsLoading} onClick={async () => {
                  setStatsLoading(true)
                  await new Promise(r => setTimeout(r, 500))
                  toast('Статистика пока не реализована')
                  setStatsLoading(false)
                }}>📊</button>
                <button className="mw-action-btn" title="Отправить уведомление" onClick={() => setNotifOpen(true)}>💬</button>
                <button className="mw-action-btn" title="Расчёт зарплаты" disabled={salaryLoading} onClick={async () => {
                  setSalaryLoading(true)
                  await new Promise(r => setTimeout(r, 500))
                  toast('Расчёт зарплаты пока не реализован')
                  setSalaryLoading(false)
                }}>💰</button>
                <button className="mw-action-btn" title="Закрыть" onClick={handleClose}>✕</button>
              </div>
            </div>

            <div className="mw-body" ref={bodyRef}>
              <div className="info-table">
                <div className="info-table-row client-name-row">
                  <div className="info-table-label">Сотрудник</div>
                  <div className="info-table-value">
                    <input readOnly={!canEdit} className="info-input" value={name} onChange={e => setName(e.target.value)} />
                  </div>
                </div>
                <div className="info-table-row">
                  <div className="info-table-label">Описание</div>
                  <div className="info-table-value">
                    <Textarea readOnly={!canEdit} minRows={1} value={description} onChange={e => setDescription(e.target.value)} />
                  </div>
                </div>
                <div className="info-table-row">
                  <div className="info-table-label">Зарплата за смену</div>
                  <div className="info-table-value">
                    <input readOnly={!canEdit} className="info-input" value={shiftSalary} onChange={e => setShiftSalary(e.target.value)} />
                  </div>
                </div>
                <div className="info-table-row">
                  <div className="info-table-label">Зарплата за час</div>
                  <div className="info-table-value">
                    <input readOnly={!canEdit} className="info-input" value={hourSalary} onChange={e => setHourSalary(e.target.value)} />
                  </div>
                </div>
                <div className="info-table-row">
                  <div className="info-table-label">API ключ</div>
                  <div className="info-table-value">{apiKey || <Button variant="ghost" onClick={async () => { try { setApiKey((await accountsApi.getKey(worker.workerId)).apiKey) } catch { toast.error('Не удалось загрузить ключ') } }}>Показать ключ входа</Button>}</div>
                </div>
                <div className="info-table-row">
                  <div className="info-table-label">Архивный</div>
                  <div className="info-table-value">{worker.isArchive ? 'Да' : 'Нет'}</div>
                </div>
              </div>

              <div className="mw-tabs">
                <button className={`mw-tab ${tab === 'experiences' ? 'active' : ''}`} onClick={() => setTab('experiences')}>
                  Выезды<span className="mw-tab-count">{expInfinite.total}</span>
                </button>
                <button className={`mw-tab ${tab === 'requests' ? 'active' : ''}`} onClick={() => setTab('requests')}>
                  Заявки<span className="mw-tab-count">{reqInfinite.total}</span>
                </button>
                <button className={`mw-tab ${tab === 'clients' ? 'active' : ''}`} onClick={() => setTab('clients')}>
                  Клиенты<span className="mw-tab-count">{cliInfinite.total}</span>
                </button>
              </div>

              <div className="mw-tab-content">
                {tab === 'experiences' && (
                  <div>
                    <div className="mw-sub-table-header">
                      <span className="pagination-info">
                        {expInfinite.loading && expInfinite.data.length === 0 ? 'Загрузка...' : `Всего: ${expInfinite.total}`}
                      </span>
                    </div>
                    <QueryError error={expInfinite.error} retry={expInfinite.retry} />
                  <Table columns={expColumns} data={expInfinite.data} keyExtractor={r => r.experienceId} emptyMessage="Выезды не найдены"
                      getRowClassName={item => reportStateRowClass(item.reportState)}
                      onRowClick={handleRowOpen('experiences')} />
                    {expInfinite.loading && (
                      <div className="infinite-loader">Загрузка...</div>
                    )}
                    {!expInfinite.loading && !expInfinite.hasMore && expInfinite.data.length > 0 && (
                      <div className="infinite-loader infinite-loader-end">Конец списка</div>
                    )}
                  </div>
                )}
                {tab === 'requests' && (
                  <div>
                    <div className="mw-sub-table-header">
                      <span className="pagination-info">
                        {reqInfinite.loading && reqInfinite.data.length === 0 ? 'Загрузка...' : `Всего: ${reqInfinite.total}`}
                      </span>
                    </div>
                    <QueryError error={reqInfinite.error} retry={reqInfinite.retry} />
                  <Table columns={reqColumns} data={reqInfinite.data} keyExtractor={r => r.requestId} emptyMessage="Заявки не найдены" onRowClick={handleRowOpen('requests')} />
                    {reqInfinite.loading && (
                      <div className="infinite-loader">Загрузка...</div>
                    )}
                    {!reqInfinite.loading && !reqInfinite.hasMore && reqInfinite.data.length > 0 && (
                      <div className="infinite-loader infinite-loader-end">Конец списка</div>
                    )}
                  </div>
                )}
                {tab === 'clients' && (
                  <div>
                    <div className="mw-sub-table-header">
                      <span className="pagination-info">
                        {cliInfinite.loading && cliInfinite.data.length === 0 ? 'Загрузка...' : `Всего: ${cliInfinite.total}`}
                      </span>
                    </div>
                    <QueryError error={cliInfinite.error} retry={cliInfinite.retry} />
                  <Table columns={cliColumns} data={cliInfinite.data} keyExtractor={r => r.clientId} emptyMessage="Клиенты не найдены" onRowClick={handleRowOpen('clients')} />
                    {cliInfinite.loading && (
                      <div className="infinite-loader">Загрузка...</div>
                    )}
                    {!cliInfinite.loading && !cliInfinite.hasMore && cliInfinite.data.length > 0 && (
                      <div className="infinite-loader infinite-loader-end">Конец списка</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {isDirty && (
              <div className="mw-footer">
                <span style={{ fontSize: '0.8rem', color: '#e74c3c', marginRight: 'auto' }}>Есть несохранённые изменения</span>
                <button className="cm-footer-btn" onClick={handleRevert}>Отмена</button>
                <button className="cm-footer-btn cm-footer-btn-primary" onClick={handleSave} disabled={saving}>
                  {saving ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="mw-empty">Сотрудник не найден</p>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmClose}
        onCancel={() => setConfirmClose(false)}
        onSave={handleConfirmSave}
        onDiscard={handleConfirmDiscard}
      />

      <Modal open={notifOpen} onClose={() => { setNotifOpen(false); setNotifMessage('') }} title="Отправить уведомление" wide>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 360 }}>
          <Textarea
            minRows={5}
            value={notifMessage}
            onChange={e => setNotifMessage(e.target.value)}
            placeholder="Текст уведомления..."
          />
          <div className="filter-actions">
            <Button variant="ghost" onClick={() => { setNotifOpen(false); setNotifMessage('') }}>Отмена</Button>
            <Button onClick={handleSendNotification} disabled={!notifMessage.trim() || sendingNotif}>
              {sendingNotif ? 'Отправка...' : 'Отправить'}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
