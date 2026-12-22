import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import toast from 'react-hot-toast'
import type { WorkerFull, UpdateWorkerPayload } from '../../api'
import { Button } from '../ui'

interface WorkerInfoProps {
  worker: WorkerFull
  onSave: (payload: UpdateWorkerPayload) => Promise<void>
}

export function WorkerInfo({ worker: incomingWorker, onSave }: WorkerInfoProps) {
  const [worker, setAcceptedSource] = useState(incomingWorker)
  const acceptSavedSource = useRef(false)
  const { user } = useAuth()
  const canEdit = !!user?.roles.includes('SuperAdmin') && !worker.isArchive
  const [name, setName] = useState(worker.name)
  const [description, setDescription] = useState(worker.description)
  const [shiftSalary, setShiftSalary] = useState(String(worker.shiftSalary))
  const [hourSalary, setHourSalary] = useState(String(worker.hourSalary))
  const [saving, setSaving] = useState(false)

  const isDirty = name !== worker.name
    || description !== worker.description
    || shiftSalary !== String(worker.shiftSalary)
    || hourSalary !== String(worker.hourSalary)

  useEffect(() => {
    if (saving || incomingWorker === worker) return
    if (isDirty && incomingWorker.workerId === worker.workerId && !acceptSavedSource.current) return
    acceptSavedSource.current = false
    setAcceptedSource(incomingWorker)
    setName(incomingWorker.name)
    setDescription(incomingWorker.description)
    setShiftSalary(String(incomingWorker.shiftSalary))
    setHourSalary(String(incomingWorker.hourSalary))

  }, [incomingWorker, worker, isDirty, saving])

  const handleSave = async () => {
    if (!canEdit) return
    setSaving(true)
    try {
      await onSave({
        id: worker.workerId,
        name,
        description,
        shiftSalary: Number(shiftSalary),
        hourSalary: Number(hourSalary),
      })
      acceptSavedSource.current = true
      toast.success('Сотрудник сохранён')
    } catch {
      toast.error('Ошибка при сохранении')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label className="filter-field">
        <span>Имя</span>
        <input readOnly={!canEdit} value={name} onChange={e => setName(e.target.value)} className="filter-date-input" />
      </label>
      <label className="filter-field">
        <span>Описание</span>
        <textarea readOnly={!canEdit} value={description} onChange={e => setDescription(e.target.value)} className="filter-date-input" rows={3} style={{ resize: 'vertical' }} />
      </label>
      <label className="filter-field">
        <span>Зарплата за смену</span>
        <input readOnly={!canEdit} type="number" value={shiftSalary} onChange={e => setShiftSalary(e.target.value)} className="filter-date-input" />
      </label>
      <label className="filter-field">
        <span>Зарплата за час</span>
        <input readOnly={!canEdit} type="number" value={hourSalary} onChange={e => setHourSalary(e.target.value)} className="filter-date-input" />
      </label>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <Button onClick={handleSave} disabled={!canEdit || !isDirty || saving}>
          {saving ? 'Сохранение...' : 'Сохранить'}
        </Button>
      </div>
    </div>
  )
}
