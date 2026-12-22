import { useServerQuery } from '../ui/useServerQuery'
import WorkerAssignmentPicker from '../accounts/WorkerAssignmentPicker'
import { Fragment, useEffect, useId, useState, useRef } from 'react'
import { format } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import DatePicker from 'react-datepicker'
import toast from 'react-hot-toast'
import { reportsApi, experiencesApi, notificationsApi, checkListsApi, ExperienceDifficultyType, RequestType } from '../../api'
import type { Report, ReportReview, MediaFile, CheckListTemplate, CheckListValueType, ExperienceEmailLog } from '../../api'
import type { ExperienceFull, UpdateExperiencePayload, UpdateReportPayload } from '../../api'
import { Modal, ConfirmDialog, Textarea, Button } from '../ui'
import { InfoTable } from '../ui'
import { EntityChatButton } from '../chat/EntityChatButton'
import { useAuth } from '../../contexts/AuthContext'
import type { InfoRow } from '../ui/InfoTable'
import { MediaFilePreview } from '../media/MediaFilePreview'
import { EntityLink } from '../entity'
import { downloadAllMediaAsZip } from '../../utils/fileDownload'
import { changedWorkerTimes } from '../../utils/workerReportTimes'
import ExperienceDifficultySelect from './ExperienceDifficultySelect'
import { canManageWorkAssessments } from '../../api/experiences'
import { WorkAssessmentForm } from './WorkAssessmentForm'
import CreateExperienceModal, { type CreateExperienceDefaults } from '../create/CreateExperienceModal'

const locale = ru
const visitDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Yekaterinburg', year: 'numeric', month: '2-digit', day: '2-digit',
})

function nextWorkingVisitDate() {
  const { year, month, day } = Object.fromEntries(visitDateFormatter.formatToParts(new Date()).map(part => [part.type, part.value]))
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  do {
    date.setUTCDate(date.getUTCDate() + 1)
  } while (date.getUTCDay() === 0 || date.getUTCDay() === 6)
  return date.toISOString().slice(0, 10)
}

interface ExperienceModalProps {
  experienceId: number | null
  sourceTitle?: string
  includeArchive?: boolean
  onClose: () => void
  onSaved?: (experience: any) => void
  onDeleted?: (id: number) => void
}

