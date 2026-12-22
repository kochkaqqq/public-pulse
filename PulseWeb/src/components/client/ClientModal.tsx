import { QueryError } from '../ui/QueryError'
import { useServerQuery } from '../ui/useServerQuery'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import { clientsApi, requestsApi, experiencesApi, plannedMaintenanceApi } from '../../api'
import type { ClientFull, RequestListElement, ExperienceListElementDTO, UpdateClientPayload, ClientPlannedMaintenanceDTO } from '../../api'
import { Modal, Table, Select, Badge, Button, ConfirmDialog, Textarea, Combobox, useInfiniteList, reportStateRowClass } from '../ui'
import type { Column } from '../ui/Table'
import type { ComboboxOption } from '../ui/Combobox'
import { usePreferences } from '../../contexts/PreferencesContext'
import { useEntityModal } from '../../contexts/EntityModalContext'
import { AssignWorkersModal } from './AssignWorkersModal'
import CreateRequestModal from '../create/CreateRequestModal'
import CreateExperienceModal from '../create/CreateExperienceModal'
import { MaintenanceItemModal, MONTH_NAMES } from '../plannedMaintenance/MaintenanceItemModal'
import ClientLaborStatsTab from './ClientLaborStatsTab'
import { EntityLink } from '../entity'

const REQUEST_PAGE_SIZE = 25
const EXPERIENCE_PAGE_SIZE = 25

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

const reqStatusOptions = [
  { value: '0', label: 'Все' },
  { value: '3', label: 'В работе' },
  { value: '1', label: 'Завершён' },
  { value: '2', label: 'Отложен' },
]

interface ClientModalProps {
  clientId: number | null
  sourceTitle?: string
  includeArchive?: boolean
  onClose: () => void
  onSaved?: (client: any) => void
  onDeleted?: () => void
}

