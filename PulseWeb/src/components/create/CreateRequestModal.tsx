import { useServerQuery } from '../ui/useServerQuery'
import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { requestsApi, clientsApi, managersApi, workersApi, RequestType, ExperienceDifficultyType } from '../../api'
import type { CreateRequestWithExperiencePayload } from '../../api'
import { Modal, Button, Combobox, MultiSelect, ConfirmDialog } from '../ui'
import ExperienceDifficultySelect from '../experience/ExperienceDifficultySelect'
import './CreateModal.css'
import type { ComboboxOption } from '../ui'

interface CreateRequestModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (id: number) => void
  defaultClientId?: number
  parentId?: number
  defaultGarant?: boolean
  defaultRequestType?: RequestType
}

function getTomorrowDateString(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export default function CreateRequestModal({
  open,
  onClose,
  onCreated,
  defaultClientId,
  parentId,
  defaultGarant,
  defaultRequestType,
}: CreateRequestModalProps) {
  const [clientId, setClientId] = useState<number | string>('')
  const [date, setDate] = useState(getTomorrowDateString)
  const [reasonRequest, setReasonRequest] = useState('')
  const [necessaryFunds, setNecessaryFunds] = useState('')
  const [managerId, setManagerId] = useState<number | string>('')
  const [internalInfo, setInternalInfo] = useState('')

  // Experience fields
  const [workerIds, setWorkerIds] = useState<number[]>([])
  const [timeStart, setTimeStart] = useState('')
  const [timeEnd, setTimeEnd] = useState('')
  const [workPlan, setWorkPlan] = useState('')
  const [difficultyType, setDifficultyType] = useState<ExperienceDifficultyType>(ExperienceDifficultyType.NoSurcharge)
  const [isSubcontractWork, setIsSubcontractWork] = useState(false)
  const [requestType, setRequestType] = useState<RequestType>(
    defaultRequestType ?? (defaultGarant ? RequestType.Guarantee : RequestType.Service)
  )

  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, boolean>>({})
  const [confirmClose, setConfirmClose] = useState(false)

  const [clientOptions, setClientOptions] = useState<ComboboxOption[]>([])
  const [managerOptions, setManagerOptions] = useState<ComboboxOption[]>([])
  const [workerOptions, setWorkerOptions] = useState<ComboboxOption[]>([])

  const defaultTypeVal = defaultRequestType ?? (defaultGarant ? RequestType.Guarantee : RequestType.Service)
  const isWarrantyVisit = requestType === RequestType.Guarantee

  const isDirty = Boolean(
    (defaultClientId ? clientId !== defaultClientId : !!clientId) ||
    date !== getTomorrowDateString() ||
    reasonRequest.trim() ||
    necessaryFunds.trim() ||
    !!managerId ||
    internalInfo.trim() ||
    workerIds.length > 0 ||
    timeStart.trim() ||
    timeEnd.trim() ||
    workPlan.trim() ||
    difficultyType !== ExperienceDifficultyType.NoSurcharge ||
    requestType !== defaultTypeVal ||
    (isWarrantyVisit && isSubcontractWork)
  )

  const handleAttemptClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  const clearError = (field: string) => {
    setErrors(prev => { const next = { ...prev }; delete next[field]; return next })
  }

  const validate = () => {
    const errs: Record<string, boolean> = {}
    if (!clientId) errs.clientId = true
    if (!managerId) errs.managerId = true
    if (!date) errs.date = true
    if (!reasonRequest.trim() || reasonRequest.trim().length < 5) errs.reasonRequest = true
    if (workerIds.length === 0) errs.workersId = true
    setErrors(errs)
    if (Object.keys(errs).length > 0) toast.error('Заполните обязательные поля')
    return Object.keys(errs).length === 0
  }

  useServerQuery({ queryKey: ['business', 'clients', 'selection'], queryFn: ({ signal }) => clientsApi.getSelectionList(signal), enabled: open, onData: list => setClientOptions(list.map(c => ({ value: c.clientId, label: c.name }))) })
  useServerQuery({ queryKey: ['business', 'managers', 'list'], queryFn: ({ signal }) => managersApi.getList(undefined, signal), enabled: open, onData: list => setManagerOptions(list.map(m => ({ value: m.id, label: m.name }))) })
  useServerQuery({ queryKey: ['business', 'workers', 'selection'], queryFn: ({ signal }) => workersApi.getWorkerDTOList(undefined, signal), enabled: open, onData: list => setWorkerOptions(list.map(w => ({ value: w.id, label: w.name }))) })

  useEffect(() => {
    if (open) {
      setClientId(defaultClientId || '')
      setDate(getTomorrowDateString())
      setReasonRequest('')
      setNecessaryFunds('')
      setManagerId('')
      setInternalInfo('')
      setWorkerIds([])
      setTimeStart('')
      setTimeEnd('')
      setWorkPlan('')
      setDifficultyType(ExperienceDifficultyType.NoSurcharge)
      setIsSubcontractWork(false)
      setRequestType(defaultRequestType ?? (defaultGarant ? RequestType.Guarantee : RequestType.Service))
      setErrors({})
      setConfirmClose(false)

    }
  }, [open, defaultClientId, defaultGarant, defaultRequestType])

  const handleCreate = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      const payload: CreateRequestWithExperiencePayload = {
        clientId: Number(clientId),
        date,
        managerId: Number(managerId),
        workersId: workerIds,
        difficultyType,
        requestType,
        garant: isWarrantyVisit,
        parentId: parentId || undefined,
      }
      if (isWarrantyVisit) payload.isSubcontractWork = isSubcontractWork
      if (reasonRequest.trim()) payload.reasonRequest = reasonRequest.trim()
      if (necessaryFunds.trim()) payload.necessaryFunds = necessaryFunds.trim()
      if (internalInfo.trim()) payload.internalInfo = internalInfo.trim()
      if (workPlan.trim()) payload.workPlan = workPlan.trim()
      if (timeStart) payload.timeStart = `${date}T${timeStart}`
      if (timeEnd) payload.timeEnd = `${date}T${timeEnd}`

      const created = await requestsApi.addRequestWithExperience(payload)
      toast.success(parentId ? 'Заявка успешно продлена' : 'Заявка и выезд созданы')
      onCreated?.(created.requestId)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при создании заявки и выезда')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={handleAttemptClose}
        title={parentId ? `Продление заявки №${parentId}` : 'Новая заявка'}
        wide
      >
        <div className="create-form">
          {parentId && (
            <div style={{
              padding: '8px 12px',
              background: 'var(--accent-bg, rgba(52, 152, 219, 0.12))',
              borderRadius: 6,
              border: '1px solid var(--accent)',
              fontSize: '0.85rem',
              color: 'var(--text)',
              marginBottom: 8,
            }}>
              ℹ️ Создаётся дочерняя заявка для <strong>Заявки №{parentId}</strong> (по гарантии). Клиент зафиксирован.
            </div>
          )}

          <label className={`create-field${errors.clientId ? ' create-field-error' : ''}`}>
            <span className="create-label">Клиент <span className="create-required">*</span></span>
            {parentId ? (
              <div style={{
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--surface-hover, rgba(0,0,0,0.04))',
                fontWeight: 600,
                fontSize: '0.9rem',
                color: 'var(--text)',
              }}>
                {clientOptions.find(c => c.value === clientId)?.label || `Клиент #${clientId}`}
              </div>
            ) : (
              <Combobox
                options={clientOptions}
                value={clientId}
                onChange={val => { setClientId(val); clearError('clientId') }}
                placeholder="Выберите клиента"
              />
            )}
          </label>

          <label className={`create-field${errors.date ? ' create-field-error' : ''}`}>
            <span className="create-label">Дата <span className="create-required">*</span></span>
            <input className={`create-input${errors.date ? ' create-input-error' : ''}`} type="date" value={date} onChange={e => { setDate(e.target.value); clearError('date') }} />
          </label>
          <label className={`create-field${errors.reasonRequest ? ' create-field-error' : ''}`}>
            <span className="create-label">Причина заявки <span className="create-required">*</span></span>
            <textarea className="create-input create-textarea" value={reasonRequest} onChange={e => { setReasonRequest(e.target.value); clearError('reasonRequest') }} placeholder="Причина заявки (мин. 5 символов)" />
          </label>
          <label className="create-field">
            <span className="create-label">Необходимые средства</span>
            <textarea className="create-input create-textarea" value={necessaryFunds} onChange={e => setNecessaryFunds(e.target.value)} placeholder="Необходимые средства" />
          </label>
          <label className={`create-field${errors.managerId ? ' create-field-error' : ''}`}>
            <span className="create-label">Менеджер <span className="create-required">*</span></span>
            <Combobox options={managerOptions} value={managerId} onChange={val => { setManagerId(val); clearError('managerId') }} placeholder="Выберите менеджера" />
          </label>
          <label className="create-field">
            <span className="create-label">Внутренняя информация</span>
            <textarea className="create-input create-textarea" value={internalInfo} onChange={e => setInternalInfo(e.target.value)} placeholder="Внутренняя информация" />
          </label>

          <label className="create-field">
            <span className="create-label">Тип заявки</span>
            <select
              className="create-input"
              value={requestType}
              onChange={e => setRequestType(Number(e.target.value) as RequestType)}
            >
              <option value={RequestType.Service}>Сервис</option>
              <option value={RequestType.Guarantee}>Гарантия</option>
              <option value={RequestType.Production}>Производство</option>
            </select>
          </label>

          <div style={{ margin: '8px 0 4px', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text)' }}>Параметры выезда</span>
          </div>
          {isWarrantyVisit && <label className="create-field create-field-checkbox">
            <input type="checkbox" checked={isSubcontractWork} onChange={e => setIsSubcontractWork(e.target.checked)} />
            <span className="create-label">Подрядные работы</span>
            <span aria-hidden="true">{isSubcontractWork ? 'Да' : 'Нет'}</span>
          </label>}

          <label className={`create-field${errors.workersId ? ' create-field-error' : ''}`}>
            <span className="create-label">Сотрудники на выезд <span className="create-required">*</span></span>
            <MultiSelect
              options={workerOptions}
              values={workerIds}
              onChange={val => { setWorkerIds(val as number[]); clearError('workersId') }}
              placeholder="Выберите сотрудников"
            />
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
            <span className="create-label">План работ по выезду</span>
            <textarea className="create-input create-textarea" value={workPlan} onChange={e => setWorkPlan(e.target.value)} placeholder="План работ (если не заполнено, будет использована причина заявки)" />
          </label>
          <label className="create-field">
            <span className="create-label">Категория сложности</span>
            <ExperienceDifficultySelect className="create-input" value={difficultyType} onChange={setDifficultyType} />
          </label>

          <div className="create-actions">
            <Button variant="ghost" onClick={handleAttemptClose}>Отмена</Button>
            <Button onClick={handleCreate} disabled={saving}>
              {saving ? 'Создание...' : (parentId ? 'Продлить заявку' : 'Создать')}
            </Button>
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
