import InfiniteListFooter from '../components/ui/InfiniteListFooter'
import { useBusinessData } from '../queries/useBusinessData'
import type { ExperienceFilter as ExperienceFilterType } from '../api'
import { businessKey } from '../queries/keys'
import { useTabParams, useTabSearchParams } from '../contexts/TabRouteContext'
import { useState, useEffect, useCallback, useRef, useId } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import { DayPicker } from 'react-day-picker'
import 'react-day-picker/style.css'
import { experiencesApi, reportsApi, notificationsApi, clientsApi, requestsApi, workersApi, EXPERIENCE_DIFFICULTY_OPTIONS } from '../api'
import type { ExperienceFull, Report, UpsertReportReviewPayload, UpdateExperiencePayload, ExperienceListElementDTO } from '../api'
import { Button, Card, Modal, Select, Table, Badge, Combobox, MultiSelect, reportStateRowClass, useInfiniteList } from '../components/ui'
import type { ComboboxOption } from '../components/ui/Combobox'
import type { Column } from '../components/ui/Table'
import { ExperienceInfo, ReportBlock, ReportEvaluation, ExperienceApplyModal } from '../components/experience'
import CreateExperienceModal from '../components/create/CreateExperienceModal'
import { useEntityModal } from '../contexts/EntityModalContext'
import { EntityChatButton } from '../components/chat/EntityChatButton'
import { WorkAssessmentForm } from '../components/experience/WorkAssessmentForm'
import { canManageWorkAssessments, WorkAssessmentFilter, WORK_ASSESSMENT_REASON_OPTIONS, type WorkAssessmentReasonType } from '../api/experiences'
import { useAuth } from '../contexts/AuthContext'
import './ExperiencePage.css'

const PAGE_SIZES = [10, 25, 50, 100]
const truncate = (text: string, max: number) => text.length > max ? text.slice(0, max) + '...' : text
const reportStateLabels: Record<number, string> = { 0: 'Нет', 1: 'Не проверен', 2: 'Принят', 3: 'Отклонён' }
const difficultyFilterOptions = [...EXPERIENCE_DIFFICULTY_OPTIONS, { value: 'unspecified' as const, label: 'Не указана' }]
const reportPresenceOptions = [
  { value: '', label: 'Все' },
  { value: 'true', label: 'С отчётом' },
  { value: 'false', label: 'Без отчёта' },
]

