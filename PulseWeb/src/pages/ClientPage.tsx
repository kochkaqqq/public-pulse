import InfiniteListFooter from '../components/ui/InfiniteListFooter'
import { useBusinessData } from '../queries/useBusinessData'
import type { ClientFilter as ClientFilterType } from '../api'
import { businessKey } from '../queries/keys'
import { useTabParams, useTabSearchParams } from '../contexts/TabRouteContext'
import { useState, useCallback, useMemo, useRef } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { clientsApi, requestsApi, experiencesApi, workersApi } from '../api'
import type { ClientListElement, ClientFull, UpdateClientPayload } from '../api'
import { Table, Button, Modal, Select, Combobox, MultiSelect, Card, useInfiniteList } from '../components/ui'
import type { Column } from '../components/ui/Table'
import type { ComboboxOption } from '../components/ui/Combobox'
import { useEntityModal } from '../contexts/EntityModalContext'
import { ClientInfo, AssignWorkersModal, ExperienceClientTable, RequestClientTable } from '../components/client'
import { EntityLink } from '../components/entity'
import CreateClientModal from '../components/create/CreateClientModal'
import './ClientPage.css'

const PAGE_SIZES = [10, 25, 50, 100]

export default function ClientPage() {
  const { id } = useTabParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useTabSearchParams()
  const { open } = useEntityModal()


  const listEndRef = useRef<HTMLDivElement>(null)
  const [pageSize, setPageSize] = useState(25)
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [parentPickerOpen, setParentPickerOpen] = useState(false)
  const [assignWorkerOpen, setAssignWorkerOpen] = useState(false)
  const [parentPickerSearch, setParentPickerSearch] = useState('')
  const [settingParent, setSettingParent] = useState(false)

  const [filterName, setFilterName] = useState(() => searchParams.get('name') || '')
  const [filterAddress, setFilterAddress] = useState(() => searchParams.get('address') || '')
  const [filterContact, setFilterContact] = useState(() => searchParams.get('contact') || '')
  const [filterEmail, setFilterEmail] = useState(() => searchParams.get('email') || '')
  const [filterPhone, setFilterPhone] = useState(() => searchParams.get('phone') || '')
  const [filterExperienceId, setFilterExperienceId] = useState<string | number>('')
  const [filterRequestId, setFilterRequestId] = useState<string | number>('')
  const [filterWorkerIds, setFilterWorkerIds] = useState<(string | number)[]>([])
  const [filterParentId, setFilterParentId] = useState<string | number>('')


  const { data: client, setData: setClient, loading: clientLoading } = useBusinessData<ClientFull | null>(
    businessKey('clients', 'detail', Number(id)), ({ signal }) => clientsApi.getClient(Number(id), signal), null, !!id)
  const { data: experienceSelection } = useBusinessData(businessKey('experiences', 'selection'), ({ signal }) => experiencesApi.getSelectionList(signal), [])
  const { data: requestSelection } = useBusinessData(businessKey('requests', 'selection'), ({ signal }) => requestsApi.getSelectionList(signal), [])
  const { data: workerSelection } = useBusinessData(businessKey('workers', 'selection', true), ({ signal }) => workersApi.getWorkerDTOList(true, signal), [])
  const { data: parentSelection } = useBusinessData(businessKey('clients', 'parentSelection'), ({ signal }) => clientsApi.getParentSelectionList(signal), [])
  const experienceOptions: ComboboxOption[] = useMemo(() => experienceSelection.map(e => ({ value: e.experienceId, label: `${e.clientName} - ${e.date}`, sublabel: e.requestTitle })), [experienceSelection])
  const requestOptions: ComboboxOption[] = useMemo(() => requestSelection.map(r => ({ value: r.requestId, label: r.requestTitle, sublabel: r.clientName })), [requestSelection])
  const workerOptions: ComboboxOption[] = useMemo(() => workerSelection.map(w => ({ value: w.id, label: w.isArchive ? `${w.name} (удалён)` : w.name })), [workerSelection])
  const parentClientOptions: ComboboxOption[] = useMemo(() => parentSelection.map(c => ({ value: c.clientId, label: c.name })), [parentSelection])
  const { data: allClients } = useBusinessData(businessKey('clients', 'selection'), ({ signal }) => clientsApi.getSelectionList(signal), [], applyOpen)


  const buildFilter = useCallback((): ClientFilterType => {
    const f: ClientFilterType = {}
    const name = filterName || search
    if (name) f.name = name
    if (filterAddress) f.address = filterAddress
    if (filterContact) f.contact = filterContact
    if (filterEmail) f.email = filterEmail
    if (filterPhone) f.phone = filterPhone
    if (filterExperienceId) {
      const opt = experienceOptions.find(o => o.value === filterExperienceId)
      if (opt) f.experienceName = opt.label
    }
    if (filterRequestId) {
      const opt = requestOptions.find(o => o.value === filterRequestId)
      if (opt) f.requestName = opt.label
    }
    if (filterWorkerIds.length > 0) f.workerIds = filterWorkerIds.map(Number)
    if (filterParentId) f.parentId = Number(filterParentId)
    return f
  }, [search, filterName, filterAddress, filterContact, filterEmail, filterPhone, filterExperienceId, filterRequestId, filterWorkerIds, filterParentId, experienceOptions, requestOptions])

  const listFilter = buildFilter()
  const infiniteList = useInfiniteList({
    family: 'clients',
    enabled: !id,
    active: !id,
    pageSize,
    endRef: listEndRef,
    resetKey: listFilter,
    fetch: (page, signal) => clientsApi.getList({ page, pageEntitiesCount: pageSize, clientFilter: listFilter }, signal),
  })
  const { data: clients, total: totalCount, reload: loadClients } = infiniteList


  const filteredParents = useMemo(() => {
    if (!parentPickerSearch) return allClients
    const q = parentPickerSearch.toLowerCase()
    return allClients.filter(c => c.name.toLowerCase().includes(q))
  }, [allClients, parentPickerSearch])

  const handleSetParent = async (parentId: number) => {
    setSettingParent(true)
    const ids = clients.filter(c => selectedIds.has(c.clientId) && c.clientId !== parentId)
    let success = 0
    try {
      for (const c of ids) {
        await clientsApi.updateClient({ clientId: c.clientId, parentId })
        success++
      }
      toast.success(`Родитель назначен для ${success} ${success === 1 ? 'клиента' : 'клиентов'}`)
      setParentPickerOpen(false)
      setParentPickerSearch('')
      loadClients()
    } catch {
      toast.error('Ошибка при назначении родителя')
    } finally {
      setSettingParent(false)
    }
  }

  const allSelected = clients.length > 0 && clients.every(c => selectedIds.has(c.clientId))

  const handleHeaderCheckbox = () => {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(clients.map(c => c.clientId)))
    }
  }

  const handleRowCheckbox = (clientId: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(clientId)) {
        next.delete(clientId)
      } else {
        next.add(clientId)
      }
      return next
    })
  }

  const handleRowClick = (client: ClientListElement) => {
    open('clients', client.clientId, 'Список клиентов')
  }

  const handleApplyFilters = () => {
    setFiltersOpen(false)
  }

  const handleClearFilters = () => {
    setFilterName('')
    setFilterAddress('')
    setFilterContact('')
    setFilterEmail('')
    setFilterPhone('')
    setFilterExperienceId('')
    setFilterRequestId('')
    setFilterWorkerIds([])
    setFilterParentId('')
  }

  const handleClientSave = async (payload: UpdateClientPayload) => {
    const updated = await clientsApi.updateClient(payload)
    setClient(updated)
  }

  if (id) {
    return (
      <div className="client-detail-page">
        <div className="page-header">
          <button className="back-btn" onClick={() => navigate(-1)}>
            ← Назад
          </button>
          <h1 className="page-title">{client ? `Клиент #${client.clientId}` : 'Загрузка...'}</h1>
        </div>

        {clientLoading ? (
          <div className="loading">Загрузка...</div>
        ) : client ? (
          <><div className="client-detail-layout">
            <div className="client-detail-left">
              <Card title="Информация о клиенте">
                <ClientInfo client={client} onSave={handleClientSave} />
              </Card>
            </div>

            <div className="client-detail-right">
              <Card title="Действия" noPadding>
                <div className="action-buttons">
                  <Button variant="secondary" style={{ width: '100%' }} onClick={() => setAssignWorkerOpen(true)}>
                    Назначить сотрудников
                  </Button>
                  <Button variant="secondary" style={{ width: '100%' }}>
                    Получить статистику
                  </Button>
                </div>
              </Card>

              {client.children?.length > 0 && (
                <Card title={`Дочерние клиенты (${client.children.length})`}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px 0' }}>
                    {client.children.map(child => (
                      <EntityLink key={child.clientId} type="clients" id={child.clientId}>
                        {child.name}
                      </EntityLink>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          </div>

          <div className="client-detail-tables">
            <Card title="Заявки" noPadding>
              <RequestClientTable clientId={client.clientId} clientName={client.name} />
            </Card>
            <Card title="Выезды" noPadding>
              <ExperienceClientTable clientId={client.clientId} clientName={client.name} />
            </Card>
          </div></>
        ) : (
          <div className="loading">Клиент не найден</div>
        )}

        {client && (
          <AssignWorkersModal
            clientId={client.clientId}
            open={assignWorkerOpen}
            onClose={() => setAssignWorkerOpen(false)}
          />
        )}
      </div>
    )
  }

  const columns: Column<ClientListElement>[] = [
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
          checked={selectedIds.has(item.clientId)}
          onChange={() => handleRowCheckbox(item.clientId)}
          onClick={e => e.stopPropagation()}
          className="row-checkbox"
        />
      ),
    },
    {
      key: 'name',
      label: 'Название',
      render: (item) => (
        <span className="client-name-link" onClick={e => { e.stopPropagation(); handleRowClick(item) }}>
          {item.name}
        </span>
      ),
    },
    {
      key: 'contact',
      label: 'Контакты',
      hideOnMobile: true,
      render: (item) => item.contact || '—',
    },
  ]

  const filterContent = (
    <div className="client-filters-body">
      <label className="filter-field">
        <span>Название</span>
        <input value={filterName} onChange={e => setFilterName(e.target.value)} placeholder="Поиск по названию" />
      </label>
      <label className="filter-field">
        <span>Адрес</span>
        <input value={filterAddress} onChange={e => setFilterAddress(e.target.value)} placeholder="Поиск по адресу" />
      </label>
      <label className="filter-field">
        <span>Контакты</span>
        <input value={filterContact} onChange={e => setFilterContact(e.target.value)} placeholder="Поиск по контактам" />
      </label>
      <label className="filter-field">
        <span>Email</span>
        <input value={filterEmail} onChange={e => setFilterEmail(e.target.value)} placeholder="Поиск по email" />
      </label>
      <label className="filter-field">
        <span>Телефон</span>
        <input value={filterPhone} onChange={e => setFilterPhone(e.target.value)} placeholder="Поиск по телефону" />
      </label>
      <div className="filter-separator" />
      <label className="filter-field">
        <span>Выезд</span>
        <Combobox
          options={experienceOptions}
          value={filterExperienceId}
          onChange={setFilterExperienceId}
          placeholder="Поиск по выезду..."
        />
      </label>
      <label className="filter-field">
        <span>Заявка</span>
        <Combobox
          options={requestOptions}
          value={filterRequestId}
          onChange={setFilterRequestId}
          placeholder="Поиск по заявке..."
        />
      </label>
      <label className="filter-field">
        <span>Родительский клиент</span>
        <Combobox
          options={parentClientOptions}
          value={filterParentId}
          onChange={setFilterParentId}
          placeholder="Выберите родителя..."
        />
      </label>
      <label className="filter-field">
        <span>Сотрудники</span>
        <MultiSelect
          options={workerOptions}
          values={filterWorkerIds}
          onChange={setFilterWorkerIds}
          placeholder="Выберите сотрудников..."
        />
      </label>
      <div className="filter-actions">
        <Button variant="ghost" onClick={handleClearFilters}>Сбросить</Button>
        <Button onClick={handleApplyFilters}>Применить</Button>
      </div>
    </div>
  )

  const selectedCount = selectedIds.size

  return (
    <div className="client-page">
      <div className="clients-toolbar">
        <div className="search-bar">
          <input
            type="text"
            className="search-input"
            placeholder="Поиск клиентов..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            + Новый
          </Button>
          <Button variant="secondary" onClick={() => setFiltersOpen(true)}>
            Фильтры
          </Button>
        </div>
      </div>

      <div className="clients-table-area">
        <div className="clients-table-header-bar">
          <div className="pagination-info">
            {totalCount > 0 ? `${clients.length} из ${totalCount}` : '0 из 0'}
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
          data={clients}
          keyExtractor={c => c.clientId}
          emptyMessage={infiniteList.loading ? 'Загрузка…' : infiniteList.error ? 'Не удалось загрузить список' : 'Клиенты не найдены'}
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

      <Modal open={applyOpen} onClose={() => setApplyOpen(false)} title="Действия с клиентами">
        <div className="apply-modal-body">
          <p>Выбрано клиентов: {selectedCount}</p>
          <div className="apply-actions">
            <Button
              style={{ width: '100%' }}
              onClick={() => setParentPickerOpen(true)}
            >
              Назначить родителя
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={parentPickerOpen}
        onClose={() => { setParentPickerOpen(false); setParentPickerSearch('') }}
        title="Выбор родительского клиента"
      >
        <div className="entity-picker-modal-body">
          <input
            className="entity-picker-search"
            placeholder="Поиск клиентов..."
            value={parentPickerSearch}
            onChange={e => setParentPickerSearch(e.target.value)}
            autoFocus
          />
          <div className="entity-picker-list">
            {filteredParents.length === 0 ? (
              <div className="entity-picker-empty">Ничего не найдено</div>
            ) : (
              filteredParents.map(c => (
                <button
                  key={c.clientId}
                  type="button"
                  className="entity-picker-option"
                  onClick={() => handleSetParent(c.clientId)}
                  disabled={settingParent}
                >
                  {c.name}
                  {selectedIds.has(c.clientId) && (
                    <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      выбран
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>

      <CreateClientModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          open('clients', id, 'Список клиентов')
          loadClients()
        }}
      />
    </div>
  )
}
