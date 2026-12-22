import InfiniteListFooter from '../components/ui/InfiniteListFooter'
import { useBusinessData } from '../queries/useBusinessData'
import type { RequestFilter as RequestFilterType } from '../api'
import { businessKey } from '../queries/keys'
import { useTabParams, useTabSearchParams } from '../contexts/TabRouteContext'
import { useState, useCallback, useRef } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { requestsApi, clientsApi, managersApi, RequestType } from '../api'
import type { RequestListElement, RequestFull, UpdateRequestPayload } from '../api'
import { Table, Button, Modal, Select, Card, Combobox, useInfiniteList } from '../components/ui'
import type { Column } from '../components/ui/Table'
import type { ComboboxOption } from '../components/ui/Combobox'
import { useEntityModal } from '../contexts/EntityModalContext'
import CreateExperienceModal from '../components/create/CreateExperienceModal'
import CreateRequestModal from '../components/create/CreateRequestModal'
import { RequestInfo } from '../components/request/RequestInfo'
import { RequestsApplyModal } from '../components/request/RequestsApplyModal'
import { ExperienceClientTable, AssignWorkersModal } from '../components/client'
import './RequestPage.css'

const PAGE_SIZES = [10, 25, 50, 100]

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

export default function RequestPage() {
  const { id } = useTabParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useTabSearchParams()
  const { open } = useEntityModal()


  const listEndRef = useRef<HTMLDivElement>(null)
  const [pageSize, setPageSize] = useState(25)
  const [search, setSearch] = useState('')
  const [searchMode, setSearchMode] = useState<number>(0) // 0=All, 1=Client, 2=Request, 3=Experience
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)

  const [assignWorkerOpen, setAssignWorkerOpen] = useState(false)
  const [createExpOpen, setCreateExpOpen] = useState(false)
  const [filesModalOpen, setFilesModalOpen] = useState(false)
  const [documentModalOpen, setDocumentModalOpen] = useState(false)

  const [filterStatus, setFilterStatus] = useState<number | ''>(() => {
    const s = searchParams.get('status')
    return s !== null && s !== '' ? Number(s) : ''
  })
  const [filterRequestType, setFilterRequestType] = useState<number | ''>(() => {
    const t = searchParams.get('requestType')
    return t !== null && t !== '' ? Number(t) : ''
  })
  const [filterReasonRequest, setFilterReasonRequest] = useState(() => searchParams.get('reasonRequest') || '')
  const [filterNecessaryFunds, setFilterNecessaryFunds] = useState(() => searchParams.get('necessaryFunds') || '')
  const [filterInternalInfo, setFilterInternalInfo] = useState(() => searchParams.get('internalInfo') || '')
  const [filterWorkResultType, setFilterWorkResultType] = useState<number | ''>(() => {
    const w = searchParams.get('workResultType')
    return w !== null && w !== '' ? Number(w) : ''
  })
  const [filterClientId, setFilterClientId] = useState<number | null>(() => {
    const c = searchParams.get('clientId')
    return c ? Number(c) : null
  })
  const [filterClientName, setFilterClientName] = useState(() => searchParams.get('clientName') || '')
  const [filterManagerId, setFilterManagerId] = useState<number | null>(() => {
    const m = searchParams.get('managerId')
    return m ? Number(m) : null
  })
  const [filterManagerName, setFilterManagerName] = useState(() => searchParams.get('managerName') || '')
  const [filterIsDocAttached, setFilterIsDocAttached] = useState<string>(() => searchParams.get('isDocAttached') || '')
  const [filterIsFileAttached, setFilterIsFileAttached] = useState<string>(() => searchParams.get('isFileAttached') || '')
  const [filterAdditionalWork, setFilterAdditionalWork] = useState<string>(() => searchParams.get('additionalWork') || '')
  const [filterFromDate, setFilterFromDate] = useState(() => searchParams.get('fromDate') || '')
  const [filterToDate, setFilterToDate] = useState(() => searchParams.get('toDate') || '')

  const requestTypeOptions = [
    { value: '', label: 'Все' },
    { value: String(RequestType.Service), label: 'Сервис' },
    { value: String(RequestType.Guarantee), label: 'Гарантия' },
    { value: String(RequestType.Production), label: 'Производство' },
  ]

  const workResultOptions = [
    { value: '', label: 'Все' },
    { value: '0', label: 'Нет' },
    { value: '1', label: 'Акт' },
    { value: '2', label: 'Производство' },
  ]

  const triStateOptions = [
    { value: '', label: 'Все' },
    { value: 'true', label: 'Да' },
    { value: 'false', label: 'Нет' },
  ]

  const additionalWorkOptions = [
    { value: '', label: 'Все' },
    { value: '1', label: 'Без доп. работ' },
    { value: '2', label: 'Требуют подписи' },
    { value: '3', label: 'Подписаны' },
  ]

  const searchModeOptions = [
    { value: '0', label: 'По всем полям' },
    { value: '1', label: 'По клиенту' },
    { value: '2', label: 'По заявке' },
    { value: '3', label: 'По выезду' },
  ]

  const { data: request, setData: setRequest, loading: requestLoading } = useBusinessData<RequestFull | null>(
    businessKey('requests', 'detail', Number(id)), ({ signal }) => requestsApi.getRequest(Number(id), signal), null, !!id)

  const buildFilter = useCallback((): RequestFilterType => {
    const f: RequestFilterType = {}
    if (search) {
      f.searchText = search
      f.searchMode = searchMode
    }
    if (filterStatus !== '') f.status = Number(filterStatus)
    if (filterRequestType !== '') f.requestType = Number(filterRequestType)
    if (filterReasonRequest) f.reasonRequest = filterReasonRequest
    if (filterNecessaryFunds) f.necessaryFunds = filterNecessaryFunds
    if (filterInternalInfo) f.internalInfo = filterInternalInfo
    if (filterWorkResultType !== '') f.workResultType = Number(filterWorkResultType)
    if (filterIsDocAttached) f.isDocAttached = filterIsDocAttached === 'true'
    if (filterIsFileAttached) f.isFileAttached = filterIsFileAttached === 'true'
    if (filterAdditionalWork !== '') f.additionalWorkFilter = Number(filterAdditionalWork)
    if (filterFromDate) f.fromDate = filterFromDate
    if (filterToDate) f.toDate = filterToDate
    if (filterClientId) f.clientId = filterClientId
    if (filterManagerId) f.managerId = filterManagerId
    return f
  }, [search, searchMode, filterStatus, filterRequestType, filterReasonRequest, filterNecessaryFunds, filterInternalInfo, filterWorkResultType, filterIsDocAttached, filterIsFileAttached, filterAdditionalWork, filterFromDate, filterToDate, filterClientId, filterManagerId])

  const listFilter = buildFilter()
  const infiniteList = useInfiniteList({
    family: 'requests',
    enabled: !id,
    active: !id,
    pageSize,
    endRef: listEndRef,
    resetKey: listFilter,
    fetch: (page, signal) => requestsApi.getList({ page, pageEntitiesCount: pageSize, requestFilter: listFilter }, signal),
  })
  const { data: requests, total: totalCount, reload: loadRequests } = infiniteList

  const { data: clientSelection } = useBusinessData(businessKey('clients', 'selection'), ({ signal }) => clientsApi.getSelectionList(signal), [])
  const clientOptions: ComboboxOption[] = clientSelection.map(c => ({ value: c.clientId, label: c.name }))
  const { data: managerSelection } = useBusinessData(businessKey('managers', 'list', true), ({ signal }) => managersApi.getList(true, signal), [])
  const managerOptions: ComboboxOption[] = managerSelection.map(m => ({ value: m.id, label: m.isArchive ? `${m.name} (удалён)` : m.name }))

  const allSelected = requests.length > 0 && requests.every(r => selectedIds.has(r.requestId))

  const handleHeaderCheckbox = () => {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(requests.map(r => r.requestId)))
    }
  }

  const handleRowCheckbox = (requestId: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(requestId)) {
        next.delete(requestId)
      } else {
        next.add(requestId)
      }
      return next
    })
  }

  const handleRowClick = (item: RequestListElement) => {
    open('requests', item.requestId, 'Список заявок')
  }

  const handleApplyFilters = () => {
    setFiltersOpen(false)
  }

  const handleClearFilters = () => {
    setFilterStatus('')
    setFilterRequestType('')
    setFilterReasonRequest('')
    setFilterNecessaryFunds('')
    setFilterInternalInfo('')
    setFilterWorkResultType('')
    setFilterIsDocAttached('')
    setFilterIsFileAttached('')
    setFilterAdditionalWork('')
    setFilterFromDate('')
    setFilterToDate('')
    setFilterClientId(null)
    setFilterClientName('')
    setFilterManagerId(null)
    setFilterManagerName('')
  }

  const handleRequestSave = async (payload: UpdateRequestPayload) => {
    const updated = await requestsApi.updateRequest(payload)
    setRequest(updated)
  }

  const RequestFileForm = ({ requestId, onFileAdded }: { requestId?: number; onFileAdded: (r: RequestFull) => void }) => {
    const [savingFiles, setSavingFiles] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="filter-field">
          <span>Выберите файлы</span>
          <input ref={inputRef} type="file" multiple className="filter-date-input" style={{ padding: 6 }} />
        </label>
        <div className="filter-actions">
          <Button disabled={savingFiles} onClick={async () => {
            if (!requestId || !inputRef.current?.files?.length) return
            setSavingFiles(true)
            try {
              const files = inputRef.current.files
              for (let i = 0; i < files.length; i++) {
                const updated = await requestsApi.uploadFile(requestId, files[i], false)
                if (i === files.length - 1) onFileAdded(updated)
              }
              if (inputRef.current) inputRef.current.value = ''
            } catch {
              toast.error('Ошибка при загрузке файлов')
            } finally {
              setSavingFiles(false)
            }
          }}>{savingFiles ? 'Загрузка...' : 'Загрузить файлы'}</Button>
        </div>
      </div>
    )
  }

  const RequestDocumentForm = ({ requestId, onDocumentUpdated }: { requestId?: number; onDocumentUpdated: (r: RequestFull) => void }) => {
    const [savingDoc, setSavingDoc] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="filter-field">
          <span>Выберите файл акта</span>
          <input ref={inputRef} type="file" className="filter-date-input" style={{ padding: 6 }} />
        </label>
        <div className="filter-actions">
          <Button disabled={savingDoc} onClick={async () => {
            if (!requestId || !inputRef.current?.files?.length) return
            setSavingDoc(true)
            try {
              const updated = await requestsApi.uploadFile(requestId, inputRef.current.files[0], true)
              onDocumentUpdated(updated)
              if (inputRef.current) inputRef.current.value = ''
            } catch {
              toast.error('Ошибка при загрузке акта')
            } finally {
              setSavingDoc(false)
            }
          }}>{savingDoc ? 'Загрузка...' : 'Загрузить акт'}</Button>
        </div>
      </div>
    )
  }

  if (id) {
    return (
      <div className="request-detail-page">
        <div className="page-header">
          <button className="back-btn" onClick={() => navigate(-1)}>
            ← Назад
          </button>
          <h1 className="page-title">{request ? `Заявка #${request.requestId}` : 'Загрузка...'}</h1>
        </div>

        {requestLoading ? (
          <div className="loading">Загрузка...</div>
        ) : request ? (
          <><div className="request-detail-layout">
            <div className="request-detail-left">
              <Card title="Информация о заявке">
                <RequestInfo request={request} onSave={handleRequestSave} />
              </Card>
            </div>

            <div className="request-detail-right">
              <Card title="Действия" noPadding>
                <div className="action-buttons">
                  <Button variant="secondary" style={{ width: '100%' }} onClick={() => setAssignWorkerOpen(true)}>
                    Назначить сотрудников
                  </Button>
                  <Button variant="secondary" style={{ width: '100%' }} onClick={() => navigate(`/experiences?requestId=${request.requestId}&requestTitle=${encodeURIComponent(request.reasonRequest)}`)}>
                    Перейти к выездам
                  </Button>
                  <Button variant="secondary" style={{ width: '100%' }} onClick={() => setCreateExpOpen(true)}>
                    Добавить выезд
                  </Button>
                  <Button variant="secondary" style={{ width: '100%' }} onClick={() => setFilesModalOpen(true)}>
                    Файлы спецификации
                  </Button>
                  {request.requestType !== RequestType.Production && (
                    <Button variant="secondary" style={{ width: '100%' }} onClick={() => setDocumentModalOpen(true)}>
                      Акт выполненных работ
                    </Button>
                  )}
                </div>
              </Card>
            </div>
          </div>

          {request && (
            <AssignWorkersModal
              clientId={request.client.clientId}
              open={assignWorkerOpen}
              onClose={() => setAssignWorkerOpen(false)}
            />
          )}

          <CreateExperienceModal
            open={createExpOpen}
            onClose={() => setCreateExpOpen(false)}
            defaultRequestId={request.requestId}
            onCreated={(id) => {
              open('experiences', id, `Заявка #${request.requestId}`)
            }}
          />

          <Modal open={filesModalOpen} onClose={() => setFilesModalOpen(false)} title="Файлы спецификации">
            <div className="apply-modal-body">
              {request && request.files && request.files.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}>
                  {request.files.map(f => (
                    <div key={f.documentId} className="worker-info-row" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ flex: 1 }}>{f.title}{f.extension ? `.${f.extension}` : ''}</span>
                      <Button variant="ghost" size="sm" onClick={async () => {
                        if (!request) return
                        try {
                          await requestsApi.removeFile({ requestId: request.requestId, documentId: f.documentId })
                          const updated = await requestsApi.getRequest(request.requestId)
                          setRequest(updated)
                          toast.success('Файл удалён')
                        } catch {
                          toast.error('Ошибка при удалении файла')
                        }
                      }}>✕</Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: 12 }}>Нет файлов</p>
              )}
              <div className="filter-separator" />
              <RequestFileForm requestId={request?.requestId} onFileAdded={(updated) => { setRequest(updated); toast.success('Файл добавлен') }} />
            </div>
          </Modal>

          <Modal open={documentModalOpen} onClose={() => setDocumentModalOpen(false)} title="Акт выполненных работ">
            <div className="apply-modal-body">
              {request && request.document ? (
                <div style={{ marginBottom: 12 }}>
                  <div className="worker-info-row" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ flex: 1 }}>{request.document.title}{request.document.extension ? `.${request.document.extension}` : ''}</span>
                    <Button variant="ghost" size="sm" onClick={async () => {
                      if (!request) return
                      try {
                        await requestsApi.removeDocument({ requestId: request.requestId })
                        const updated = await requestsApi.getRequest(request.requestId)
                        setRequest(updated)
                        toast.success('Акт удалён')
                      } catch {
                        toast.error('Ошибка при удалении акта')
                      }
                    }}>✕</Button>
                  </div>
                  <div className="filter-separator" />
                </div>
              ) : (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: 12 }}>Акт не прикреплён</p>
              )}
              <RequestDocumentForm requestId={request?.requestId} onDocumentUpdated={(updated) => { setRequest(updated); toast.success('Акт сохранён') }} />
            </div>
          </Modal>

          <div className="request-detail-tables">
            <Card title="Выезды" noPadding>
              <ExperienceClientTable clientId={request.client.clientId} clientName={request.client.name} />
            </Card>
          </div></>
        ) : (
          <div className="loading">Заявка не найдена</div>
        )}
      </div>
    )
  }

  const columns: Column<RequestListElement>[] = [
    {
      key: 'checkbox',
      label: '',
      width: '48px',
      headerRender: () => (
        <input
          type="checkbox"
          checked={allSelected}
          onChange={handleHeaderCheckbox}
          onClick={e => e.stopPropagation()}
          className="row-checkbox"
        />
      ),
      render: (item) => (
        <input
          type="checkbox"
          checked={selectedIds.has(item.requestId)}
          onChange={() => handleRowCheckbox(item.requestId)}
          onClick={e => e.stopPropagation()}
          className="row-checkbox"
        />
      ),
    },
    {
      key: 'date',
      label: 'Дата',
      render: (item) => {
        const d = new Date(item.date)
        return d.toLocaleDateString('ru-RU')
      },
    },
    {
      key: 'clientName',
      label: 'Клиент',
      render: (item) => item.clientName,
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

  const filterContent = (
    <div className="client-filters-body">
      <label className="filter-field">
        <span>Причина</span>
        <input value={filterReasonRequest} onChange={e => setFilterReasonRequest(e.target.value)} placeholder="Поиск по причине" />
      </label>
      <label className="filter-field">
        <span>Необходимые средства</span>
        <input value={filterNecessaryFunds} onChange={e => setFilterNecessaryFunds(e.target.value)} placeholder="Поиск по средствам" />
      </label>
      <label className="filter-field">
        <span>Внутренняя информация</span>
        <input value={filterInternalInfo} onChange={e => setFilterInternalInfo(e.target.value)} placeholder="Поиск по внутренней информации" />
      </label>
      <div className="filter-separator" />
      <label className="filter-field">
        <span>Дата с</span>
        <input type="date" className="filter-date-input" value={filterFromDate} onChange={e => setFilterFromDate(e.target.value)} />
      </label>
      <label className="filter-field">
        <span>Дата по</span>
        <input type="date" className="filter-date-input" value={filterToDate} onChange={e => setFilterToDate(e.target.value)} />
      </label>
      <div className="filter-separator" />
      <label className="filter-field">
        <span>Клиент</span>
        <Combobox
          options={clientOptions}
          value={filterClientId ?? ''}
          onChange={val => {
            setFilterClientId(val ? Number(val) : null)
            const opt = clientOptions.find(o => o.value === val)
            setFilterClientName(opt ? opt.label : '')
          }}
          placeholder="Выберите клиента"
        />
      </label>
      <label className="filter-field">
        <span>Менеджер</span>
        <Combobox
          options={managerOptions}
          value={filterManagerId ?? ''}
          onChange={val => {
            setFilterManagerId(val ? Number(val) : null)
            const opt = managerOptions.find(o => o.value === val)
            setFilterManagerName(opt ? opt.label : '')
          }}
          placeholder="Выберите менеджера"
        />
      </label>
      <div className="filter-separator" />
      <label className="filter-field">
        <span>Тип заявки</span>
        <select className="filter-select" value={filterRequestType} onChange={e => setFilterRequestType(e.target.value === '' ? '' : Number(e.target.value))}>
          {requestTypeOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span>Статус</span>
        <select className="filter-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value === '' ? '' : Number(e.target.value))}>
          <option value="">Все</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span>Тип акта</span>
        <select className="filter-select" value={filterWorkResultType} onChange={e => setFilterWorkResultType(e.target.value === '' ? '' : Number(e.target.value))}>
          {workResultOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span>Закрыта актом бухгалтерии</span>
        <select className="filter-select" value={filterIsFileAttached} onChange={e => setFilterIsFileAttached(e.target.value)}>
          {triStateOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span>Документ прикреплён</span>
        <select className="filter-select" value={filterIsDocAttached} onChange={e => setFilterIsDocAttached(e.target.value)}>
          {triStateOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span>Дополнительные работы</span>
        <select className="filter-select" value={filterAdditionalWork} onChange={e => setFilterAdditionalWork(e.target.value)}>
          {additionalWorkOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <div className="filter-actions">
        <Button variant="ghost" onClick={handleClearFilters}>Сбросить</Button>
        <Button onClick={handleApplyFilters}>Применить</Button>
      </div>
    </div>
  )

  const selectedCount = selectedIds.size

  return (
    <div className="request-page">
      <div className="clients-toolbar">
        <div className="search-bar">
          <input
            type="text"
            className="search-input"
            placeholder="Поиск заявок..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <Select
            options={searchModeOptions}
            value={String(searchMode)}
            onChange={e => setSearchMode(Number(e.target.value))}
          />
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            + Новая
          </Button>
          <Button variant="secondary" onClick={() => setFiltersOpen(true)}>
            Фильтры
          </Button>
          {filterClientId && (
            <span className="active-filter-chip">
              {filterClientName || `Клиент #${filterClientId}`}
              <button className="active-filter-clear" onClick={() => { setFilterClientId(null); setFilterClientName(''); navigate('/requests') }}>✕</button>
            </span>
          )}
          {filterManagerId && (
            <span className="active-filter-chip">
              {filterManagerName || `Менеджер #${filterManagerId}`}
              <button className="active-filter-clear" onClick={() => { setFilterManagerId(null); setFilterManagerName('') }}>✕</button>
            </span>
          )}
        </div>
      </div>

      <div className="clients-table-area">
        <div className="clients-table-header-bar">
          <div className="pagination-info">
            {totalCount > 0 ? `${requests.length} из ${totalCount}` : '0 из 0'}
          </div>
          <div className="clients-table-actions">
            <Select
              options={PAGE_SIZES.map(s => ({ value: String(s), label: String(s) }))}
              value={String(pageSize)}
              aria-label="Записей за загрузку"
              onChange={e => setPageSize(Number(e.target.value))}
            />
            {selectedCount > 0 && (
              <Button onClick={() => setApplyOpen(true)}>
                Применить ({selectedCount})
              </Button>
            )}
          </div>
        </div>

        <Table
          columns={columns}
          data={requests}
          keyExtractor={r => r.requestId}
          emptyMessage={infiniteList.loading ? 'Загрузка…' : infiniteList.error ? 'Не удалось загрузить список' : 'Заявки не найдены'}
          onRowClick={handleRowClick}
        />
        <InfiniteListFooter endRef={listEndRef} list={infiniteList} />
      </div>

      {filtersOpen && (
        <div className="filters-sidebar-overlay" onClick={() => setFiltersOpen(false)}>
          <div className="filters-sidebar" onClick={e => e.stopPropagation()}>
            <div className="filters-sidebar-header">
              <h3>Фильтры</h3>
              <button className="filters-close" onClick={() => setFiltersOpen(false)}>✕</button>
            </div>
            {filterContent}
          </div>
        </div>
      )}

      <RequestsApplyModal
        selectedIds={selectedIds}
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        onDone={() => { setApplyOpen(false); setSelectedIds(new Set()); loadRequests() }}
      />

      <CreateRequestModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          open('requests', id, 'Список заявок')
          loadRequests()
        }}
      />
    </div>
  )
}
