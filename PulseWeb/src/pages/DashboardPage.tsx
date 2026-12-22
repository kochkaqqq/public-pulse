import { useState } from 'react'
import DatePicker from 'react-datepicker'
import { endOfMonth, format, startOfMonth, subMonths } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import { Link } from 'react-router-dom'
import { EXPERIENCE_DIFFICULTY_OPTIONS, statsApi, workersApi } from '../api'
import { canManageWorkAssessments, WorkAssessmentFilter } from '../api/experiences'
import type { WorkerDashboardBonus, WorkerDashboardStats } from '../api/stats'
import Combobox from '../components/ui/Combobox'
import { useAuth } from '../contexts/AuthContext'
import { useTabs } from '../contexts/TabsContext'
import { businessKey } from '../queries/keys'
import { useBusinessData } from '../queries/useBusinessData'
import 'react-datepicker/dist/react-datepicker.css'
import './DashboardPage.css'

type Period = { from: Date; to: Date; mode: 'months' | 'dates' }
type Slice = { label: string; count: number; color: string; to: string }

const numbers = new Intl.NumberFormat('ru-RU')
const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 })
const pointsPlural = new Intl.PluralRules('ru-RU')
const pointLabels: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'балл', few: 'балла', many: 'баллов' }
const percentages = new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 1 })
const difficultyColors = ['#64748b', '#7399e8', '#6366f1', '#8653cb', '#bf589a']
const presets = [
  { label: 'Этот месяц', offset: 0, length: 1 },
  { label: 'Прошлый месяц', offset: 1, length: 1 },
  { label: 'Последние 3 месяца', offset: 0, length: 3 },
]

function monthPeriod(offset = 0, length = 1): Period {
  const lastMonth = subMonths(new Date(), offset)
  return { from: startOfMonth(subMonths(lastMonth, length - 1)), to: endOfMonth(lastMonth), mode: 'months' }
}

function dateParam(date: Date) {
  return format(date, 'yyyy-MM-dd')
}

function formatDuration(minutes: number) {
  const rounded = Math.round(minutes)
  const hours = Math.floor(rounded / 60)
  return `${numbers.format(hours)} ч ${rounded % 60} мин`
}

export default function DashboardPage() {
  const { user } = useAuth()

  return (
    <div className="dash-page">
      <header className="dash-header">
        <h1>Дашборд</h1>
        <p>Статистика выездов сотрудников</p>
      </header>
      {canManageWorkAssessments(user?.roles) ? <WorkerDashboard />
        : <DashboardMessage>Статистика сотрудников доступна руководителям и администраторам.</DashboardMessage>}
    </div>
  )
}

