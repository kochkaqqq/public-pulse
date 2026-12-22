import { useServerQuery } from '../ui/useServerQuery'
import { useState, useEffect, useRef } from 'react'
import { format } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import toast from 'react-hot-toast'
import DatePicker from 'react-datepicker'
import { managersApi, requestsApi, RequestType } from '../../api'
import type { RequestFull, UpdateRequestPayload, ManagerDTO } from '../../api'
import { Button, Textarea } from '../ui'
import { EntityLink } from '../entity'

const statusOptions = [
  { value: 0, label: 'Нет' },
  { value: 1, label: 'Завершён' },
  { value: 2, label: 'Отложен' },
  { value: 3, label: 'В работе' },
]

const requestTypeOptions = [
  { value: RequestType.Service, label: 'Сервис' },
  { value: RequestType.Guarantee, label: 'Гарантия' },
  { value: RequestType.Production, label: 'Производство' },
]

const workResultOptions = [
  { value: 0, label: 'Нет' },
  { value: 1, label: 'Акт' },
  { value: 2, label: 'Производство' },
]

const locale = ru

interface RequestInfoProps {
  request: RequestFull
  onSave?: (payload: UpdateRequestPayload) => Promise<void>
}

async function downloadFile(documentId: number) {
  try {
    const { downloadUrl } = await requestsApi.getPresignedDownloadUrl(documentId)
    window.open(downloadUrl, '_blank', 'noopener')
  } catch {
    toast.error('Ошибка при скачивании файла')
  }
}

