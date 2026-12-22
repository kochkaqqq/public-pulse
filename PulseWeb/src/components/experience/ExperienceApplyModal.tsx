import { useServerQuery } from '../ui/useServerQuery'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { experiencesApi, workersApi } from '../../api'
import { Modal, Button, MultiSelect } from '../ui'
import type { ComboboxOption } from '../ui/Combobox'

interface ExperienceApplyModalProps {
  selectedIds: Set<number>
  open: boolean
  onClose: () => void
  onDone: () => void
}

export function ExperienceApplyModal({ selectedIds, open, onClose, onDone }: ExperienceApplyModalProps) {
  const ids = Array.from(selectedIds)

  const [workerOptions, setWorkerOptions] = useState<ComboboxOption[]>([])

  const [statusOpen, setStatusOpen] = useState(false)
  const [workersOpen, setWorkersOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const [reportStatus, setReportStatus] = useState<number | ''>('')
  const [workerIds, setWorkerIds] = useState<(string | number)[]>([])
  const [saving, setSaving] = useState(false)

  useServerQuery({ queryKey: ['business', 'workers', 'selection'], queryFn: ({ signal }) => workersApi.getWorkerDTOList(undefined, signal), enabled: open, onData: list =>
      setWorkerOptions(list.map(w => ({ value: w.id, label: w.name })))
     })

  const reportStateOptions = [
    { value: '0', label: 'Нет' },
    { value: '1', label: 'Не проверен' },
    { value: '2', label: 'Принят' },
    { value: '3', label: 'Отклонён' },
  ]

  const handleDelete = async () => {
    setSaving(true)
    let success = 0
    for (const id of ids) {
      try {
        await experiencesApi.deleteExperience(id)
        success++
      } catch { /* skip */ }
    }
    toast.success(`Удалено выездов: ${success} из ${ids.length}`)
    setSaving(false)
    setDeleteOpen(false)
    setReportStatus('')
    setWorkerIds([])
    onDone()
  }

  const handleSetReportStatus = async () => {
    if (reportStatus === '') return
    setSaving(true)
    let success = 0
    for (const id of ids) {
      try {
        await experiencesApi.updateReportState({ experienceId: id, reportStatus: Number(reportStatus) })
        success++
      } catch { /* skip */ }
    }
    toast.success(`Статус отчёта изменён для ${success} из ${ids.length} выездов`)
    setSaving(false)
    setStatusOpen(false)
    setReportStatus('')
    onDone()
  }

  const handleAssignWorkers = async () => {
    if (workerIds.length === 0) return
    setSaving(true)
    let success = 0
    for (const id of ids) {
      try {
        await experiencesApi.updateExperience({
          experienceId: id,
          workersId: workerIds.map(Number),
        })
        success++
      } catch { /* skip */ }
    }
    toast.success(`Сотрудники назначены для ${success} из ${ids.length} выездов`)
    setSaving(false)
    setWorkersOpen(false)
    setWorkerIds([])
    onDone()
  }

  const closeAll = () => {
    setStatusOpen(false)
    setWorkersOpen(false)
    setDeleteOpen(false)
    setReportStatus('')
    setWorkerIds([])
    onClose()
  }

  return (
    <>
      <Modal open={open} onClose={closeAll} title="Действия с выездами" wide>
        <div className="apply-modal-body">
          <p>Выбрано выездов: {ids.length}</p>
          <div className="apply-actions">
            <Button style={{ width: '100%' }} onClick={() => setStatusOpen(true)}>
              Установить статус отчёта
            </Button>
            <Button style={{ width: '100%' }} onClick={() => setWorkersOpen(true)}>
              Назначить сотрудников
            </Button>
            <Button style={{ width: '100%' }} variant="danger" onClick={() => setDeleteOpen(true)}>
              Удалить
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={statusOpen} onClose={() => setStatusOpen(false)} title="Установить статус отчёта" wide>
        <div className="apply-modal-body">
          <p>Выбрано выездов: {ids.length}</p>
          <label className="filter-field">
            <span>Новый статус</span>
            <select className="filter-select" value={reportStatus} onChange={e => setReportStatus(e.target.value === '' ? '' : Number(e.target.value))}>
              <option value="">Выберите статус</option>
              {reportStateOptions.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
          <div className="filter-actions">
            <Button variant="ghost" onClick={() => setStatusOpen(false)}>Отмена</Button>
            <Button onClick={handleSetReportStatus} disabled={reportStatus === '' || saving}>
              {saving ? 'Сохранение...' : 'Применить'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={workersOpen} onClose={() => setWorkersOpen(false)} title="Назначить сотрудников" wide>
        <div className="apply-modal-body">
          <p>Выбрано выездов: {ids.length}</p>
          <label className="filter-field">
            <span>Сотрудники</span>
            <MultiSelect
              options={workerOptions}
              values={workerIds}
              onChange={setWorkerIds}
              placeholder="Выберите сотрудников..."
            />
          </label>
          <div className="filter-actions">
            <Button variant="ghost" onClick={() => setWorkersOpen(false)}>Отмена</Button>
            <Button onClick={handleAssignWorkers} disabled={workerIds.length === 0 || saving}>
              {saving ? 'Назначение...' : 'Назначить'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Удаление выездов" wide>
        <div className="apply-modal-body">
          <p style={{ color: 'var(--danger, #dc2626)', fontWeight: 600 }}>
            Вы уверены, что хотите удалить {ids.length} выездов?
          </p>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Это действие нельзя отменить.
          </p>
          <div className="filter-actions">
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Отмена</Button>
            <Button variant="danger" onClick={handleDelete} disabled={saving}>
              {saving ? 'Удаление...' : 'Удалить'}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