function WorkerDashboard() {
  const [selection, setSelection] = useState<string | number | null>(null)
  const [period, setPeriod] = useState(() => monthPeriod())
  const workers = useBusinessData(businessKey('workers', 'selection', true),
    ({ signal }) => workersApi.getWorkerDTOList(true, signal), [])
  const workerOptions = workers.data.map(worker => ({
    value: worker.id, label: worker.isArchive ? `${worker.name} (архив)` : worker.name,
  }))
  const workerId = selection ?? workers.data.find(worker => !worker.isArchive)?.id ?? ''
  const from = dateParam(period.from)
  const to = dateParam(period.to)
  const stats = useBusinessData<WorkerDashboardStats | null>(businessKey('dashboard', 'worker', workerId, from, to),
    ({ signal }) => statsApi.getWorkerDashboard(Number(workerId), from, to, signal), null, Boolean(workerId))

  function selectPeriodMode(mode: Period['mode']) {
    setPeriod(current => mode === 'months'
      ? { from: startOfMonth(current.from), to: endOfMonth(current.to), mode }
      : { ...current, mode })
  }

  function selectDate(bound: 'from' | 'to', date: Date | null) {
    if (!date) return
    setPeriod(current => {
      const months = current.mode === 'months'
      if (bound === 'from') {
        const from = months ? startOfMonth(date) : date
        return { ...current, from, to: from > current.to ? (months ? endOfMonth(date) : date) : current.to }
      }
      const to = months ? endOfMonth(date) : date
      return { ...current, to, from: to < current.from ? (months ? startOfMonth(date) : date) : current.from }
    })
  }

  const pickerProps = {
    locale: ru,
    showMonthYearPicker: period.mode === 'months',
    dateFormat: period.mode === 'months' ? 'LLLL yyyy' : 'dd.MM.yyyy',
    autoComplete: 'off',
    showIcon: true,
    toggleCalendarOnIconClick: true,
    previousMonthAriaLabel: 'Предыдущий месяц',
    nextMonthAriaLabel: 'Следующий месяц',
    previousYearAriaLabel: 'Предыдущий год',
    nextYearAriaLabel: 'Следующий год',
    popperPlacement: 'bottom-start' as const,
    calendarClassName: 'dash-calendar',
  }

  return (
    <>
      <section className="dash-filters" aria-label="Фильтры статистики">
        <div className="dash-worker" role="group" aria-labelledby="dash-worker-label">
          <span className="dash-label" id="dash-worker-label">Сотрудник</span>
          <Combobox options={workerOptions} value={workerId} onChange={setSelection}
            placeholder={workers.loading ? 'Загрузка…' : 'Выберите сотрудника'} disabled={!workerOptions.length} />
        </div>
        <div className="dash-period" role="group" aria-label="Период">
          <div className="dash-period-header">
            <span className="dash-label">Период</span>
            <div className="dash-mode" role="group" aria-label="Единица выбора периода">
              <button type="button" aria-pressed={period.mode === 'months'} onClick={() => selectPeriodMode('months')}>Месяцы</button>
              <button type="button" aria-pressed={period.mode === 'dates'} onClick={() => selectPeriodMode('dates')}>Даты</button>
            </div>
          </div>
          <div className="dash-range">
            <div>
              <DatePicker {...pickerProps} selected={period.from} onChange={(date: Date | null) => selectDate('from', date)}
                ariaLabelledBy="dash-from-label" />
              <span className="dash-visually-hidden" id="dash-from-label">Начало периода</span>
            </div>
            <span className="dash-range-divider" aria-hidden="true">–</span>
            <div>
              <DatePicker {...pickerProps} selected={period.to} onChange={(date: Date | null) => selectDate('to', date)}
                ariaLabelledBy="dash-to-label" />
              <span className="dash-visually-hidden" id="dash-to-label">Конец периода</span>
            </div>
          </div>
          <div className="dash-presets" role="group" aria-label="Быстрый выбор периода">
            {presets.map(({ label, offset, length }) => {
              const preset = monthPeriod(offset, length)
              return <button key={label} type="button"
                aria-pressed={period.mode === 'months' && from === dateParam(preset.from) && to === dateParam(preset.to)}
                onClick={() => setPeriod(preset)}>{label}</button>
            })}
          </div>
        </div>
      </section>

      {workers.isError ? <DashboardMessage retry={() => void workers.refetch()}>Не удалось загрузить сотрудников.</DashboardMessage>
        : workers.loading || stats.loading ? <DashboardMessage>Загружаем статистику…</DashboardMessage>
        : stats.isError ? <DashboardMessage retry={() => void stats.refetch()}>Не удалось загрузить статистику.</DashboardMessage>
        : stats.data ? <DashboardResults data={stats.data} visitScope={{
          workerId: String(workerId),
          workerName: workerOptions.find(option => option.value === workerId)?.label ?? '',
          fromDate: from,
          toDate: to,
        }} />
        : <DashboardMessage>{workerOptions.length ? 'Выберите сотрудника, чтобы увидеть статистику.' : 'В списке пока нет сотрудников.'}</DashboardMessage>}
    </>
  )
}

function DashboardMessage({ children, retry }: { children: string; retry?: () => void }) {
  return (
    <div className="dash-message" role="status">
      <p>{children}</p>
      {retry && <button type="button" onClick={retry}>Повторить</button>}
    </div>
  )
}

