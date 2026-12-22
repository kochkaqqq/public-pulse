import { useServerQuery } from '../ui/useServerQuery'
import { useState, useEffect, useMemo } from 'react'
import toast from 'react-hot-toast'
import { experiencesApi, workersApi, clientsApi, requestsApi, ExperienceDifficultyType, RequestType } from '../../api'
import type { CreateExperiencePayload, RequestSelectionDTO } from '../../api'
import { Modal, Button, Combobox, MultiSelect, ConfirmDialog } from '../ui'
import ExperienceDifficultySelect from '../experience/ExperienceDifficultySelect'
import './CreateModal.css'
import type { ComboboxOption } from '../ui'

interface CreateExperienceModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (id: number) => void
  defaultDate?: string
  defaultRequestId?: number
  defaultClientId?: number
  initialValues?: CreateExperienceDefaults
}

export type CreateExperienceDefaults = Pick<CreateExperiencePayload,
  'date' | 'requestId' | 'workersId' | 'workPlan' | 'difficultyType' | 'garant' | 'isSubcontractWork'
> & { clientId?: number }

const noWorkers: number[] = []

function getTomorrowDateString(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export default function CreateExperienceModal({
  open,
  onClose,
  onCreated,
  initialValues,
  defaultDate = initialValues?.date,
  defaultRequestId = initialValues?.requestId ?? undefined,
  defaultClientId = initialValues?.clientId,
}: CreateExperienceModalProps) {
  const initialWorkPlan = initialValues?.workPlan ?? ''
  const initialDifficulty = initialValues?.difficultyType ?? ExperienceDifficultyType.NoSurcharge
  const initialGarant = initialValues?.garant ?? false
  const initialSubcontractWork = initialValues?.isSubcontractWork ?? false
  const initialWorkers = initialValues?.workersId ?? noWorkers
  const [date, setDate] = useState(() => defaultDate || getTomorrowDateString())
  const [timeStart, setTimeStart] = useState('')
  const [timeEnd, setTimeEnd] = useState('')
  const [workPlan, setWorkPlan] = useState(initialWorkPlan)
  const [difficultyType, setDifficultyType] = useState(initialDifficulty)
  const [garant, setGarant] = useState(initialGarant)
  const [isSubcontractWork, setIsSubcontractWork] = useState(initialSubcontractWork)
  const [workerIds, setWorkerIds] = useState(initialWorkers)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, boolean>>({})
  const [confirmClose, setConfirmClose] = useState(false)

  const [clientId, setClientId] = useState<number | string>(defaultClientId ?? '')
  const [requestId, setRequestId] = useState<number | string>(defaultRequestId ?? '')

  const [clientOptions, setClientOptions] = useState<ComboboxOption[]>([])
  const [allRequestOptions, setAllRequestOptions] = useState<ComboboxOption[]>([])
  const [requestsById, setRequestsById] = useState<Record<number, RequestSelectionDTO>>({})
  const [workerOptions, setWorkerOptions] = useState<ComboboxOption[]>([])

  const initialDate = defaultDate || getTomorrowDateString()
  const guaranteeRequired = requestsById[Number(requestId)]?.requestType === RequestType.Guarantee
  const isWarrantyVisit = guaranteeRequired || garant

  const isDirty = Boolean(
    date !== initialDate ||
    timeStart.trim() ||
    timeEnd.trim() ||
    workPlan.trim() !== initialWorkPlan.trim() ||
    difficultyType !== initialDifficulty ||
    garant !== initialGarant ||
    (isWarrantyVisit && isSubcontractWork !== initialSubcontractWork) ||
    workerIds.length !== initialWorkers.length || workerIds.some(id => !initialWorkers.includes(id)) ||
    (defaultClientId ? clientId !== defaultClientId : !!clientId) ||
    (defaultRequestId ? requestId !== defaultRequestId : !!requestId)
  )

  const handleAttemptClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  const requestOptions = useMemo(() => {
    if (!clientId) return allRequestOptions
    return allRequestOptions.filter(o => requestsById[Number(o.value)]?.clientId === Number(clientId))
  }, [allRequestOptions, requestsById, clientId])

  useServerQuery({ queryKey: ['business', 'workers', 'selection'], queryFn: ({ signal }) => workersApi.getWorkerDTOList(undefined, signal), enabled: open, onData: list => setWorkerOptions(list.map(w => ({ value: w.id, label: w.name }))) })
  useServerQuery({ queryKey: ['business', 'clients', 'selection'], queryFn: ({ signal }) => clientsApi.getSelectionList(signal), enabled: open, onData: list => setClientOptions(list.map(c => ({ value: c.clientId, label: c.name }))) })
  useServerQuery({ queryKey: ['business', 'requests', 'selection'], queryFn: ({ signal }) => requestsApi.getSelectionList(signal), enabled: open, onData: list => {
          setAllRequestOptions(list.map(r => ({ value: r.requestId, label: r.requestTitle })))
          setRequestsById(Object.fromEntries(list.map(r => [r.requestId, r])))
        } })

  useEffect(() => {
    if (open) {
      setDate(defaultDate || getTomorrowDateString())
      setErrors({})
      setTimeStart(''); setTimeEnd('')
      setWorkPlan(initialWorkPlan); setGarant(initialGarant); setWorkerIds(initialWorkers)
      setIsSubcontractWork(initialSubcontractWork)
      setDifficultyType(initialDifficulty)
      setClientId(defaultClientId || ''); setRequestId(defaultRequestId || '')
      setConfirmClose(false)

    }
  }, [open, defaultDate, defaultClientId, defaultRequestId, initialWorkPlan, initialGarant, initialWorkers, initialSubcontractWork, initialDifficulty])

  useEffect(() => {
    const request = requestsById[Number(requestId)]
    if (request) setClientId(request.clientId)
  }, [requestId, requestsById])

  const validate = () => {
    const errs: Record<string, boolean> = {}
    if (!date) errs.date = true
    if (!requestId) errs.requestId = true
    if (workerIds.length === 0) errs.workersId = true
    setErrors(errs)
    if (Object.keys(errs).length > 0) toast.error('Заполните обязательные поля')
    return Object.keys(errs).length === 0
  }

  const clearError = (field: string) => {
    setErrors(prev => { const next = { ...prev }; delete next[field]; return next })
  }

  const handleCreate = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      const payload: CreateExperiencePayload = { date, difficultyType }
      if (workPlan.trim()) payload.workPlan = workPlan.trim()
      if (isWarrantyVisit) {
        payload.garant = true
        payload.isSubcontractWork = isSubcontractWork
      }
      if (requestId) payload.requestId = Number(requestId)
      if (timeStart) payload.timeStart = `${date}T${timeStart}`
      if (timeEnd) payload.timeEnd = `${date}T${timeEnd}`
      if (workerIds.length > 0) payload.workersId = workerIds
      const created = await experiencesApi.addExperience(payload)
      toast.success('Выезд создан')
      onCreated?.(created.experienceId)
      onClose()
    } catch { toast.error('Ошибка при создании выезда') }
    finally { setSaving(false) }
  }

  return (
    <>
      <Modal open={open} onClose={handleAttemptClose} title="Новый выезд" wide>
        <div className="create-form">
          <label className="create-field">
            <span className="create-label">Клиент</span>
            <Combobox
              options={clientOptions}
              value={clientId}
              onChange={val => { setClientId(val); setRequestId('') }}
              placeholder="Выберите клиента"
            />
          </label>
          <label className={`create-field${errors.requestId ? ' create-field-error' : ''}`}>
            <span className="create-label">Заявка <span className="create-required">*</span></span>
            <Combobox
              options={requestOptions}
              value={requestId}
              onChange={val => {
                setRequestId(val); clearError('requestId')
                if (val) {
                  const cId = requestsById[Number(val)]?.clientId
                  if (cId) setClientId(cId)
                }
              }}
              placeholder="Выберите заявку"
            />
          </label>
          <label className="create-field">
            <span className="create-label">Дата <span className="create-required">*</span></span>
            <input className={`create-input ${errors.date ? 'create-input-error' : ''}`}
              type="date" value={date}
              onChange={e => { setDate(e.target.value); clearError('date') }} />
          </label>
          <div className="create-field-group">
            <label className="create-field">
              <span className="create-label">Время начала</span>
              <input className="create-input" type="time" value={timeStart} onChange={e => setTimeStart(e.target.value)} />
            </label>
            <label className="create-field">
              <span className="create-label">Время конца</span>
              <input className="create-input" type="time" value={timeEnd} onChange={e => setTimeEnd(e.target.value)} />
            </label>
          </div>
          <label className="create-field">
            <span className="create-label">План работ</span>
            <textarea className="create-input create-textarea" value={workPlan} onChange={e => setWorkPlan(e.target.value)} placeholder="План работ" />
          </label>
          <label className="create-field">
            <span className="create-label">Категория сложности</span>
            <ExperienceDifficultySelect className="create-input" value={difficultyType} onChange={setDifficultyType} />
          </label>
          <label className="create-field create-field-checkbox">
            <input type="checkbox" checked={isWarrantyVisit} disabled={guaranteeRequired}
              onChange={e => setGarant(e.target.checked)} />
            <span className="create-label">Гарантийный выезд</span>
          </label>
          {isWarrantyVisit && <label className="create-field create-field-checkbox">
            <input type="checkbox" checked={isSubcontractWork} onChange={e => setIsSubcontractWork(e.target.checked)} />
            <span className="create-label">Подрядные работы</span>
          </label>}
          <label className={`create-field${errors.workersId ? ' create-field-error' : ''}`}>
            <span className="create-label">Сотрудники <span className="create-required">*</span></span>
            <MultiSelect
              options={workerOptions}
              values={workerIds}
              onChange={val => { setWorkerIds(val as number[]); clearError('workersId') }}
              placeholder="Выберите сотрудников"
            />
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
