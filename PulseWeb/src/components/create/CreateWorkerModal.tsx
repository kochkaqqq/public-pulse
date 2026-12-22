import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { workersApi } from '../../api'
import type { CreateWorkerPayload } from '../../api'
import { Modal, Button, ConfirmDialog } from '../ui'
import './CreateModal.css'

interface CreateWorkerModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (id: number) => void
}

export default function CreateWorkerModal({ open, onClose, onCreated }: CreateWorkerModalProps) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [shiftSalary, setShiftSalary] = useState('')
  const [hourSalary, setHourSalary] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, boolean>>({})
  const [confirmClose, setConfirmClose] = useState(false)

  const clearError = (field: string) => {
    setErrors(prev => { const next = { ...prev }; delete next[field]; return next })
  }

  const isDirty = Boolean(
    name.trim() ||
    description.trim() ||
    shiftSalary.trim() ||
    hourSalary.trim()
  )

  const handleAttemptClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  const validate = () => {
    const errs: Record<string, boolean> = {}
    if (!name.trim()) errs.name = true
    setErrors(errs)
    if (Object.keys(errs).length > 0) toast.error('Заполните обязательные поля')
    return Object.keys(errs).length === 0
  }

  useEffect(() => {
    if (open) {
      setName(''); setDescription(''); setShiftSalary(''); setHourSalary(''); setErrors({})
      setConfirmClose(false)
    }
  }, [open])

  const handleCreate = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      const payload: CreateWorkerPayload = { name: name.trim() }
      if (description.trim()) payload.description = description.trim()
      if (shiftSalary) payload.shiftSalary = Number(shiftSalary)
      if (hourSalary) payload.hourSalary = Number(hourSalary)
      const created = await workersApi.addWorker(payload)
      toast.success('Сотрудник создан')
      onCreated?.(created.workerId)
      onClose()
    } catch { toast.error('Ошибка при создании сотрудника') }
    finally { setSaving(false) }
  }

  return (
    <>
      <Modal open={open} onClose={handleAttemptClose} title="Новый сотрудник" wide>
        <div className="create-form">
          <label className={`create-field${errors.name ? ' create-field-error' : ''}`}>
            <span className="create-label">Имя <span className="create-required">*</span></span>
            <input className={`create-input${errors.name ? ' create-input-error' : ''}`} value={name} onChange={e => { setName(e.target.value); clearError('name') }} placeholder="Имя сотрудника" autoFocus />
          </label>
          <label className="create-field">
            <span className="create-label">Описание</span>
            <input className="create-input" value={description} onChange={e => setDescription(e.target.value)} placeholder="Описание" />
          </label>
          <label className="create-field">
            <span className="create-label">Зарплата за смену</span>
            <input className="create-input" type="number" value={shiftSalary} onChange={e => setShiftSalary(e.target.value)} placeholder="0" />
          </label>
          <label className="create-field">
            <span className="create-label">Зарплата за час</span>
            <input className="create-input" type="number" value={hourSalary} onChange={e => setHourSalary(e.target.value)} placeholder="0" />
          </label>
          <div className="create-actions">
            <Button variant="ghost" onClick={handleAttemptClose}>Отмена</Button>
            <Button onClick={handleCreate} disabled={saving}>{saving ? 'Создание...' : 'Создать'}</Button>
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