export function ExperienceModal({ experienceId, sourceTitle, includeArchive = false, onClose, onSaved, onDeleted }: ExperienceModalProps) {
  const { user } = useAuth()
  const futureEquipmentInputId = useId()
  const remainWorkInputId = useId()
  const isSuperAdmin = user?.roles?.some((r: string) => r.toLowerCase() === 'superadmin') ?? false
  const isWorker = user?.roles?.some((r: string) => r.toLowerCase() === 'worker') ?? false

  const [experience, setExperience] = useState<any>(null)
  const isReportApproved = experience?.reportState === 2
  const isWorkerBlocked = isWorker && isReportApproved
  const [report, setReport] = useState<Report | null>(null)
  const [review, setReview] = useState<ReportReview | null>(null)
  const [reviewStatusError, setReviewStatusError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [extensionDefaults, setExtensionDefaults] = useState<CreateExperienceDefaults | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [tab, setTab] = useState<'report' | 'checklist' | 'evaluation' | 'additionalWork'>('report')

  const [additionalWorkExists, setAdditionalWorkExists] = useState(false)
  const [addWorkDescription, setAddWorkDescription] = useState('')
  const [addWorkUsedMaterials, setAddWorkUsedMaterials] = useState('')
  const [addWorkIsSignedByHead, setAddWorkIsSignedByHead] = useState(false)
  const [addWorkDeleted, setAddWorkDeleted] = useState(false)
  const origAdditionalWork = useRef<{ exists: boolean; description: string; usedMaterials: string; isSignedByHead: boolean }>({ exists: false, description: '', usedMaterials: '', isSignedByHead: false })

  const [workPlan, setWorkPlan] = useState('')
  const [difficultyType, setDifficultyType] = useState<ExperienceDifficultyType>(ExperienceDifficultyType.Simple)
  const [garant, setGarant] = useState(false)
  const [isSubcontractWork, setIsSubcontractWork] = useState(false)
  const [doneWork, setDoneWork] = useState('')
  const [usedMaterials, setUsedMaterials] = useState('')
  const [isWorkDone, setIsWorkDone] = useState(false)
  const [remainWork, setRemainWork] = useState('')
  const [isWorkPlaceClean, setIsWorkPlaceClean] = useState(false)
  const [isTaskAccepted, setIsTaskAccepted] = useState(false)
  const [date, setDate] = useState('')
  const [timeStart, setTimeStart] = useState('')
  const [timeEnd, setTimeEnd] = useState('')
  const [workersIds, setWorkersIds] = useState<(string | number)[]>([])
  const [workerTimes, setWorkerTimes] = useState<Record<number, { timeStart: string | null; timeEnd: string | null }>>({})
  const [reportMediaNew, setReportMediaNew] = useState<MediaFile[]>([])
  const [reportMediaRemoved, setReportMediaRemoved] = useState<string[]>([])
  const [mediaDescriptions, setMediaDescriptions] = useState<Record<string, string>>({})
  const origMediaDescriptions = useRef<Record<string, string>>({})
  const [uploadingMedia, setUploadingMedia] = useState(false)

  const [equipmentWorkedCount, setEquipmentWorkedCount] = useState(0)
  const [equipmentNames, setEquipmentNames] = useState<string[]>([])
  const origEquipmentWorkedCount = useRef(0)
  const origEquipmentNames = useRef<string[]>([])

  const [checklist, setChecklist] = useState<Array<{ id?: number; name: string; valueType: CheckListValueType; value: string; notes: string; equipmentValues: string[] }>>([])
  const [templateModalOpen, setTemplateModalOpen] = useState(false)
  const [templates, setTemplates] = useState<CheckListTemplate[]>([])
  const [loadingTemplates, setLoadingTemplates] = useState(false)

  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [newDate, setNewDate] = useState<Date | null>(null)
  const [rescheduling, setRescheduling] = useState(false)
  const calendarRef = useRef<HTMLDivElement>(null)

  const [customOpen, setCustomOpen] = useState(false)
  const [customMessage, setCustomMessage] = useState('')
  const [customRedirect, setCustomRedirect] = useState(false)
  const [sendingCustom, setSendingCustom] = useState(false)

  const [sendingRemind, setSendingRemind] = useState(false)
  const [sendingRepeat, setSendingRepeat] = useState(false)
  const [sendingActEmail, setSendingActEmail] = useState(false)
  const [downloadingZip, setDownloadingZip] = useState(false)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
        setRescheduleOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  useEffect(() => {
    if (isWorkDone && experience) {
      setRemainWork(experience.remainWork || '')
    }
  }, [isWorkDone])

  const hasReport = !!report
  const isReportAccepted = review?.status === 'Approved'
  const showRepeat = !hasReport || (review != null && !isReportAccepted)
  const clientName = experience?.request?.client?.name || ''

  const origDateStr = experience ? (experience.date?.split('T')[0] || '') : ''
  const origTimeStart = experience ? (experience.timeStart?.slice(11, 16) || '') : ''
  const origTimeEnd = experience ? (experience.timeEnd?.slice(11, 16) || '') : ''
  const originalDifficultyType = experience?.difficultyType ?? ExperienceDifficultyType.Simple
  const subcontractWorkChanged = garant && isSubcontractWork !== (experience?.isSubcontractWork ?? false)

  const isDirty = experience && (
    workPlan !== (experience.workPlan || '')
    || difficultyType !== originalDifficultyType
    || garant !== (experience.garant ?? false)
    || subcontractWorkChanged
    || doneWork !== (experience.doneWork || '')
    || usedMaterials !== (experience.usedMaterials || '')
    || isWorkDone !== (experience.isWorkDone ?? false)
    || remainWork !== (experience.remainWork || '')
    || isWorkPlaceClean !== (experience.isWorkPlaceClean ?? false)
    || isTaskAccepted !== (experience.isTaskAccepted ?? false)
    || date !== origDateStr
    || timeStart !== origTimeStart
    || timeEnd !== origTimeEnd
    || JSON.stringify(workersIds) !== JSON.stringify(experience.workers?.map((w: any) => w.workerId) || [])
  )
  if (experience) {
    const diffs: string[] = []
    if (workPlan !== (experience.workPlan || '')) diffs.push('workPlan')
    if (difficultyType !== originalDifficultyType) diffs.push('difficultyType')
    if (garant !== (experience.garant ?? false)) diffs.push('garant')
    if (subcontractWorkChanged) diffs.push('isSubcontractWork')
    if (doneWork !== (experience.doneWork || '')) diffs.push('doneWork')
    if (usedMaterials !== (experience.usedMaterials || '')) diffs.push('usedMaterials')
    if (isWorkDone !== (experience.isWorkDone ?? false)) diffs.push('isWorkDone')
    if (remainWork !== (experience.remainWork || '')) diffs.push('remainWork')
    if (isWorkPlaceClean !== (experience.isWorkPlaceClean ?? false)) diffs.push('isWorkPlaceClean')
    if (isTaskAccepted !== (experience.isTaskAccepted ?? false)) diffs.push('isTaskAccepted')
    if (date !== origDateStr) diffs.push(`date(${date} !== ${origDateStr})`)
    if (timeStart !== origTimeStart) diffs.push(`timeStart(${timeStart} !== ${origTimeStart})`)
    if (timeEnd !== origTimeEnd) diffs.push(`timeEnd(${timeEnd} !== ${origTimeEnd})`)
    if (JSON.stringify(workersIds) !== JSON.stringify(experience.workers?.map((w: any) => w.workerId) || [])) diffs.push('workersIds')
    if (diffs.length) console.log('[isDirty]', diffs)
  }

  const origReport = useRef<any>(null)
  useEffect(() => { origReport.current = report }, [report?.reportId])
  const origReview = useRef<any>(null)
  const origTimes = useRef<Record<number, { timeStart: string | null; timeEnd: string | null }>>({})
  const origChecklist = useRef<Array<{ id?: number; name: string; valueType: CheckListValueType; value: string; notes: string; equipmentValues: string[] }>>([])
  const reviewDirty = Boolean(
    (origReview.current && !review) ||
    (!origReview.current && review != null && (
      Boolean(review.status) ||
      Boolean(review.comment?.trim())
    )) ||
    (review && origReview.current && (
      (review.status ?? null) !== (origReview.current.status ?? null) ||
      (review.comment ?? '') !== (origReview.current.comment ?? '')
    ))
  )
  const futureEquipmentDirty = (report?.futureEquipment ?? '') !== (origReport.current?.futureEquipment ?? '')
  const reportDirty = Boolean(report && (
    !origReport.current
    || report.startTime !== origReport.current.startTime
    || report.endTime !== origReport.current.endTime
    || report.doneWork !== origReport.current.doneWork
    || report.usedMaterials !== origReport.current.usedMaterials
    || futureEquipmentDirty
    || (report.isWorkDone ?? false) !== (origReport.current.isWorkDone ?? false)
    || (report.remainWork ?? '') !== (origReport.current.remainWork ?? '')
    || (report.isWorkplaceClean ?? false) !== (origReport.current.isWorkplaceClean ?? false)
  ))
  const timesDirty = JSON.stringify(workerTimes) !== JSON.stringify(origTimes.current)
  const descriptionsDirty = JSON.stringify(mediaDescriptions) !== JSON.stringify(origMediaDescriptions.current)
  const mediaDirty = reportMediaNew.length > 0 || reportMediaRemoved.length > 0 || descriptionsDirty
  const checklistDirty =
    equipmentWorkedCount !== origEquipmentWorkedCount.current ||
    JSON.stringify(equipmentNames) !== JSON.stringify(origEquipmentNames.current) ||
    JSON.stringify(checklist) !== JSON.stringify(origChecklist.current)
  const additionalWorkDirty = (
    (origAdditionalWork.current.exists && addWorkDeleted) ||
    (!origAdditionalWork.current.exists && additionalWorkExists && !addWorkDeleted) ||
    (additionalWorkExists && !addWorkDeleted && (
      addWorkDescription !== origAdditionalWork.current.description ||
      addWorkUsedMaterials !== origAdditionalWork.current.usedMaterials ||
      addWorkIsSignedByHead !== origAdditionalWork.current.isSignedByHead
    ))
  )
  if (checklistDirty) console.log('[checklistDirty]', { count: equipmentWorkedCount, names: equipmentNames, checklist })
  if (report && origReport.current) {
    const rdiffs: string[] = []
    if (report.startTime !== origReport.current.startTime) rdiffs.push('startTime')
    if (report.endTime !== origReport.current.endTime) rdiffs.push('endTime')
    if (report.doneWork !== origReport.current.doneWork) rdiffs.push('doneWork')
    if (report.usedMaterials !== origReport.current.usedMaterials) rdiffs.push('usedMaterials')
    if (futureEquipmentDirty) rdiffs.push('futureEquipment')
    if ((report.isWorkDone ?? false) !== (origReport.current.isWorkDone ?? false)) rdiffs.push('isWorkDone')
    if ((report.remainWork ?? '') !== (origReport.current.remainWork ?? '')) rdiffs.push('remainWork')
    if ((report.isWorkplaceClean ?? false) !== (origReport.current.isWorkplaceClean ?? false)) rdiffs.push('isWorkplaceClean')
    if (rdiffs.length) console.log('[reportDirty]', rdiffs)
  }
  if (review && origReview.current) {
    const rdiffs: string[] = []
    if ((review.status ?? null) !== (origReview.current.status ?? null)) rdiffs.push('status')
    if ((review.comment ?? '') !== (origReview.current.comment ?? '')) rdiffs.push('comment')
    if (rdiffs.length) console.log('[reviewDirty]', rdiffs)
  }

  const isAnythingDirty = Boolean(
    isDirty || reviewDirty || reportDirty || timesDirty || mediaDirty || checklistDirty || additionalWorkDirty
  )

  useServerQuery({
    queryKey: ['business', 'experiences', 'editor', experienceId, includeArchive],
    queryFn: ({ signal }) => Promise.all([
      experiencesApi.getExperience(experienceId!, signal, includeArchive),
      reportsApi.getByExperience(experienceId!, signal, includeArchive).catch(error => {
        if ((error as { status?: number }).status === 404) return null
        throw error
      }),
    ]),
    enabled: !!experienceId,
    acceptData: !isAnythingDirty && !saving && !uploadingMedia,
    setLoading,
    onError: error => {
      if ((error as { status?: number }).status === 404) setExperience(null)
      else toast.error(error.message || 'Не удалось обновить данные')
    },
    onData: ([exp, rep]) => {
        setExperience(exp)
        setReport(rep)
        origReport.current = rep
        const times: Record<number, { timeStart: string | null; timeEnd: string | null }> = {}
        const infos = (exp?.workerReportInfos && exp.workerReportInfos.length > 0) ? exp.workerReportInfos : (rep?.workerReportInfos || [])
        infos.forEach((info: any) => {
          times[info.workerId] = { timeStart: info.timeStart ?? null, timeEnd: info.timeEnd ?? null }
        })
        setWorkerTimes(times)
        origTimes.current = times
        setReportMediaNew([])
        setReportMediaRemoved([])
        const descs: Record<string, string> = {}
        ;(rep?.mediaFiles || []).forEach((f: MediaFile) => {
          descs[f.name] = f.description || ''
        })
        setMediaDescriptions(descs)
        origMediaDescriptions.current = { ...descs }
        setWorkPlan(exp.workPlan || '')
        setDifficultyType(exp.difficultyType ?? ExperienceDifficultyType.Simple)
        setGarant(exp.garant)
        setIsSubcontractWork(exp.isSubcontractWork ?? false)
        setDoneWork(exp.doneWork || '')
        setUsedMaterials(exp.usedMaterials || '')
        setIsWorkDone(exp.isWorkDone)
        setRemainWork(exp.remainWork || '')
        setIsWorkPlaceClean(exp.isWorkPlaceClean)
        setIsTaskAccepted(exp.isTaskAccepted)
        setDate(exp.date?.split('T')[0] || '')
        setTimeStart(exp.timeStart?.slice(11, 16) || '')
        setTimeEnd(exp.timeEnd?.slice(11, 16) || '')
        setWorkersIds(exp.workers?.map((w: any) => w.workerId) || [])
        let initialReview = rep?.reportReview ? { ...rep.reportReview } : null
        if (exp.reportState === 1 || exp.reportState === 0) {
          if (initialReview) {
            initialReview = { ...initialReview, status: null as any }
          }
        }
        origReview.current = initialReview ? { ...initialReview } : null
        setReview(initialReview)
        const count = exp.checkList?.equipmentWorkedCount || 0
        const eqNames = exp.checkList?.equipmentNames || []
        setEquipmentWorkedCount(count)
        setEquipmentNames(eqNames)
        origEquipmentWorkedCount.current = count
        origEquipmentNames.current = eqNames

        const items = (exp.checkList?.items || []).map((i: any) => ({
          id: i.checkListItemId,
          name: i.name || '',
          valueType: (i.valueType || 'String') as CheckListValueType,
          value: i.value ?? '',
          notes: i.notes ?? '',
          equipmentValues: i.equipmentValues || [],
        }))
        setChecklist(items)
        origChecklist.current = items

        const aw = exp.additionalWork
        if (aw) {
          setAdditionalWorkExists(true)
          setAddWorkDescription(aw.description || '')
          setAddWorkUsedMaterials(aw.usedMaterials || '')
          setAddWorkIsSignedByHead(aw.isSignedByHead ?? false)
          setAddWorkDeleted(false)
          origAdditionalWork.current = { exists: true, description: aw.description || '', usedMaterials: aw.usedMaterials || '', isSignedByHead: aw.isSignedByHead ?? false }
        } else {
          setAdditionalWorkExists(false)
          setAddWorkDescription('')
          setAddWorkUsedMaterials('')
          setAddWorkIsSignedByHead(false)
          setAddWorkDeleted(false)
          origAdditionalWork.current = { exists: false, description: '', usedMaterials: '', isSignedByHead: false }
        }
      },
  })

  const workerRows = experience ? (() => {
    const byId = new Map<number, any>()
    ;(experience.workers || []).forEach((w: any) => {
      byId.set(w.workerId, {
        workerId: w.workerId,
        name: w.name || `#${w.workerId}`,
        location: '',
        latitude: null,
        longitude: null,
        downtimes: [],
      })
    })
    const infos = (experience.workerReportInfos && experience.workerReportInfos.length > 0)
      ? experience.workerReportInfos
      : (report?.workerReportInfos || [])
    infos.forEach((info: any) => {
      const prev = byId.get(info.workerId) || {
        workerId: info.workerId,
        name: `#${info.workerId}`,
        location: '',
        latitude: null,
        longitude: null,
        downtimes: [],
      }
      byId.set(info.workerId, {
        ...prev,
        location: info.location || '',
        latitude: info.latitude ?? prev.latitude ?? null,
        longitude: info.longitude ?? prev.longitude ?? null,
        downtimes: info.downtimes || [],
      })
    })
    return [...byId.values()]
  })() : []

  const [now, setNow] = useState(Date.now())
  const hasAnyActiveDowntime = workerRows.some((r: any) =>
    (r.downtimes || []).some((d: any) => !d.timeEnd)
  )

  useEffect(() => {
    if (!hasAnyActiveDowntime) return
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [hasAnyActiveDowntime])

  const formatDowntimeElapsed = (timeStart: string, currentNow: number): string => {
    const diffSec = Math.max(0, Math.floor((currentNow - new Date(timeStart).getTime()) / 1000))
    const hrs = Math.floor(diffSec / 3600)
    const mins = Math.floor((diffSec % 3600) / 60)
    const secs = diffSec % 60
    if (hrs > 0) return `${hrs} ч ${mins} мин`
    return `${mins} мин ${secs} с`
  }

  const formatDowntimeMinutes = (minutes: number): string => {
    if (minutes < 1) return '< 1 мин'
    const h = Math.floor(minutes / 60)
    const m = Math.round(minutes % 60)
    if (h > 0) return m > 0 ? `${h} ч ${m} мин` : `${h} ч`
    return `${m} мин`
  }

  const mediaInputRef = useRef<HTMLInputElement>(null)

  const handleAddMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    setUploadingMedia(true)
    const toastId = toast.loading(`Загрузка файлов (0/${files.length})...`)
    try {
      const uploaded: MediaFile[] = []
      for (let i = 0; i < files.length; i++) {
        toast.loading(`Загрузка файлов (${i + 1}/${files.length})...`, { id: toastId })
        const media = await reportsApi.uploadMedia(files[i])
        uploaded.push(media)
        setMediaDescriptions(prev => ({ ...prev, [media.name]: media.description || '' }))
      }
      setReportMediaNew(prev => [...prev, ...uploaded])
      toast.success(`Успешно загружено файлов: ${uploaded.length}`, { id: toastId })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при загрузке файлов', { id: toastId })
    } finally {
      setUploadingMedia(false)
    }
  }

  const handleRemoveMedia = (name: string) => {
    setReportMediaRemoved(prev => prev.includes(name) ? prev : [...prev, name])
  }

  const handleDropPendingMedia = (name: string) => {
    setReportMediaNew(prev => prev.filter(f => f.name !== name))
  }

  const handleEquipmentCountChange = (countStr: string) => {
    const count = Math.max(0, parseInt(countStr, 10) || 0)
    setEquipmentWorkedCount(count)
    setEquipmentNames(prev => {
      const next = [...prev]
      if (count > next.length) {
        while (next.length < count) next.push('')
      } else if (count < next.length) {
        next.length = count
      }
      return next
    })
    setChecklist(prev =>
      prev.map(item => {
        const eqVals = [...(item.equipmentValues || [])]
        if (count > eqVals.length) {
          while (eqVals.length < count) eqVals.push(item.valueType === 'Bool' ? 'false' : '')
        } else if (count < eqVals.length) {
          eqVals.length = count
        }
        return { ...item, equipmentValues: eqVals }
      })
    )
  }

  const updateEquipmentName = (index: number, name: string) => {
    setEquipmentNames(prev => prev.map((n, i) => (i === index ? name : n)))
  }

  const updateChecklistItem = (
    index: number,
    patch: Partial<{ name: string; valueType: CheckListValueType; value: string; notes: string; equipmentValues: string[] }>
  ) => {
    setChecklist(prev => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const updateItemEquipmentValue = (itemIndex: number, eqIndex: number, val: string) => {
    setChecklist(prev =>
      prev.map((item, i) => {
        if (i !== itemIndex) return item
        const eqVals = [...(item.equipmentValues || [])]
        while (eqVals.length <= eqIndex) eqVals.push('')
        eqVals[eqIndex] = val
        return { ...item, equipmentValues: eqVals }
      })
    )
  }

  const removeChecklistItem = (index: number) => {
    setChecklist(prev => prev.filter((_, i) => i !== index))
  }

  const addChecklistItem = () => {
    const eqVals: string[] = []
    for (let i = 0; i < equipmentWorkedCount; i++) eqVals.push('')
    setChecklist(prev => [...prev, { name: '', valueType: 'String', value: '', notes: '', equipmentValues: eqVals }])
  }

  useServerQuery({
    queryKey: ['business', 'checklistTemplates', 'list'],
    queryFn: ({ signal }) => checkListsApi.getTemplates(signal),
    enabled: templateModalOpen,
    onData: setTemplates,
    setLoading: setLoadingTemplates,
    onError: error => toast.error(error.message || 'Ошибка при загрузке шаблонов'),
  })
  const openTemplatePicker = () => setTemplateModalOpen(true)

  const addFromTemplate = (template: CheckListTemplate) => {
    const rows = (template.items || []).map(item => {
      const eqVals: string[] = []
      for (let i = 0; i < equipmentWorkedCount; i++) eqVals.push(item.valueType === 'Bool' ? 'false' : '')
      return {
        name: item.name || '',
        valueType: item.valueType,
        value: item.valueType === 'Bool' ? 'false' : '',
        notes: '',
        equipmentValues: eqVals,
      }
    })
    setChecklist(prev => [...prev, ...rows])
    setTemplateModalOpen(false)
  }

  const persistWorkerTimes = async (): Promise<boolean> => {
    if (isWorkerBlocked || !timesDirty) return false
    const rowsToUpsert = changedWorkerTimes(workerRows.map(r => r.workerId), workerTimes, origTimes.current)
    for (const row of rowsToUpsert) {
      if (!row.timeStart) throw new Error(`Укажите начало смены сотрудника #${row.workerId}.`)
      if (row.timeEnd && new Date(row.timeEnd) < new Date(row.timeStart))
        throw new Error(`Окончание смены сотрудника #${row.workerId} не может быть раньше начала.`)
    }
    const results = await Promise.allSettled(rowsToUpsert.map(row =>
      reportsApi.updateWorkerReportInfo({
        experienceId: experience.experienceId,
        workerId: row.workerId,
        timeStart: row.timeStart || null,
        timeEnd: row.timeEnd || null,
      })
    ))
    const successful = { ...origTimes.current }
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') successful[rowsToUpsert[index].workerId] = workerTimes[rowsToUpsert[index].workerId]
    })
    origTimes.current = successful
    const failures = results.flatMap((result, index) => result.status === 'rejected'
      ? [`#${rowsToUpsert[index].workerId}: ${result.reason instanceof Error ? result.reason.message : 'Ошибка сохранения'}`] : [])
    if (failures.length) throw new Error(`Не удалось сохранить время: ${failures.join('; ')}. Успешные изменения сохранены.`)
    return true
  }

  const persistReport = async (): Promise<Report | null> => {
    if (isWorkerBlocked || !report || (!reportDirty && !mediaDirty)) return null
    const current = report
    const payload: UpdateReportPayload = {
      id: current.reportId || 0,
      experienceId: experience.experienceId,
      updateOn: new Date().toISOString(),
      startTime: current.startTime || null,
      endTime: current.endTime || null,
      doneWork: current.doneWork || '',
      usedMaterials: current.usedMaterials || '',
      isWorkDone: current.isWorkDone ?? null,
      remainWork: current.remainWork || '',
      isWorkplaceClean: current.isWorkplaceClean ?? null,
    }
    const updateMediaFiles = Object.entries(mediaDescriptions)
      .filter(([name, desc]) => origMediaDescriptions.current[name] !== undefined && desc !== origMediaDescriptions.current[name])
      .map(([name, description]) => ({ name, description }))

    if (futureEquipmentDirty) payload.futureEquipment = current.futureEquipment ?? ''
    if (updateMediaFiles.length > 0) payload.updateMediaFiles = updateMediaFiles
    if (reportMediaNew.length > 0) {
      payload.files = reportMediaNew.map(f => ({
        ...f,
        description: mediaDescriptions[f.name] !== undefined ? mediaDescriptions[f.name] : (f.description || '')
      }))
    }
    if (reportMediaRemoved.length > 0) payload.filesToRemove = reportMediaRemoved
    const updated = await reportsApi.updateReport(payload)
    setReport(updated)
    origReport.current = updated
    origMediaDescriptions.current = { ...mediaDescriptions }
    setReportMediaNew([])
    setReportMediaRemoved([])
    return updated
  }

  const handleGenerateAct = async () => {
    if (!experience) return
    if (!report) {
      toast.error('Отчёт по данному выезду ещё не добавлен')
      return
    }
    const missingStart = !report.startTime
    const missingEnd = !report.endTime
    if (missingStart || missingEnd) {
      toast.error(
        missingStart && missingEnd
          ? 'Укажите время начала и окончания отчёта'
          : missingStart
            ? 'Укажите время начала отчёта'
            : 'Укажите время окончания отчёта'
      )
      return
    }
    setSaving(true)
    try {
      await persistReport()
      reportsApi.generateActByExperience(experience.experienceId)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при формировании акта')
    } finally {
      setSaving(false)
    }
  }

  const handleSendActToClient = async () => {
    if (!experience) return
    if (!report) {
      toast.error('Отчёт по данному выезду ещё не добавлен')
      return
    }
    const missingStart = !report.startTime
    const missingEnd = !report.endTime
    if (missingStart || missingEnd) {
      toast.error(
        missingStart && missingEnd
          ? 'Укажите время начала и окончания отчёта'
          : missingStart
            ? 'Укажите время начала отчёта'
            : 'Укажите время окончания отчёта'
      )
      return
    }
    setSendingActEmail(true)
    const toastId = toast.loading('Отправка акта клиенту...')
    try {
      await persistReport()
      const res = await reportsApi.sendActToClient(experience.experienceId)
      toast.success(res.message || 'Акт успешно отправлен клиенту', { id: toastId })
      try {
        const refreshed = await experiencesApi.getExperience(experience.experienceId)
        setExperience(refreshed)
      } catch { /* ignore refresh error */ }
    } catch (err: any) {
      console.error('[SendActToClient Error]', err)
      let msg = 'Ошибка при отправке письма'
      if (err?.message) {
        try {
          const parsed = JSON.parse(err.message)
          msg = parsed.message || parsed.error || err.message
        } catch {
          msg = err.message
        }
      }
      toast.error(msg, { id: toastId })
    } finally {
      setSendingActEmail(false)
    }
  }

  const handleSaveAll = async (): Promise<boolean> => {
    const hasEvaluationData = Boolean(review?.comment?.trim())

    if (hasEvaluationData && !review?.status) {
      setTab('evaluation')
      setReviewStatusError(true)
      toast.error('Укажите решение по отчёту (Принят / Доработка)')
      return false
    }

    setSaving(true)
    let needRefresh = false
    try {
      if (isDirty) {
        const payload: UpdateExperiencePayload = { experienceId: experience.experienceId }
        if (workPlan !== (experience.workPlan || '')) payload.workPlan = workPlan
        if (difficultyType !== originalDifficultyType) payload.difficultyType = difficultyType
        if (garant !== (experience.garant ?? false)) payload.garant = garant
        if (subcontractWorkChanged) payload.isSubcontractWork = isSubcontractWork
        if (doneWork !== (experience.doneWork || '')) payload.doneWork = doneWork
        if (usedMaterials !== (experience.usedMaterials || '')) payload.usedMaterials = usedMaterials
        if (isWorkDone !== (experience.isWorkDone ?? false)) payload.isWorkDone = isWorkDone
        if (remainWork !== (experience.remainWork || '')) payload.remainWork = remainWork
        if (isWorkPlaceClean !== (experience.isWorkPlaceClean ?? false)) payload.isWorkPlaceClean = isWorkPlaceClean
        if (isTaskAccepted !== (experience.isTaskAccepted ?? false)) payload.isTaskAccepted = isTaskAccepted
        if (date !== origDateStr) payload.date = date
        if (timeStart !== origTimeStart) payload.timeStart = timeStart ? `${date}T${timeStart}` : null
        if (timeEnd !== origTimeEnd) payload.timeEnd = timeEnd ? `${date}T${timeEnd}` : null
        if (JSON.stringify(workersIds) !== JSON.stringify(experience.workers?.map((w: any) => w.workerId) || [])) {
          payload.workersId = workersIds.map(Number)
        }
        const updated = await experiencesApi.updateExperience(payload)
        setExperience(updated)
        setGarant(updated.garant)
        setIsSubcontractWork(updated.isSubcontractWork ?? false)
        if (onSaved) onSaved(updated)
      }
      if (timesDirty) {
        if (await persistWorkerTimes()) needRefresh = true
      }
      let savedReport: Report | null = null
      if (reportDirty || mediaDirty) {
        savedReport = await persistReport()
        if (savedReport) needRefresh = true
      }
      const targetReportId = savedReport?.reportId ?? report?.reportId ?? 0
      if (reviewDirty) {
        if (origReview.current && !review) {
          await reportsApi.upsertReview({
            reportId: targetReportId,
            experienceId: experience?.experienceId || 0,
            status: null,
            comment: '',
          })
          origReview.current = null
          needRefresh = true
        } else if (review) {
          await reportsApi.upsertReview({
            reportId: targetReportId,
            experienceId: experience?.experienceId || 0,
            status: review.status ?? null,
            comment: review.comment || '',
          })
          const newReview = review.status ? {
            ...(origReview.current || { reportReviewId: 0, createdAt: new Date().toISOString() }),
            status: review.status,
            comment: review.comment || '',
            reportId: targetReportId,
          } : null
          origReview.current = newReview
          setReview(newReview)
          needRefresh = true
        }
      }
      if (checklistDirty && !isWorkerBlocked) {
        await checkListsApi.upsertCheckList({
          experienceId: experience.experienceId,
          equipmentWorkedCount,
          equipmentNames,
          items: checklist.map(item => ({
            id: item.id,
            name: item.name,
            valueType: item.valueType,
            value: item.value || null,
            notes: item.notes || null,
            equipmentValues: item.equipmentValues,
          })),
        })
        needRefresh = true
      }
      if (additionalWorkDirty) {
        if (addWorkDeleted && origAdditionalWork.current.exists) {
          await experiencesApi.deleteAdditionalWork(experience.experienceId)
          setAdditionalWorkExists(false)
          setAddWorkDeleted(false)
          origAdditionalWork.current = { exists: false, description: '', usedMaterials: '', isSignedByHead: false }
          needRefresh = true
        } else if (additionalWorkExists && !addWorkDeleted) {
          const savedAw = await experiencesApi.upsertAdditionalWork({
            experienceId: experience.experienceId,
            description: addWorkDescription,
            usedMaterials: addWorkUsedMaterials,
            isSignedByHead: addWorkIsSignedByHead,
          })
          origAdditionalWork.current = { exists: true, description: savedAw.description || '', usedMaterials: savedAw.usedMaterials || '', isSignedByHead: savedAw.isSignedByHead ?? false }
          needRefresh = true
        }
      }
      if (needRefresh) {
        const refreshed = await experiencesApi.getExperience(experience.experienceId)
        setExperience(refreshed)
        if (checklistDirty) {
          const count = refreshed.checkList?.equipmentWorkedCount || 0
          const eqNames = refreshed.checkList?.equipmentNames || []
          setEquipmentWorkedCount(count)
          setEquipmentNames(eqNames)
          origEquipmentWorkedCount.current = count
          origEquipmentNames.current = eqNames

          const freshItems = (refreshed.checkList?.items || []).map((i: any) => ({
            id: i.checkListItemId,
            name: i.name || '',
            valueType: (i.valueType || 'String') as CheckListValueType,
            value: i.value ?? '',
            notes: i.notes ?? '',
            equipmentValues: i.equipmentValues || [],
          }))
          setChecklist(freshItems)
          origChecklist.current = freshItems
        }
        const aw = refreshed.additionalWork
        if (aw) {
          setAdditionalWorkExists(true)
          setAddWorkDescription(aw.description || '')
          setAddWorkUsedMaterials(aw.usedMaterials || '')
          setAddWorkIsSignedByHead(aw.isSignedByHead ?? false)
          setAddWorkDeleted(false)
          origAdditionalWork.current = { exists: true, description: aw.description || '', usedMaterials: aw.usedMaterials || '', isSignedByHead: aw.isSignedByHead ?? false }
        } else {
          setAdditionalWorkExists(false)
          setAddWorkDescription('')
          setAddWorkUsedMaterials('')
          setAddWorkIsSignedByHead(false)
          setAddWorkDeleted(false)
          origAdditionalWork.current = { exists: false, description: '', usedMaterials: '', isSignedByHead: false }
        }
        if (onSaved) onSaved(refreshed)
      }
      toast.success('Сохранено')
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при сохранении')
      return false
    } finally {
      setSaving(false)
    }
  }

  const handleReschedule = async () => {
    if (!experience || !newDate) return
    setRescheduling(true)
    try {
      await experiencesApi.updateExperience({
        experienceId: experience.experienceId,
        date: format(newDate, 'yyyy-MM-dd'),
      })
      setExperience((prev: any) => prev ? { ...prev, date: newDate.toISOString() } : null)
      setDate(format(newDate, 'yyyy-MM-dd'))
      setRescheduleOpen(false)
      toast.success('Дата изменена')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при переносе')
    } finally {
      setRescheduling(false)
    }
  }

  const workerIds = experience
    ? [...new Set([
        ...(experience.workers?.map((w: any) => w.workerId) || []),
      ])]
    : []

  const dateLocaleStr = experience ? format(new Date(experience.date), 'd MMMM', { locale }) : ''
  const timeLocaleStr = experience?.timeStart
    ? new Date(experience.timeStart).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    : ''

  const handleRemind = async () => {
    setSendingRemind(true)
    try {
      await notificationsApi.sendToWorkers(
        workerIds,
        'Напоминание',
        `Выезд к клиенту ${clientName} на ${dateLocaleStr} в ${timeLocaleStr}`,
      )
      toast.success('Напоминание отправлено')
    } catch {
      toast.error('Ошибка при отправке')
    } finally {
      setSendingRemind(false)
    }
  }

  const handleRepeat = async () => {
    setSendingRepeat(true)
    try {
      if (!hasReport) {
        await notificationsApi.sendToWorkers(
          workerIds,
          'Напоминание',
          `Не забудьте отправить отчёт по выезду к клиенту ${clientName} на ${dateLocaleStr}`,
        )
      } else {
        await notificationsApi.sendToWorkers(
          workerIds,
          'Требуются правки',
          `Отчёт по выезду к клиенту ${clientName} на ${dateLocaleStr} отправлен на доработку. Внесите правки.`,
        )
      }
      toast.success('Уведомление отправлено')
    } catch {
      toast.error('Ошибка при отправке')
    } finally {
      setSendingRepeat(false)
    }
  }

  const handleSendCustom = async () => {
    if (!customMessage.trim()) return
    setSendingCustom(true)
    try {
      await notificationsApi.sendToWorkers(
        workerIds,
        'Уведомление',
        customMessage.trim(),
        customRedirect ? { route: `/experiences/${experience?.experienceId}` } : undefined,
      )
      setCustomOpen(false)
      setCustomMessage('')
      setCustomRedirect(false)
      toast.success('Уведомление отправлено')
    } catch {
      toast.error('Ошибка при отправке')
    } finally {
      setSendingCustom(false)
    }
  }

  const handleDelete = async () => {
    if (!experienceId) return
    setDeleting(true)
    try {
      await experiencesApi.deleteExperience(experienceId)
      toast.success('Выезд удалён')
      if (onDeleted) onDeleted(experienceId)
      setConfirmDelete(false)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при удалении')
    } finally {
      setDeleting(false)
    }
  }

  const handleClose = () => {
    if (isDirty || reportDirty || timesDirty || mediaDirty || reviewDirty || checklistDirty || additionalWorkDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  const handleConfirmDiscard = () => {
    setReviewStatusError(false)
    setConfirmClose(false)
    onClose()
  }

  const handleExtendVisit = () => {
    const source: ExperienceFull = experience
    setExtensionDefaults({
      date: nextWorkingVisitDate(),
      clientId: source.request?.client?.clientId,
      requestId: source.request?.requestId,
      workersId: source.workers?.filter(worker => !worker.isArchive).map(worker => worker.workerId),
      difficultyType: originalDifficultyType,
      garant: source.garant,
      isSubcontractWork: source.garant && (source.isSubcontractWork ?? false),
      workPlan: origReport.current?.reportId ? (origReport.current.remainWork ?? '') : '',
    })
  }

  const handleRevert = () => {
    setReviewStatusError(false)
    if (!experience) return
    setWorkPlan(experience.workPlan || '')
    setDifficultyType(originalDifficultyType)
    setGarant(experience.garant ?? false)
    setIsSubcontractWork(experience.isSubcontractWork ?? false)
    setDoneWork(experience.doneWork || '')
    setUsedMaterials(experience.usedMaterials || '')
    setIsWorkDone(experience.isWorkDone ?? false)
    setRemainWork(experience.remainWork || '')
    setIsWorkPlaceClean(experience.isWorkPlaceClean ?? false)
    setIsTaskAccepted(experience.isTaskAccepted ?? false)
    setDate(experience.date?.split('T')[0] || '')
    setTimeStart(experience.timeStart?.slice(11, 16) || '')
    setTimeEnd(experience.timeEnd?.slice(11, 16) || '')
    setWorkersIds(experience.workers?.map((w: any) => w.workerId) || [])
    setReport(origReport.current)
    setWorkerTimes({ ...(origTimes.current || {}) })
    setReportMediaNew([])
    setReportMediaRemoved([])
    setReview(origReview.current)
    setEquipmentWorkedCount(origEquipmentWorkedCount.current)
    setEquipmentNames([...origEquipmentNames.current])
    setChecklist([...origChecklist.current])
    setAdditionalWorkExists(origAdditionalWork.current.exists)
    setAddWorkDescription(origAdditionalWork.current.description)
    setAddWorkUsedMaterials(origAdditionalWork.current.usedMaterials)
    setAddWorkIsSignedByHead(origAdditionalWork.current.isSignedByHead)
    setAddWorkDeleted(false)
  }

  const infoRows: InfoRow[] = experience ? [
    {
      label: 'Клиент',
      value: experience.request?.client
        ? <EntityLink type="clients" id={experience.request.client.clientId} sourceTitle={'Выезд: ' + (experience.workPlan?.slice(0, 30) || '')}>{experience.request.client.name}</EntityLink>
        : '—',
    },
    {
      label: 'Заявка',
      value: experience.request
        ? <EntityLink type="requests" id={experience.request.requestId} sourceTitle={'Выезд: ' + (experience.workPlan?.slice(0, 30) || '')}>{experience.request.reasonRequest || experience.request.reason || `#${experience.request.requestId}`}</EntityLink>
        : '—',
    },
    {
      label: 'Дата',
      value: <DatePicker selected={date ? new Date(date + 'T00:00:00') : null}
        onChange={(v: Date | null) => setDate(v ? format(v, 'yyyy-MM-dd') : '')}
        dateFormat="d MMMM yyyy" locale={ru} className="info-textarea" wrapperClassName="datepicker-wrapper"
        placeholderText="Выберите дату" />,
    },
    {
      label: 'Время',
      value: <span style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: '0.85rem' }}>
        <input type="time" value={timeStart} onChange={e => setTimeStart(e.target.value)}
          style={{ fontSize: '0.85rem', color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '2px 6px', outline: 'none', width: 90 }} />
        <span style={{ color: 'var(--text-secondary)' }}>—</span>
        <input type="time" value={timeEnd} onChange={e => setTimeEnd(e.target.value)}
          style={{ fontSize: '0.85rem', color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '2px 6px', outline: 'none', width: 90 }} />
      </span>,
    },
    {
      label: 'Сотрудники',
      value: <WorkerAssignmentPicker existing={experience?.workers ?? []} values={workersIds} onChange={v => setWorkersIds(v.map(Number))}  />,
    },
    {
      label: 'Гарантия',
      value: <label className="info-checkbox-choice">
        <input type="checkbox" aria-label="Гарантия" className="info-checkbox" checked={garant}
          disabled={garant && experience.request?.requestType === RequestType.Guarantee}
          onChange={e => setGarant(e.target.checked)} />
        <span aria-hidden="true">{garant ? 'Да' : 'Нет'}</span>
      </label>,
    },
    ...(garant ? [{
      label: 'Подрядные работы',
      value: <label className="info-checkbox-choice">
        <input type="checkbox" aria-label="Подрядные работы" className="info-checkbox"
          checked={isSubcontractWork} onChange={e => setIsSubcontractWork(e.target.checked)} />
        <span aria-hidden="true">{isSubcontractWork ? 'Да' : 'Нет'}</span>
      </label>,
    }] : []),
    { label: 'План работ', value: <Textarea value={workPlan} onChange={e => setWorkPlan(e.target.value)} minRows={1} /> },
    { label: 'Категория сложности', value: <ExperienceDifficultySelect value={difficultyType} onChange={setDifficultyType} /> },
    {
      label: 'Отправка отчёта',
      value: experience.emailLogs && experience.emailLogs.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.85rem' }}>
          {experience.emailLogs.map((log: ExperienceEmailLog) => (
            <div key={log.experienceEmailLogId} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 500 }}>✉️ {format(new Date(log.sentAt), 'dd.MM.yyyy HH:mm')}</span>
              <span style={{ color: 'var(--text-secondary)' }}>— {log.manager?.name || 'Менеджер'}</span>
              <span style={{ color: 'var(--text-muted, #888)', fontSize: '0.8rem' }}>({log.recipientEmail})</span>
            </div>
          ))}
        </div>
      ) : (
        <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Не отправлялся</span>
      ),
    },
    // { label: 'Выполненная работа', value: <Textarea value={doneWork} onChange={e => setDoneWork(e.target.value)} minRows={1} /> },
    // { label: 'Использованные материалы', value: <Textarea value={usedMaterials} onChange={e => setUsedMaterials(e.target.value)} minRows={1} /> },
    // ...(!isWorkDone ? [{ label: 'Что необходимо доделать', value: <Textarea value={remainWork} onChange={e => setRemainWork(e.target.value)} minRows={1} /> } as InfoRow] : []),
    // { label: 'Рабочее место чисто', value: <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text)' }}><input type="checkbox" checked={isWorkPlaceClean} onChange={e => setIsWorkPlaceClean(e.target.checked)} style={{ accentColor: 'var(--accent)', width: 16, height: 16, cursor: 'pointer' }} />{isWorkPlaceClean ? 'Да' : 'Нет'}</label> },
    // { label: 'Задача принята', value: <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text)' }}><input type="checkbox" checked={isTaskAccepted} onChange={e => setIsTaskAccepted(e.target.checked)} style={{ accentColor: 'var(--accent)', width: 16, height: 16, cursor: 'pointer' }} />{isTaskAccepted ? 'Да' : 'Нет'}</label> },
  ] : []

  if (!experienceId) return null

  return (
    <Modal open={!!experienceId} onClose={handleClose} title="" huge noHeader>
      {loading ? (
        <div className="loading-container"><div className="loading-spinner" /><p className="loading-text">Загрузка...</p></div>
      ) : experience ? (
        <div className="mw-modal">
          <div className="mw-header">
            <button className="mw-back" onClick={handleClose}>←</button>
            {sourceTitle && <span className="mw-source">{sourceTitle}</span>}
            <div className="mw-actions experience-modal-actions">
              <EntityChatButton kind="experience" entityId={experience.experienceId} />
              <button type="button" className="chat-button chat-entity-button" onClick={handleExtendVisit}>Продлить выезд</button>
              {!hasReport && (
                <div style={{ position: 'relative', display: 'inline-flex' }}>
                  <button className="mw-action-btn" title="Перенести" onClick={() => setRescheduleOpen(v => !v)}>📅</button>
                  {rescheduleOpen && (
                    <div className="reschedule-popover" ref={calendarRef}>
                      <input type="date" className="filter-date-input"
                        value={newDate ? format(newDate, 'yyyy-MM-dd') : ''}
                        onChange={e => setNewDate(e.target.value ? new Date(e.target.value + 'T00:00:00') : null)} />
                      <div style={{ padding: '8px 12px 12px', borderTop: '1px solid var(--border)' }}>
                        <button className="cm-footer-btn cm-footer-btn-primary"
                          disabled={!newDate || rescheduling} onClick={handleReschedule}
                          style={{ width: '100%' }}>
                          {rescheduling ? '...' : `Перенести на ${newDate ? format(newDate, 'd MMM', { locale }) : ''}`}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {!hasReport && (
                <button className="mw-action-btn" title="Напомнить" onClick={handleRemind} disabled={sendingRemind}>🔔</button>
              )}
              {showRepeat && (
                <button className="mw-action-btn" title="Повторное уведомление" onClick={handleRepeat} disabled={sendingRepeat}>🔄</button>
              )}
              <button className="mw-action-btn" title="Сформировать отчёт" onClick={handleGenerateAct}>📄</button>
              <button className="mw-action-btn" title="Отправить акт клиенту" onClick={handleSendActToClient} disabled={sendingActEmail}>✉️</button>
              <button className="mw-action-btn" title="Кастомное уведомление" onClick={() => setCustomOpen(true)}>💬</button>
              <button className="mw-action-btn mw-action-danger" title="Удалить" onClick={() => setConfirmDelete(true)}>🗑️</button>
              <button className="mw-action-btn" title="Закрыть" onClick={handleClose}>✕</button>
            </div>
          </div>

          <div className="mw-body">
            <InfoTable rows={infoRows} />

            <div className="mw-tabs">
              <button className={`mw-tab ${tab === 'report' ? 'active' : ''}`} onClick={() => setTab('report')}>
                Отчёт
              </button>
              <button className={`mw-tab ${tab === 'checklist' ? 'active' : ''}`} onClick={() => setTab('checklist')}>
                Чеклист{checklist.length > 0 ? <span className="mw-tab-count">{checklist.length}</span> : null}
              </button>
              <button className={`mw-tab ${tab === 'evaluation' ? 'active' : ''}`} onClick={() => setTab('evaluation')}>
                Оценка
              </button>
              <button className={`mw-tab ${tab === 'additionalWork' ? 'active' : ''}`} onClick={() => setTab('additionalWork')}>
                Доп. работы
                {additionalWorkExists && !addWorkDeleted ? (
                  addWorkIsSignedByHead ? (
                    <span className="mw-tab-count" style={{ background: '#10b981', color: '#fff', marginLeft: 6 }}>✓</span>
                  ) : (
                    <span className="mw-tab-count" style={{ background: '#f59e0b', color: '#fff', marginLeft: 6 }}>⚠️</span>
                  )
                ) : null}
              </button>
            </div>

            <div className="mw-tab-content">
              {tab === 'report' && (
                <div style={{ marginTop: 8 }}>
                  {!report ? (
                    <div style={{ padding: '28px 16px', textAlign: 'center' }}>
                      <p style={{ color: 'var(--text-secondary)', marginBottom: 16, fontSize: '0.9rem' }}>
                        Отчёт по данному выезду отсутствует.
                      </p>
                      {!isWorkerBlocked && (
                        <Button
                          onClick={() => {
                            const initialReport: Report = {
                              reportId: 0,
                              experienceId: experience.experienceId,
                              date: experience.date || new Date().toISOString(),
                              startTime: null,
                              endTime: null,
                              doneWork: '',
                              usedMaterials: '',
                              isWorkDone: true,
                              remainWork: '',
                              isWorkplaceClean: true,
                              isWorkAccept: true,
                              managerComment: null,
                              status: 0,
                              mediaIds: [],
                              mediaFiles: [],
                              workerReportInfos: [],
                            }
                            setReport(initialReport)
                          }}
                        >
                          + Добавить отчёт
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="report-detail">
                      {isWorkerBlocked && (
                        <div style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', borderRadius: 6, padding: '8px 12px', fontSize: '0.85rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span>🔒</span>
                          <span>Отчёт проверен и принят. Редактирование заблокировано для сотрудников.</span>
                        </div>
                      )}
                      <div className="rd-label">Дата отчёта</div>
                      <div className="rd-value">
                        {report.date ? new Date(report.date).toLocaleDateString('ru-RU') : '—'}
                      </div>
                      <div className="rd-label">Время (начало — конец)</div>
                      <div className="rd-value" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <input type="time" disabled={isWorkerBlocked} value={report.startTime ? report.startTime.slice(11, 16) : ''}
                          onChange={e => { const v = e.target.value; const b = (report.startTime || report.endTime || new Date().toISOString()).slice(0, 10); setReport((p: any) => ({ ...(p || {}), startTime: v ? `${b}T${v}:00` : null })) }}
                          style={{ fontSize: '0.85rem', color: 'var(--text)', background: 'var(--surface)', border: report.startTime ? '1px solid var(--border)' : '1px solid #e11d48', borderRadius: 6, padding: '2px 6px', outline: 'none', width: 90 }} />
                        <span style={{ color: 'var(--text-secondary)' }}>—</span>
                        <input type="time" disabled={isWorkerBlocked} value={report.endTime ? report.endTime.slice(11, 16) : ''}
                          onChange={e => { const v = e.target.value; const b = (report.startTime || report.endTime || new Date().toISOString()).slice(0, 10); setReport((p: any) => ({ ...(p || {}), endTime: v ? `${b}T${v}:00` : null })) }}
                          style={{ fontSize: '0.85rem', color: 'var(--text)', background: 'var(--surface)', border: report.endTime ? '1px solid var(--border)' : '1px solid #e11d48', borderRadius: 6, padding: '2px 6px', outline: 'none', width: 90 }} />
                      </div>
                      <div className="rd-label">Выполненная работа</div>
                      <div className="rd-value">
                        <Textarea minRows={1} disabled={isWorkerBlocked} value={report.doneWork || ''} onChange={e => setReport((p: any) => ({ ...(p || {}), doneWork: e.target.value }))} />
                      </div>
                      <div className="rd-label">Использованные материалы</div>
                      <div className="rd-value">
                        <Textarea minRows={1} disabled={isWorkerBlocked} value={report.usedMaterials || ''} onChange={e => setReport((p: any) => ({ ...(p || {}), usedMaterials: e.target.value }))} />
                      </div>
                      <label className="rd-label" htmlFor={futureEquipmentInputId}>Необходимые средства на будущее</label>
                      <div className="rd-value">
                        <Textarea
                          id={futureEquipmentInputId}
                          minRows={1}
                          disabled={isWorkerBlocked}
                          value={report.futureEquipment ?? ''}
                          onChange={e => {
                            const futureEquipment = e.target.value
                            setReport(current => current && { ...current, futureEquipment })
                          }}
                        />
                      </div>
                      <div className="rd-label">План выполнен</div>
                      <div className="rd-value">
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--text)', cursor: isWorkerBlocked ? 'default' : 'pointer' }}>
                          <input type="checkbox" disabled={isWorkerBlocked} checked={report.isWorkDone ?? false} onChange={e => setReport((p: any) => ({ ...(p || {}), isWorkDone: e.target.checked }))}
                            style={{ accentColor: 'var(--accent)', width: 16, height: 16, cursor: isWorkerBlocked ? 'default' : 'pointer' }} />
                          {report.isWorkDone ? 'Да' : 'Нет'}
                        </label>
                      </div>
                      <label className="rd-label" htmlFor={remainWorkInputId}>Что необходимо доделать</label>
                      <div className="rd-value">
                        <Textarea
                          id={remainWorkInputId}
                          minRows={1}
                          disabled={isWorkerBlocked}
                          value={report.remainWork || ''}
                          onChange={e => {
                            const remainWork = e.target.value
                            setReport(current => current && { ...current, remainWork })
                          }}
                        />
                      </div>
                      <div className="rd-label">Рабочее место чисто</div>
                      <div className="rd-value">
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--text)', cursor: isWorkerBlocked ? 'default' : 'pointer' }}>
                          <input type="checkbox" disabled={isWorkerBlocked} checked={report.isWorkplaceClean ?? false} onChange={e => setReport((p: any) => ({ ...(p || {}), isWorkplaceClean: e.target.checked }))}
                            style={{ accentColor: 'var(--accent)', width: 16, height: 16, cursor: isWorkerBlocked ? 'default' : 'pointer' }} />
                          {report.isWorkplaceClean ? 'Да' : 'Нет'}
                        </label>
                      </div>

                      {(() => {
                        const visibleMedia = (report.mediaFiles || []).filter((f: MediaFile) => !reportMediaRemoved.includes(f.name))
                        const totalVisible = visibleMedia.length + reportMediaNew.length
                        const handleDownloadAll = async () => {
                          if (!visibleMedia.length) return
                          setDownloadingZip(true)
                          const toastId = toast.loading('Подготовка файлов...')
                          try {
                            const success = await downloadAllMediaAsZip(
                              visibleMedia,
                              `фото-${format(new Date(experience.date), 'dd.MM.yyyy')}.zip`,
                              text => toast.loading(text, { id: toastId })
                            )
                            if (success) {
                              toast.success('Файлы успешно сохранены', { id: toastId })
                            } else {
                              toast.dismiss(toastId)
                            }
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Ошибка скачивания архива', { id: toastId })
                          } finally {
                            setDownloadingZip(false)
                          }
                        }
                        return (
                          <>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                              <div className="rd-label" style={{ margin: 0 }}>Файлы{totalVisible > 0 ? ` (${totalVisible})` : ''}</div>
                              {visibleMedia.length > 0 && (
                                <button
                                  type="button"
                                  className="cm-action-btn"
                                  disabled={downloadingZip}
                                  onClick={handleDownloadAll}
                                  style={{ fontSize: '0.8rem', padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                                >
                                  <span>📥</span>
                                  <span>{downloadingZip ? 'Скачивание...' : `Скачать все (${visibleMedia.length})`}</span>
                                </button>
                              )}
                            </div>
                            <div className="rd-value">
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
                                {visibleMedia.map((file: MediaFile) => (
                                  <div key={file.name} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6, width: 160 }}>
                                    <div style={{ position: 'relative' }}>
                                      <MediaFilePreview file={{ ...file, description: mediaDescriptions[file.name] ?? file.description }} />
                                      {!isWorkerBlocked && (
                                        <button type="button" title="Удалить файл"
                                          className="mw-action-btn mw-action-danger"
                                          style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, padding: 0, lineHeight: 1, fontSize: 15, borderRadius: '50%' }}
                                          onClick={() => handleRemoveMedia(file.name)}>×</button>
                                      )}
                                    </div>
                                    <input
                                      type="text"
                                      disabled={isWorkerBlocked}
                                      placeholder="Подпись к файлу..."
                                      value={mediaDescriptions[file.name] ?? file.description ?? ''}
                                      onChange={e => setMediaDescriptions(prev => ({ ...prev, [file.name]: e.target.value }))}
                                      style={{
                                        fontSize: '0.75rem',
                                        padding: '4px 6px',
                                        borderRadius: 6,
                                        border: '1px solid var(--border)',
                                        background: 'var(--surface)',
                                        color: 'var(--text)',
                                        outline: 'none',
                                        width: '100%',
                                        boxSizing: 'border-box',
                                      }}
                                    />
                                  </div>
                                ))}
                                {reportMediaNew.map((file: MediaFile) => (
                                  <div key={file.name} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6, width: 160 }}>
                                    <div style={{ position: 'relative' }}>
                                      <MediaFilePreview file={{ ...file, description: mediaDescriptions[file.name] ?? file.description }} />
                                      {!isWorkerBlocked && (
                                        <button type="button" title="Удалить"
                                          className="mw-action-btn mw-action-danger"
                                          style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, padding: 0, lineHeight: 1, fontSize: 15, borderRadius: '50%' }}
                                          onClick={() => handleDropPendingMedia(file.name)}>×</button>
                                      )}
                                    </div>
                                    <input
                                      type="text"
                                      disabled={isWorkerBlocked}
                                      placeholder="Подпись к файлу..."
                                      value={mediaDescriptions[file.name] ?? file.description ?? ''}
                                      onChange={e => setMediaDescriptions(prev => ({ ...prev, [file.name]: e.target.value }))}
                                      style={{
                                        fontSize: '0.75rem',
                                        padding: '4px 6px',
                                        borderRadius: 6,
                                        border: '1px solid var(--border)',
                                        background: 'var(--surface)',
                                        color: 'var(--text)',
                                        outline: 'none',
                                        width: '100%',
                                        boxSizing: 'border-box',
                                      }}
                                    />
                                  </div>
                                ))}
                              </div>
                              {reportMediaRemoved.length > 0 && (
                                <span style={{ fontSize: '0.75rem', color: '#e74c3c', display: 'block', marginTop: 8 }}>
                                  Будет удалено файлов: {reportMediaRemoved.length}
                                </span>
                              )}
                              {!isWorkerBlocked && (
                                <div style={{ marginTop: 8 }}>
                                  <button className="cm-action-btn" disabled={uploadingMedia} onClick={() => mediaInputRef.current?.click()}>
                                    {uploadingMedia ? 'Загрузка...' : '+ Добавить файлы'}
                                  </button>
                                  <input ref={mediaInputRef} type="file" multiple accept="image/*,video/*" hidden onChange={handleAddMedia} />
                                </div>
                              )}
                            </div>
                          </>
                        )
                      })()}
                    </div>
                  )}

                  {workerRows.length > 0 && (
                    <div style={{ marginTop: 24, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                      <h4 style={{ margin: '0 0 12px', fontSize: '0.9rem', color: 'var(--text)' }}>
                        Время работы сотрудников
                      </h4>
                      <div className="report-detail-workers" style={{ marginTop: 0 }}>
                        <div className="rd-header">Сотрудник</div>
                        <div className="rd-header">Начало</div>
                        <div className="rd-header">Конец</div>
                        <div className="rd-header">Простой</div>
                        <div className="rd-header">Местоположение</div>
                        {workerRows.map((row: any) => {
                          const wt = workerTimes[row.workerId] || { timeStart: null, timeEnd: null }
                          const setTime = (field: 'timeStart' | 'timeEnd', val: string) => {
                            setWorkerTimes(prev => ({
                              ...prev,
                              [row.workerId]: {
                                ...(prev[row.workerId] || { timeStart: null, timeEnd: null }),
                                [field]: val ? `${(report?.startTime || report?.endTime || experience?.date || new Date().toISOString()).slice(0, 10)}T${val}:00` : null,
                              },
                            }))
                          }
                          const downtimes = row.downtimes || []
                          const activeDowntime = downtimes.find((d: any) => !d.timeEnd)
                          const completedDowntimes = downtimes.filter((d: any) => !!d.timeEnd)
                          const totalMinutes = completedDowntimes.reduce((acc: number, d: any) => {
                            if (typeof d.durationMinutes === 'number' && d.durationMinutes > 0) return acc + d.durationMinutes
                            if (d.timeStart && d.timeEnd) {
                              return acc + Math.max(0, Math.round((new Date(d.timeEnd).getTime() - new Date(d.timeStart).getTime()) / 60000))
                            }
                            return acc
                          }, 0)

                          return (
                            <Fragment key={row.workerId}>
                              <div className="rd-cell rd-name">{row.name}</div>
                              <div className="rd-cell">
                                <input type="time" disabled={isWorkerBlocked} className="rd-time" value={wt.timeStart ? wt.timeStart.slice(11, 16) : ''}
                                  onChange={e => setTime('timeStart', e.target.value)} />
                              </div>
                              <div className="rd-cell">
                                <input type="time" disabled={isWorkerBlocked} className="rd-time" value={wt.timeEnd ? wt.timeEnd.slice(11, 16) : ''}
                                  onChange={e => setTime('timeEnd', e.target.value)} />
                              </div>
                              <div className="rd-cell">
                                <div className="downtime-cell">
                                  {activeDowntime ? (
                                    <div
                                      className="downtime-badge downtime-active"
                                      title={activeDowntime.comment ? `${activeDowntime.reason}: ${activeDowntime.comment}` : activeDowntime.reason}
                                    >
                                      <span className="downtime-pulse-dot" />
                                      <span className="downtime-active-label">В простое: {formatDowntimeElapsed(activeDowntime.timeStart, now)}</span>
                                      <span className="downtime-reason">({activeDowntime.reason})</span>
                                    </div>
                                  ) : completedDowntimes.length > 0 ? (
                                    <div className="downtime-badge downtime-completed">
                                      <span className="downtime-icon">⏱</span>
                                      <span>{formatDowntimeMinutes(totalMinutes)}</span>
                                      <span className="downtime-count">({completedDowntimes.length})</span>
                                      <div className="downtime-popover">
                                        <div className="downtime-popover-title">Интервалы простоя</div>
                                        {completedDowntimes.map((d: any, idx: number) => {
                                          const dur = d.durationMinutes ?? Math.max(0, Math.round((new Date(d.timeEnd).getTime() - new Date(d.timeStart).getTime()) / 60000))
                                          return (
                                            <div key={d.id || idx} className="downtime-popover-item">
                                              <div className="downtime-popover-time">
                                                <span>{d.timeStart ? d.timeStart.slice(11, 16) : ''} — {d.timeEnd ? d.timeEnd.slice(11, 16) : ''}</span>
                                                <span className="downtime-popover-dur">({formatDowntimeMinutes(dur)})</span>
                                              </div>
                                              <div className="downtime-popover-reason">
                                                {d.reason}{d.comment ? ` — ${d.comment}` : ''}
                                              </div>
                                            </div>
                                          )
                                        })}
                                      </div>
                                    </div>
                                  ) : (
                                    <span style={{ color: 'var(--text-secondary)' }}>—</span>
                                  )}
                                </div>
                              </div>
                              <div className="rd-cell rd-location" title={row.location || ''}>
                                <span className="rd-location-text">{row.location || '—'}</span>
                                {row.latitude && row.longitude ? (
                                  <a
                                    href={`https://yandex.ru/maps/?whatshere[point]=${row.longitude},${row.latitude}&whatshere[zoom]=16`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="rd-map-link"
                                    title="Открыть точку на Яндекс Картах"
                                  >
                                    На карте
                                  </a>
                                ) : null}
                              </div>
                            </Fragment>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'checklist' && (
                <div className="checklist-block" style={{ marginTop: 8 }}>
                  {isWorkerBlocked && (
                    <div style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', borderRadius: 6, padding: '8px 12px', fontSize: '0.85rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>🔒</span>
                      <span>Отчёт проверен и принят. Редактирование чек-листа заблокировано для сотрудников.</span>
                    </div>
                  )}

                  {/* Блок настройки оборудования */}
                  <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)' }}>
                        Количество отработанного оборудования:
                      </label>
                      <input
                        type="number"
                        min="0"
                        disabled={isWorkerBlocked}
                        value={equipmentWorkedCount}
                        onChange={e => handleEquipmentCountChange(e.target.value)}
                        style={{ width: 80, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text)', fontSize: '0.85rem' }}
                      />
                    </div>
                    {equipmentWorkedCount > 0 && (
                      <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
                        {Array.from({ length: equipmentWorkedCount }).map((_, eqIdx) => (
                          <div key={eqIdx} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              Название #{eqIdx + 1}:
                            </span>
                            <input
                              type="text"
                              disabled={isWorkerBlocked}
                              placeholder={`Оборудование #${eqIdx + 1}`}
                              value={equipmentNames[eqIdx] || ''}
                              onChange={e => updateEquipmentName(eqIdx, e.target.value)}
                              style={{ width: '100%', padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text)', fontSize: '0.85rem' }}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {checklist.length === 0 ? (
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: '8px 0' }}>
                      Чеклист пуст. Добавьте значение или шаблон.
                    </p>
                  ) : (
                    <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div
                        className="checklist-table"
                        style={{
                          border: 'none',
                          borderRadius: 0,
                          minWidth: equipmentWorkedCount > 0 ? 550 + equipmentWorkedCount * 130 : 500,
                        }}
                      >
                        <div
                          className="checklist-row checklist-head"
                          style={{
                            gridTemplateColumns: `minmax(130px, 1.2fr) 95px minmax(110px, 1fr) minmax(120px, 1.1fr) ${
                              equipmentWorkedCount > 0 ? `repeat(${equipmentWorkedCount}, minmax(120px, 1fr))` : ''
                            } 36px`,
                          }}
                        >
                          <span>Параметр</span>
                          <span>Тип</span>
                          <span>Главное знач.</span>
                          <span>Примечания</span>
                          {Array.from({ length: equipmentWorkedCount }).map((_, eqIdx) => (
                            <span key={eqIdx} title={equipmentNames[eqIdx] || `Оборудование #${eqIdx + 1}`}>
                              {equipmentNames[eqIdx] || `#${eqIdx + 1}`}
                            </span>
                          ))}
                          <span />
                        </div>
                        {checklist.map((item, index) => (
                          <div
                            className="checklist-row"
                            key={item.id ?? `new-${index}`}
                            style={{
                              gridTemplateColumns: `minmax(130px, 1.2fr) 95px minmax(110px, 1fr) minmax(120px, 1.1fr) ${
                                equipmentWorkedCount > 0 ? `repeat(${equipmentWorkedCount}, minmax(120px, 1fr))` : ''
                              } 36px`,
                            }}
                          >
                            <input
                              type="text"
                              disabled={isWorkerBlocked}
                              value={item.name}
                              placeholder="Параметр"
                              onChange={e => updateChecklistItem(index, { name: e.target.value })}
                            />
                            <select
                              disabled={isWorkerBlocked}
                              value={item.valueType}
                              onChange={e => updateChecklistItem(index, { valueType: e.target.value as CheckListValueType })}
                            >
                              <option value="Bool">Да/Нет</option>
                              <option value="Float">Число</option>
                              <option value="String">Строка</option>
                            </select>
                            {item.valueType === 'Bool' ? (
                              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: isWorkerBlocked ? 'default' : 'pointer', fontSize: '0.85rem', color: 'var(--text)' }}>
                                <input
                                  type="checkbox"
                                  disabled={isWorkerBlocked}
                                  checked={item.value === 'true'}
                                  onChange={e => updateChecklistItem(index, { value: e.target.checked ? 'true' : 'false' })}
                                  style={{ accentColor: 'var(--accent)', width: 16, height: 16, cursor: isWorkerBlocked ? 'default' : 'pointer' }}
                                />
                                {item.value === 'true' ? 'Да' : 'Нет'}
                              </label>
                            ) : (
                              <input
                                type={item.valueType === 'Float' ? 'number' : 'text'}
                                disabled={isWorkerBlocked}
                                value={item.value}
                                placeholder="Значение"
                                onChange={e => updateChecklistItem(index, { value: e.target.value })}
                              />
                            )}
                            <input
                              type="text"
                              disabled={isWorkerBlocked}
                              value={item.notes}
                              placeholder="Примечания"
                              onChange={e => updateChecklistItem(index, { notes: e.target.value })}
                            />
                            {Array.from({ length: equipmentWorkedCount }).map((_, eqIdx) => {
                              const eqVal = item.equipmentValues?.[eqIdx] ?? ''
                              return item.valueType === 'Bool' ? (
                                <label
                                  key={eqIdx}
                                  style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: isWorkerBlocked ? 'default' : 'pointer', fontSize: '0.85rem', color: 'var(--text)' }}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={isWorkerBlocked}
                                    checked={eqVal === 'true'}
                                    onChange={e => updateItemEquipmentValue(index, eqIdx, e.target.checked ? 'true' : 'false')}
                                    style={{ accentColor: 'var(--accent)', width: 16, height: 16, cursor: isWorkerBlocked ? 'default' : 'pointer' }}
                                  />
                                  {eqVal === 'true' ? 'Да' : 'Нет'}
                                </label>
                              ) : (
                                <input
                                  key={eqIdx}
                                  type={item.valueType === 'Float' ? 'number' : 'text'}
                                  disabled={isWorkerBlocked}
                                  value={eqVal}
                                  placeholder={equipmentNames[eqIdx] || `#${eqIdx + 1}`}
                                  onChange={e => updateItemEquipmentValue(index, eqIdx, e.target.value)}
                                />
                              )
                            })}
                            {!isWorkerBlocked && (
                              <button
                                type="button"
                                title="Удалить"
                                className="mw-action-btn mw-action-danger"
                                style={{ width: 26, height: 26, padding: 0, lineHeight: 1, fontSize: 16, borderRadius: '50%' }}
                                onClick={() => removeChecklistItem(index)}
                              >×</button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {!isWorkerBlocked && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button className="cm-action-btn" onClick={addChecklistItem}>+ Значение</button>
                      <button className="cm-action-btn" onClick={openTemplatePicker}>+ Шаблон</button>
                    </div>
                  )}

                  <Modal open={templateModalOpen} onClose={() => setTemplateModalOpen(false)} title="Выбор шаблона чеклиста">
                    <div className="apply-modal-body">
                      {loadingTemplates ? (
                        <div className="loading-container"><div className="loading-spinner" /></div>
                      ) : templates.length === 0 ? (
                        <p style={{ color: 'var(--text-secondary)' }}>Шаблоны не найдены</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {templates.map(t => (
                            <button
                              key={t.checkListTemplateId}
                              type="button"
                              className="cm-footer-btn"
                              style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                              onClick={() => addFromTemplate(t)}
                            >
                              {t.name || `Шаблон #${t.checkListTemplateId}`}
                              <span style={{ marginLeft: 'auto', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                                {t.items?.length || 0} поз.
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="filter-actions" style={{ marginTop: 12 }}>
                        <button className="cm-footer-btn" onClick={() => setTemplateModalOpen(false)}>Отмена</button>
                      </div>
                    </div>
                  </Modal>
                </div>
              )}

              {experienceId && canManageWorkAssessments(user?.roles) && (
                <WorkAssessmentForm
                  key={experienceId}
                  experienceId={experienceId}
                  workers={experience.workers ?? []}
                  includeArchive={includeArchive}
                  active={tab === 'evaluation'}
                />
              )}

              {tab === 'evaluation' && (
                <section>
                <h3 className="work-assessment-report-title">Оценка отчёта</h3>
                {!report ? (
                  <div style={{ padding: '28px 16px', textAlign: 'center' }}>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                      Отчёт отсутствует. Добавьте его, чтобы выставить оценку отчёта.
                    </p>
                  </div>
                ) : !review ? (
                  <div style={{ padding: '28px 16px', textAlign: 'center' }}>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: 16, fontSize: '0.9rem' }}>
                      Оценка отчёта отсутствует.
                    </p>
                    <Button
                      onClick={() => {
                        setReview({
                          reportReviewId: 0,
                          reportId: report.reportId || 0,
                          status: null as any,
                          comment: '',
                          createdAt: new Date().toISOString(),
                        })
                      }}
                    >
                      + Добавить оценку
                    </Button>
                  </div>
                ) : (
                  <div className="info-table" style={{ marginTop: 8 }}>
                    <div className="info-table-row">
                      <div className="info-table-label">Решение</div>
                      <div className="info-table-value">
                        <span
                          style={{
                            display: 'flex',
                            gap: 6,
                            alignItems: 'center',
                            padding: reviewStatusError && !review?.status ? '4px 8px' : undefined,
                            borderRadius: reviewStatusError && !review?.status ? 6 : undefined,
                            border: reviewStatusError && !review?.status ? '1px solid #e11d48' : undefined,
                            background: reviewStatusError && !review?.status ? 'rgba(225, 29, 72, 0.08)' : undefined,
                          }}
                        >
                          <button
                            type="button"
                            className="cm-action-btn"
                            style={{
                              background: review?.status === 'Approved' ? 'var(--accent)' : undefined,
                              color: review?.status === 'Approved' ? '#fff' : undefined,
                              border: review?.status === 'Approved' ? '1px solid var(--accent)' : reviewStatusError && !review?.status ? '1px solid #e11d48' : '1px solid var(--border)',
                            }}
                            onClick={() => {
                              setReviewStatusError(false)
                              setReview((prev: any) => ({ ...(prev || {}), status: 'Approved' }))
                            }}
                          >
                            Принят
                          </button>
                          <button
                            type="button"
                            className="cm-action-btn"
                            style={{
                              background: review?.status === 'Revision' ? 'var(--accent)' : undefined,
                              color: review?.status === 'Revision' ? '#fff' : undefined,
                              border: review?.status === 'Revision' ? '1px solid var(--accent)' : reviewStatusError && !review?.status ? '1px solid #e11d48' : '1px solid var(--border)',
                            }}
                            onClick={() => {
                              setReviewStatusError(false)
                              setReview((prev: any) => ({ ...(prev || {}), status: 'Revision' }))
                            }}
                          >
                            Доработка
                          </button>
                          {review?.status && (
                            <button
                              type="button"
                              className="cm-action-btn"
                              style={{
                                padding: '4px 8px',
                                color: 'var(--text-secondary)',
                                fontSize: '0.8rem',
                                border: '1px dashed var(--border)',
                                background: 'transparent',
                              }}
                              title="Сбросить решение (вернуть в Не проверен)"
                              onClick={() => {
                                setReviewStatusError(false)
                                setReview((prev: any) => ({ ...(prev || {}), status: null }))
                              }}
                            >
                              ✕ Сбросить
                            </button>
                          )}
                          {reviewStatusError && !review?.status && (
                            <span style={{ color: '#e11d48', fontSize: '0.8rem', fontWeight: 500 }}>
                              Выберите решение
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Комментарий</div>
                      <div className="info-table-value">
                        <Textarea minRows={4} value={review?.comment ?? ''}
                          onChange={e => setReview((prev: any) => ({ ...(prev || {}), comment: e.target.value }))}
                          placeholder="Комментарий менеджера..." />
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                      <button
                        type="button"
                        className="cm-action-btn"
                        style={{ color: '#e11d48', borderColor: 'rgba(225, 29, 72, 0.3)' }}
                        onClick={() => {
                          setReviewStatusError(false)
                          setReview(null)
                        }}
                      >
                        ✕ Удалить оценку
                      </button>
                    </div>
                  </div>
                )}
                </section>
              )}

              {tab === 'additionalWork' && (
                <div className="report-detail" style={{ marginTop: 8 }}>
                  {!additionalWorkExists || addWorkDeleted ? (
                    <div style={{ padding: '28px 16px', textAlign: 'center' }}>
                      <p style={{ color: 'var(--text-secondary)', marginBottom: 16, fontSize: '0.9rem' }}>
                        К данному выезду еще не добавлены дополнительные работы.
                      </p>
                      <Button
                        onClick={() => {
                          setAdditionalWorkExists(true)
                          setAddWorkDeleted(false)
                          setAddWorkDescription('')
                          setAddWorkUsedMaterials('')
                          setAddWorkIsSignedByHead(false)
                        }}
                      >
                        + Добавить выезду доп. работы
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="rd-label">Описание работ</div>
                      <div className="rd-value">
                        <Textarea
                          minRows={2}
                          value={addWorkDescription}
                          onChange={e => setAddWorkDescription(e.target.value)}
                          placeholder="Введите описание дополнительных работ..."
                        />
                      </div>

                      <div className="rd-label">Использованные материалы</div>
                      <div className="rd-value">
                        <Textarea
                          minRows={2}
                          value={addWorkUsedMaterials}
                          onChange={e => setAddWorkUsedMaterials(e.target.value)}
                          placeholder="Введите использованные материалы..."
                        />
                      </div>

                      <div className="rd-label">Подпись руководителя</div>
                      <div className="rd-value" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: isSuperAdmin ? 'pointer' : 'not-allowed', fontSize: '0.85rem', color: isSuperAdmin ? 'var(--text)' : 'var(--text-secondary)' }}>
                          <input
                            type="checkbox"
                            checked={addWorkIsSignedByHead}
                            disabled={!isSuperAdmin}
                            onChange={e => setAddWorkIsSignedByHead(e.target.checked)}
                            style={{ accentColor: 'var(--accent)', width: 16, height: 16, cursor: isSuperAdmin ? 'pointer' : 'not-allowed' }}
                          />
                          {addWorkIsSignedByHead ? 'Подписано' : 'Не подписано'}
                          {!isSuperAdmin && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginLeft: 8 }}>(требуются права SuperAdmin)</span>
                          )}
                        </label>

                        {isSuperAdmin && (
                          <button
                            type="button"
                            className="rd-btn-danger"
                            style={{
                              background: 'transparent',
                              border: '1px solid var(--danger, #ef4444)',
                              color: 'var(--danger, #ef4444)',
                              borderRadius: 6,
                              padding: '4px 10px',
                              fontSize: '0.8rem',
                              cursor: 'pointer',
                            }}
                            onClick={() => {
                              setAddWorkDeleted(true)
                              setAdditionalWorkExists(false)
                            }}
                          >
                            Удалить доп. работы
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {(isDirty || reportDirty || timesDirty || mediaDirty || reviewDirty || checklistDirty || additionalWorkDirty) && (
            <div className="mw-footer">
              <span style={{ fontSize: '0.8rem', color: '#e74c3c', marginRight: 'auto' }}>Есть несохранённые изменения</span>
              <button className="cm-footer-btn" onClick={handleRevert}>Отмена</button>
              <button className="cm-footer-btn cm-footer-btn-primary" onClick={handleSaveAll} disabled={saving}>
                {saving ? 'Сохранение...' : 'Сохранить'}
              </button>
            </div>
          )}

          {extensionDefaults && (
            <CreateExperienceModal open initialValues={extensionDefaults} onClose={() => setExtensionDefaults(null)} />
          )}

          <Modal open={customOpen} onClose={() => setCustomOpen(false)} title="Кастомное уведомление">
            <div className="apply-modal-body">
              <Textarea minRows={5} value={customMessage}
                onChange={e => setCustomMessage(e.target.value)} placeholder="Введите текст уведомления..." />
              <label className="custom-notif-radio" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--text)' }}>
                <input type="checkbox" checked={customRedirect} onChange={e => setCustomRedirect(e.target.checked)} />
                <span>Сразу перенаправлять на страницу выезда</span>
              </label>
              <div className="filter-actions">
                <button className="cm-footer-btn" onClick={() => setCustomOpen(false)}>Отмена</button>
                <button className="cm-footer-btn cm-footer-btn-primary" onClick={handleSendCustom} disabled={!customMessage.trim() || sendingCustom}>
                  {sendingCustom ? 'Отправка...' : 'Отправить'}
                </button>
              </div>
            </div>
          </Modal>

          <ConfirmDialog
            open={confirmClose}
            onSave={async () => {
              const ok = await handleSaveAll()
              if (ok) {
                setConfirmClose(false)
                onClose()
              }
            }}
            onDiscard={handleConfirmDiscard}
            onCancel={() => setConfirmClose(false)}
            saving={saving}
          />

          <Modal open={confirmDelete} onClose={() => !deleting && setConfirmDelete(false)} title="Подтверждение удаления">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p style={{ color: 'var(--text)', fontSize: '0.9rem', margin: 0 }}>
                Вы уверены, что хотите удалить выезд? Отчёт, оценка и все прикреплённые файлы будут безвозвратно удалены.
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="cm-footer-btn" onClick={() => setConfirmDelete(false)} disabled={deleting}>Отмена</button>
                <button className="cm-footer-btn" style={{ background: 'var(--danger, #dc2626)', color: '#fff' }} onClick={handleDelete} disabled={deleting}>
                  {deleting ? 'Удаление...' : 'Удалить'}
                </button>
              </div>
            </div>
          </Modal>
        </div>
      ) : (
        <p className="mw-empty">Выезд не найден</p>
      )}
    </Modal>
  )
}
