import { useBusinessData } from '../queries/useBusinessData'
import { businessKey } from '../queries/keys'
import { useState, useEffect, useId, useRef } from 'react'
import { addDays, format } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import { DayPicker } from 'react-day-picker'
import { useNavigate } from 'react-router-dom'
import 'react-day-picker/style.css'
import { experiencesApi, workersApi } from '../api'
import type { ExperiencePlanTableDTO, Worker, WorkerSkip, WorkerSkipReason } from '../api'
import { Table, Card, Button, Badge, Combobox } from '../components/ui'
import type { Column, ComboboxOption } from '../components/ui'
import { ExperienceModal } from '../components/experience'
import CreateExperienceModal from '../components/create/CreateExperienceModal'
import { usePreferences } from '../contexts/PreferencesContext'
import './PlanPage.css'

function getDefaultDate(): Date {
  const now = new Date()
  const ekb = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Yekaterinburg' }))
  const day = ekb.getDay()
  const hour = ekb.getHours()
  const isWeekend = day === 0 || day === 6
  if (isWeekend) {
    const monday = new Date(ekb)
    const daysUntilMonday = day === 0 ? 1 : 2
    monday.setDate(ekb.getDate() + daysUntilMonday)
    return monday
  }
  if (hour >= 18) {
    const tomorrow = new Date(ekb)
    tomorrow.setDate(ekb.getDate() + 1)
    return tomorrow
  }
  return ekb
}

const skipReasonOptions: { value: WorkerSkipReason; label: string }[] = [
  { value: 'Sick', label: 'Болезнь' },
  { value: 'Vacation', label: 'Отпуск' },
  { value: 'PersonalHoliday', label: 'Личный праздник' },
]