export function ClientModal({ clientId, sourceTitle, includeArchive = false, onClose, onSaved, onDeleted }: ClientModalProps) {
  const navigate = useNavigate()
  const { getDisplayMode } = usePreferences()
  const { open: openEntity } = useEntityModal()

  const [client, setClient] = useState<ClientFull | null>(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<'requests' | 'experiences' | 'children' | 'planned-maintenance' | 'stats'>('requests')

  const [assignOpen, setAssignOpen] = useState(false)
  const [createReqOpen, setCreateReqOpen] = useState(false)
  const [createExpOpen, setCreateExpOpen] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [saving, setSaving] = useState(false)
  const [accordionOpen, setAccordionOpen] = useState(false)

  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [contact, setContact] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [internalInfo, setInternalInfo] = useState('')
  const [additionalInfo, setAdditionalInfo] = useState('')
  const [parentId, setParentId] = useState<number | null>(null)

  const [parentOptions, setParentOptions] = useState<ComboboxOption[]>([])

  // Planned maintenance state
  const [clientMaintenances, setClientMaintenances] = useState<ClientPlannedMaintenanceDTO[]>([])
  const [pmSelectedYear, setPmSelectedYear] = useState<number>(new Date().getFullYear())
  const [pmModalOpen, setPmModalOpen] = useState(false)
  const [pmModalProps, setPmModalProps] = useState<{
    itemId?: number | null
    month: number
    year: number
    description?: string
    allowChangeMonthYear?: boolean
  }>({ month: 1, year: new Date().getFullYear() })

  const origRef = useRef<ClientFull | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  const maintenanceQuery = useServerQuery({
    queryKey: ['business', 'plannedMaintenance', 'client', clientId],
    queryFn: ({ signal }) => plannedMaintenanceApi.getClientMaintenances(clientId!, undefined, signal),
    enabled: !!clientId,
    onData: list => setClientMaintenances(list || []),
  })
  const loadClientMaintenances = () => { void maintenanceQuery.refetch() }
  useServerQuery({
    queryKey: ['business', 'clients', 'selection'],
    queryFn: ({ signal }) => clientsApi.getSelectionList(signal),
    enabled: !!clientId,
    onData: list => setParentOptions(list.map(c => ({ value: c.clientId, label: c.name }))),
  })

  const filteredParentOptions = useMemo(() => {
    if (!client) return parentOptions
    const excluded = new Set([client.clientId, ...(client.children || []).map(ch => ch.clientId)])
    return parentOptions.filter(o => !excluded.has(Number(o.value)))
  }, [parentOptions, client])

  const isDirty = Boolean(client && (
    name !== (client.name || '') ||
    address !== (client.address || '') ||
    contact !== (client.contact || '') ||
    email !== (client.email || '') ||
    phone !== (client.phone || '') ||
    internalInfo !== (client.internalInfo || '') ||
    additionalInfo !== (client.additionalInfo || '') ||
    parentId !== (client.parentId ?? null)
  ))

  useServerQuery({
    queryKey: ['business', 'clients', 'detail', clientId, includeArchive],
    queryFn: ({ signal }) => clientsApi.getClient(clientId!, signal, includeArchive),
    enabled: !!clientId,
    acceptData: !isDirty && !saving,
    setLoading,
    onError: error => {
      if ((error as { status?: number }).status === 404) setClient(null)
      else toast.error(error.message || 'Не удалось обновить данные')
    },
    onData: c => {
        setClient(c)
        origRef.current = c
        setName(c.name)
        setAddress(c.address || '')
        setContact(c.contact || '')
        setEmail(c.email || '')
        setPhone(c.phone || '')
        setInternalInfo(c.internalInfo || '')
        setAdditionalInfo(c.additionalInfo || '')
        setParentId(c.parentId ?? null)
      },
  })

  const handleSave = async () => {
    if (!client) return
    setSaving(true)
    try {
      const payload: UpdateClientPayload = { clientId: client.clientId, name }
      if (address !== (client.address || '')) payload.address = address
      if (contact !== (client.contact || '')) payload.contact = contact
      if (email !== (client.email || '')) payload.email = email
      if (phone !== (client.phone || '')) payload.phone = phone
      if (internalInfo !== (client.internalInfo || '')) payload.internalInfo = internalInfo
      if (additionalInfo !== (client.additionalInfo || '')) payload.additionalInfo = additionalInfo
      payload.parentId = parentId
      const updated = await clientsApi.updateClient(payload)
      setClient(updated)
      origRef.current = updated
      onSaved?.(updated)
      toast.success('Клиент сохранён')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при сохранении')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!client) return
    try {
      await clientsApi.deleteClient(client.clientId)
      toast.success('Клиент удалён')
      onDeleted?.()
      onClose()
    } catch {
      toast.error('Ошибка при удалении')
    }
  }

  const handleRevert = () => {
    if (!origRef.current) return
    const c = origRef.current
    setName(c.name)
    setAddress(c.address || '')
    setContact(c.contact || '')
    setEmail(c.email || '')
    setPhone(c.phone || '')
    setInternalInfo(c.internalInfo || '')
    setAdditionalInfo(c.additionalInfo || '')
    setParentId(c.parentId ?? null)
  }

  const handleClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  // --- Requests sub-table ---
  const [reqStatus, setReqStatus] = useState(0)

  const reqInfinite = useInfiniteList<RequestListElement>({
    family: 'requests',
    enabled: !!client,
    active: tab === 'requests',
    pageSize: REQUEST_PAGE_SIZE,
    rootRef: bodyRef,
    resetKey: `client-requests:${client?.clientId ?? 0}|${reqStatus}`,
    fetch: (page, signal) => requestsApi.getList({
      page,
      pageEntitiesCount: REQUEST_PAGE_SIZE,
      requestFilter: { clientId: client?.clientId, status: reqStatus },
    }, signal),
  })

  const reqColumns: Column<RequestListElement>[] = [
    { key: 'date', label: 'Дата', render: (item) => { const d = new Date(item.date); return d.toLocaleDateString('ru-RU') } },
    { key: 'reasonRequest', label: 'Причина', render: (item) => item.reasonRequest || '—' },
    {
      key: 'status', label: 'Статус',
      render: (item) => (
        <span className={`status-badge ${statusClasses[item.status] || 'status-none'}`}>
          {statusLabels[item.status] || 'Неизвестно'}
        </span>
      ),
    },
  ]

  // --- Experiences sub-table ---

  const expInfinite = useInfiniteList<ExperienceListElementDTO>({
    family: 'experiences',
    enabled: !!client,
    active: tab === 'experiences',
    pageSize: EXPERIENCE_PAGE_SIZE,
    rootRef: bodyRef,
    resetKey: `client-experiences:${client?.clientId ?? 0}`,
    fetch: (page, signal) => experiencesApi.getList({
      page,
      pageEntityCount: EXPERIENCE_PAGE_SIZE,
      experienceFilter: client ? { client: { clientId: client.clientId, name: client.name } } : { client: null },
    }, signal),
  })

  const expColumns: Column<ExperienceListElementDTO>[] = [
    { key: 'date', label: 'Дата', render: (item) => new Date(item.date).toLocaleDateString('ru-RU') },
    { key: 'workerList', label: 'Сотрудники', render: (item) => item.workerList || '—' },
    { key: 'reasonRequest', label: 'Причина', render: (item) => item.reasonRequest || '—' },
    { key: 'workPlan', label: 'План работ', render: (item) => item.workPlan || '—' },
    { key: 'reportState', label: 'Отчёт', render: (item) => <Badge state={item.reportState} /> },
  ]

  // Count total planned maintenance items across all years
  const totalMaintenanceItemsCount = useMemo(() => {
    return clientMaintenances.reduce((acc, pm) => acc + (pm.items?.length || 0), 0)
  }, [clientMaintenances])

  // Current year planned maintenance items
  const currentYearMaintenance = useMemo(() => {
    return clientMaintenances.find(pm => pm.year === pmSelectedYear)
  }, [clientMaintenances, pmSelectedYear])

  if (!clientId) return null

  return (
    <Modal open={!!clientId} onClose={handleClose} title="" huge noHeader>
      {loading ? (
        <div className="loading-container"><div className="loading-spinner" /><p className="loading-text">Загрузка...</p></div>
      ) : client ? (
        <div className="mw-modal">
          <div className="mw-header">
            <button className="mw-back" onClick={handleClose}>←</button>
            {sourceTitle && <span className="mw-source">{sourceTitle}</span>}
            <div className="mw-actions">
              <button className="mw-action-btn mw-action-danger" title="Удалить" onClick={() => setDeleteConfirm(true)}>🗑️</button>
              <button className="mw-action-btn" title="Назначить сотрудников" onClick={() => setAssignOpen(true)}>👥</button>
              <button className="mw-action-btn" title="Создать заявку" onClick={() => setCreateReqOpen(true)}>📝</button>
              <button className="mw-action-btn" title="Создать выезд" onClick={() => setCreateExpOpen(true)}>🚗</button>
              <button className="mw-action-btn" title="Перейти к заявкам" onClick={() => { onClose(); navigate(`/requests?clientId=${client.clientId}&clientName=${encodeURIComponent(client.name)}`) }}>К заявкам</button>
              <button className="mw-action-btn" title="Перейти к выездам" onClick={() => { onClose(); navigate(`/experiences?clientId=${client.clientId}&clientName=${encodeURIComponent(client.name)}`) }}>К выездам</button>
              <button className="mw-action-btn" title="Закрыть" onClick={handleClose}>✕</button>
            </div>
          </div>

          <div className="mw-body" ref={bodyRef}>
            <div className="info-table">
              <div className="info-table-row client-name-row">
                <div className="info-table-label">Клиент</div>
                <div className="info-table-value">
                  <input className="info-input" value={name} onChange={e => setName(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="accordion-block" style={{ marginTop: 12 }}>
              <button className="accordion-header" onClick={() => setAccordionOpen(!accordionOpen)}>
                Дополнительная информация
                <span className="accordion-arrow">{accordionOpen ? '▲' : '▼'}</span>
              </button>
              {accordionOpen && (
                <div className="accordion-body">
                  <div className="info-table">
                    <div className="info-table-row">
                      <div className="info-table-label">Адрес</div>
                      <div className="info-table-value">
                        <input className="info-input" value={address} onChange={e => setAddress(e.target.value)} />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Контакты</div>
                      <div className="info-table-value">
                        <input className="info-input" value={contact} onChange={e => setContact(e.target.value)} />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Email</div>
                      <div className="info-table-value">
                        <input className="info-input" value={email} onChange={e => setEmail(e.target.value)} />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Телефон</div>
                      <div className="info-table-value">
                        <input className="info-input" value={phone} onChange={e => setPhone(e.target.value)} />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Внутренняя информация</div>
                      <div className="info-table-value">
                        <Textarea minRows={1} value={internalInfo} onChange={e => setInternalInfo(e.target.value)} />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Дополнительная информация</div>
                      <div className="info-table-value">
                        <Textarea minRows={1} value={additionalInfo} onChange={e => setAdditionalInfo(e.target.value)} />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Родитель</div>
                      <div className="info-table-value">
                        <Combobox
                          options={filteredParentOptions}
                          value={parentId ?? ''}
                          onChange={(v) => setParentId(v === '' ? null : Number(v))}
                          placeholder="Нет родителя"
                        />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Дата создания</div>
                      <div className="info-table-value">
                        {client.createdDate
                          ? format(new Date(client.createdDate), 'd MMMM yyyy', { locale: ru })
                          : '—'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mw-tabs">
              <button className={`mw-tab ${tab === 'requests' ? 'active' : ''}`} onClick={() => setTab('requests')}>
                Заявки<span className="mw-tab-count">{reqInfinite.total}</span>
              </button>
              <button className={`mw-tab ${tab === 'experiences' ? 'active' : ''}`} onClick={() => setTab('experiences')}>
                Выезды<span className="mw-tab-count">{expInfinite.total}</span>
              </button>
              <button className={`mw-tab ${tab === 'planned-maintenance' ? 'active' : ''}`} onClick={() => setTab('planned-maintenance')}>
                Плановое обслуживание<span className="mw-tab-count">{totalMaintenanceItemsCount}</span>
              </button>
              <button className={`mw-tab ${tab === 'stats' ? 'active' : ''}`} onClick={() => setTab('stats')}>
                Статистика
              </button>
              <button className={`mw-tab ${tab === 'children' ? 'active' : ''}`} onClick={() => setTab('children')}>
                Дочерние<span className="mw-tab-count">{client.children?.length || 0}</span>
              </button>
            </div>

            <div className="mw-tab-content">
              {tab === 'requests' && (
                <div>
                  <div className="mw-sub-table-header">
                    <span className="pagination-info">
                      {reqInfinite.loading && reqInfinite.data.length === 0 ? 'Загрузка...' : `Всего: ${reqInfinite.total}`}
                    </span>
                    <div className="clients-table-actions">
                      <Select options={reqStatusOptions} value={String(reqStatus)} onChange={e => setReqStatus(Number(e.target.value))} />
                    </div>
                  </div>
                  <QueryError error={reqInfinite.error} retry={reqInfinite.retry} />
                  <Table columns={reqColumns} data={reqInfinite.data} keyExtractor={e => e.requestId} emptyMessage="Нет заявок"
                    onRowClick={(item) => {
                      const mode = getDisplayMode('requests')
                      if (mode === 'page') navigate(`/requests/${item.requestId}`)
                      else openEntity('requests', item.requestId, 'Клиент: ' + (client?.name || ''))
                    }}
                  />
                  {reqInfinite.loading && (
                    <div className="infinite-loader">Загрузка...</div>
                  )}
                  {!reqInfinite.loading && !reqInfinite.hasMore && reqInfinite.data.length > 0 && (
                    <div className="infinite-loader infinite-loader-end">Конец списка</div>
                  )}
                </div>
              )}

              {tab === 'experiences' && (
                <div>
                  <div className="mw-sub-table-header">
                    <span className="pagination-info">
                      {expInfinite.loading && expInfinite.data.length === 0 ? 'Загрузка...' : `Всего: ${expInfinite.total}`}
                    </span>
                  </div>
                  <QueryError error={expInfinite.error} retry={expInfinite.retry} />
                  <Table columns={expColumns} data={expInfinite.data} keyExtractor={e => e.experienceId} emptyMessage="Нет выездов"
                    getRowClassName={item => reportStateRowClass(item.reportState)}
                    onRowClick={(item) => {
                      const mode = getDisplayMode('experiences')
                      if (mode === 'page') navigate(`/experiences/${item.experienceId}`)
                      else openEntity('experiences', item.experienceId, 'Клиент: ' + (client?.name || ''))
                    }}
                  />
                  {expInfinite.loading && (
                    <div className="infinite-loader">Загрузка...</div>
                  )}
                  {!expInfinite.loading && !expInfinite.hasMore && expInfinite.data.length > 0 && (
                    <div className="infinite-loader infinite-loader-end">Конец списка</div>
                  )}
                </div>
              )}

              {tab === 'planned-maintenance' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Год графика:</span>
                      <button type="button" className="cm-footer-btn" style={{ padding: '2px 8px', minWidth: 28 }} onClick={() => setPmSelectedYear(y => y - 1)}>◀</button>
                      <strong style={{ fontSize: '1rem', color: 'var(--text)', minWidth: 48, textAlign: 'center' }}>{pmSelectedYear}</strong>
                      <button type="button" className="cm-footer-btn" style={{ padding: '2px 8px', minWidth: 28 }} onClick={() => setPmSelectedYear(y => y + 1)}>▶</button>
                    </div>
                    <button type="button" className="cm-action-btn" onClick={() => { setPmModalProps({ month: 1, year: pmSelectedYear, itemId: null, description: '', allowChangeMonthYear: true }); setPmModalOpen(true) }}>➕ Добавить плановые работы</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                    {MONTH_NAMES.map((monthName, idx) => {
                      const mNum = idx + 1
                      const item = currentYearMaintenance?.items.find(i => i.month === mNum)
                      return (
                        <div key={mNum} style={{ padding: 12, borderRadius: 8, border: `1px solid ${item ? 'rgba(46, 204, 113, 0.4)' : 'var(--border)'}`, background: item ? 'rgba(46, 204, 113, 0.08)' : 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text)' }}>{monthName}</span>
                            {item && (<span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '1px 6px', borderRadius: 6, background: 'rgba(46, 204, 113, 0.2)', color: '#27ae60' }}>🛠️ Запланировано</span>)}
                          </div>
                          {item ? (
                            <>
                              <p style={{ fontSize: '0.84rem', color: 'var(--text)', margin: '4px 0 6px', lineHeight: 1.4, whiteSpace: 'pre-wrap', wordBreak: 'break-word', flex: 1 }}>{item.workDescription}</p>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 'auto' }}>
                                <button type="button" className="cm-footer-btn" style={{ padding: '2px 8px', fontSize: '0.78rem' }} onClick={() => { setPmModalProps({ itemId: item.plannedMaintenanceItemId, month: item.month, year: pmSelectedYear, description: item.workDescription, allowChangeMonthYear: false }); setPmModalOpen(true) }}>✏️ Изменить</button>
                              </div>
                            </>
                          ) : (
                            <button type="button" onClick={() => { setPmModalProps({ month: mNum, year: pmSelectedYear, itemId: null, description: '', allowChangeMonthYear: false }); setPmModalOpen(true) }} style={{ border: '1px dashed var(--border)', background: 'transparent', color: 'var(--text-secondary)', padding: '8px 10px', borderRadius: 6, fontSize: '0.8rem', cursor: 'pointer', marginTop: 6, textAlign: 'center' }}>+ Добавить работы</button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {tab === 'stats' && (
                <ClientLaborStatsTab clientId={client.clientId} clientName={client.name} />
              )}

              {tab === 'children' && (
                <div>
                  {client.children?.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px 0' }}>
                      {client.children.map(child => (
                        <EntityLink key={child.clientId} type="clients" id={child.clientId} sourceTitle={'Клиент: ' + (client?.name || '')}>{child.name}</EntityLink>
                      ))}
                    </div>
                  ) : (
                    <p className="mw-empty">Нет дочерних клиентов</p>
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

          <AssignWorkersModal clientId={client.clientId} open={assignOpen} onClose={() => setAssignOpen(false)} />
          <CreateRequestModal
            open={createReqOpen}
            onClose={() => setCreateReqOpen(false)}
            defaultClientId={client.clientId}
            onCreated={(id) => { openEntity('requests', id, 'Клиент: ' + (client?.name || '')) }}
          />
          <CreateExperienceModal
            open={createExpOpen}
            onClose={() => setCreateExpOpen(false)}
            defaultClientId={client.clientId}
            onCreated={(id) => { openEntity('experiences', id, 'Клиент: ' + (client?.name || '')) }}
          />

          {pmModalOpen && (
            <MaintenanceItemModal
              open={pmModalOpen}
              onClose={() => setPmModalOpen(false)}
              onSaved={loadClientMaintenances}
              clientId={client.clientId}
              clientName={client.name}
              year={pmModalProps.year}
              month={pmModalProps.month}
              itemId={pmModalProps.itemId}
              initialDescription={pmModalProps.description}
              allowChangeMonthYear={pmModalProps.allowChangeMonthYear}
            />
          )}

          <Modal open={deleteConfirm} onClose={() => setDeleteConfirm(false)} title="Удалить клиента?">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p style={{ margin: 0 }}>Вы уверены, что хотите удалить клиента «{client.name}»?</p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <Button variant="ghost" onClick={() => setDeleteConfirm(false)}>Отмена</Button>
                <Button onClick={handleDelete}>Удалить</Button>
              </div>
            </div>
          </Modal>

          <ConfirmDialog
            open={confirmClose}
            onSave={async () => { await handleSave(); setConfirmClose(false); onClose() }}
            onDiscard={() => { setConfirmClose(false); onClose() }}
            onCancel={() => setConfirmClose(false)}
          />
        </div>
      ) : (
        <p className="mw-empty">Клиент не найден</p>
      )}
    </Modal>
  )
}
