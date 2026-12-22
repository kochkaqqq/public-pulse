import WorkerAssignmentPicker from '../accounts/WorkerAssignmentPicker'
import { useState, useEffect, useRef, useImperativeHandle, forwardRef } from 'react'
import DatePicker, { registerLocale } from 'react-datepicker'
import { ru } from 'date-fns/locale/ru'
import 'react-datepicker/dist/react-datepicker.css'

registerLocale('ru', ru)
import toast from 'react-hot-toast'
import { ExperienceDifficultyType, RequestType } from '../../api'
import type { ExperienceFull } from '../../api'
import type { UpdateExperiencePayload } from '../../api'
import { EntityLink } from '../entity'
import { Button, Textarea } from '../ui'
import ExperienceDifficultySelect from './ExperienceDifficultySelect'

function toDate(str: string): Date | null {
  if (!str) return null
  const d = new Date(str + 'T00:00:00')
  return isNaN(d.getTime()) ? null : d
}

function fromDate(d: Date | null): string {
  if (!d) return ''
  return d.toISOString().split('T')[0]
}

function toTimeDate(str: string): Date | null {
  if (!str) return null
  const d = new Date(`2000-01-01T${str}:00`)
  return isNaN(d.getTime()) ? null : d
}

function fromTimeDate(d: Date | null): string {
  if (!d) return ''
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}

export interface ExperienceInfoHandle {
  save: () => Promise<void>
  isDirty: boolean
}

interface ExperienceInfoProps {
  experience: ExperienceFull
  hasReport?: boolean
  onSave?: (payload: UpdateExperiencePayload) => Promise<void>
  onDirtyChange?: (dirty: boolean) => void
}

