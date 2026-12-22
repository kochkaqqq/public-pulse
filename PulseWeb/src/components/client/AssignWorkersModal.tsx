import { useServerQuery } from '../ui/useServerQuery'
import { useState } from 'react'
import toast from 'react-hot-toast'
import DatePicker, { registerLocale } from 'react-datepicker'
import { ru } from 'date-fns/locale/ru'
import { workersApi, experiencesApi } from '../../api'
import type { AssignWorkersPayload } from '../../api'
import { Modal, Button, MultiSelect } from '../ui'
import type { ComboboxOption } from '../ui/Combobox'

registerLocale('ru', ru)

interface AssignWorkersModalProps {
  clientId: number
  open: boolean
  onClose: () => void
}

export function AssignWorkersModal({ clientId, open, onClose }: AssignWorkersModalProps) {
  const [allClient, setAllClient] = useState(true)
  const [allChildren, setAllChildren] = useState(false)
  const [selectFuture, setSelectFuture] = useState(false)
  const [dateFrom, setDateFrom] = useState<Date | null>(null)
  const [dateTo, setDateTo] = useState<Date | null>(null)
  const [workerIds, setWorkerIds] = useState<(string | number)[]>([])
  const [workerOptions, setWorkerOptions] = useState<ComboboxOption[]>([])
  const [saving, setSaving] = useState(false)

  useServerQuery({ queryKey: ['business', 'workers', 'selection'], queryFn: ({ signal }) => workersApi.getWorkerDTOList(undefined, signal), enabled: open, onData: list =>
      setWorkerOptions(list.map(w => ({ value: w.id, label: w.name })))
     })

  const hasSelection = allClient || allChildren || selectFuture || dateFrom || dateTo
  const canAssign = hasSelection && workerIds.length > 0

  const handleAssign = async () => {
    setSaving(true)
    try {
      const payload: AssignWorkersPayload = {
        clientId,
        allClient,
        allChildren,
        workerIds: workerIds.map(Number),
        dateFrom: dateFrom?.toISOString() ?? null,
        dateTo: dateTo?.toISOString() ?? null,
      }
      await experiencesApi.assignWorkersToClientExperiences(payload)
      toast.success('Сотрудники назначены')
      onClose()
    } catch {
      toast.error('Ошибка при назначении сотрудников')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Назначение сотрудников" wide>
      <div className="assign-workers-body">
        <label className="assign-workers-option">
          <input type="checkbox" checked={allClient} onChange={e => setAllClient(e.target.checked)} />
          <span>Все выезды клиента</span>
        </label>
        <label className="assign-workers-option">
          <input type="checkbox" checked={allChildren} onChange={e => setAllChildren(e.target.checked)} />
          <span>Все выезды потомков</span>
        </label>
        <label className="assign-workers-option">
          <input type="checkbox" checked={selectFuture} onChange={e => setSelectFuture(e.target.checked)} />
          <span>Выбранные будущие выезды</span>
        </label>

        <div className="assign-workers-dates">
          <span className="assign-workers-dates-label">Промежуток дат</span>
          <div className="assign-workers-dates-inputs">
            <DatePicker
              selected={dateFrom}
              onChange={setDateFrom}
              className="info-input"
              wrapperClassName="datepicker-wrapper"
              dateFormat="dd.MM.yyyy"
              locale="ru"
              placeholderText="От"
              isClearable
            />
            <span style={{ color: 'var(--text-secondary)' }}>—</span>
            <DatePicker
              selected={dateTo}
              onChange={setDateTo}
              className="info-input"
              wrapperClassName="datepicker-wrapper"
              dateFormat="dd.MM.yyyy"
              locale="ru"
              placeholderText="До"
              isClearable
            />
          </div>
        </div>

        <div className="assign-workers-field">
          <span className="assign-workers-field-label">Сотрудники</span>
          <MultiSelect
            options={workerOptions}
            values={workerIds}
            onChange={setWorkerIds}
            placeholder="Выберите сотрудников..."
          />
        </div>

        <div className="assign-workers-footer">
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button onClick={handleAssign} disabled={!canAssign || saving}>
            {saving ? 'Назначение...' : 'Назначить'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
