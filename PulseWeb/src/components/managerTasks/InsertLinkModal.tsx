import { useInfiniteQuery } from '@tanstack/react-query'
import { useServerQuery } from '../ui/useServerQuery'
import React, { useState, useEffect, useCallback, useRef } from 'react'
import { requestsApi, experiencesApi, clientsApi, workersApi, managersApi } from '../../api'
import type { RequestSelectionDTO, ManagerDTO, WorkerFull } from '../../api'
import Modal from '../ui/Modal'

interface InsertLinkModalProps {
  isOpen: boolean
  onClose: () => void
  onInsert: (markdownLink: string) => void
}

type TabType = 'entity' | 'page'
type EntityKind = 'clients' | 'requests' | 'experiences' | 'workers'
type PageKind = 'clients' | 'requests' | 'experiences' | 'plan'

interface SearchItem {
  id: number
  title: string
  subtitle?: string
}

const PAGE_SIZE = 20

interface FilterPickerModalProps {
  open: boolean
  title: string
  items: SearchItem[]
  selectedId: number | ''
  onSelect: (id: number | '') => void
  onClose: () => void
}

function FilterPickerModal({
  open,
  title,
  items,
  selectedId,
  onSelect,
  onClose,
}: FilterPickerModalProps) {
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (open) setSearch('')
  }, [open])

  if (!open) return null

  const filteredItems = items.filter(it =>
    !search ||
    it.title.toLowerCase().includes(search.toLowerCase()) ||
    (it.subtitle && it.subtitle.toLowerCase().includes(search.toLowerCase()))
  )

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 460, width: '100%' }}>
        <input
          type="text"
          autoFocus
          placeholder="Поиск..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            width: '100%',
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid var(--border)',
            background: 'var(--surface)',
            color: 'var(--text)',
            fontSize: '0.9rem',
            boxSizing: 'border-box',
          }}
        />

        <div
          style={{
            maxHeight: 280,
            overflowY: 'auto',
            border: '1px solid var(--border)',
            borderRadius: 6,
            background: 'var(--surface)',
          }}
        >
          {/* Option to clear / all */}
          <div
            onClick={() => {
              onSelect('')
              onClose()
            }}
            style={{
              padding: '10px 12px',
              cursor: 'pointer',
              borderBottom: '1px solid var(--border)',
              background: selectedId === '' ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'transparent',
              fontWeight: 600,
              color: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>-- Все (сбросить фильтр) --</span>
            {selectedId === '' && <span>✓</span>}
          </div>

          {filteredItems.length === 0 ? (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Ничего не найдено
            </div>
          ) : (
            filteredItems.map(item => (
              <div
                key={item.id}
                onClick={() => {
                  onSelect(item.id)
                  onClose()
                }}
                style={{
                  padding: '9px 12px',
                  cursor: 'pointer',
                  borderBottom: '1px solid var(--border)',
                  background: selectedId === item.id ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'transparent',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500, fontSize: '0.875rem', color: 'var(--text)' }}>
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                      {item.subtitle}
                    </div>
                  )}
                </div>
                {selectedId === item.id && (
                  <span style={{ color: 'var(--accent)', fontWeight: 700 }}>✓</span>
                )}
              </div>
            ))
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'transparent',
              color: 'var(--text)',
              cursor: 'pointer',
            }}
          >
            Закрыть
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function InsertLinkModal({ isOpen, onClose, onInsert }: InsertLinkModalProps) {
  const [tab, setTab] = useState<TabType>('entity')

  // Entity tab state - default to 'clients'
  const [entityKind, setEntityKind] = useState<EntityKind>('clients')
  const [searchQuery, setSearchQuery] = useState('')
  const [filterEntityClientId, setFilterEntityClientId] = useState<number | ''>('')
  const [filterEntityRequestId, setFilterEntityRequestId] = useState<number | ''>('')

  // Filter pickers modal state for Entity tab
  const [isClientPickerOpen, setIsClientPickerOpen] = useState(false)
  const [isRequestPickerOpen, setIsRequestPickerOpen] = useState(false)

  const [selectedEntity, setSelectedEntity] = useState<SearchItem | null>(null)
  const [entityLabel, setEntityLabel] = useState('')

  const listRef = useRef<HTMLDivElement>(null)

  // Page tab state
  const [pageKind, setPageKind] = useState<PageKind>('clients')
  const [pageLabel, setPageLabel] = useState('')

  // Page: Client filters
  const [pageClientName, setPageClientName] = useState('')
  const [pageClientAddress, setPageClientAddress] = useState('')
  const [pageClientContact, setPageClientContact] = useState('')
  const [pageClientEmail, setPageClientEmail] = useState('')
  const [pageClientPhone, setPageClientPhone] = useState('')

  // Page: Request filters
  const [pageReqClientId, setPageReqClientId] = useState<number | ''>('')
  const [pageReqManagerId, setPageReqManagerId] = useState<number | ''>('')
  const [pageReqStatus, setPageReqStatus] = useState<string>('')
  const [pageReqWorkResultType, setPageReqWorkResultType] = useState<string>('')
  const [pageReqIsDocAttached, setPageReqIsDocAttached] = useState<string>('')
  const [pageReqIsFileAttached, setPageReqIsFileAttached] = useState<string>('')
  const [pageReqAdditionalWork, setPageReqAdditionalWork] = useState<string>('')
  const [pageReqFromDate, setPageReqFromDate] = useState('')
  const [pageReqToDate, setPageReqToDate] = useState('')
  const [pageReqReason, setPageReqReason] = useState('')
  const [pageReqNecessaryFunds, setPageReqNecessaryFunds] = useState('')
  const [pageReqInternalInfo, setPageReqInternalInfo] = useState('')

  // Page: Experience filters
  const [pageExpClientId, setPageExpClientId] = useState<number | ''>('')
  const [pageExpRequestId, setPageExpRequestId] = useState<number | ''>('')
  const [pageExpWorkerId, setPageExpWorkerId] = useState<number | ''>('')
  const [pageExpReportState, setPageExpReportState] = useState<string>('')
  const [pageExpGarant, setPageExpGarant] = useState<string>('')
  const [pageExpIsWorkDone, setPageExpIsWorkDone] = useState<string>('')
  const [pageExpIsTaskAccepted, setPageExpIsTaskAccepted] = useState<string>('')
  const [pageExpAdditionalWork, setPageExpAdditionalWork] = useState<string>('')
  const [pageExpFromDate, setPageExpFromDate] = useState('')
  const [pageExpToDate, setPageExpToDate] = useState('')

  // Page: Plan filters
  const [pagePlanDate, setPagePlanDate] = useState('')

  // Filter pickers modal state for Page tab
  const [isPageClientPickerOpen, setIsPageClientPickerOpen] = useState(false)
  const [isPageRequestPickerOpen, setIsPageRequestPickerOpen] = useState(false)

  // Shared dropdown collections
  const [clientsList, setClientsList] = useState<Array<{ clientId: number; name: string }>>([])
  const [requestsList, setRequestsList] = useState<RequestSelectionDTO[]>([])
  const [managersList, setManagersList] = useState<ManagerDTO[]>([])
  const [workersList, setWorkersList] = useState<WorkerFull[]>([])

  useServerQuery({ queryKey: ['business', 'clients', 'selection'], queryFn: ({ signal }) => clientsApi.getSelectionList(signal), enabled: isOpen, onData: res => setClientsList(res || []) })
  useServerQuery({ queryKey: ['business', 'requests', 'selection'], queryFn: ({ signal }) => requestsApi.getSelectionList(signal), enabled: isOpen, onData: res => setRequestsList(res || []) })
  useServerQuery({ queryKey: ['business', 'managers', 'list'], queryFn: ({ signal }) => managersApi.getList(undefined, signal), enabled: isOpen, onData: res => setManagersList(res || []) })
  useServerQuery({ queryKey: ['business', 'workers', 'list'], queryFn: ({ signal }) => workersApi.getList(signal), enabled: isOpen, onData: res => setWorkersList(res || []) })

  // Load clients, requests, managers, workers

  // Fetch page of entities for Entity tab
  const fetchEntities = useCallback(async (
    kind: EntityKind,
    query: string,
    targetPage: number,
    clientId?: number | '',
    requestId?: number | '',
    signal?: AbortSignal
  ) => {
    if (kind === 'clients') {
      const res = await clientsApi.getList({
        page: targetPage,
        pageEntitiesCount: PAGE_SIZE,
        clientFilter: { name: query },
      }, signal)
      const items: SearchItem[] = (res.item1 || []).map(c => ({
        id: c.clientId,
        title: c.name,
        subtitle: c.contact || '',
      }))
      const total = res.item2 || 0
      return { items, hasMore: targetPage * PAGE_SIZE < total }
    }

    if (kind === 'requests') {
      const res = await requestsApi.getList({
        page: targetPage,
        pageEntitiesCount: PAGE_SIZE,
        requestFilter: {
          searchText: query,
          clientId: clientId ? Number(clientId) : undefined,
        },
      }, signal)
      const items: SearchItem[] = (res.item1 || []).map(r => ({
        id: r.requestId,
        title: r.clientName || r.reasonRequest || 'Без названия',
        subtitle: `${r.reasonRequest || ''} ${r.date ? `(${new Date(r.date).toLocaleDateString('ru-RU')})` : ''}`.trim(),
      }))
      const total = res.item2 || 0
      return { items, hasMore: targetPage * PAGE_SIZE < total }
    }

    if (kind === 'experiences') {
      const res = await experiencesApi.getList({
        page: targetPage,
        pageEntityCount: PAGE_SIZE,
        experienceFilter: {
          searchText: query,
          client: clientId ? { clientId: Number(clientId), name: '' } : undefined,
          request: requestId ? { requestId: Number(requestId), name: '' } : undefined,
        },
      }, signal)
      const items: SearchItem[] = (res.item1 || []).map(e => ({
        id: e.experienceId,
        title: `${e.clientName || 'Без клиента'}${e.workPlan ? ` (${e.workPlan})` : ''}`,
        subtitle: `${e.date ? new Date(e.date).toLocaleDateString('ru-RU') : ''} ${e.reasonRequest ? `| ${e.reasonRequest}` : ''}`.trim(),
      }))
      const total = res.item2 || 0
      return { items, hasMore: targetPage * PAGE_SIZE < total }
    }

    if (kind === 'workers') {
      const res = await workersApi.getList(signal)
      const filtered = (res || []).filter(w =>
        !query || w.name.toLowerCase().includes(query.toLowerCase())
      )
      const start = (targetPage - 1) * PAGE_SIZE
      const end = start + PAGE_SIZE
      const pageSlice = filtered.slice(start, end)
      const items: SearchItem[] = pageSlice.map(w => ({
        id: w.workerId,
        title: w.name,
        subtitle: w.description || '',
      }))
      return { items, hasMore: end < filtered.length }
    }

    return { items: [], hasMore: false }
  }, [])

  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery)
  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(searchQuery), 250)
    return () => clearTimeout(timeout)
  }, [searchQuery])
  const search = useInfiniteQuery({
    queryKey: ['business', entityKind, 'linkSearch', debouncedSearch, filterEntityClientId, filterEntityRequestId],
    queryFn: ({ pageParam, signal }) => fetchEntities(entityKind, debouncedSearch, pageParam, filterEntityClientId, filterEntityRequestId, signal),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => last.hasMore ? pages.length + 1 : undefined,
    enabled: isOpen && tab === 'entity',
  })
  const searchResults = search.data?.pages.flatMap(result => result.items) ?? []
  const hasMore = search.hasNextPage
  const loadingSearch = search.isPending || searchQuery !== debouncedSearch
  const loadingMore = search.isFetchingNextPage
  const handleLoadMore = () => {
    if (hasMore && !search.isFetching) void search.fetchNextPage()
  }

  // Scroll detection in results list
  const handleListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget
    if (target.scrollHeight - target.scrollTop - target.clientHeight < 30) {
      handleLoadMore()
    }
  }

  // Select entity handler
  const handleSelectEntity = (item: SearchItem) => {
    setSelectedEntity(item)
    if (entityKind === 'clients') {
      setEntityLabel(`Клиент «${item.title}»`)
    } else if (entityKind === 'requests') {
      setEntityLabel(`Заявка (${item.title})`)
    } else if (entityKind === 'experiences') {
      setEntityLabel(`Выезд (${item.title})`)
    } else if (entityKind === 'workers') {
      setEntityLabel(`Сотрудник ${item.title}`)
    }
  }

  // Generate page label automatically if empty
  useEffect(() => {
    if (pageKind === 'clients') {
      const parts: string[] = []
      if (pageClientName) parts.push(`«${pageClientName}»`)
      if (pageClientAddress) parts.push(pageClientAddress)
      setPageLabel(`Клиенты${parts.length > 0 ? ` (${parts.join(', ')})` : ''}`)
    } else if (pageKind === 'requests') {
      const reqClient = clientsList.find(c => c.clientId === pageReqClientId)
      const parts: string[] = []
      if (reqClient) parts.push(`по «${reqClient.name}»`)
      if (pageReqFromDate && pageReqToDate) parts.push(`${pageReqFromDate} - ${pageReqToDate}`)
      else if (pageReqFromDate) parts.push(`с ${pageReqFromDate}`)
      else if (pageReqToDate) parts.push(`по ${pageReqToDate}`)
      setPageLabel(`Заявки${parts.length > 0 ? ` (${parts.join(', ')})` : ''}`)
    } else if (pageKind === 'experiences') {
      const expClient = clientsList.find(c => c.clientId === pageExpClientId)
      const parts: string[] = []
      if (expClient) parts.push(`по «${expClient.name}»`)
      if (pageExpFromDate && pageExpToDate) parts.push(`${pageExpFromDate} - ${pageExpToDate}`)
      else if (pageExpFromDate) parts.push(`с ${pageExpFromDate}`)
      else if (pageExpToDate) parts.push(`по ${pageExpToDate}`)
      setPageLabel(`Выезды${parts.length > 0 ? ` (${parts.join(', ')})` : ''}`)
    } else if (pageKind === 'plan') {
      setPageLabel(`План${pagePlanDate ? ` (${pagePlanDate})` : ''}`)
    }
  }, [
    pageKind,
    pageClientName,
    pageClientAddress,
    pageReqClientId,
    pageReqFromDate,
    pageReqToDate,
    pageExpClientId,
    pageExpFromDate,
    pageExpToDate,
    pagePlanDate,
    clientsList,
  ])

  const handleInsert = () => {
    if (tab === 'entity') {
      if (!selectedEntity) return
      const label = entityLabel.trim() || selectedEntity.title
      const markdown = `[${label}](app://entity/${entityKind}/${selectedEntity.id})`
      onInsert(markdown)
    } else {
      const params = new URLSearchParams()

      if (pageKind === 'clients') {
        if (pageClientName) params.append('name', pageClientName)
        if (pageClientAddress) params.append('address', pageClientAddress)
        if (pageClientContact) params.append('contact', pageClientContact)
        if (pageClientEmail) params.append('email', pageClientEmail)
        if (pageClientPhone) params.append('phone', pageClientPhone)
      } else if (pageKind === 'requests') {
        if (pageReqClientId) {
          params.append('clientId', String(pageReqClientId))
          const c = clientsList.find(cl => cl.clientId === pageReqClientId)
          if (c) params.append('clientName', c.name)
        }
        if (pageReqManagerId) {
          params.append('managerId', String(pageReqManagerId))
          const m = managersList.find(ml => ml.id === pageReqManagerId)
          if (m) params.append('managerName', m.name)
        }
        if (pageReqStatus !== '') params.append('status', pageReqStatus)
        if (pageReqWorkResultType !== '') params.append('workResultType', pageReqWorkResultType)
        if (pageReqIsDocAttached !== '') params.append('isDocAttached', pageReqIsDocAttached)
        if (pageReqIsFileAttached !== '') params.append('isFileAttached', pageReqIsFileAttached)
        if (pageReqAdditionalWork !== '') params.append('additionalWork', pageReqAdditionalWork)
        if (pageReqFromDate) params.append('fromDate', pageReqFromDate)
        if (pageReqToDate) params.append('toDate', pageReqToDate)
        if (pageReqReason) params.append('reasonRequest', pageReqReason)
        if (pageReqNecessaryFunds) params.append('necessaryFunds', pageReqNecessaryFunds)
        if (pageReqInternalInfo) params.append('internalInfo', pageReqInternalInfo)
      } else if (pageKind === 'experiences') {
        if (pageExpClientId) {
          params.append('clientId', String(pageExpClientId))
          const c = clientsList.find(cl => cl.clientId === pageExpClientId)
          if (c) params.append('clientName', c.name)
        }
        if (pageExpRequestId) {
          params.append('requestId', String(pageExpRequestId))
          const r = requestsList.find(rl => rl.requestId === pageExpRequestId)
          if (r) params.append('requestTitle', r.requestTitle || '')
        }
        if (pageExpWorkerId) {
          params.append('workerId', String(pageExpWorkerId))
          const w = workersList.find(wl => wl.workerId === pageExpWorkerId)
          if (w) params.append('workerName', w.name)
        }
        if (pageExpReportState !== '') params.append('reportState', pageExpReportState)
        if (pageExpGarant !== '') params.append('garant', pageExpGarant)
        if (pageExpIsWorkDone !== '') params.append('isWorkDone', pageExpIsWorkDone)
        if (pageExpIsTaskAccepted !== '') params.append('isTaskAccepted', pageExpIsTaskAccepted)
        if (pageExpAdditionalWork !== '') params.append('additionalWork', pageExpAdditionalWork)
        if (pageExpFromDate) params.append('fromDate', pageExpFromDate)
        if (pageExpToDate) params.append('toDate', pageExpToDate)
      } else if (pageKind === 'plan') {
        if (pagePlanDate) params.append('date', pagePlanDate)
      }

      const qs = params.toString()
      const url = `app://page/${pageKind}${qs ? `?${qs}` : ''}`
      const label = pageLabel.trim() || pageKind
      const markdown = `[${label}](${url})`
      onInsert(markdown)
    }
    onClose()
  }

  // Active filter names for Entity tab
  const selectedEntityClientObj = clientsList.find(c => c.clientId === filterEntityClientId)
  const selectedEntityRequestObj = requestsList.find(r => r.requestId === filterEntityRequestId)

  // Active filter names for Page tab
  const selectedPageReqClientObj = clientsList.find(c => c.clientId === pageReqClientId)
  const selectedPageExpClientObj = clientsList.find(c => c.clientId === pageExpClientId)
  const selectedPageExpRequestObj = requestsList.find(r => r.requestId === pageExpRequestId)

  // Lists for modal pickers
  const clientsForPicker: SearchItem[] = clientsList.map(c => ({
    id: c.clientId,
    title: c.name,
  }))

  const filteredRequestsForEntityPicker: SearchItem[] = requestsList
    .filter(r => !filterEntityClientId || r.clientId === filterEntityClientId)
    .map(r => ({
      id: r.requestId,
      title: r.requestTitle || `Заявка (${r.clientName})`,
      subtitle: r.clientName ? `Клиент: ${r.clientName}` : '',
    }))

  const filteredRequestsForPageExpPicker: SearchItem[] = requestsList
    .filter(r => !pageExpClientId || r.clientId === pageExpClientId)
    .map(r => ({
      id: r.requestId,
      title: r.requestTitle || `Заявка (${r.clientName})`,
      subtitle: r.clientName ? `Клиент: ${r.clientName}` : '',
    }))

  if (!isOpen) return null

  return (
    <>
      <Modal open={isOpen} onClose={onClose} title="Вставка умной ссылки в задачу">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 520, width: '100%' }}>
          {/* Tab switch */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', gap: 8 }}>
            <button
              type="button"
              className={`tab-btn ${tab === 'entity' ? 'active' : ''}`}
              onClick={() => setTab('entity')}
              style={{
                padding: '8px 16px',
                background: 'none',
                border: 'none',
                borderBottom: tab === 'entity' ? '2px solid var(--accent)' : '2px solid transparent',
                color: tab === 'entity' ? 'var(--accent)' : 'var(--text-secondary)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              📦 Сущность (Клиент, Заявка, Выезд, Сотрудник)
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'page' ? 'active' : ''}`}
              onClick={() => setTab('page')}
              style={{
                padding: '8px 16px',
                background: 'none',
                border: 'none',
                borderBottom: tab === 'page' ? '2px solid var(--accent)' : '2px solid transparent',
                color: tab === 'page' ? 'var(--accent)' : 'var(--text-secondary)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              🔗 Страница с фильтрами
            </button>
          </div>

          {/* TAB 1: СУЩНОСТЬ */}
          {tab === 'entity' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Entity type buttons: Клиент, Заявка, Выезд, Сотрудник */}
              <div style={{ display: 'flex', gap: 6 }}>
                {[
                  { kind: 'clients', label: '👥 Клиент' },
                  { kind: 'requests', label: '📝 Заявка' },
                  { kind: 'experiences', label: '🚗 Выезд' },
                  { kind: 'workers', label: '👤 Сотрудник' },
                ].map(item => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => {
                      setEntityKind(item.kind as EntityKind)
                      setSelectedEntity(null)
                      setEntityLabel('')
                      setFilterEntityClientId('')
                      setFilterEntityRequestId('')
                      setSearchQuery('')

                    }}
                    style={{
                      flex: 1,
                      padding: '8px 6px',
                      borderRadius: 6,
                      fontSize: '0.85rem',
                      border: entityKind === item.kind ? '1px solid var(--accent)' : '1px solid var(--border)',
                      background: entityKind === item.kind ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'var(--surface)',
                      color: entityKind === item.kind ? 'var(--accent)' : 'var(--text)',
                      cursor: 'pointer',
                      fontWeight: entityKind === item.kind ? 600 : 400,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Search row with filter buttons opening selection modals */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="text"
                  placeholder={
                    entityKind === 'clients'
                      ? 'Поиск по имени, контакту...'
                      : entityKind === 'requests'
                      ? 'Поиск по причине, клиенту...'
                      : entityKind === 'experiences'
                      ? 'Поиск по плану, клиенту...'
                      : 'Поиск сотрудника...'
                  }
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text)',
                    boxSizing: 'border-box',
                  }}
                />

                {/* Filter button by Client for Requests */}
                {entityKind === 'requests' && (
                  <button
                    type="button"
                    onClick={() => setIsClientPickerOpen(true)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: filterEntityClientId ? '1px solid var(--accent)' : '1px solid var(--border)',
                      background: filterEntityClientId ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'var(--surface)',
                      color: filterEntityClientId ? 'var(--accent)' : 'var(--text)',
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      maxWidth: 190,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title="Фильтровать по клиенту"
                  >
                    <span>👥</span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {selectedEntityClientObj ? selectedEntityClientObj.name : 'Клиент'}
                    </span>
                    {filterEntityClientId && (
                      <span
                        onClick={(e) => {
                          e.stopPropagation()
                          setFilterEntityClientId('')

                        }}
                        style={{ marginLeft: 2, fontWeight: 'bold', fontSize: '0.9em' }}
                        title="Сбросить"
                      >
                        ✕
                      </span>
                    )}
                  </button>
                )}

                {/* Filter buttons by Client & Request for Experiences */}
                {entityKind === 'experiences' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsClientPickerOpen(true)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: filterEntityClientId ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: filterEntityClientId ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'var(--surface)',
                        color: filterEntityClientId ? 'var(--accent)' : 'var(--text)',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        maxWidth: 160,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title="Фильтровать по клиенту"
                    >
                      <span>👥</span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {selectedEntityClientObj ? selectedEntityClientObj.name : 'Клиент'}
                      </span>
                      {filterEntityClientId && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation()
                            setFilterEntityClientId('')
                            setFilterEntityRequestId('')

                          }}
                          style={{ marginLeft: 2, fontWeight: 'bold', fontSize: '0.9em' }}
                          title="Сбросить"
                        >
                          ✕
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsRequestPickerOpen(true)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: filterEntityRequestId ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: filterEntityRequestId ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'var(--surface)',
                        color: filterEntityRequestId ? 'var(--accent)' : 'var(--text)',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        maxWidth: 160,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title="Фильтровать по заявке"
                    >
                      <span>📝</span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {selectedEntityRequestObj
                          ? selectedEntityRequestObj.requestTitle || `Заявка (${selectedEntityRequestObj.clientName})`
                          : 'Заявка'}
                      </span>
                      {filterEntityRequestId && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation()
                            setFilterEntityRequestId('')

                          }}
                          style={{ marginLeft: 2, fontWeight: 'bold', fontSize: '0.9em' }}
                          title="Сбросить"
                        >
                          ✕
                        </span>
                      )}
                    </button>
                  </>
                )}
              </div>

              {/* Scrollable search results list with pagination */}
              <div
                ref={listRef}
                onScroll={handleListScroll}
                style={{
                  maxHeight: 220,
                  overflowY: 'auto',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  background: 'var(--surface)',
                }}
              >
                {loadingSearch ? (
                  <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                    Поиск...
                  </div>
                ) : searchResults.length === 0 ? (
                  <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                    Ничего не найдено
                  </div>
                ) : (
                  <>
                    {searchResults.map(item => (
                      <div
                        key={`${item.id}-${item.title}`}
                        onClick={() => handleSelectEntity(item)}
                        style={{
                          padding: '9px 12px',
                          cursor: 'pointer',
                          borderBottom: '1px solid var(--border)',
                          background: selectedEntity?.id === item.id ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'transparent',
                          transition: 'background 0.15s ease',
                        }}
                      >
                        <div style={{ fontWeight: 500, fontSize: '0.875rem', color: 'var(--text)' }}>
                          {item.title}
                        </div>
                        {item.subtitle && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    ))}

                    {loadingMore && (
                      <div style={{ padding: 10, textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                        Загрузка ещё...
                      </div>
                    )}

                    {hasMore && !loadingMore && (
                      <div
                        onClick={handleLoadMore}
                        style={{
                          padding: 8,
                          textAlign: 'center',
                          color: 'var(--accent)',
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                          fontWeight: 600,
                          background: 'var(--surface-hover, rgba(0,0,0,0.02))',
                        }}
                      >
                        ↓ Загрузить ещё
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Link text field */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                  Текст ссылки в задаче:
                </label>
                <input
                  type="text"
                  placeholder="Текст ссылки..."
                  value={entityLabel}
                  onChange={e => setEntityLabel(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text)',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          )}

          {/* TAB 2: СТРАНИЦА С ФИЛЬТРАМИ */}
          {tab === 'page' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Target Page Selector */}
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  Раздел приложения:
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[
                    { kind: 'clients', label: '👥 Клиенты' },
                    { kind: 'requests', label: '📝 Заявки' },
                    { kind: 'experiences', label: '🚗 Выезды' },
                    { kind: 'plan', label: '📋 План' },
                  ].map(item => (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => setPageKind(item.kind as PageKind)}
                      style={{
                        flex: 1,
                        padding: '8px 6px',
                        borderRadius: 6,
                        fontSize: '0.85rem',
                        border: pageKind === item.kind ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: pageKind === item.kind ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'var(--surface)',
                        color: pageKind === item.kind ? 'var(--accent)' : 'var(--text)',
                        cursor: 'pointer',
                        fontWeight: pageKind === item.kind ? 600 : 400,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 1) FILTERS FOR CLIENTS */}
              {pageKind === 'clients' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Название клиента:
                    </label>
                    <input
                      type="text"
                      placeholder="Поиск по названию..."
                      value={pageClientName}
                      onChange={e => setPageClientName(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Адрес:
                    </label>
                    <input
                      type="text"
                      placeholder="Адрес клиента..."
                      value={pageClientAddress}
                      onChange={e => setPageClientAddress(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Контакты:
                    </label>
                    <input
                      type="text"
                      placeholder="Контактное лицо..."
                      value={pageClientContact}
                      onChange={e => setPageClientContact(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Email:
                    </label>
                    <input
                      type="text"
                      placeholder="Email..."
                      value={pageClientEmail}
                      onChange={e => setPageClientEmail(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Телефон:
                    </label>
                    <input
                      type="text"
                      placeholder="Телефон..."
                      value={pageClientPhone}
                      onChange={e => setPageClientPhone(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              )}

              {/* 2) FILTERS FOR REQUESTS */}
              {pageKind === 'requests' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {/* Client Picker Button */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Клиент:
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsPageClientPickerOpen(true)}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: 6,
                        border: pageReqClientId ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: pageReqClientId ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'var(--surface)',
                        color: pageReqClientId ? 'var(--accent)' : 'var(--text)',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {selectedPageReqClientObj ? selectedPageReqClientObj.name : 'Все клиенты (выбрать)'}
                      </span>
                      {pageReqClientId && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation()
                            setPageReqClientId('')
                          }}
                          style={{ fontWeight: 'bold', marginLeft: 4 }}
                        >
                          ✕
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Manager Selector */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Менеджер:
                    </label>
                    <select
                      value={pageReqManagerId}
                      onChange={e => setPageReqManagerId(e.target.value ? Number(e.target.value) : '')}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все менеджеры</option>
                      {managersList.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Status */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Статус заявки:
                    </label>
                    <select
                      value={pageReqStatus}
                      onChange={e => setPageReqStatus(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все статусы</option>
                      <option value="0">Нет</option>
                      <option value="1">Завершён</option>
                      <option value="2">Отложен</option>
                      <option value="3">В работе</option>
                    </select>
                  </div>

                  {/* Work result type */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Результат работ:
                    </label>
                    <select
                      value={pageReqWorkResultType}
                      onChange={e => setPageReqWorkResultType(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="0">Нет</option>
                      <option value="1">Акт</option>
                      <option value="2">Производство</option>
                    </select>
                  </div>

                  {/* Date range */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Дата с:
                    </label>
                    <input
                      type="date"
                      value={pageReqFromDate}
                      onChange={e => setPageReqFromDate(e.target.value)}
                      style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Дата по:
                    </label>
                    <input
                      type="date"
                      value={pageReqToDate}
                      onChange={e => setPageReqToDate(e.target.value)}
                      style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>

                  {/* Tri-state flags */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Закрыта актом бухгалтерии:
                    </label>
                    <select
                      value={pageReqIsDocAttached}
                      onChange={e => setPageReqIsDocAttached(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="true">Да</option>
                      <option value="false">Нет</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Файл прикреплен:
                    </label>
                    <select
                      value={pageReqIsFileAttached}
                      onChange={e => setPageReqIsFileAttached(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="true">Да</option>
                      <option value="false">Нет</option>
                    </select>
                  </div>

                  {/* Additional work */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Доп. работы:
                    </label>
                    <select
                      value={pageReqAdditionalWork}
                      onChange={e => setPageReqAdditionalWork(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="1">Без доп. работ</option>
                      <option value="2">Требуют подписи</option>
                      <option value="3">Подписаны</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Причина обращения:
                    </label>
                    <input
                      type="text"
                      placeholder="Причина..."
                      value={pageReqReason}
                      onChange={e => setPageReqReason(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Необходимые средства:
                    </label>
                    <input
                      type="text"
                      placeholder="Средства..."
                      value={pageReqNecessaryFunds}
                      onChange={e => setPageReqNecessaryFunds(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Внутренняя информация:
                    </label>
                    <input
                      type="text"
                      placeholder="Инфо..."
                      value={pageReqInternalInfo}
                      onChange={e => setPageReqInternalInfo(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              )}

              {/* 3) FILTERS FOR EXPERIENCES */}
              {pageKind === 'experiences' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {/* Client Picker Button */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Клиент:
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsPageClientPickerOpen(true)}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: 6,
                        border: pageExpClientId ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: pageExpClientId ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'var(--surface)',
                        color: pageExpClientId ? 'var(--accent)' : 'var(--text)',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {selectedPageExpClientObj ? selectedPageExpClientObj.name : 'Все клиенты (выбрать)'}
                      </span>
                      {pageExpClientId && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation()
                            setPageExpClientId('')
                            setPageExpRequestId('')
                          }}
                          style={{ fontWeight: 'bold', marginLeft: 4 }}
                        >
                          ✕
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Request Picker Button (filtered by Client) */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Заявка:
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsPageRequestPickerOpen(true)}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: 6,
                        border: pageExpRequestId ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: pageExpRequestId ? 'var(--accent-bg, rgba(52, 152, 219, 0.12))' : 'var(--surface)',
                        color: pageExpRequestId ? 'var(--accent)' : 'var(--text)',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {selectedPageExpRequestObj
                          ? selectedPageExpRequestObj.requestTitle || `Заявка (${selectedPageExpRequestObj.clientName})`
                          : 'Все заявки (выбрать)'}
                      </span>
                      {pageExpRequestId && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation()
                            setPageExpRequestId('')
                          }}
                          style={{ fontWeight: 'bold', marginLeft: 4 }}
                        >
                          ✕
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Worker Selector */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Сотрудник:
                    </label>
                    <select
                      value={pageExpWorkerId}
                      onChange={e => setPageExpWorkerId(e.target.value ? Number(e.target.value) : '')}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все сотрудники</option>
                      {workersList.map(w => (
                        <option key={w.workerId} value={w.workerId}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Report state */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Статус отчёта:
                    </label>
                    <select
                      value={pageExpReportState}
                      onChange={e => setPageExpReportState(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="0">Нет</option>
                      <option value="1">Не проверен</option>
                      <option value="2">Принят</option>
                      <option value="3">Отклонён</option>
                    </select>
                  </div>

                  {/* Date range */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Дата с:
                    </label>
                    <input
                      type="date"
                      value={pageExpFromDate}
                      onChange={e => setPageExpFromDate(e.target.value)}
                      style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Дата по:
                    </label>
                    <input
                      type="date"
                      value={pageExpToDate}
                      onChange={e => setPageExpToDate(e.target.value)}
                      style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                    />
                  </div>

                  {/* Flags */}
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Гарантия:
                    </label>
                    <select
                      value={pageExpGarant}
                      onChange={e => setPageExpGarant(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="true">Да</option>
                      <option value="false">Нет</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Работа выполнена:
                    </label>
                    <select
                      value={pageExpIsWorkDone}
                      onChange={e => setPageExpIsWorkDone(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="true">Да</option>
                      <option value="false">Нет</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Задача принята:
                    </label>
                    <select
                      value={pageExpIsTaskAccepted}
                      onChange={e => setPageExpIsTaskAccepted(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="true">Да</option>
                      <option value="false">Нет</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                      Доп. работы:
                    </label>
                    <select
                      value={pageExpAdditionalWork}
                      onChange={e => setPageExpAdditionalWork(e.target.value)}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.85rem' }}
                    >
                      <option value="">Все</option>
                      <option value="1">Без доп. работ</option>
                      <option value="2">Требуют подписи</option>
                      <option value="3">Подписаны</option>
                    </select>
                  </div>
                </div>
              )}

              {/* 4) FILTERS FOR PLAN */}
              {pageKind === 'plan' && (
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>
                    Дата плана:
                  </label>
                  <input
                    type="date"
                    value={pagePlanDate}
                    onChange={e => setPagePlanDate(e.target.value)}
                    style={{ width: '100%', maxWidth: 240, padding: '7px 9px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box' }}
                  />
                </div>
              )}

              {/* Page Link label input */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                  Текст ссылки в задаче:
                </label>
                <input
                  type="text"
                  placeholder="Текст ссылки..."
                  value={pageLabel}
                  onChange={e => setPageLabel(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text)',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 16px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'transparent',
                color: 'var(--text)',
                cursor: 'pointer',
              }}
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={tab === 'entity' && !selectedEntity}
              onClick={handleInsert}
              style={{
                padding: '8px 18px',
                borderRadius: 6,
                border: 'none',
                background: tab === 'entity' && !selectedEntity ? 'var(--border)' : 'var(--accent)',
                color: '#ffffff',
                fontWeight: 600,
                cursor: tab === 'entity' && !selectedEntity ? 'not-allowed' : 'pointer',
              }}
            >
              Вставить ссылку
            </button>
          </div>
        </div>
      </Modal>

      {/* Client Filter Picker Modal (Entity tab) */}
      {isClientPickerOpen && (
        <FilterPickerModal
          open={isClientPickerOpen}
          title="Выбор клиента для фильтрации"
          items={clientsForPicker}
          selectedId={filterEntityClientId}
          onSelect={(id) => {
            setFilterEntityClientId(id)
            setFilterEntityRequestId('')

          }}
          onClose={() => setIsClientPickerOpen(false)}
        />
      )}

      {/* Request Filter Picker Modal (Entity tab, filtered by client if client is selected) */}
      {isRequestPickerOpen && (
        <FilterPickerModal
          open={isRequestPickerOpen}
          title={
            selectedEntityClientObj
              ? `Выбор заявки клиента «${selectedEntityClientObj.name}»`
              : 'Выбор заявки для фильтрации'
          }
          items={filteredRequestsForEntityPicker}
          selectedId={filterEntityRequestId}
          onSelect={(id) => {
            setFilterEntityRequestId(id)

          }}
          onClose={() => setIsRequestPickerOpen(false)}
        />
      )}

      {/* Client Filter Picker Modal (Page tab) */}
      {isPageClientPickerOpen && (
        <FilterPickerModal
          open={isPageClientPickerOpen}
          title="Выбор клиента для фильтрации страницы"
          items={clientsForPicker}
          selectedId={pageKind === 'requests' ? pageReqClientId : pageExpClientId}
          onSelect={(id) => {
            if (pageKind === 'requests') {
              setPageReqClientId(id)
            } else if (pageKind === 'experiences') {
              setPageExpClientId(id)
              setPageExpRequestId('')
            }
          }}
          onClose={() => setIsPageClientPickerOpen(false)}
        />
      )}

      {/* Request Filter Picker Modal (Page tab, filtered by client if client is selected) */}
      {isPageRequestPickerOpen && (
        <FilterPickerModal
          open={isPageRequestPickerOpen}
          title={
            selectedPageExpClientObj
              ? `Выбор заявки клиента «${selectedPageExpClientObj.name}»`
              : 'Выбор заявки для фильтрации страницы'
          }
          items={filteredRequestsForPageExpPicker}
          selectedId={pageExpRequestId}
          onSelect={(id) => {
            setPageExpRequestId(id)
          }}
          onClose={() => setIsPageRequestPickerOpen(false)}
        />
      )}
    </>
  )
}
