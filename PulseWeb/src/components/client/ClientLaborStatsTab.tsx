import { useServerQuery } from '../ui/useServerQuery'
import { useState, useMemo } from 'react'
import { clientsApi, workersApi, type ClientLaborStats } from '../../api'
import Combobox, { type ComboboxOption } from '../ui/Combobox'
import { useEntityModal } from '../../contexts/EntityModalContext'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'
import { format } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import toast from 'react-hot-toast'
import './ClientLaborStatsTab.css'

const MONTH_NAMES_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]

const PIE_COLORS = [
  '#3498db',
  '#2ecc71',
  '#e67e22',
  '#9b59b6',
  '#1abc9c',
  '#f39c12',
  '#e74c3c',
  '#34495e',
  '#16a085',
  '#d35400',
]

export function formatMinutes(totalMin: number): string {
  if (!totalMin || totalMin <= 0) return '0 мин'
  const h = Math.floor(totalMin / 60)
  const m = Math.round(totalMin % 60)
  if (h === 0) return `${m} мин`
  if (m === 0) return `${h} ч`
  return `${h} ч ${m} мин`
}

function formatTimeString(dtStr?: string | null): string {
  if (!dtStr) return '—'
  try {
    const dt = new Date(dtStr)
    return format(dt, 'HH:mm')
  } catch {
    return '—'
  }
}

interface ClientLaborStatsTabProps {
  clientId: number
  clientName: string
}