export default function ExperiencePage() {
  const { id } = useTabParams<{ id: string }>()
  const [searchParams] = useTabSearchParams()
  const navigate = useNavigate()
  const { open } = useEntityModal()
  const difficultyFilterId = useId()
  const assessmentFilterId = useId()
  const assessmentReasonsId = useId()
  const { user } = useAuth()
  const canAssessWork = canManageWorkAssessments(user?.roles)
  const [assessmentFilter, setAssessmentFilter] = useState(() =>
    Object.values(WorkAssessmentFilter).find(value => String(value) === searchParams.get('workAssessment'))
  )
  const [assessmentReasons, setAssessmentReasons] = useState<WorkAssessmentReasonType[]>([])

  const [saving, setSaving] = useState(false)
  const [sendingRemind, setSendingRemind] = useState(false)
  const [sendingRepeat, setSendingRepeat] = useState(false)

  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [newDate, setNewDate] = useState<Date | null>(null)
  const [rescheduling, setRescheduling] = useState(false)
  const calendarRef = useRef<HTMLDivElement>(null)

  const [customOpen, setCustomOpen] = useState(false)
  const [customMessage, setCustomMessage] = useState('')
  const [customRedirect, setCustomRedirect] = useState(false)
  const [sendingCustom, setSendingCustom] = useState(false)

  const listEndRef = useRef<HTMLDivElement>(null)
  const [pageSize, setPageSize] = useState(25)
  const [search, setSearch] = useState('')
  const [searchMode, setSearchMode] = useState<number>(0)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)

  const [filterGarant, setFilterGarant] = useState<string>(() => searchParams.get('garant') || '')
  const [filterSubcontractWork, setFilterSubcontractWork] = useState(() => {
    const value = searchParams.get('isSubcontractWork')
    return value === 'true' || value === 'false' ? value : ''
  })
  const subcontractFilterActive = filterSubcontractWork !== ''
  const [filterIsWorkDone, setFilterIsWorkDone] = useState<string>(() => searchParams.get('isWorkDone') || '')
  const [filterIsTaskAccepted, setFilterIsTaskAccepted] = useState<string>(() => searchParams.get('isTaskAccepted') || '')
  const [filterReportState, setFilterReportState] = useState<number | ''>(() => {
    const r = searchParams.get('reportState')
    return r !== null && r !== '' ? Number(r) : ''
  })
  const [filterAdditionalWork, setFilterAdditionalWork] = useState<string>(() => searchParams.get('additionalWork') || '')
  const [filterHasReport, setFilterHasReport] = useState(() =>
    reportPresenceOptions.find(option => option.value === searchParams.get('hasReport'))?.value ?? ''
  )
  const [filterDifficulties, setFilterDifficulties] = useState(() =>
    difficultyFilterOptions.filter(option => String(option.value) === searchParams.get('difficulty')).map(option => option.value)
  )
  const [filterFromDate, setFilterFromDate] = useState(() => searchParams.get('fromDate') || '')
  const [filterToDate, setFilterToDate] = useState(() => searchParams.get('toDate') || '')
  const [filterRequestId, setFilterRequestId] = useState<number | null>(() => {
    const r = searchParams.get('requestId')
    return r ? Number(r) : null
  })
  const [filterClientId, setFilterClientId] = useState<number | null>(() => {
    const c = searchParams.get('clientId')
    return c ? Number(c) : null
  })
  const [filterClientName, setFilterClientName] = useState(() => searchParams.get('clientName') || '')
  const [filterRequestTitle, setFilterRequestTitle] = useState(() => searchParams.get('requestTitle') || '')
  const [filterWorkerId, setFilterWorkerId] = useState<number | null>(() => {
    const w = searchParams.get('workerId')
    return w ? Number(w) : null
  })
  const [filterWorkerName, setFilterWorkerName] = useState(() => searchParams.get('workerName') || '')

  const { data: experience, setData: setExperience, loading: expLoading } = useBusinessData<ExperienceFull | null>(
    businessKey('experiences', 'detail', Number(id)), ({ signal }) => experiencesApi.getExperience(Number(id), signal), null, !!id)
  const { data: report, loading: reportLoading } = useBusinessData<Report | null>(
    businessKey('reports', 'byExperience', Number(id)), ({ signal }) => reportsApi.getByExperience(Number(id), signal), null, !!id)
  const loading = expLoading || reportLoading
  const review = report?.reportReview ?? null

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setRescheduleOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const searchModeOptions = [
    { value: '0', label: 'По всем полям' },
    { value: '1', label: 'По клиенту' },
    { value: '2', label: 'По заявке' },
    { value: '3', label: 'По выезду' },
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

  const buildFilter = useCallback((): ExperienceFilterType => {
    const f: ExperienceFilterType = {}
    if (search) {
      f.searchText = search
      f.searchMode = searchMode
    }
    if (filterSubcontractWork !== '') {
      f.isSubcontractWork = filterSubcontractWork === 'true'
    } else if (filterGarant !== '') {
      f.garant = filterGarant === 'true'
    }
    if (filterIsWorkDone !== '') f.isWorkDone = filterIsWorkDone === 'true'
    if (filterIsTaskAccepted !== '') f.isTaskAccepted = filterIsTaskAccepted === 'true'
    if (filterReportState !== '') f.reportState = Number(filterReportState)
    if (filterHasReport !== '') f.hasReport = filterHasReport === 'true'
    if (filterAdditionalWork !== '') f.additionalWorkFilter = Number(filterAdditionalWork)
    const difficultyTypes = filterDifficulties.filter(value => value !== 'unspecified')
    if (difficultyTypes.length > 0) f.difficultyTypes = difficultyTypes
    if (filterDifficulties.includes('unspecified')) f.includeUnspecifiedDifficulty = true
    if (canAssessWork && assessmentFilter) {
      f.workAssessment = assessmentFilter
      if (assessmentFilter === WorkAssessmentFilter.HasRemarks && assessmentReasons.length > 0) {
        f.workAssessmentReasons = assessmentReasons
      }
    }
    if (filterFromDate) f.fromDate = filterFromDate
    if (filterToDate) f.toDate = filterToDate
    if (filterRequestId) f.request = { requestId: filterRequestId, name: '' }
    if (filterClientId) f.client = { clientId: filterClientId, name: filterClientName }
    if (filterWorkerId) f.workers = [{ id: filterWorkerId, name: filterWorkerName }]
    return f
  }, [search, searchMode, filterGarant, filterSubcontractWork, filterIsWorkDone, filterIsTaskAccepted, filterReportState, filterHasReport, filterAdditionalWork, filterDifficulties, canAssessWork, assessmentFilter, assessmentReasons, filterFromDate, filterToDate, filterRequestId, filterClientId, filterClientName, filterWorkerId, filterWorkerName])

  const listFilter = buildFilter()
  const infiniteList = useInfiniteList({
    family: 'experiences',
    enabled: !id,
    active: !id,
    pageSize,
    endRef: listEndRef,
    resetKey: listFilter,
    fetch: (page, signal) => experiencesApi.getList({ page, pageEntityCount: pageSize, experienceFilter: listFilter }, signal),
  })
  const { data: list, total: totalCount, reload: loadList } = infiniteList

  const { data: clientSelection } = useBusinessData(businessKey('clients', 'selection'), ({ signal }) => clientsApi.getSelectionList(signal), [])
  const clientOptions: ComboboxOption[] = clientSelection.map(c => ({ value: c.clientId, label: truncate(c.name, 30) }))
  const { data: requestSelection } = useBusinessData(businessKey('requests', 'selection'), ({ signal }) => requestsApi.getSelectionList(signal), [])
  const requestOptions: ComboboxOption[] = requestSelection.map(r => ({ value: r.requestId, label: `${truncate(r.requestTitle, 30)} - ${truncate(r.clientName, 30)}` }))
  const { data: workerSelection } = useBusinessData(businessKey('workers', 'selection', true), ({ signal }) => workersApi.getWorkerDTOList(true, signal), [])
  const workerOptions: ComboboxOption[] = workerSelection.map(w => ({ value: w.id, label: w.isArchive ? `${w.name} (удалён)` : w.name }))

  const allSelected = list.length > 0 && list.every(r => selectedIds.has(r.experienceId))

  const handleHeaderCheckbox = () => {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(list.map(r => r.experienceId)))
    }
  }

  const handleRowCheckbox = (experienceId: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(experienceId)) {
        next.delete(experienceId)
      } else {
        next.add(experienceId)
      }
      return next
    })
  }

  const handleRowClick = (item: ExperienceListElementDTO) => {
    open('experiences', item.experienceId, 'Список выездов')
  }

  const handleApplyFilters = () => {
    setFiltersOpen(false)
  }

  const handleClearFilters = () => {
    setFilterGarant('')
    setFilterSubcontractWork('')
    setFilterIsWorkDone('')
    setFilterIsTaskAccepted('')
    setFilterReportState('')
    setFilterHasReport('')
    setFilterAdditionalWork('')
    setFilterDifficulties([])
    setAssessmentFilter(undefined)
    setAssessmentReasons([])
    setFilterFromDate('')
    setFilterToDate('')
    setFilterClientId(null)
    setFilterClientName('')
    setFilterRequestId(null)
    setFilterRequestTitle('')
    setFilterWorkerId(null)
    setFilterWorkerName('')
  }

  const handleSaveReview = async (payload: UpsertReportReviewPayload) => {
    setSaving(true)
    try {
      await reportsApi.upsertReview({
        ...payload,
        experienceId: experience?.experienceId || 0,
      })
    } finally {
      setSaving(false)
    }
  }

  const handleSaveExperience = async (payload: UpdateExperiencePayload) => {
    const updated = await experiencesApi.updateExperience(payload)
    setExperience(updated)
  }

  const handleExport = (format: 'pdf' | 'doc' | 'xlsx') => {
    const reportId = report?.reportId
    if (!reportId) return
    reportsApi.exportReport(reportId, format).catch(err =>
      toast.error(err instanceof Error ? err.message : 'Ошибка при экспорте')
    )
  }

  const handleReschedule = async () => {
    if (!experience || !newDate) return
    setRescheduling(true)
    try {
      await experiencesApi.updateExperience({
        experienceId: experience.experienceId,
        date: format(newDate, 'yyyy-MM-dd'),
      })
      setExperience(prev => prev ? { ...prev, date: newDate.toISOString() } : null)
      setRescheduleOpen(false)
    } catch (err) {
      console.error('Failed to reschedule', err)
    } finally {
      setRescheduling(false)
    }
  }

  const workerIds = experience
    ? [...new Set([
        ...(experience.workers?.map(w => w.workerId) || []),
      ])]
    : []

  const clientName = experience?.request?.client?.name || ''
  const dateStr = experience ? format(new Date(experience.date), 'd MMMM', { locale: ru }) : ''
  const timeStr = experience?.timeStart
    ? new Date(experience.timeStart).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    : ''

  const handleRemind = async () => {
    setSendingRemind(true)
    try {
      await notificationsApi.sendToWorkers(
        workerIds,
        'Напоминание',
        `Выезд к клиенту ${clientName} на ${dateStr} в ${timeStr}`,
      )
    } finally {
      setSendingRemind(false)
    }
  }

  const hasReport = !!report
  const isReportAccepted = review?.status === 'Approved'
  const showRepeat = !hasReport || (review != null && !isReportAccepted)

  const handleRepeat = async () => {
    setSendingRepeat(true)
    try {
      if (!hasReport) {
        await notificationsApi.sendToWorkers(
          workerIds,
          'Напоминание',
          `Не забудьте отправить отчёт по выезду к клиенту ${clientName} на ${dateStr}`,
        )
      } else {
        await notificationsApi.sendToWorkers(
          workerIds,
          'Требуются правки',
          `Отчёт по выезду к клиенту ${clientName} на ${dateStr} отправлен на доработку. Внесите правки.`,
        )
      }
    } finally {
      setSendingRepeat(false)
    }
  }

  const handleSendCustom = async () => {
    if (!customMessage.trim()) return
    setSendingCustom(true)
    try {
      await notificationsApi.sendToWorkers(
        workerIds,
        'Уведомление',
        customMessage.trim(),
        customRedirect ? { route: `/experiences/${experience?.experienceId}` } : undefined,
      )
      setCustomOpen(false)
      setCustomMessage('')
      setCustomRedirect(false)
    } finally {
      setSendingCustom(false)
    }
  }

  /* ─── Detail view ─── */
  if (id) {
    if (loading) {
      return <div className="loading">Загрузка...</div>
    }

    if (!experience) {
      return <div className="loading">Выезд не найден</div>
    }

    return (
      <div className="experience-page">
        <div className="page-header">
          <button className="back-btn" onClick={() => navigate(-1)}>
            ← Назад
          </button>
          <h1 className="page-title">Выезд #{experience.experienceId}</h1>
          <EntityChatButton kind="experience" entityId={experience.experienceId} />
        </div>

        <div className="experience-layout">
          <div className="experience-left">
            <Card title="Отчёт">
              {report ? (
                <ReportBlock report={report} workers={experience.workers} experienceDate={experience.date} defaultOpen />
              ) : (
                <p style={{ color: 'var(--text-secondary)', padding: 16, textAlign: 'center' }}>
                  Отчёт не предоставлен
                </p>
              )}
            </Card>

            <Card title="Информация о выезде">
              <ExperienceInfo experience={experience} hasReport={!!report} onSave={handleSaveExperience} />
            </Card>
          </div>

          <div className="experience-right">
            <Card title="Оценка">
              {canAssessWork && (
                <WorkAssessmentForm key={experience.experienceId} experienceId={experience.experienceId} workers={experience.workers} />
              )}
              <h3 className="work-assessment-report-title">Оценка отчёта</h3>
              {report ? (
                <ReportEvaluation
                  report={report}
                  experienceId={experience?.experienceId || 0}
                  existingReview={review}
                  onSave={handleSaveReview}
                  saving={saving}
                />
              ) : (
                <p style={{ color: 'var(--text-secondary)', padding: 16, textAlign: 'center' }}>
                  Нет отчёта для оценки
                </p>
              )}
            </Card>

            <Card title="Уведомления" noPadding>
              <div className="action-buttons">
                {!hasReport && (
                  <>
                    <div style={{ position: 'relative' }}>
                      <Button variant="secondary" style={{ width: '100%' }} onClick={() => setRescheduleOpen(v => !v)}>
                        Перенести
                      </Button>
                      {rescheduleOpen && (
                        <div className="reschedule-popover" ref={calendarRef}>
                          <DayPicker
                            mode="single"
                            selected={newDate || undefined}
                            onSelect={(d) => { setNewDate(d || null) }}
                            locale={ru}
                            weekStartsOn={1}
                          />
                          <div style={{ padding: '8px 12px 12px', borderTop: '1px solid var(--border)' }}>
                            <Button
                              size="sm"
                              disabled={!newDate || rescheduling}
                              onClick={handleReschedule}
                              style={{ width: '100%' }}
                            >
                              {rescheduling ? '...' : `Перенести на ${newDate ? format(newDate, 'd MMM', { locale: ru }) : ''}`}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                    <Button
                      variant="secondary"
                      style={{ width: '100%' }}
                      onClick={handleRemind}
                      disabled={sendingRemind}
                    >
                      {sendingRemind ? 'Отправка...' : 'Напомнить'}
                    </Button>
                  </>
                )}
                {showRepeat && (
                  <Button
                    variant="secondary"
                    style={{ width: '100%' }}
                    onClick={handleRepeat}
                    disabled={sendingRepeat}
                  >
                    {sendingRepeat ? 'Отправка...' : 'Повторное уведомление'}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  style={{ width: '100%' }}
                  onClick={() => setCustomOpen(true)}
                >
                  Кастомное уведомление
                </Button>
              </div>
            </Card>

            <Card title="Экспорт" noPadding>
              <div className="action-buttons">
                <Button
                  variant="secondary"
                  style={{ width: '100%' }}
                  onClick={() => handleExport('pdf')}
                >
                  Экспорт в PDF
                </Button>
                <Button
                  variant="secondary"
                  style={{ width: '100%' }}
                  onClick={() => handleExport('doc')}
                >
                  Экспорт в DOC
                </Button>
                <Button
                  variant="secondary"
                  style={{ width: '100%' }}
                  onClick={() => handleExport('xlsx')}
                >
                  Экспорт в Excel
                </Button>
              </div>
            </Card>
          </div>
        </div>

        <Modal open={customOpen} onClose={() => setCustomOpen(false)} title="Кастомное уведомление">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <textarea
              className="evaluation-textarea"
              rows={5}
              value={customMessage}
              onChange={e => setCustomMessage(e.target.value)}
              placeholder="Введите текст уведомления..."
            />
            <label className="custom-notif-radio">
              <input
                type="checkbox"
                checked={customRedirect}
                onChange={e => setCustomRedirect(e.target.checked)}
              />
              <span>Сразу перенаправлять на страницу выезда</span>
            </label>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <Button variant="ghost" onClick={() => setCustomOpen(false)}>Отмена</Button>
              <Button onClick={handleSendCustom} disabled={!customMessage.trim() || sendingCustom}>
                {sendingCustom ? 'Отправка...' : 'Отправить'}
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    )
  }

  /* ─── List view ─── */
  const columns: Column<ExperienceListElementDTO>[] = [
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
          checked={selectedIds.has(item.experienceId)}
          onChange={() => handleRowCheckbox(item.experienceId)}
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
      key: 'workerList',
      label: 'Сотрудники',
      render: (item) => item.workerList || '—',
    },
    {
      key: 'workPlan',
      label: 'План работ',
      render: (item) => item.workPlan,
    },
    {
      key: 'doneWork',
      label: 'Выполненная работа',
      render: (item) => item.doneWork || '—',
    },
    {
      key: 'reportState',
      label: 'Статус отчёта',
      render: (item) => <Badge state={item.reportState} />,
    },
  ]

  const filterContent = (
    <div className="client-filters-body">
      <label className="filter-field">
        <span>Гарантия</span>
        <select className="filter-select" aria-label="Гарантия" value={subcontractFilterActive ? 'true' : filterGarant}
          disabled={subcontractFilterActive} onChange={e => setFilterGarant(e.target.value)}>
          {triStateOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span>Подрядные работы</span>
        <select className="filter-select" aria-label="Подрядные работы" value={filterSubcontractWork}
          onChange={e => setFilterSubcontractWork(e.target.value)}>
          {triStateOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      <label className="filter-field">
        <span>Работа выполнена</span>
        <select className="filter-select" value={filterIsWorkDone} onChange={e => setFilterIsWorkDone(e.target.value)}>
          {triStateOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span>Задача принята</span>
        <select className="filter-select" value={filterIsTaskAccepted} onChange={e => setFilterIsTaskAccepted(e.target.value)}>
          {triStateOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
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
          onChange={val => { setFilterClientId(val ? Number(val) : null); const opt = clientOptions.find(o => o.value === val); setFilterClientName(opt ? opt.label : '') }}
          placeholder="Выберите клиента"
        />
      </label>
      <label className="filter-field">
        <span>Заявка</span>
        <Combobox
          options={requestOptions}
          value={filterRequestId ?? ''}
          onChange={val => {
            setFilterRequestId(val ? Number(val) : null)
            const opt = requestOptions.find(o => o.value === val)
            setFilterRequestTitle(opt ? opt.label : '')
          }}
          placeholder="Выберите заявку"
        />
      </label>
      <label className="filter-field">
        <span>Сотрудник</span>
        <Combobox
          options={workerOptions}
          value={filterWorkerId ?? ''}
          onChange={val => {
            setFilterWorkerId(val ? Number(val) : null)
            const opt = workerOptions.find(o => o.value === val)
            setFilterWorkerName(opt ? opt.label : '')
          }}
          placeholder="Выберите сотрудника"
        />
      </label>
      <div className="filter-separator" />
      <label className="filter-field">
        <span>Наличие отчёта</span>
        <select className="filter-select" value={filterHasReport} onChange={e => setFilterHasReport(e.target.value)}>
          {reportPresenceOptions.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        <span>Статус отчёта</span>
        <select className="filter-select" value={filterReportState} onChange={e => setFilterReportState(e.target.value === '' ? '' : Number(e.target.value))}>
          <option value="">Все</option>
          {Object.entries(reportStateLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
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
      {canAssessWork && (
        <>
          <div className="filter-field">
            <label htmlFor={assessmentFilterId}><span>Оценка работы</span></label>
            <select
              id={assessmentFilterId}
              className="filter-select"
              value={assessmentFilter ?? ''}
              onChange={event => {
                const selected = Number(event.target.value) as WorkAssessmentFilter
                setAssessmentFilter(event.target.value === '' ? undefined : selected)
                if (selected !== WorkAssessmentFilter.HasRemarks) setAssessmentReasons([])
              }}
            >
              <option value="">Все</option>
              <option value={WorkAssessmentFilter.Unassessed}>Без оценки</option>
              <option value={WorkAssessmentFilter.NoRemarks}>Замечаний нет</option>
              <option value={WorkAssessmentFilter.HasRemarks}>Есть замечания</option>
            </select>
          </div>
          {assessmentFilter === WorkAssessmentFilter.HasRemarks && (
            <div className="filter-field">
              <label htmlFor={assessmentReasonsId}><span>Причины замечаний</span></label>
              <MultiSelect
                id={assessmentReasonsId}
                options={WORK_ASSESSMENT_REASON_OPTIONS}
                values={assessmentReasons}
                onChange={values => setAssessmentReasons(
                  WORK_ASSESSMENT_REASON_OPTIONS.map(option => option.value).filter(value => values.includes(value))
                )}
                placeholder="Все причины"
              />
            </div>
          )}
        </>
      )}
      <div className="filter-field">
        <label htmlFor={difficultyFilterId}><span>Категория сложности</span></label>
        <MultiSelect
          id={difficultyFilterId}
          options={difficultyFilterOptions}
          values={filterDifficulties}
          onChange={values => setFilterDifficulties(
            difficultyFilterOptions.map(option => option.value).filter(value => values.includes(value))
          )}
          placeholder="Все категории"
        />
      </div>
      <div className="filter-actions">
        <Button variant="ghost" onClick={handleClearFilters}>Сбросить</Button>
        <Button onClick={handleApplyFilters}>Применить</Button>
      </div>
    </div>
  )

  const selectedCount = selectedIds.size

  return (
    <div className="experience-page experience-page-list">
      <div className="clients-toolbar">
        <div className="search-bar">
          <input
            type="text"
            className="search-input"
            placeholder="Поиск выездов..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <Select
            options={searchModeOptions}
            value={String(searchMode)}
            onChange={e => setSearchMode(Number(e.target.value))}
          />
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            + Новый
          </Button>
          <Button variant="secondary" onClick={() => setFiltersOpen(true)}>
            Фильтры
          </Button>
          {filterRequestId ? (
            <span className="active-filter-chip">
              Заявка: {filterRequestTitle}
              <button className="active-filter-clear" onClick={() => { setFilterRequestId(null); setFilterRequestTitle(''); navigate('/experiences') }}>✕</button>
            </span>
          ) : filterClientId ? (
            <span className="active-filter-chip">
              Клиент: {filterClientName || `#${filterClientId}`}
              <button className="active-filter-clear" onClick={() => { setFilterClientId(null); setFilterClientName(''); navigate('/experiences') }}>✕</button>
            </span>
          ) : null}
          {filterWorkerId && (
            <span className="active-filter-chip">
              Сотрудник: {filterWorkerName || `#${filterWorkerId}`}
              <button className="active-filter-clear" onClick={() => { setFilterWorkerId(null); setFilterWorkerName('') }}>✕</button>
            </span>
          )}
        </div>
      </div>

      <div className="clients-table-area">
        <div className="clients-table-header-bar">
          <div className="pagination-info">
            {totalCount > 0 ? `${list.length} из ${totalCount}` : '0 из 0'}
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
          data={list}
          keyExtractor={r => r.experienceId}
          emptyMessage={infiniteList.loading ? 'Загрузка…' : infiniteList.error ? 'Не удалось загрузить список' : 'Выезды не найдены'}
          onRowClick={handleRowClick}
          getRowClassName={item => reportStateRowClass(item.reportState)}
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

      <ExperienceApplyModal
        selectedIds={selectedIds}
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        onDone={() => { setApplyOpen(false); setSelectedIds(new Set()); loadList() }}
      />

      <CreateExperienceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          open('experiences', id, 'Список выездов')
          loadList()
        }}
      />
    </div>
  )
}
