import { useBusinessData } from '../queries/useBusinessData'
import { businessKey } from '../queries/keys'
import { useState, useEffect, useMemo } from 'react'
import { clientsApi } from '../api'
import type { ClientExperienceStats, ClientRequestStats } from '../api'
import Combobox from '../components/ui/Combobox'
import type { ComboboxOption } from '../components/ui/Combobox'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, ResponsiveContainer, CartesianGrid } from 'recharts'
import './WorkerStatsPage.css'

type StatTab = 'experience' | 'requests'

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

function formatMinutes(m: number) {
  const h = Math.floor(m / 60)
  const min = Math.round(m % 60)
  return h > 0 ? `${h}ч ${min}м` : `${min}м`
}

export default function ClientStatsPage() {
  const [clientId, setClientId] = useState<number | string>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [tab, setTab] = useState<StatTab>('experience')


  const { data: clients } = useBusinessData(businessKey('clients', 'selection'), ({ signal }) => clientsApi.getSelectionList(signal), [])
  useEffect(() => { if (!clientId && clients.length) setClientId(clients[0].clientId) }, [clientId, clients])
  const clientOptions: ComboboxOption[] = useMemo(() => clients.map(c => ({ value: c.clientId, label: c.name })), [clients])
  const { data: experience, loading: experienceLoading } = useBusinessData<ClientExperienceStats | null>(
    businessKey('clientStats', 'experiences', clientId, fromDate, toDate),
    ({ signal }) => clientsApi.getExperienceStats(Number(clientId), fromDate || undefined, toDate || undefined, signal), null, !!clientId)
  const { data: requests, loading: requestsLoading } = useBusinessData<ClientRequestStats | null>(
    businessKey('clientStats', 'requests', clientId, fromDate, toDate),
    ({ signal }) => clientsApi.getRequestStats(Number(clientId), fromDate || undefined, toDate || undefined, signal), null, !!clientId)
  const loading = experienceLoading || requestsLoading

  const experienceCards = useMemo((): CardData[] => {
    if (!experience) return []
    const total = experience.totalExperiences
    const compPct = total > 0 ? Math.round(experience.completedWorkCount / total * 100) : 0
    return [
      { label: 'Всего выездов', value: total },
      { label: 'Выполнено', value: `${experience.completedWorkCount} (${compPct}%)` },
      { label: 'Средняя длит.', value: formatMinutes(experience.averageDurationMinutes) },
      { label: 'Принято задач', value: experience.acceptedTaskCount },
      { label: 'Гарантийные', value: experience.garantCount, color: '#f59e0b' },
      { label: 'Сотрудников', value: experience.uniqueWorkersCount },
    ]
  }, [experience])

  const requestCards = useMemo((): CardData[] => {
    if (!requests) return []
    return [
      { label: 'Всего заявок', value: requests.totalRequests },
      { label: 'Завершено', value: requests.finishedCount, color: '#22c55e' },
      { label: 'В работе', value: requests.atWorkCount, color: '#3b82f6' },
      { label: 'Отложено', value: requests.postponedCount, color: '#f59e0b' },
      { label: 'Актов', value: requests.actResultCount },
      { label: 'Производство', value: requests.productionResultCount },
    ]
  }, [requests])

  const tabs: { key: StatTab; label: string }[] = [
    { key: 'experience', label: 'Выезды' },
    { key: 'requests', label: 'Заявки' },
  ]

  return (
    <div className="stats-page">
      <h1 className="stats-title">Статистика клиентов</h1>

      <div className="stats-controls">
        <div className="stats-control-group">
          <label className="stats-label">Клиент</label>
          <Combobox options={clientOptions} value={clientId} onChange={setClientId} placeholder="Выберите клиента" />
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
        {!loading && tab === 'experience' && experience && <ExperienceTab stats={experience} cards={experienceCards} />}
        {!loading && tab === 'requests' && requests && <RequestsTab stats={requests} cards={requestCards} />}
        {!loading && ((tab === 'experience' && !experience) || (tab === 'requests' && !requests)) && (
          <div className="stats-empty">Нет данных</div>
        )}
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

function ExperienceTab({ stats, cards }: { stats: ClientExperienceStats; cards: CardData[] }) {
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
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}>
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
            <tr><td>Обычные выезды</td><td>{stats.regularCount}</td></tr>
            <tr><td>Одобрено отчётов</td><td>{stats.approvedReportCount}</td></tr>
            <tr><td>Отклонено отчётов</td><td>{stats.rejectedReportCount}</td></tr>
            <tr><td>Нет отчёта</td><td>{stats.noReportCount}</td></tr>
            <tr><td>Не проверено</td><td>{stats.notCheckedReportCount}</td></tr>
            <tr><td>Уникальных сотрудников</td><td>{stats.uniqueWorkersCount}</td></tr>
          </tbody>
        </table>
      </div>
    </>
  )
}

function RequestsTab({ stats, cards }: { stats: ClientRequestStats; cards: CardData[] }) {
  const monthlyChart = useMemo(() => stats.monthlyBreakdown.map(m => ({
    name: `${MONTH_NAMES[m.month]} ${m.year}`,
    Заявки: m.count,
  })), [stats])

  const statusPie = useMemo(() => stats.statusBreakdown.map(s => ({
    name: s.status === 'None' ? 'Нет статуса' : s.status === 'Finished' ? 'Завершено' : s.status === 'AtWork' ? 'В работе' : 'Отложено',
    value: s.count,
  })), [stats])

  return (
    <>
      <CardRow cards={cards} />
      <div className="stats-charts-row">
        {monthlyChart.length > 0 && (
          <div className="stats-chart-box">
            <h3 className="stats-chart-title">Заявки по месяцам</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
                <YAxis tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }} />
                <Legend />
                <Bar dataKey="Заявки" fill="var(--accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        {statusPie.length > 0 && (
          <div className="stats-chart-box">
            <h3 className="stats-chart-title">Статусы заявок</h3>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={statusPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {statusPie.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      <div className="stats-table-wrap">
        <h3 className="stats-chart-title">Детализация</h3>
        <table className="stats-table">
          <thead>
            <tr><th>Показатель</th><th>Значение</th></tr>
          </thead>
          <tbody>
            <tr><td>Акты выполненных работ</td><td>{stats.actResultCount}</td></tr>
            <tr><td>Производство</td><td>{stats.productionResultCount}</td></tr>
            <tr><td>С прикреплёнными файлами</td><td>{stats.withFileCount}</td></tr>
            <tr><td>Без файлов</td><td>{stats.withoutFileCount}</td></tr>
          </tbody>
        </table>
      </div>
    </>
  )
}
