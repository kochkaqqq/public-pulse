import { useId, useState } from 'react'
import toast from 'react-hot-toast'
import {
  experiencesApi, WORK_ASSESSMENT_REASON_OPTIONS, WorkAssessmentReasonType,
  type WorkAssessment, type WorkAssessmentReason,
} from '../../api/experiences'
import { businessKey } from '../../queries/keys'
import { useBusinessData } from '../../queries/useBusinessData'
import { Button, Textarea } from '../ui'
import './WorkAssessmentForm.css'

interface WorkAssessmentFormProps {
  experienceId: number
  workers: { workerId: number; name: string }[]
  includeArchive?: boolean
  active?: boolean
}

export function WorkAssessmentForm({ experienceId, workers, includeArchive = false, active = true }: WorkAssessmentFormProps) {
  const titleId = useId()
  const outcomeName = useId()
  const [draft, setDraft] = useState<WorkAssessment>()
  const [pending, setPending] = useState<'save' | 'delete'>()
  const [error, setError] = useState('')
  const query = useBusinessData(
    businessKey('experiences', 'workAssessment', experienceId, includeArchive),
    ({ signal }) => experiencesApi.getWorkAssessment(experienceId, includeArchive, signal),
    { assessment: null, isArchived: false }, active,
  )
  const saved = query.data.assessment
  const value = draft ?? saved
  const workerIds = workers.map(worker => worker.workerId)
  const disabled = pending !== undefined || query.data.isArchived || workers.length === 0

  const change = (next: WorkAssessment) => {
    setError('')
    setDraft(next)
  }

  const changeReason = (type: WorkAssessmentReasonType, selected: boolean) => {
    if (!value) return
    const reasons = value.reasons.filter(reason => reason.type !== type)
    if (selected) reasons.push({ type, workerIds, otherText: null })
    change({ ...value, reasons })
  }

  const persist = async (intent: 'save' | 'delete') => {
    if (pending) return
    if (intent === 'save') {
      if (!draft) return
      if (draft.hasRemarks && draft.reasons.length === 0) {
        setError('Укажите хотя бы одну причину замечаний.')
        return
      }
      if (draft.reasons.some(reason => !reason.workerIds.some(id => workerIds.includes(id)))) {
        setError('Выберите хотя бы одного сотрудника для каждой причины.')
        return
      }
      if (draft.reasons.some(reason => reason.type === WorkAssessmentReasonType.Other && !reason.otherText?.trim())) {
        setError('Опишите причину «Другое».')
        return
      }
    }

    setPending(intent)
    setError('')
    try {
      if (intent === 'delete') {
        await experiencesApi.deleteWorkAssessment(experienceId)
        query.setData({ ...query.data, assessment: null })
      } else if (draft) {
        const assessment = await experiencesApi.saveWorkAssessment(experienceId, {
          ...draft,
          reasons: draft.reasons.map(reason => ({
            ...reason, workerIds: reason.workerIds.filter(id => workerIds.includes(id)),
          })),
        })
        query.setData({ ...query.data, assessment })
      }
      setDraft(undefined)
      toast.success(intent === 'save' ? 'Оценка работы сохранена' : 'Оценка работы удалена')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось изменить оценку работы.')
    } finally {
      setPending(undefined)
    }
  }

  return (
    <section className="work-assessment" aria-labelledby={titleId} hidden={!active}>
      <h3 id={titleId}>Оценка работы</h3>
      {query.loading ? <p role="status">Загрузка оценки…</p> : query.error && !query.data.assessment ? (
        <div className="work-assessment-actions">
          <span role="alert">Не удалось загрузить оценку работы.</span>
          <Button type="button" variant="secondary" size="sm" onClick={() => void query.refetch()}>Повторить</Button>
        </div>
      ) : (
        <>
          {!saved && !draft && <p>Без оценки</p>}
          {workers.length === 0 && <p>Назначьте сотрудников, чтобы оценить работу.</p>}
          <fieldset className="work-assessment-outcome" disabled={disabled}>
            <legend>Результат</legend>
            {[false, true].map(hasRemarks => (
              <label key={String(hasRemarks)}>
                <input
                  type="radio"
                  name={outcomeName}
                  checked={value?.hasRemarks === hasRemarks}
                  onChange={() => change({ hasRemarks, reasons: [] })}
                />
                {hasRemarks ? 'Есть замечания' : 'Замечаний по работе нет'}
              </label>
            ))}
          </fieldset>
          {value?.hasRemarks && (
            <fieldset className="work-assessment-reasons" disabled={disabled}>
              <legend>Причины замечаний</legend>
              {WORK_ASSESSMENT_REASON_OPTIONS.map(({ value: type, label }) => {
                const reason = value.reasons.find(item => item.type === type)
                const update = (next: WorkAssessmentReason) => {
                  change({ ...value, reasons: value.reasons.map(item => item.type === type ? next : item) })
                }
                return (
                  <div key={type} className="work-assessment-reason">
                    <label>
                      <input type="checkbox" checked={!!reason} onChange={event => changeReason(type, event.target.checked)} />
                      {label}
                    </label>
                    {reason && (
                      <div className="work-assessment-reason-detail">
                        {type === WorkAssessmentReasonType.Other && (
                          <label className="work-assessment-other">
                            Опишите причину
                            <Textarea required minRows={2} value={reason.otherText ?? ''} onChange={event => update({ ...reason, otherText: event.target.value })} />
                          </label>
                        )}
                        <fieldset className="work-assessment-workers">
                          <legend>К кому относится замечание</legend>
                          {workers.map(worker => (
                            <label key={worker.workerId}>
                              <input
                                type="checkbox"
                                checked={reason.workerIds.includes(worker.workerId)}
                                onChange={event => update({
                                  ...reason,
                                  workerIds: event.target.checked
                                    ? [...reason.workerIds, worker.workerId]
                                    : reason.workerIds.filter(id => id !== worker.workerId),
                                })}
                              />
                              {worker.name}
                            </label>
                          ))}
                        </fieldset>
                      </div>
                    )}
                  </div>
                )
              })}
            </fieldset>
          )}
          {error && <p className="work-assessment-error" role="alert">{error}</p>}
          {!query.data.isArchived && (workers.length > 0 || saved) && (
            <div className="work-assessment-actions">
              <Button type="button" size="sm" disabled={disabled || !draft} onClick={() => void persist('save')}>
                {pending === 'save' ? 'Сохранение…' : 'Сохранить'}
              </Button>
              {saved && (
                <Button type="button" size="sm" variant="ghost" disabled={!!pending} onClick={() => void persist('delete')}>
                  {pending === 'delete' ? 'Удаление…' : 'Удалить оценку'}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}