function DashboardResults({ data, visitScope }: {
  data: WorkerDashboardStats
  visitScope: { workerId: string; workerName: string; fromDate: string; toDate: string }
}) {
  const visits = (filter: 'workAssessment' | 'difficulty' | 'hasReport', value: number | boolean | 'unspecified') =>
    `/experiences?${new URLSearchParams({ ...visitScope, [filter]: String(value) })}`

  const quality = [
    { label: 'Без замечаний', count: data.cleanVisits, color: 'var(--dash-teal)', to: visits('workAssessment', WorkAssessmentFilter.NoRemarks) },
    { label: 'С замечаниями', count: data.visitsWithRemarks, color: 'var(--dash-amber)', to: visits('workAssessment', WorkAssessmentFilter.HasRemarks) },
    { label: 'Без оценки', count: data.unassessedVisits, color: 'var(--dash-muted)', to: visits('workAssessment', WorkAssessmentFilter.Unassessed) },
  ]
  const difficulty = EXPERIENCE_DIFFICULTY_OPTIONS.map(({ value, label }, index) => ({
    label, count: data.difficultyCounts[value] ?? 0, color: difficultyColors[index], to: visits('difficulty', value),
  }))
  const unknownDifficulty = data.totalVisits - difficulty.reduce((sum, slice) => sum + slice.count, 0)
  if (unknownDifficulty > 0) difficulty.push({
    label: 'Не указана', count: unknownDifficulty, color: 'var(--dash-muted)', to: visits('difficulty', 'unspecified'),
  })
  const reporting = [
    { label: 'С отчётом', count: data.visitsWithReports, color: 'var(--dash-teal)', to: visits('hasReport', true) },
    { label: 'Без отчёта', count: data.totalVisits - data.visitsWithReports, color: 'var(--dash-muted)', to: visits('hasReport', false) },
  ]

  return (
    <section className="dash-results" aria-label="Статистика за выбранный период">
      <dl className="dash-metrics">
        <div className="dash-metric">
          <dt>Всего выездов</dt>
          <dd>{numbers.format(data.totalVisits)}</dd>
        </div>
        <div className="dash-metric">
          <dt>Время в работе</dt>
          <dd>{formatDuration(data.workedMinutes)}</dd>
          <dd className="dash-metric-note">По завершённым записям времени</dd>
        </div>
        <div className="dash-metric dash-metric-failed">
          <dt>Провальные выезды</dt>
          <dd>{numbers.format(data.failedVisits)}</dd>
          <dd className="dash-metric-note">С замечаниями к сотруднику</dd>
        </div>
      </dl>

      {data.totalVisits > 0 ? (
        <div className="dash-charts">
          <DonutChart title="Качество работы" slices={quality} highlight={quality[0]} />
          <DonutChart title="Сложность работ" slices={difficulty}
            highlight={difficulty.reduce((largest, slice) => slice.count > largest.count ? slice : largest)} />
          <DonutChart title="Отчёты по выездам" slices={reporting} highlight={reporting[0]} />
        </div>
      ) : <DashboardMessage>За выбранный период выездов нет.</DashboardMessage>}
      {data.bonus && <BonusBreakdown bonus={data.bonus} />}
    </section>
  )
}

function BonusBreakdown({ bonus }: { bonus: WorkerDashboardBonus }) {
  const pointsLabel = pointLabels[pointsPlural.select(bonus.totalPoints)] ?? 'балла'

  return (
    <section className="dash-bonus" aria-labelledby="dash-bonus-title">
      <header>
        <h2 id="dash-bonus-title">Расчёт премии</h2>
        <p>Учитываются только выезды с оценкой «Без замечаний».</p>
      </header>
      <table className="dash-bonus-table" aria-labelledby="dash-bonus-title">
        <thead>
          <tr>
            <th scope="col">Сложность</th>
            <th scope="col">Выезды</th>
            <th scope="col">Баллы за выезд</th>
            <th scope="col">Всего баллов</th>
          </tr>
        </thead>
        <tbody>
          {bonus.rows.map(row => (
            <tr key={row.difficultyType}>
              <th scope="row">{EXPERIENCE_DIFFICULTY_OPTIONS.find(option => option.value === row.difficultyType)?.label}</th>
              <td>{numbers.format(row.visitCount)}</td>
              <td>{numbers.format(row.pointsPerVisit)}</td>
              <td>{numbers.format(row.points)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="dash-bonus-total">
        <span>{numbers.format(bonus.totalPoints)} {pointsLabel} × {rubles.format(bonus.rublesPerPoint)} =</span>{' '}
        <strong>{rubles.format(bonus.amountRubles)}</strong>
      </div>
    </section>
  )
}

function DonutChart({ title, slices, highlight }: { title: string; slices: Slice[]; highlight: Slice }) {
  const { openTab } = useTabs()
  const total = slices.reduce((sum, slice) => sum + slice.count, 0)
  let count = 0
  const segments = slices.filter(slice => slice.count > 0).map(slice => {
    const start = count
    count += slice.count
    return `${slice.color} ${start / total}turn ${count / total}turn`
  })

  return (
    <section className="dash-chart">
      <h2>{title}</h2>
      <div className="dash-donut" aria-hidden="true" style={{ background: `conic-gradient(${segments.join(', ')})` }}>
        <div className="dash-donut-center">
          <strong>{percentages.format(highlight.count / total)}</strong>
          <span>{highlight.label}</span>
        </div>
      </div>
      <ul className="dash-legend">
        {slices.map(slice => (
          <li key={slice.label}>
            <Link className="dash-legend-link" to={slice.to} onClick={event => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              openTab(slice.to, undefined, { resetContent: true })
            }}>
              <span className="dash-legend-dot" style={{ backgroundColor: slice.color }} aria-hidden="true" />
              <span className="dash-legend-label">{slice.label}</span>
              <strong>{numbers.format(slice.count)}</strong>
              <span className="dash-legend-share">{percentages.format(slice.count / total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
