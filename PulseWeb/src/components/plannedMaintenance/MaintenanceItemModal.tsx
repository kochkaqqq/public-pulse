import { useServerQuery } from '../ui/useServerQuery'
import React, { useState, useEffect } from 'react'
import { Modal, Button, ConfirmDialog } from '../ui'
import { plannedMaintenanceApi } from '../../api'
import toast from 'react-hot-toast'

export const MONTH_NAMES = [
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

export const MONTH_SHORT_NAMES = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
]

interface MaintenanceItemModalProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  clientId: number
  clientName: string
  year: number
  month: number
  itemId?: number | null
  initialDescription?: string
  allowChangeMonthYear?: boolean
}

export const MaintenanceItemModal: React.FC<MaintenanceItemModalProps> = ({
  open,
  onClose,
  onSaved,
  clientId,
  clientName,
  year: initialYear,
  month: initialMonth,
  itemId,
  initialDescription = '',
  allowChangeMonthYear = false,
}) => {
  const [year, setYear] = useState(initialYear)
  const [month, setMonth] = useState(initialMonth)
  const [description, setDescription] = useState('')
  const [baselineDescription, setBaselineDescription] = useState(initialDescription)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)

  useEffect(() => {
    if (open) {
      setYear(initialYear)
      setMonth(initialMonth)
      setDescription(initialDescription || '')
      setBaselineDescription(initialDescription || '')
      setConfirmClose(false)
    }
  }, [open, clientId, itemId, initialYear, initialMonth])

  const isDirty = description.trim() !== baselineDescription.trim()
    || (!itemId && (year !== initialYear || month !== initialMonth))
  const maintenanceQuery = useServerQuery({
    queryKey: ['business', 'plannedMaintenance', 'editor', clientId, itemId],
    queryFn: ({ signal }) => plannedMaintenanceApi.getClientMaintenances(clientId, undefined, signal),
    enabled: open && !!itemId,
    acceptData: !isDirty && !saving,
    onData: list => {
      const latest = list.flatMap(maintenance => maintenance.items).find(item => item.plannedMaintenanceItemId === itemId)
      if (latest) { setDescription(latest.workDescription); setBaselineDescription(latest.workDescription) }
    },
  })
  const deleted = !!itemId && maintenanceQuery.data !== undefined
    && !maintenanceQuery.data.some(maintenance => maintenance.items.some(item => item.plannedMaintenanceItemId === itemId))

  const handleAttemptClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  const handleSave = async () => {
    if (deleted) return
    if (!description.trim()) {
      toast.error('Введите описание запланированных работ')
      return
    }

    setSaving(true)
    try {
      if (itemId) {
        await plannedMaintenanceApi.updateItem({
          itemId,
          workDescription: description.trim(),
        })
        toast.success('Описание работ обновлено')
      } else {
        await plannedMaintenanceApi.upsertItem({
          clientId,
          year,
          month,
          workDescription: description.trim(),
        })
        toast.success('Плановое обслуживание добавлено')
      }
      onSaved()
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при сохранении')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (deleted) return
    if (!itemId) return
    if (!window.confirm('Вы действительно хотите удалить плановое обслуживание на этот месяц?')) return

    setDeleting(true)
    try {
      await plannedMaintenanceApi.deleteItem(itemId)
      toast.success('Плановое обслуживание удалено')
      onSaved()
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при удалении')
    } finally {
      setDeleting(false)
    }
  }

  if (!open) return null

  const currentMonthName = MONTH_NAMES[month - 1] || `Месяц ${month}`

  return (
    <>
      <Modal
        open={open}
        onClose={handleAttemptClose}
        title={itemId ? 'Плановое обслуживание' : 'Добавить плановое обслуживание'}
      >
        {deleted && <p role="status">Плановое обслуживание удалено.</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 360 }}>
          {/* Client & Date info */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            padding: '10px 14px',
            background: 'var(--surface-secondary, rgba(0,0,0,0.03))',
            borderRadius: 8,
            border: '1px solid var(--border)',
          }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Клиент: <strong style={{ color: 'var(--text)', fontSize: '0.95rem' }}>{clientName}</strong>
            </div>

            {allowChangeMonthYear ? (
              <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Месяц:</label>
                  <select
                    value={month}
                    onChange={e => setMonth(Number(e.target.value))}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      fontSize: '0.85rem',
                    }}
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ width: 100, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Год:</label>
                  <input
                    type="number"
                    value={year}
                    onChange={e => setYear(Number(e.target.value))}
                    min={2020}
                    max={2040}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      fontSize: '0.85rem',
                    }}
                  />
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>Период:</span>
                <span style={{
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: 'var(--accent-bg, rgba(52, 152, 219, 0.15))',
                  color: 'var(--accent)',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                }}>
                  📅 {currentMonthName} {year} г.
                </span>
              </div>
            )}
          </div>

          {/* Description input */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}>
              Описание запланированных работ <span style={{ color: '#e74c3c' }}>*</span>
            </label>
            <textarea
              rows={5}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Введите описание работ (например: Проверка автоматики, замена фильтров, диагностика...)"
              autoFocus
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text)',
                fontSize: '0.9rem',
                lineHeight: 1.4,
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
            <div>
              {itemId && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving || deleting || deleted}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 6,
                    border: '1px solid rgba(231, 76, 60, 0.3)',
                    background: 'transparent',
                    color: '#e74c3c',
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    cursor: deleting ? 'wait' : 'pointer',
                  }}
                >
                  {deleting ? 'Удаление...' : '🗑️ Удалить из плана'}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="ghost" onClick={handleAttemptClose} disabled={saving || deleting || deleted}>
                Отмена
              </Button>
              <Button onClick={handleSave} disabled={saving || deleting || deleted}>
                {saving ? 'Сохранение...' : (itemId ? 'Сохранить изменения' : 'Добавить')}
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmClose}
        title="Несохранённые данные"
        message="Введённые данные не сохранены и будут потеряны. Вы действительно хотите закрыть окно?"
        cancelText="Продолжить заполнение"
        discardText="Закрыть окно"
        onCancel={() => setConfirmClose(false)}
        onDiscard={() => {
          setConfirmClose(false)
          onClose()
        }}
      />
    </>
  )
}