export default function PlanPage() {
  const [date, setDate] = useState(getDefaultDate)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [descriptionsExpanded, setDescriptionsExpanded] = useState(false)
  const visitsTableId = useId()
  const calendarRef = useRef<HTMLDivElement>(null)
  const [manualOrderByDate, setManualOrderByDate] = useState<Record<string, number[]>>({})
  const [assignments, setAssignments] = useState<Record<number, number>>({})
  const [skipReasons, setSkipReasons] = useState<Record<number, WorkerSkipReason>>({})
  const [saving, setSaving] = useState<Record<number, boolean>>({})
  const [modalExpId, setModalExpId] = useState<number | null>(null)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const navigate = useNavigate()
  const { getDisplayMode } = usePreferences()

  const shiftDate = (days: number) => {
    setDate(currentDate => addDays(currentDate, days))
    setCalendarOpen(false)
  }

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setCalendarOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])



  const formatDateParam = (d: Date) => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  const dateStr = formatDateParam(date)
  const { data: defaultExperiences, loading: experiencesLoading, refetch: refreshExperiences } = useBusinessData<ExperiencePlanTableDTO[]>(
    businessKey('plan', 'experiences', dateStr), ({ signal }) => experiencesApi.getPlanList(dateStr, signal), [])
  const manualOrder = manualOrderByDate[dateStr]
  const positions = new Map(manualOrder?.map((id, index) => [id, index]))
  const experiences = manualOrder
    ? [...defaultExperiences].sort((a, b) =>
        (positions.get(a.experienceId) ?? manualOrder.length) - (positions.get(b.experienceId) ?? manualOrder.length))
    : defaultExperiences
  const { data: freeWorkers, loading: freeLoading, refetch: refreshWorkers } = useBusinessData<Worker[]>(
    businessKey('plan', 'freeWorkers', dateStr), ({ signal }) => workersApi.getFreeWorkersByDate(dateStr, signal), [])
  const { data: workerSkips, loading: skipsLoading, refetch: refreshSkips } = useBusinessData<WorkerSkip[]>(
    businessKey('plan', 'skips', dateStr), ({ signal }) => workersApi.getWorkerSkips(dateStr, signal), [])
  const workersLoading = freeLoading || skipsLoading
  const loadData = () => Promise.all([refreshExperiences(), refreshWorkers(), refreshSkips()])

  const handleAssignWorker = async (workerId: number, experienceId: number) => {
    setSaving(prev => ({ ...prev, [workerId]: true }))
    try {
      const exp = await experiencesApi.getExperience(experienceId)
      const currentIds = exp.workers.map(w => w.workerId)
      await experiencesApi.updateExperience({
        experienceId,
        workersId: [...currentIds, workerId],
      })


    } catch (err) {
      console.error('Failed to assign worker', err)
    } finally {
      setSaving(prev => ({ ...prev, [workerId]: false }))
    }
  }

  const handleSaveSkip = async (workerId: number) => {
    const reason = skipReasons[workerId]
    if (!reason) return
    setSaving(prev => ({ ...prev, [workerId]: true }))
    try {
      await workersApi.createWorkerSkip({ workerId, date: formatDateParam(date), workerSkipReason: reason })
      await loadData()
    } catch (err) {
      console.error('Failed to save skip', err)
    } finally {
      setSaving(prev => ({ ...prev, [workerId]: false }))
    }
  }

  const handleRemoveSkip = async (workerId: number) => {
    setSaving(prev => ({ ...prev, [workerId]: true }))
    try {
      await workersApi.deleteWorkerSkip(workerId, formatDateParam(date))
      await loadData()
    } catch (err) {
      console.error('Failed to remove skip', err)
    } finally {
      setSaving(prev => ({ ...prev, [workerId]: false }))
    }
  }

  const columns: Column<ExperiencePlanTableDTO>[] = [
    {
      key: 'clientName',
      label: 'Клиент',
      render: item => <strong>{item.clientName}</strong>,
    },
    {
      key: 'startTime',
      label: 'Время',
      render: item => item.startTime ? new Date(item.startTime).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '—',
    },
    {
      key: 'workerList',
      label: 'Сотрудники',
      render: item => item.workerList || '—',
    },
    {
      key: 'reasonRequest',
      label: 'Заявка',
      render: item => item.reasonRequest,
    },
    {
      key: 'workPlan',
      label: 'План работ',
      render: item => item.workPlan,
    },
    {
      key: 'reportState',
      label: 'Статус',
      render: item => <Badge state={item.reportState} />,
    },
  ]

  const experienceOptions: ComboboxOption[] = experiences.map(exp => ({
    value: exp.experienceId,
    label: exp.clientName,
    sublabel: exp.workPlan ? `${exp.workPlan.slice(0, 50)}${exp.workPlan.length > 50 ? '…' : ''}` : '',
    meta: exp.startTime ? new Date(exp.startTime).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : new Date(exp.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }),
  }))

  const handleReorder = (fromIndex: number, toIndex: number) => {
    const nextOrder = experiences.map(exp => exp.experienceId)
    const [moved] = nextOrder.splice(fromIndex, 1)
    nextOrder.splice(toIndex, 0, moved)
    setManualOrderByDate(prev => ({ ...prev, [dateStr]: nextOrder }))
  }

  const handleRowClick = (exp: ExperiencePlanTableDTO) => {
    const mode = getDisplayMode('experiences')
    if (mode === 'page') {
      navigate(`/experiences/${exp.experienceId}`)
    } else {
      setModalExpId(exp.experienceId)
    }
  }

  const hasSkip = (workerId: number) => workerSkips.some(s => s.workerId === workerId)

  return (
    <div className="plan-page">
      <div className="page-header">
        <h1 className="page-title">План</h1>
        <div className="page-header-actions">
          <Button onClick={() => setCreateModalOpen(true)}>
            + Выезд
          </Button>
          <div className="datepicker-container" ref={calendarRef}>
            <button
              type="button"
              className="date-picker-btn date-picker-arrow"
              aria-label="Предыдущий день"
              onClick={() => shiftDate(-1)}
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              className="date-picker-btn"
              aria-expanded={calendarOpen}
              onClick={() => setCalendarOpen(v => !v)}
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              {format(date, 'EEEE, d MMMM yyyy', { locale: ru })}
            </button>
            <button
              type="button"
              className="date-picker-btn date-picker-arrow"
              aria-label="Следующий день"
              onClick={() => shiftDate(1)}
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
            {calendarOpen && (
              <div className="datepicker-popover">
                <DayPicker
                  mode="single"
                  defaultMonth={date}
                  selected={date}
                  onSelect={(d) => { if (d) { setDate(d); setCalendarOpen(false) } }}
                  locale={ru}
                  weekStartsOn={1}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <CreateExperienceModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        defaultDate={formatDateParam(date)}
        onCreated={(id) => { loadData(); setCreateModalOpen(false); setModalExpId(id) }}
      />

      <Card
        title={`Выезды на ${date.toLocaleDateString('ru-RU')}`}
        noPadding
        actions={
          <Button type="button" variant="secondary" size="sm" className="plan-description-toggle"
            aria-expanded={descriptionsExpanded} aria-controls={visitsTableId}
            disabled={experiencesLoading || experiences.length === 0}
            onClick={() => setDescriptionsExpanded(expanded => !expanded)}>
            {descriptionsExpanded ? 'Скрыть описание' : 'Раскрыть описание'}
          </Button>
        }
      >
        <div id={visitsTableId} className={descriptionsExpanded ? 'plan-visits-expanded' : undefined}>
          {experiencesLoading ? (
            <div className="loading">Загрузка...</div>
          ) : (
            <Table
              columns={columns}
              data={experiences}
              keyExtractor={e => e.experienceId}
              onReorder={handleReorder}
              onDropWorker={(expId, wId) => handleAssignWorker(wId, expId)}
              onRowClick={handleRowClick}
              emptyMessage="На выбранную дату выездов нет"
            />
          )}
        </div>
      </Card>

      <Card
        title="Сотрудники без назначения"
        actions={
          <Button variant="secondary" size="sm" onClick={() => loadData()} disabled={workersLoading}>
            {workersLoading ? 'Загрузка...' : 'Обновить'}
          </Button>
        }
      >
        {workersLoading ? (
          <div className="loading">Загрузка...</div>
        ) : freeWorkers.length === 0 ? (
          <div className="loading">Все сотрудники назначены</div>
        ) : (
          <div className="free-workers-table">
            <div className="table-header-row">
              <span className="th-worker">Сотрудник</span>
              <span className="th-action">Причина</span>
              <span className="th-action">Назначить на выезд</span>
            </div>
            {freeWorkers.map(worker => {
              const skip = hasSkip(worker.workerId)
              return (
                <div
                  key={worker.workerId}
                  className="worker-row"
                  draggable={!hasSkip(worker.workerId)}
                  onDragStart={e => {
                    e.dataTransfer.setData('workerId', String(worker.workerId))
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                >
                  <span className="worker-name">{worker.name}</span>

                  <div className="worker-action">
                    {skip ? (
                      <span className="skip-badge" data-reason={workerSkips.find(s => s.workerId === worker.workerId)?.skipReason}>
                        {workerSkips.find(s => s.workerId === worker.workerId)?.skipReason === 0 ? 'Болезнь' :
                         workerSkips.find(s => s.workerId === worker.workerId)?.skipReason === 1 ? 'Отпуск' :
                         workerSkips.find(s => s.workerId === worker.workerId)?.skipReason === 2 ? 'Личный праздник' : 'Причина'}
                      </span>
                    ) : (
                      <div className="skip-input-group">
                        <select
                          className="ui-select"
                          value={skipReasons[worker.workerId] || ''}
                          onChange={e => setSkipReasons(prev => ({ ...prev, [worker.workerId]: e.target.value as WorkerSkipReason }))}
                        >
                          <option value="" disabled>Выберите причину</option>
                          {skipReasonOptions.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                        <Button
                          size="sm"
                          disabled={!skipReasons[worker.workerId] || saving[worker.workerId]}
                          onClick={() => handleSaveSkip(worker.workerId)}
                        >
                          {saving[worker.workerId] ? '...' : 'Сохранить'}
                        </Button>
                      </div>
                    )}
                    {skip && (
                      <Button variant="ghost" size="sm" onClick={() => handleRemoveSkip(worker.workerId)}>
                        ✕
                      </Button>
                    )}
                  </div>

                  <div className="worker-action">
                    {!skip && (
                      <div className="skip-input-group">
                        <Combobox
                          options={experienceOptions}
                          value={assignments[worker.workerId] || ''}
                          onChange={v => setAssignments(prev => ({ ...prev, [worker.workerId]: Number(v) }))}
                          placeholder="Выберите выезд"
                          disabled={saving[worker.workerId]}
                        />
                        <Button
                          size="sm"
                          disabled={!assignments[worker.workerId] || saving[worker.workerId]}
                          onClick={() => handleAssignWorker(worker.workerId, assignments[worker.workerId])}
                        >
                          {saving[worker.workerId] ? '...' : 'Назначить'}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <ExperienceModal
        experienceId={modalExpId}
        sourceTitle="План"
        onClose={() => setModalExpId(null)}
        onSaved={() => { void loadData() }}
        onDeleted={() => { void loadData() }}
      />
    </div>
  )
}
