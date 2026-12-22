import { useBusinessData } from '../queries/useBusinessData'
import { businessKey } from '../queries/keys'
import { useState, useEffect, useMemo } from 'react'
import { workersApi } from '../api'
import type { WorkerDTO, WorkerFinancialStats, WorkerExperienceStats, WorkerSkipStats, WorkerReviewStats } from '../api'
import Combobox from '../components/ui/Combobox'
import type { ComboboxOption } from '../components/ui/Combobox'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, ResponsiveContainer, CartesianGrid } from 'recharts'
import './WorkerStatsPage.css'

type StatTab = 'financial' | 'experience' | 'skips' | 'reviews'

const MONTH_NAMES = ['', 'Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']

const PIE_COLORS = ['var(--accent)', '#22c55e', '#ef4444', '#f59e0b', '#8b5cf6', '#ec4899']


interface CardData { label: string; value: string | number; color?: string }

function StatCard({ label, value, color }: CardData) {
  return (
    <div className="stats-card">
      <span className="stats-card-label">{label}</span>
      <span className="stats-card-value" style={color ? { color } : undefined}>{value}</span>
    </div>
  )
}

function formatMoney(n: number) { return Math.round(n).toLocaleString('ru-RU') + ' ₽' }
function formatMinutes(m: number) {
  const h = Math.floor(m / 60)
  const min = Math.round(m % 60)
  return h > 0 ? `${h}ч ${min}м` : `${min}м`
}