export function RequestInfo({ request: incomingRequest, onSave }: RequestInfoProps) {
  const [request, setAcceptedSource] = useState(incomingRequest)
  const acceptSavedSource = useRef(false)
  const [date, setDate] = useState<Date | null>(new Date(request.date))
  const [reasonRequest, setReasonRequest] = useState(request.reasonRequest)
  const [necessaryFunds, setNecessaryFunds] = useState(request.necessaryFunds)
  const [managerId, setManagerId] = useState<number>(request.manager?.managerId)
  const [internalInfo, setInternalInfo] = useState(request.internalInfo)
  const [status, setStatus] = useState(request.status)
  const [workResultType, setWorkResultType] = useState(request.workResultType)
  const [requestType, setRequestType] = useState<RequestType>(request.requestType ?? RequestType.Service)
  const [saving, setSaving] = useState(false)
  const [managers, setManagers] = useState<ManagerDTO[]>([])

  const isClosed = request.isFileAttached ?? false

  useServerQuery({ queryKey: ['business', 'managers', 'list'], queryFn: ({ signal }) => managersApi.getList(undefined, signal), onData: setManagers })

  const dateStr = date ? format(date, 'yyyy-MM-dd') : ''
  const origDateStr = format(new Date(request.date), 'yyyy-MM-dd')

  const isDirty = !isClosed && (
    dateStr !== origDateStr
    || reasonRequest !== request.reasonRequest
    || necessaryFunds !== request.necessaryFunds
    || managerId !== request.manager?.managerId
    || internalInfo !== request.internalInfo
    || status !== request.status
    || workResultType !== request.workResultType
    || requestType !== (request.requestType ?? RequestType.Service)
  )

  useEffect(() => {
    if (saving || incomingRequest === request) return
    if (isDirty && incomingRequest.requestId === request.requestId && !acceptSavedSource.current) return
    acceptSavedSource.current = false
    setAcceptedSource(incomingRequest)
    setDate(new Date(incomingRequest.date))
    setReasonRequest(incomingRequest.reasonRequest)
    setNecessaryFunds(incomingRequest.necessaryFunds)
    setManagerId(incomingRequest.manager?.managerId)
    setInternalInfo(incomingRequest.internalInfo)
    setStatus(incomingRequest.status)
    setWorkResultType(incomingRequest.workResultType)
    setRequestType(incomingRequest.requestType ?? RequestType.Service)

  }, [incomingRequest, request, isDirty, saving])

  const handleRevert = () => {
    setDate(new Date(request.date))
    setReasonRequest(request.reasonRequest)
    setNecessaryFunds(request.necessaryFunds)
    setManagerId(request.manager?.managerId)
    setInternalInfo(request.internalInfo)
    setStatus(request.status)
    setWorkResultType(request.workResultType)
    setRequestType(request.requestType ?? RequestType.Service)
  }

  const handleSave = async () => {
    if (!onSave || !isDirty || isClosed) return
    setSaving(true)
    try {
      const payload: UpdateRequestPayload = { id: request.requestId }
      if (dateStr !== origDateStr) payload.date = dateStr
      if (reasonRequest !== request.reasonRequest) payload.reasonRequest = reasonRequest
      if (necessaryFunds !== request.necessaryFunds) payload.necessaryFunds = necessaryFunds
      if (managerId !== request.manager?.managerId) payload.managerId = managerId
      if (internalInfo !== request.internalInfo) payload.internalInfo = internalInfo
      if (status !== request.status) payload.status = status
      if (workResultType !== request.workResultType) payload.workResultType = workResultType
      if (requestType !== request.requestType) payload.requestType = requestType
      await onSave(payload)
      acceptSavedSource.current = true
      toast.success('Заявка сохранена')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при сохранении заявки')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      {isClosed && (
        <div style={{
          padding: '10px 14px',
          background: 'rgba(108, 117, 125, 0.12)',
          border: '1px solid #6c757d',
          borderRadius: 6,
          fontSize: '0.85rem',
          color: 'var(--text)',
          marginBottom: 16,
        }}>
          🔒 <strong>Заявка закрыта актом бухгалтерии и находится в архиве.</strong> Редактирование заблокировано.
        </div>
      )}

      <div className="info-grid">
        {request.parentId && (
          <div className="info-row">
            <span className="info-label">Родительская заявка</span>
            <span className="info-value">
              <EntityLink type="requests" id={request.parentId}>
                Заявка №{request.parentId}
              </EntityLink>
            </span>
          </div>
        )}

        <div className="info-row">
          <span className="info-label">Клиент</span>
          <span className="info-value">
            {request.client ? (
              <EntityLink type="clients" id={request.client.clientId}>
                {request.client.name}
              </EntityLink>
            ) : '—'}
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Дата</span>
          <span className="info-value">
            <DatePicker
              selected={date}
              disabled={isClosed}
              onChange={setDate}
              dateFormat="d MMMM yyyy"
              locale={locale}
              placeholderText="Выберите дату"
              className="info-input"
              wrapperClassName="datepicker-wrapper"
            />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Причина</span>
          <span className="info-value">
            <Textarea
              minRows={2}
              value={reasonRequest}
              disabled={isClosed}
              onChange={e => setReasonRequest(e.target.value)}
            />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Необходимые средства</span>
          <span className="info-value">
            <Textarea
              minRows={2}
              value={necessaryFunds}
              disabled={isClosed}
              onChange={e => setNecessaryFunds(e.target.value)}
            />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Менеджер</span>
          <span className="info-value">
            <select
              className="info-input"
              value={managerId}
              disabled={isClosed}
              onChange={e => setManagerId(Number(e.target.value))}
            >
              {request?.manager && managerId === request.manager.managerId && !managers.some(m => m.id === request.manager.managerId) &&
                <option value={request.manager.managerId} disabled>{request.manager.name} (удалён)</option>}
              {managers.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Внутренняя информация</span>
          <span className="info-value">
            <Textarea
              minRows={2}
              value={internalInfo}
              disabled={isClosed}
              onChange={e => setInternalInfo(e.target.value)}
            />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Статус</span>
          <span className="info-value">
            <select
              className="info-input"
              value={status}
              disabled={isClosed}
              onChange={e => setStatus(Number(e.target.value))}
            >
              {statusOptions.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Тип заявки</span>
          <span className="info-value">
            <select
              className="info-input"
              value={requestType}
              disabled={isClosed}
              onChange={e => setRequestType(Number(e.target.value) as RequestType)}
            >
              {requestTypeOptions.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Тип результата</span>
          <span className="info-value">
            <select
              className="info-input"
              value={workResultType}
              disabled={isClosed}
              onChange={e => setWorkResultType(Number(e.target.value))}
            >
              {workResultOptions.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Файлы спецификации</span>
          <span className="info-value">
            {request.files && request.files.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {request.files.map(f => (
                  <span key={f.documentId}
                     onClick={() => downloadFile(f.documentId)}
                     className="info-file-link"
                     style={{ cursor: 'pointer' }}>
                    {f.title}{f.extension ? `.${f.extension}` : ''}
                  </span>
                ))}
              </div>
            ) : (
              <span className="info-empty">Нет файлов</span>
            )}
          </span>
        </div>
        {requestType !== RequestType.Production && (
          <div className="info-row">
            <span className="info-label">Акт выполненных работ</span>
            <span className="info-value">
              {request.document ? (
                <span onClick={() => downloadFile(request.document!.documentId)}
                   className="info-file-link"
                   style={{ cursor: 'pointer' }}>
                  {request.document.title}{request.document.extension ? `.${request.document.extension}` : ''}
                </span>
              ) : (
                <span className="info-empty">Не прикреплён</span>
              )}
            </span>
          </div>
        )}
      </div>
      {!isClosed && (
        <div className="client-form-actions">
          <Button variant="ghost" onClick={handleRevert} disabled={!isDirty || saving}>
            Отменить
          </Button>
          <Button onClick={handleSave} disabled={!isDirty || saving}>
            {saving ? 'Сохранение...' : 'Сохранить'}
          </Button>
        </div>
      )}
    </div>
  )
}