export const ExperienceInfo = forwardRef<ExperienceInfoHandle, ExperienceInfoProps>(function ExperienceInfo({ experience: incomingExperience, hasReport, onSave, onDirtyChange }: ExperienceInfoProps, ref) {
  const [experience, setAcceptedSource] = useState(incomingExperience)
  const acceptSavedSource = useRef(false)
  const [workPlan, setWorkPlan] = useState(experience.workPlan || '')
  const originalDifficultyType = experience.difficultyType ?? ExperienceDifficultyType.Simple
  const [difficultyType, setDifficultyType] = useState(originalDifficultyType)
  const [garant, setGarant] = useState(experience.garant)
  const [isSubcontractWork, setIsSubcontractWork] = useState(experience.isSubcontractWork ?? false)
  const [doneWork, setDoneWork] = useState(experience.doneWork || '')
  const [usedMaterials, setUsedMaterials] = useState(experience.usedMaterials || '')
  const [isWorkDone, setIsWorkDone] = useState(experience.isWorkDone)
  const [remainWork, setRemainWork] = useState(experience.remainWork || '')
  const [isWorkPlaceClean, setIsWorkPlaceClean] = useState(experience.isWorkPlaceClean)
  const [isTaskAccepted, setIsTaskAccepted] = useState(experience.isTaskAccepted)
  const [date, setDate] = useState(experience.date?.split('T')[0] || '')
  const [timeStart, setTimeStart] = useState(experience.timeStart?.slice(11, 16) || '')
  const [timeEnd, setTimeEnd] = useState(experience.timeEnd?.slice(11, 16) || '')
  const [workersIds, setWorkersIds] = useState<(string | number)[]>(
    experience.workers?.map(w => w.workerId) || []
  )
  const [saving, setSaving] = useState(false)

  const subcontractWorkChanged = garant && isSubcontractWork !== (experience.isSubcontractWork ?? false)
  const isDirty = workPlan !== (experience.workPlan || '')
    || difficultyType !== originalDifficultyType
    || garant !== experience.garant
    || subcontractWorkChanged
    || doneWork !== (experience.doneWork || '')
    || usedMaterials !== (experience.usedMaterials || '')
    || isWorkDone !== experience.isWorkDone
    || remainWork !== (experience.remainWork || '')
    || isWorkPlaceClean !== experience.isWorkPlaceClean
    || isTaskAccepted !== experience.isTaskAccepted
    || date !== (experience.date?.split('T')[0] || '')
    || timeStart !== (experience.timeStart?.slice(11, 16) || '')
    || timeEnd !== (experience.timeEnd?.slice(11, 16) || '')
    || JSON.stringify(workersIds) !== JSON.stringify(experience.workers?.map(w => w.workerId) || [])

  useEffect(() => {
    if (saving || incomingExperience === experience) return
    if (isDirty && incomingExperience.experienceId === experience.experienceId && !acceptSavedSource.current) return
    acceptSavedSource.current = false
    setAcceptedSource(incomingExperience)
    setWorkPlan(incomingExperience.workPlan || '')
    setDifficultyType(incomingExperience.difficultyType ?? ExperienceDifficultyType.Simple)
    setGarant(incomingExperience.garant)
    setIsSubcontractWork(incomingExperience.isSubcontractWork ?? false)
    setDoneWork(incomingExperience.doneWork || '')
    setUsedMaterials(incomingExperience.usedMaterials || '')
    setIsWorkDone(incomingExperience.isWorkDone)
    setRemainWork(incomingExperience.remainWork || '')
    setIsWorkPlaceClean(incomingExperience.isWorkPlaceClean)
    setIsTaskAccepted(incomingExperience.isTaskAccepted)
    setDate(incomingExperience.date?.split('T')[0] || '')
    setTimeStart(incomingExperience.timeStart?.slice(11, 16) || '')
    setTimeEnd(incomingExperience.timeEnd?.slice(11, 16) || '')
    setWorkersIds(incomingExperience.workers?.map(w => w.workerId) || [])

  }, [incomingExperience, experience, isDirty, saving])

  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])

  const handleRevert = () => {
    setWorkPlan(experience.workPlan || '')
    setDifficultyType(originalDifficultyType)
    setGarant(experience.garant)
    setIsSubcontractWork(experience.isSubcontractWork ?? false)
    setDoneWork(experience.doneWork || '')
    setUsedMaterials(experience.usedMaterials || '')
    setIsWorkDone(experience.isWorkDone)
    setRemainWork(experience.remainWork || '')
    setIsWorkPlaceClean(experience.isWorkPlaceClean)
    setIsTaskAccepted(experience.isTaskAccepted)
    setDate(experience.date?.split('T')[0] || '')
    setTimeStart(experience.timeStart?.slice(11, 16) || '')
    setTimeEnd(experience.timeEnd?.slice(11, 16) || '')
    setWorkersIds(experience.workers?.map(w => w.workerId) || [])
  }

  const handleSave = async () => {
    if (!onSave || !isDirty) return
    setSaving(true)
    try {
      const payload: UpdateExperiencePayload = { experienceId: experience.experienceId }
      if (workPlan !== (experience.workPlan || '')) payload.workPlan = workPlan
      if (difficultyType !== originalDifficultyType) payload.difficultyType = difficultyType
      if (garant !== experience.garant) payload.garant = garant
      if (subcontractWorkChanged) payload.isSubcontractWork = isSubcontractWork
      if (doneWork !== (experience.doneWork || '')) payload.doneWork = doneWork
      if (usedMaterials !== (experience.usedMaterials || '')) payload.usedMaterials = usedMaterials
      if (isWorkDone !== experience.isWorkDone) payload.isWorkDone = isWorkDone
      if (remainWork !== (experience.remainWork || '')) payload.remainWork = remainWork
      if (isWorkPlaceClean !== experience.isWorkPlaceClean) payload.isWorkPlaceClean = isWorkPlaceClean
      if (isTaskAccepted !== experience.isTaskAccepted) payload.isTaskAccepted = isTaskAccepted
      if (date !== (experience.date?.split('T')[0] || '')) payload.date = date
      if (timeStart !== (experience.timeStart?.slice(11, 16) || '')) payload.timeStart = timeStart ? `${date}T${timeStart}` : null
      if (timeEnd !== (experience.timeEnd?.slice(11, 16) || '')) payload.timeEnd = timeEnd ? `${date}T${timeEnd}` : null
      if (JSON.stringify(workersIds) !== JSON.stringify(experience.workers?.map(w => w.workerId))) {
        payload.workersId = workersIds.map(Number)
      }
      await onSave(payload)
      acceptSavedSource.current = true
      toast.success('Выезд сохранён')
    } catch {
      toast.error('Ошибка при сохранении выезда')
    } finally {
      setSaving(false)
    }
  }

  useImperativeHandle(ref, () => ({
    save: handleSave,
    isDirty,
  }))

  const lockFields = hasReport

  return (
    <div>
      <div className="info-grid">
        <div className="info-row">
          <span className="info-label">Клиент</span>
          <span className="info-value">
            {experience.request?.client?.clientId ? (
              <EntityLink type="clients" id={experience.request.client.clientId}>
                {experience.request.client.name}
              </EntityLink>
            ) : experience.request?.client?.name || '—'}
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Заявка</span>
          <span className="info-value">
            {experience.request?.requestId ? (
              <EntityLink type="requests" id={experience.request.requestId}>
                {experience.request.reasonRequest || experience.request.reason || '—'}
              </EntityLink>
            ) : experience.request?.reasonRequest || experience.request?.reason || '—'}
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Дата</span>
          <span className="info-value">
            <DatePicker
              selected={toDate(date)}
              onChange={(d: Date | null) => setDate(fromDate(d))}
              disabled={lockFields}
              className="info-input"
              wrapperClassName="datepicker-wrapper"
              dateFormat="dd.MM.yyyy"
              locale="ru"
              placeholderText="Выберите дату"
            />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Время</span>
          <span className="info-value" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <DatePicker
              selected={toTimeDate(timeStart)}
              onChange={(d: Date | null) => setTimeStart(fromTimeDate(d))}
              disabled={lockFields}
              className="info-input"
              wrapperClassName="datepicker-wrapper"
              showTimeSelectOnly
              showTimeSelect
              timeIntervals={15}
              dateFormat="HH:mm"
              timeFormat="HH:mm"
              timeCaption="Начало"
              placeholderText="Начало"
            />
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>—</span>
            <DatePicker
              selected={toTimeDate(timeEnd)}
              onChange={(d: Date | null) => setTimeEnd(fromTimeDate(d))}
              disabled={lockFields}
              className="info-input"
              wrapperClassName="datepicker-wrapper"
              showTimeSelectOnly
              showTimeSelect
              timeIntervals={15}
              dateFormat="HH:mm"
              timeFormat="HH:mm"
              timeCaption="Конец"
              placeholderText="Конец"
            />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Сотрудники</span>
          <span className="info-value">
            {lockFields ? (
              experience.workers?.length
                ? experience.workers.map((w, i) => (
                    <span key={w.workerId}>
                      {i > 0 && ', '}
                      <EntityLink type="workers" id={w.workerId}>
                        {w.name}
                      </EntityLink>
                    </span>
                  ))
                : '—'
            ) : (
              <WorkerAssignmentPicker
                existing={experience.workers ?? []}
                values={workersIds}
                onChange={setWorkersIds}

              />
            )}
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Гарантия</span>
          <span className="info-value">
            <input
              type="checkbox"
              aria-label="Гарантия"
              checked={garant}
              disabled={garant && experience.request?.requestType === RequestType.Guarantee}
              onChange={e => setGarant(e.target.checked)}
              className="info-checkbox"
            />
          </span>
        </div>
        {garant && <label className="info-row">
          <span className="info-label">Подрядные работы</span>
          <span className="info-value info-checkbox-choice">
            <input type="checkbox" className="info-checkbox" checked={isSubcontractWork}
              onChange={e => setIsSubcontractWork(e.target.checked)} />
            <span aria-hidden="true">{isSubcontractWork ? 'Да' : 'Нет'}</span>
          </span>
        </label>}
        <div className="info-row">
          <span className="info-label">План работ</span>
          <span className="info-value">
            <Textarea minRows={3} value={workPlan} onChange={e => setWorkPlan(e.target.value)} />
          </span>
        </div>
        <label className="info-row">
          <span className="info-label">Категория сложности</span>
          <span className="info-value">
            <ExperienceDifficultySelect value={difficultyType} onChange={setDifficultyType} />
          </span>
        </label>
        <div className="info-row">
          <span className="info-label">Выполненная работа</span>
          <span className="info-value">
            <Textarea minRows={3} value={doneWork} onChange={e => setDoneWork(e.target.value)} />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Использованные материалы</span>
          <span className="info-value">
            <Textarea minRows={3} value={usedMaterials} onChange={e => setUsedMaterials(e.target.value)} />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Работа выполнена</span>
          <span className="info-value">
            <input
              type="checkbox"
              checked={isWorkDone}
              onChange={e => setIsWorkDone(e.target.checked)}
              className="info-checkbox"
            />
          </span>
        </div>
        {!isWorkDone && (
          <div className="info-row">
            <span className="info-label">Остаток работы</span>
            <span className="info-value">
              <Textarea minRows={3} value={remainWork} onChange={e => setRemainWork(e.target.value)} />
            </span>
          </div>
        )}
        <div className="info-row">
          <span className="info-label">Рабочее место чисто</span>
          <span className="info-value">
            <input
              type="checkbox"
              checked={isWorkPlaceClean}
              onChange={e => setIsWorkPlaceClean(e.target.checked)}
              className="info-checkbox"
            />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Задача принята</span>
          <span className="info-value">
            <input
              type="checkbox"
              checked={isTaskAccepted}
              onChange={e => setIsTaskAccepted(e.target.checked)}
              className="info-checkbox"
            />
          </span>
        </div>
      </div>
      <div className="client-form-actions">
        <Button variant="ghost" onClick={handleRevert} disabled={!isDirty || saving}>
          Отменить
        </Button>
        <Button onClick={handleSave} disabled={!isDirty || saving}>
          {saving ? 'Сохранение...' : 'Сохранить'}
        </Button>
      </div>
    </div>
  )
})