export default function WorkerStatsPage() {
  const [workerId, setWorkerId] = useState<number | string>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [tab, setTab] = useState<StatTab>('financial')


  const { data: workers } = useBusinessData<WorkerDTO[]>(businessKey('workers', 'selection', true), ({ signal }) => workersApi.getWorkerDTOList(true, signal), [])
  useEffect(() => { if (!workerId && workers.length) setWorkerId(workers[0].id) }, [workerId, workers])
  const workerOptions: ComboboxOption[] = useMemo(() => workers.map(w => ({ value: w.id, label: w.isArchive ? `${w.name} (удалён)` : w.name })), [workers])
  const { data: stats, loading } = useBusinessData<{
    financial: WorkerFinancialStats; experience: WorkerExperienceStats; skips: WorkerSkipStats; reviews: WorkerReviewStats
  } | null>(businessKey('workerStats', workerId, fromDate, toDate), async ({ signal }) => {
    const wid = Number(workerId), fd = fromDate || undefined, td = toDate || undefined
    const [financial, experience, skips, reviews] = await Promise.all([
      workersApi.getFinancialStats(wid, fd, td, signal), workersApi.getExperienceStats(wid, fd, td, signal),
      workersApi.getSkipStats(wid, fd, td, signal), workersApi.getReviewStats(wid, fd, td, signal),
    ])
    return { financial, experience, skips, reviews }
  }, null, !!workerId)
  const financial = stats?.financial, experience = stats?.experience, skips = stats?.skips, reviews = stats?.reviews

  const financialCards = useMemo((): CardData[] => {
    if (!financial) return []
    return [
      { label: 'Ставка (смена)', value: formatMoney(financial.shiftSalary) },
      { label: 'Ставка (час)', value: formatMoney(financial.hourSalary) },
      { label: 'Всего смен', value: financial.totalShifts },
      { label: 'Отработано', value: formatMinutes(financial.totalWorkedMinutes) },
      { label: 'Заработано', value: formatMoney(financial.salaryEarned), color: 'var(--accent)' },
      { label: 'Гарант. выезды', value: financial.guaranteeVisitCount },
      { label: 'Обычные выезды', value: financial.regularVisitCount },
    ]
  }, [financial])

  const experienceCards = useMemo((): CardData[] => {
    if (!experience) return []
    const total = experience.totalExperiences
    const completePct = total > 0 ? Math.round(experience.completedWorkCount / total * 100) : 0
    return [
      { label: 'Всего выездов', value: total },
      { label: 'Выполнено', value: `${experience.completedWorkCount} (${completePct}%)` },
      { label: 'Средняя длит.', value: formatMinutes(experience.averageDurationMinutes) },
      { label: 'Принято задач', value: experience.acceptedTaskCount },
      { label: 'Чистое место', value: experience.cleanWorkplaceCount },
      { label: 'Одобрено отчётов', value: experience.approvedReportCount },
    ]
  }, [experience])

  const skipCards = useMemo((): CardData[] => {
    if (!skips) return []
    return [
      { label: 'Всего пропусков', value: skips.totalSkips },
      { label: 'Больничные', value: skips.sickCount, color: '#ef4444' },
      { label: 'Отпуск', value: skips.vacationCount, color: '#3b82f6' },
      { label: 'Отгулы', value: skips.personalHolidayCount, color: '#f59e0b' },
    ]
  }, [skips])

  const reviewCards = useMemo((): CardData[] => {
    if (!reviews) return []
    return [
      { label: 'Всего отзывов', value: reviews.totalReviews },
      { label: 'Одобрено', value: reviews.approvedCount, color: '#22c55e' },
      { label: 'На доработку', value: reviews.revisionCount, color: '#f59e0b' },
    ]
  }, [reviews])

  const tabs: { key: StatTab; label: string }[] = [
    { key: 'financial', label: 'Финансы' },
    { key: 'experience', label: 'Выезды' },
    { key: 'skips', label: 'Пропуски' },
    { key: 'reviews', label: 'Отзывы' },
  ]

  return (
    <div className="stats-page">
      <h1 className="stats-title">Статистика сотрудников</h1>

      <div className="stats-controls">
        <div className="stats-control-group">
          <label className="stats-label">Сотрудник</label>
          <Combobox options={workerOptions} value={workerId} onChange={setWorkerId} placeholder="Выберите сотрудника" />
        </div>
        <div className="stats-control-group">
          <label className="stats-label">От</label>
          <input type="date" className="stats-date-input" value={fromDate} onChange={e => setFromDate(e.target.value)} />
        </div>
        <div className="stats-control-group">
          <label className="stats-label">До</label>
          <input type="date" className="stats-date-input" value={toDate} onChange={e => setToDate(e.target.value)} />
        </div>
      </div>

      <div className="stats-tabs">
        {tabs.map(t => (
          <button key={t.key} className={`stats-tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="stats-content">
        {loading && <div className="stats-loading">Загрузка...</div>}
        {!loading && tab === 'financial' && financial && (
          <FinancialTab stats={financial} cards={financialCards} />
        )}
        {!loading && tab === 'experience' && experience && (
          <ExperienceTab stats={experience} cards={experienceCards} />
        )}
        {!loading && tab === 'skips' && skips && (
          <SkipsTab stats={skips} cards={skipCards} />
        )}
        {!loading && tab === 'reviews' && reviews && (
          <ReviewsTab stats={reviews} cards={reviewCards} />
        )}
        {!loading && (
          (tab === 'financial' && !financial) ||
          (tab === 'experience' && !experience) ||
          (tab === 'skips' && !skips) ||
          (tab === 'reviews' && !reviews)
        ) && <div className="stats-empty">Нет данных</div>}
      </div>
    </div>
  )
}

function CardRow({ cards }: { cards: CardData[] }) {
  return (
    <div className="stats-card-row">
      {cards.map(c => <StatCard key={c.label} {...c} />)}
    </div>
  )
}

function FinancialTab({ stats, cards }: { stats: WorkerFinancialStats; cards: CardData[] }) {
  const chartData = useMemo(() => stats.monthlyBreakdown.map(m => ({
    name: `${MONTH_NAMES[m.month]} ${m.year}`,
    Зарплата: Math.round(m.salary),
    Смены: m.shifts,
  })), [stats])

  return (
    <>
      <CardRow cards={cards} />
      {chartData.length > 0 && (
        <div className="stats-chart-box">
          <h3 className="stats-chart-title">Зарплата по месяцам</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
              <YAxis tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
              <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }} />
              <Legend />
              <Bar dataKey="Зарплата" fill="var(--accent)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {stats.monthlyBreakdown.length > 0 && (
        <div className="stats-table-wrap">
          <h3 className="stats-chart-title">Детализация по месяцам</h3>
          <table className="stats-table">
            <thead>
              <tr><th>Месяц</th><th>Смены</th><th>Часы</th><th>Зарплата</th></tr>
            </thead>
            <tbody>
              {stats.monthlyBreakdown.map(m => (
                <tr key={`${m.year}-${m.month}`}>
                  <td>{MONTH_NAMES[m.month]} {m.year}</td>
                  <td>{m.shifts}</td>
                  <td>{formatMinutes(m.workedMinutes)}</td>
                  <td>{formatMoney(m.salary)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function ExperienceTab({ stats, cards }: { stats: WorkerExperienceStats; cards: CardData[] }) {
  const monthlyChart = useMemo(() => stats.monthlyBreakdown.map(m => ({
    name: `${MONTH_NAMES[m.month]} ${m.year}`,
    Выезды: m.count,
  })), [stats])

  const pieData = useMemo(() => stats.reportStateBreakdown.map(r => ({
    name: r.state === 'None' ? 'Нет отчёта' : r.state === 'NotChecked' ? 'Не проверен' : r.state === 'Approved' ? 'Одобрен' : 'Отклонён',
    value: r.count,
  })), [stats])

  return (
    <>
      <CardRow cards={cards} />
      <div className="stats-charts-row">
        {monthlyChart.length > 0 && (
          <div className="stats-chart-box">
            <h3 className="stats-chart-title">Выезды по месяцам</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
                <YAxis tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }} />
                <Legend />
                <Bar dataKey="Выезды" fill="var(--accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        {pieData.length > 0 && (
          <div className="stats-chart-box">
            <h3 className="stats-chart-title">Статусы отчётов</h3>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }: any) => `${name ?? ''} ${((percent ?? 0) * 100).toFixed(0)}%`}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      <div className="stats-table-wrap">
        <h3 className="stats-chart-title">Сводка</h3>
        <table className="stats-table">
          <thead>
            <tr><th>Показатель</th><th>Значение</th></tr>
          </thead>
          <tbody>
            <tr><td>Невыполненные работы</td><td>{stats.uncompletedWorkCount}</td></tr>
            <tr><td>Непринятые задачи</td><td>{stats.unacceptedTaskCount}</td></tr>
            <tr><td>Чистота на месте</td><td>{stats.cleanWorkplaceCount}</td></tr>
            <tr><td>Одобрено отчётов</td><td>{stats.approvedReportCount}</td></tr>
            <tr><td>Отклонено отчётов</td><td>{stats.rejectedReportCount}</td></tr>
            <tr><td>Нет отчёта</td><td>{stats.noReportCount}</td></tr>
            <tr><td>Не проверено</td><td>{stats.notCheckedReportCount}</td></tr>
            <tr><td>Средняя длительность</td><td>{formatMinutes(stats.averageDurationMinutes)}</td></tr>
          </tbody>
        </table>
      </div>
    </>
  )
}

function SkipsTab({ stats, cards }: { stats: WorkerSkipStats; cards: CardData[] }) {
  const monthlyData = useMemo(() => {
    const map = new Map<string, { name: string; Больничные: number; Отпуск: number; Отгулы: number }>()
    for (const m of stats.monthlyBreakdown) {
      const key = `${m.year}-${String(m.month).padStart(2, '0')}`
      if (!map.has(key)) {
        map.set(key, { name: `${MONTH_NAMES[m.month]} ${m.year}`, Больничные: 0, Отпуск: 0, Отгулы: 0 })
      }
      const entry = map.get(key)!
      if (m.reason === 'Sick') entry.Больничные += m.count
      else if (m.reason === 'Vacation') entry.Отпуск += m.count
      else if (m.reason === 'PersonalHoliday') entry.Отгулы += m.count
    }
    return Array.from(map.values())
  }, [stats])

  return (
    <>
      <CardRow cards={cards} />
      {monthlyData.length > 0 && (
        <div className="stats-chart-box">
          <h3 className="stats-chart-title">Пропуски по месяцам</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
              <YAxis tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
              <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }} />
              <Legend />
              <Bar dataKey="Больничные" fill="#ef4444" stackId="a" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Отпуск" fill="#3b82f6" stackId="a" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Отгулы" fill="#f59e0b" stackId="a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {stats.monthlyBreakdown.length > 0 && (
        <div className="stats-table-wrap">
          <h3 className="stats-chart-title">Детализация</h3>
          <table className="stats-table">
            <thead>
              <tr><th>Месяц</th><th>Причина</th><th>Кол-во</th></tr>
            </thead>
            <tbody>
              {stats.monthlyBreakdown.map((m, i) => (
                <tr key={i}>
                  <td>{MONTH_NAMES[m.month]} {m.year}</td>
                  <td>{m.reason === 'Sick' ? 'Больничный' : m.reason === 'Vacation' ? 'Отпуск' : 'Отгул'}</td>
                  <td>{m.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function ReviewsTab({ stats, cards }: { stats: WorkerReviewStats; cards: CardData[] }) {
  const monthlyChart = useMemo(() => stats.monthlyBreakdown.map(m => ({
    name: `${MONTH_NAMES[m.month]} ${m.year}`,
    Отзывы: m.count,
  })), [stats])

  return (
    <>
      <CardRow cards={cards} />
      <div className="stats-charts-row">
        {monthlyChart.length > 0 && (
          <div className="stats-chart-box">
            <h3 className="stats-chart-title">Отзывы по месяцам</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
                <YAxis tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }} />
                <Legend />
                <Bar dataKey="Отзывы" fill="var(--accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      {stats.monthlyBreakdown.length > 0 && (
        <div className="stats-table-wrap">
          <h3 className="stats-chart-title">Детализация по месяцам</h3>
          <table className="stats-table">
            <thead>
              <tr><th>Месяц</th><th>Отзывы</th></tr>
            </thead>
            <tbody>
              {stats.monthlyBreakdown.map(m => (
                <tr key={`${m.year}-${m.month}`}>
                  <td>{MONTH_NAMES[m.month]} {m.year}</td>
                  <td>{m.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
