import { useBusinessData } from '../queries/useBusinessData'
import { businessKey } from '../queries/keys'
import { useState, useMemo } from 'react'
import { plannedMaintenanceApi, type ClientMaintenanceGridDTO } from '../api'
import { useEntityModal } from '../contexts/EntityModalContext'
import {
  MaintenanceItemModal,
  MONTH_SHORT_NAMES,
  MONTH_NAMES,
} from '../components/plannedMaintenance/MaintenanceItemModal'
import './PlannedMaintenancePage.css'

export default function PlannedMaintenancePage() {
  const currentYear = new Date().getFullYear()
  const currentMonth = new Date().getMonth() + 1 // 1..12

  const [year, setYear] = useState<number>(currentYear)
  const [search, setSearch] = useState<string>('')
  const [showWithoutMaintenance, setShowWithoutMaintenance] = useState<boolean>(false)

  const { open: openEntity } = useEntityModal()

  // Modal for adding / editing maintenance item
  const [modalState, setModalState] = useState<{
    open: boolean
    clientId: number
    clientName: string
    year: number
    month: number
    itemId?: number | null
    initialDescription?: string
  }>({
    open: false,
    clientId: 0,
    clientName: '',
    year: currentYear,
    month: 1,
  })

  const { data: gridData, loading, refetch: loadGrid } = useBusinessData<ClientMaintenanceGridDTO[]>(
    businessKey('plannedMaintenance', 'grid', { year, search, showWithoutMaintenance }),
    ({ signal }) => plannedMaintenanceApi.getGrid(year, search, showWithoutMaintenance, signal), [])

  // Client counts
  const totalClientsWithMaintenance = useMemo(() => {
    return gridData.filter(c => c.months.some(m => m.hasMaintenance)).length
  }, [gridData])

  // Handle cell click
  const handleCellClick = (
    clientId: number,
    clientName: string,
    month: number,
    itemId?: number | null,
    workDescription?: string | null
  ) => {
    setModalState({
      open: true,
      clientId,
      clientName,
      year,
      month,
      itemId: itemId ?? null,
      initialDescription: workDescription ?? '',
    })
  }

  return (
    <div className="planned-maintenance-page">
      {/* Page Header */}
      <div className="pm-header">
        <h1 className="pm-title">
          <span>🛠️</span>
          <span>Плановое обслуживание</span>
        </h1>

        {/* Year Selector */}
        <div className="pm-year-picker">
          <button
            type="button"
            className="pm-year-btn"
            title="Предыдущий год"
            onClick={() => setYear(y => y - 1)}
          >
            ◀
          </button>
          <span className="pm-year-display">{year}</span>
          <button
            type="button"
            className="pm-year-btn"
            title="Следующий год"
            onClick={() => setYear(y => y + 1)}
          >
            ▶
          </button>
          {year !== currentYear && (
            <button
              type="button"
              className="pm-year-btn"
              title="Вернуться к текущему году"
              style={{ fontSize: '0.8rem', width: 'auto', padding: '0 8px' }}
              onClick={() => setYear(currentYear)}
            >
              Текущий
            </button>
          )}
        </div>
      </div>

      {/* Toolbar: Search, Checkbox, Stats */}
      <div className="pm-toolbar">
        <div className="pm-search-group">
          <input
            type="text"
            className="pm-search-input"
            placeholder="🔍 Поиск клиента по названию..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <label className="pm-checkbox-label">
            <input
              type="checkbox"
              className="pm-checkbox"
              checked={showWithoutMaintenance}
              onChange={e => setShowWithoutMaintenance(e.target.checked)}
            />
            <span>Показывать клиентов без плановых работ</span>
          </label>
        </div>

        <div className="pm-stats-badge">
          Клиентов с обслуживанием в {year} г.: <strong>{totalClientsWithMaintenance}</strong>
        </div>
      </div>

      {/* Main Grid Table */}
      {loading ? (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-secondary)' }}>
          Загрузка графика планового обслуживания...
        </div>
      ) : gridData.length === 0 ? (
        <div className="pm-placeholder-box">
          <span className="pm-placeholder-icon">📋</span>
          <h3 style={{ margin: 0 }}>Плановое обслуживание не найдено</h3>
          <p style={{ margin: 0, maxWidth: 440 }}>
            {showWithoutMaintenance
              ? 'Клиенты не найдены по указанному запросу.'
              : `В ${year} году нет клиентов с запланированным обслуживанием. Включите «Показывать клиентов без плановых работ», чтобы назначить обслуживание.`}
          </p>
        </div>
      ) : (
        <div className="pm-table-container">
          <table className="pm-table">
            <thead>
              <tr>
                <th className="th-index" style={{ width: 40, textAlign: 'center' }}>#</th>
                <th className="th-client">Клиент</th>
                {MONTH_SHORT_NAMES.map((name, index) => {
                  const mNum = index + 1
                  const isCurrent = year === currentYear && mNum === currentMonth
                  return (
                    <th
                      key={mNum}
                      className={`th-month ${isCurrent ? 'th-current-month' : ''}`}
                      title={MONTH_NAMES[index]}
                    >
                      {name}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {gridData.map((client, index) => (
                <tr key={client.clientId}>
                  <td className="td-index" style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                    {index + 1}
                  </td>
                  <td className="td-client">
                    <span
                      className="pm-client-link"
                      onClick={() => openEntity('clients', client.clientId, `Клиент: ${client.clientName}`)}
                      title="Открыть карточку клиента"
                    >
                      {client.clientName}
                    </span>
                  </td>
                  {client.months.map(m => {
                    const monthTitle = `${MONTH_NAMES[m.month - 1]} ${year} г.`
                    return (
                      <td key={m.month} className="td-month" style={{ textAlign: 'center' }}>
                        <div
                          className={`pm-cell ${m.hasMaintenance ? 'has-maintenance' : 'empty'}`}
                          title={
                            m.hasMaintenance
                              ? `${monthTitle}\n${m.workDescription}`
                              : `Нажмите, чтобы добавить обслуживание на ${monthTitle}`
                          }
                          onClick={() =>
                            handleCellClick(
                              client.clientId,
                              client.clientName,
                              m.month,
                              m.itemId,
                              m.workDescription
                            )
                          }
                        >
                          {m.hasMaintenance ? (
                            <span className="pm-cell-icon" role="img" aria-label="обслуживание">
                              🛠️
                            </span>
                          ) : (
                            <span className="pm-cell-add-icon">+</span>
                          )}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Item Modal */}
      {modalState.open && (
        <MaintenanceItemModal
          open={modalState.open}
          onClose={() => setModalState(prev => ({ ...prev, open: false }))}
          onSaved={loadGrid}
          clientId={modalState.clientId}
          clientName={modalState.clientName}
          year={modalState.year}
          month={modalState.month}
          itemId={modalState.itemId}
          initialDescription={modalState.initialDescription}
        />
      )}
    </div>
  )
}