export default function ClientLaborStatsTab({ clientId, clientName }: ClientLaborStatsTabProps) {
  const { open: openEntity } = useEntityModal()

  const today = new Date()
  const [year, setYear] = useState<number>(today.getFullYear())
  const [month, setMonth] = useState<number>(today.getMonth() + 1) // 1..12

  const [isCustomPeriod, setIsCustomPeriod] = useState<boolean>(false)
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')

  const [workerOptions, setWorkerOptions] = useState<ComboboxOption[]>([])
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('')

  const [stats, setStats] = useState<ClientLaborStats | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [viewMode, setViewMode] = useState<'experiences' | 'workers'>('experiences')

  useServerQuery({
    queryKey: ['business', 'workers', 'selection'],
    queryFn: ({ signal }) => workersApi.getWorkerDTOList(undefined, signal),
    onData: list => setWorkerOptions([
      { value: '', label: '👥 Все сотрудники' },
      ...list.map(w => ({ value: String(w.id), label: w.name })),
    ]),
  })

  // Calculate default month bounds
  const currentMonthPeriod = useMemo(() => {
    const start = new Date(year, month - 1, 1)
    const end = new Date(year, month, 0)
    return {
      from: format(start, 'yyyy-MM-dd'),
      to: format(end, 'yyyy-MM-dd'),
    }
  }, [year, month])

  const from = isCustomPeriod ? fromDate || undefined : currentMonthPeriod.from
  const to = isCustomPeriod ? toDate || undefined : currentMonthPeriod.to
  const wId = selectedWorkerId ? Number(selectedWorkerId) : undefined
  useServerQuery({
    queryKey: ['business', 'clientStats', 'labor', clientId, from, to, wId],
    queryFn: ({ signal }) => clientsApi.getLaborStats(clientId, from, to, wId, signal),
    enabled: !!clientId,
    onData: setStats,
    setLoading,
    onError: err => toast.error(err.message || 'Ошибка при загрузке статистики трудозатрат'),
  })

  const handlePrevMonth = () => {
    if (month === 1) {
      setMonth(12)
      setYear(y => y - 1)
    } else {
      setMonth(m => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (month === 12) {
      setMonth(1)
      setYear(y => y + 1)
    } else {
      setMonth(m => m + 1)
    }
  }

  const handleResetToCurrentMonth = () => {
    const now = new Date()
    setYear(now.getFullYear())
    setMonth(now.getMonth() + 1)
    setIsCustomPeriod(false)
  }

  // Chart data for daily labor hours
  const dailyChartData = useMemo(() => {
    if (!stats?.dailyBreakdown) return []
    return stats.dailyBreakdown.map(d => ({
      name: `${d.day} ${MONTH_NAMES_RU[d.month - 1].slice(0, 3)}`,
      hours: d.totalManHours,
      minutes: d.totalManMinutes,
      count: d.experienceCount,
    }))
  }, [stats])

  // Chart data for worker contribution pie
  const workerPieData = useMemo(() => {
    if (!stats?.workerBreakdown) return []
    return stats.workerBreakdown
      .filter(w => w.totalMinutes > 0)
      .map(w => ({
        name: w.workerName,
        value: w.totalHours,
        minutes: w.totalMinutes,
        percentage: w.percentage,
        count: w.experienceCount,
      }))
  }, [stats])

  const isCurrentMonthSelected =
    !isCustomPeriod &&
    year === today.getFullYear() &&
    month === today.getMonth() + 1

  return (
    <div className="client-labor-stats">
      {/* Filters Toolbar */}
      <div className="cls-toolbar">
        <div className="cls-period-group">
          {!isCustomPeriod ? (
            <div className="cls-month-picker">
              <button
                type="button"
                className="cls-nav-btn"
                title="Предыдущий месяц"
                onClick={handlePrevMonth}
              >
                ◀
              </button>
              <span className="cls-month-title">
                {MONTH_NAMES_RU[month - 1]} {year} г.
              </span>
              <button
                type="button"
                className="cls-nav-btn"
                title="Следующий месяц"
                onClick={handleNextMonth}
              >
                ▶
              </button>
            </div>
          ) : (
            <div className="cls-custom-dates">
              <input
                type="date"
                className="cls-date-input"
                value={fromDate}
                onChange={e => setFromDate(e.target.value)}
                placeholder="С"
              />
              <span style={{ color: 'var(--text-secondary)' }}>—</span>
              <input
                type="date"
                className="cls-date-input"
                value={toDate}
                onChange={e => setToDate(e.target.value)}
                placeholder="По"
              />
            </div>
          )}

          {!isCurrentMonthSelected && (
            <button
              type="button"
              className="cls-today-btn"
              onClick={handleResetToCurrentMonth}
            >
              Текущий месяц
            </button>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', cursor: 'pointer', userSelect: 'none' }}>
            <input
              type="checkbox"
              checked={isCustomPeriod}
              onChange={e => {
                setIsCustomPeriod(e.target.checked)
                if (e.target.checked && !fromDate && !toDate) {
                  setFromDate(currentMonthPeriod.from)
                  setToDate(currentMonthPeriod.to)
                }
              }}
            />
            <span>Точные даты</span>
          </label>
        </div>

        {/* Worker filter */}
        <div className="cls-worker-select-group">
          <Combobox
            options={workerOptions}
            value={selectedWorkerId}
            onChange={v => setSelectedWorkerId(String(v))}
            placeholder="Все сотрудники"
          />
        </div>
      </div>

      {/* Warning banner for missing times */}
      {stats && stats.missingTimeExperiencesCount > 0 && (
        <div className="cls-warning-banner">
          <span>⚠️</span>
          <span>
            У <strong>{stats.missingTimeExperiencesCount}</strong> из {stats.totalExperiences} выезд(ов) за выбранный период не заполнено время работы в отчёте (учтено как 0 ч).
          </span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="cls-kpi-grid">
        <div className="cls-kpi-card">
          <div className="cls-kpi-label">
            <span>⏱️</span>
            <span>Всего трудозатрат</span>
          </div>
          <div className="cls-kpi-value" style={{ color: 'var(--accent)' }}>
            {stats ? formatMinutes(stats.totalManMinutes) : '—'}
          </div>
          <div className="cls-kpi-sub">
            {stats ? `(${stats.totalManHours} чел.-ч)` : ''}
          </div>
        </div>

        <div className="cls-kpi-card">
          <div className="cls-kpi-label">
            <span>🚗</span>
            <span>Выездов с отчётами</span>
          </div>
          <div className="cls-kpi-value">
            {stats ? stats.totalExperiences - stats.missingTimeExperiencesCount : 0}
          </div>
          <div className="cls-kpi-sub">
            {stats ? `из ${stats.totalExperiences} выездов` : ''}
          </div>
        </div>

        <div className="cls-kpi-card">
          <div className="cls-kpi-label">
            <span>👥</span>
            <span>Сотрудников</span>
          </div>
          <div className="cls-kpi-value">
            {stats ? stats.uniqueWorkersCount : 0}
          </div>
          <div className="cls-kpi-sub">
            {selectedWorkerId ? 'выбран 1 сотрудник' : 'выезжали к клиенту'}
          </div>
        </div>

        <div className="cls-kpi-card">
          <div className="cls-kpi-label">
            <span>⏳</span>
            <span>Ср. длительность</span>
          </div>
          <div className="cls-kpi-value">
            {stats ? formatMinutes(stats.averageExperienceDurationMinutes) : '—'}
          </div>
          <div className="cls-kpi-sub">
            на 1 выезд
          </div>
        </div>
      </div>

      {/* Loading state */}
      {loading ? (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
          Загрузка статистики трудозатрат...
        </div>
      ) : !stats || stats.totalExperiences === 0 ? (
        <div style={{
          padding: 36,
          textAlign: 'center',
          background: 'var(--surface)',
          border: '1px dashed var(--border)',
          borderRadius: 10,
          color: 'var(--text-secondary)',
        }}>
          За выбранный период выездов к данному клиенту не найдено.
        </div>
      ) : (
        <>
          {/* Charts Section */}
          <div className="cls-charts-grid">
            {/* Daily Bar Chart */}
            <div className="cls-chart-box">
              <div className="cls-chart-header">
                <h4 className="cls-chart-title">📊 Трудозатраты по дням (чел.-ч)</h4>
              </div>
              {dailyChartData.length > 0 ? (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="name" fontSize={11} tickLine={false} />
                      <YAxis fontSize={11} tickLine={false} unit="ч" />
                      <Tooltip
                        formatter={(_value: any, _: any, item: any) => [
                          `${formatMinutes(item.payload.minutes)} (${item.payload.hours} ч)`,
                          'Трудозатраты',
                        ]}
                        labelFormatter={(label) => `Дата: ${label}`}
                      />
                      <Bar dataKey="hours" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Нет данных по дням
                </div>
              )}
            </div>

            {/* Worker Pie Chart */}
            <div className="cls-chart-box">
              <div className="cls-chart-header">
                <h4 className="cls-chart-title">👥 Вклад сотрудников</h4>
              </div>
              {workerPieData.length > 0 ? (
                <div style={{ width: '100%', height: 220, display: 'flex', alignItems: 'center' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={workerPieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={75}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {workerPieData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(_value: any, _: any, item: any) => [
                          `${formatMinutes(item.payload.minutes)} (${item.payload.percentage}%)`,
                          item.payload.name,
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Нет данных по сотрудникам
                </div>
              )}
            </div>
          </div>

          {/* Details Table */}
          <div className="cls-details-box">
            <div className="cls-details-header">
              <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text)' }}>
                {viewMode === 'experiences' ? `Детализация выездов (${stats.experienceItems.length})` : `Сводка по сотрудникам (${stats.workerBreakdown.length})`}
              </span>
              <div className="cls-view-toggle">
                <button
                  type="button"
                  className={`cls-view-btn ${viewMode === 'experiences' ? 'active' : ''}`}
                  onClick={() => setViewMode('experiences')}
                >
                  По выездам
                </button>
                <button
                  type="button"
                  className={`cls-view-btn ${viewMode === 'workers' ? 'active' : ''}`}
                  onClick={() => setViewMode('workers')}
                >
                  По сотрудникам
                </button>
              </div>
            </div>

            {viewMode === 'experiences' ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="cls-table">
                  <thead>
                    <tr>
                      <th style={{ width: 90 }}>Дата</th>
                      <th style={{ width: 80 }}>Выезд</th>
                      <th>Время (Отчёт)</th>
                      <th>Длительность</th>
                      <th>Сотрудники</th>
                      <th style={{ textAlign: 'right', width: 130 }}>Человеко-часы</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.experienceItems.map(item => (
                      <tr
                        key={item.experienceId}
                        className="clickable-row"
                        onClick={() => openEntity('experiences', item.experienceId, `Клиент: ${clientName}`)}
                        title="Нажмите, чтобы открыть выезд"
                      >
                        <td>
                          {item.date ? format(new Date(item.date), 'dd.MM.yyyy', { locale: ru }) : '—'}
                        </td>
                        <td>
                          <strong style={{ color: 'var(--accent)' }}>#{item.experienceId}</strong>
                        </td>
                        <td>
                          {item.hasValidTime ? (
                            <span className="cls-time-badge valid">
                              {formatTimeString(item.startTime)} — {formatTimeString(item.endTime)}
                            </span>
                          ) : (
                            <span className="cls-time-badge invalid">
                              ⚠️ Не указано
                            </span>
                          )}
                        </td>
                        <td>
                          {item.hasValidTime ? formatMinutes(item.durationMinutes) : '0 мин'}
                        </td>
                        <td>
                          {item.workerNames.length > 0 ? item.workerNames.join(', ') : '—'}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>
                          <span style={{ color: item.hasValidTime ? 'var(--text)' : 'var(--text-secondary)' }}>
                            {formatMinutes(item.totalManMinutes)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="cls-table">
                  <thead>
                    <tr>
                      <th>Сотрудник</th>
                      <th style={{ width: 110 }}>Выездов</th>
                      <th style={{ width: 140 }}>Отработано</th>
                      <th style={{ width: 180 }}>Доля</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.workerBreakdown.map((w, idx) => (
                      <tr key={w.workerId}>
                        <td style={{ fontWeight: 600 }}>
                          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: PIE_COLORS[idx % PIE_COLORS.length], marginRight: 6 }} />
                          {w.workerName}
                        </td>
                        <td>{w.experienceCount}</td>
                        <td style={{ fontWeight: 700, color: 'var(--accent)' }}>
                          {formatMinutes(w.totalMinutes)}
                        </td>
                        <td>
                          <div className="cls-progress-bar-container">
                            <div className="cls-progress-bar-bg">
                              <div
                                className="cls-progress-bar-fill"
                                style={{
                                  width: `${Math.min(100, w.percentage)}%`,
                                  background: PIE_COLORS[idx % PIE_COLORS.length],
                                }}
                              />
                            </div>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', minWidth: 40, textAlign: 'right' }}>
                              {w.percentage}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
