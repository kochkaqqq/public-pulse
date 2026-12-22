import { QueryError } from '../ui/QueryError'
import { useServerQuery } from '../ui/useServerQuery'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import { requestsApi, experiencesApi, managersApi, RequestType } from '../../api'
import type { RequestFull, ExperienceListElementDTO, ManagerDTO, UpdateRequestPayload } from '../../api'
import { Modal, Table, Badge, Textarea, Button, ConfirmDialog, useInfiniteList, reportStateRowClass } from '../ui'
import type { Column } from '../ui/Table'
import { usePreferences } from '../../contexts/PreferencesContext'
import { useEntityModal } from '../../contexts/EntityModalContext'
import { AssignWorkersModal } from '../client'
import CreateExperienceModal from '../create/CreateExperienceModal'
import CreateRequestModal from '../create/CreateRequestModal'
import { EntityLink } from '../entity'

const EXPERIENCE_PAGE_SIZE = 25

const statusOptions = [
  { value: 0, label: 'Нет' },
  { value: 1, label: 'Завершён' },
  { value: 2, label: 'Отложен' },
  { value: 3, label: 'В работе' },
]

const workResultOptions = [
  { value: 0, label: 'Нет' },
  { value: 1, label: 'Акт' },
  { value: 2, label: 'Производство' },
]

interface RequestModalProps {
  requestId: number | null
  sourceTitle?: string
  includeArchive?: boolean
  onClose: () => void
  onSaved?: (request: any) => void
  onDeleted?: () => void
}

async function downloadFile(documentId: number) {
  try {
    const { downloadUrl } = await requestsApi.getPresignedDownloadUrl(documentId)
    window.open(downloadUrl, '_blank', 'noopener')
  } catch {
    toast.error('Ошибка при скачивании файла')
  }
}

export function RequestModal({ requestId, sourceTitle, includeArchive = false, onClose, onSaved: _onSaved }: RequestModalProps) {
  const navigate = useNavigate()
  const { getDisplayMode } = usePreferences()
  const { open: openEntity } = useEntityModal()

  const [request, setRequest] = useState<RequestFull | null>(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<'experiences'>('experiences')
  const [assignOpen, setAssignOpen] = useState(false)
  const [createExpOpen, setCreateExpOpen] = useState(false)
  const [extendOpen, setExtendOpen] = useState(false)
  const [accordionOpen, setAccordionOpen] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)

  const [reasonRequest, setReasonRequest] = useState('')
  const [necessaryFunds, setNecessaryFunds] = useState('')
  const [managerId, setManagerId] = useState(0)
  const [internalInfo, setInternalInfo] = useState('')
  const [status, setStatus] = useState(0)
  const [workResultType, setWorkResultType] = useState(0)
  const [isFileAttached, setIsFileAttached] = useState(false)
  const [requestType, setRequestType] = useState<RequestType>(RequestType.Service)
  const [saving, setSaving] = useState(false)
  const [generatingExcel, setGeneratingExcel] = useState(false)
  const [managers, setManagers] = useState<ManagerDTO[]>([])

  const specFileRef = useRef<HTMLInputElement>(null)
  const attachmentFileRef = useRef<HTMLInputElement>(null)
  const [uploadingAttachment, setUploadingAttachment] = useState(false)
  const docFileRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  useServerQuery({ queryKey: ['business', 'managers', 'list'], queryFn: ({ signal }) => managersApi.getList(undefined, signal), enabled: !!requestId, onData: setManagers })

  // --- Experiences sub-table ---

  const expInfinite = useInfiniteList<ExperienceListElementDTO>({
    family: 'experiences',
    enabled: !!request,
    active: true,
    pageSize: EXPERIENCE_PAGE_SIZE,
    rootRef: bodyRef,
    resetKey: `request-experiences:${request?.requestId ?? 0}`,
    fetch: (page, signal) => experiencesApi.getList({
      page,
      pageEntityCount: EXPERIENCE_PAGE_SIZE,
      experienceFilter: request ? {
        client: { clientId: request.client.clientId, name: request.client.name },
        request: { requestId: request.requestId, name: request.reasonRequest },
      } : { client: null, request: null },
    }, signal),
  })

  const expColumns: Column<ExperienceListElementDTO>[] = [
    { key: 'date', label: 'Дата', render: (item) => new Date(item.date).toLocaleDateString('ru-RU') },
    { key: 'startTime', label: 'Время', render: (item) => item.startTime ? new Date(item.startTime).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '—' },
    { key: 'workerList', label: 'Сотрудники', render: (item) => item.workerList || '—' },
    { key: 'workPlan', label: 'План работ', render: (item) => item.workPlan || '—' },
    { key: 'reportState', label: 'Отчёт', render: (item) => <Badge state={item.reportState} /> },
  ]

  const isClosed = request?.isFileAttached ?? false

  const isDirty = Boolean(request && !isClosed && (
    reasonRequest !== request.reasonRequest
    || necessaryFunds !== request.necessaryFunds
    || managerId !== request.manager?.managerId
    || internalInfo !== request.internalInfo
    || status !== request.status
    || workResultType !== request.workResultType
    || (requestType !== RequestType.Production && isFileAttached !== (request.isFileAttached ?? false))
    || requestType !== (request.requestType ?? RequestType.Service)
  ))

  useServerQuery({
    queryKey: ['business', 'requests', 'detail', requestId, includeArchive],
    queryFn: ({ signal }) => requestsApi.getRequest(requestId!, signal, includeArchive),
    enabled: !!requestId,
    acceptData: !isDirty && !saving,
    setLoading,
    onError: error => {
      if ((error as { status?: number }).status === 404) setRequest(null)
      else toast.error(error.message || 'Не удалось обновить данные')
    },
    onData: r => {
        setRequest(r)
        setReasonRequest(r.reasonRequest)
        setNecessaryFunds(r.necessaryFunds)
        setManagerId(r.manager?.managerId)
        setInternalInfo(r.internalInfo)
        setStatus(r.status)
        setWorkResultType(r.workResultType)
        setIsFileAttached(r.isFileAttached ?? false)
        setRequestType(r.requestType ?? RequestType.Service)
      },
  })

  const handleSave = async () => {
    if (!request || !isDirty || isClosed) return
    if (requestType !== RequestType.Production && isFileAttached && status !== 1) {
      toast.error('Закрыть заявку актом бухгалтерии можно только при статусе «Завершён»')
      return
    }
    setSaving(true)
    try {
      const payload: UpdateRequestPayload = { id: request.requestId }
      if (reasonRequest !== request.reasonRequest) payload.reasonRequest = reasonRequest
      if (necessaryFunds !== request.necessaryFunds) payload.necessaryFunds = necessaryFunds
      if (managerId !== request.manager?.managerId) payload.managerId = managerId
      if (internalInfo !== request.internalInfo) payload.internalInfo = internalInfo
      if (status !== request.status) payload.status = status
      if (workResultType !== request.workResultType) payload.workResultType = workResultType
      if (requestType !== RequestType.Production && isFileAttached !== request.isFileAttached) payload.isFileAttached = isFileAttached
      if (requestType !== request.requestType) payload.requestType = requestType
      const updated = await requestsApi.updateRequest(payload)
      setRequest(updated)
      _onSaved?.(updated)
      toast.success('Заявка сохранена')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка при сохранении заявки')
    } finally {
      setSaving(false)
    }
  }

  const handleUploadSpecFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !request || isClosed) return
    try {
      const updated = await requestsApi.uploadFile(request.requestId, file, false)
      setRequest(updated)
      toast.success('Файл добавлен')
    } catch {
      toast.error('Ошибка при загрузке файла')
    }
    if (specFileRef.current) specFileRef.current.value = ''
  }

  const handleRemoveSpecFile = async (documentId: number) => {
    if (!request || isClosed) return
    try {
      await requestsApi.removeFile({ requestId: request.requestId, documentId })
      const updated = await requestsApi.getRequest(request.requestId)
      setRequest(updated)
    } catch {
      toast.error('Ошибка при удалении файла')
    }
  }

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !request || isClosed || uploadingAttachment) return
    setUploadingAttachment(true)
    try {
      const updated = await requestsApi.uploadFile(request.requestId, file, false, true)
      setRequest(updated)
      toast.success('Вложение добавлено')
    } catch {
      toast.error('Ошибка при загрузке вложения')
    } finally {
      setUploadingAttachment(false)
    }
  }

  const handleRemoveAttachment = async (documentId: number) => {
    if (!request || isClosed) return
    try {
      await requestsApi.removeFile({ requestId: request.requestId, documentId, isAttachment: true })
      const updated = await requestsApi.getRequest(request.requestId)
      setRequest(updated)
    } catch {
      toast.error('Ошибка при удалении вложения')
    }
  }

  // Act upload is allowed even if request is closed
  const handleUploadDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !request) return
    try {
      const updated = await requestsApi.uploadFile(request.requestId, file, true)
      setRequest(updated)
      toast.success('Акт загружен')
    } catch {
      toast.error('Ошибка при загрузке акта')
    }
    if (docFileRef.current) docFileRef.current.value = ''
  }

  const handleRemoveDocument = async () => {
    if (!request || isClosed) return
    try {
      await requestsApi.removeDocument({ requestId: request.requestId })
      const updated = await requestsApi.getRequest(request.requestId)
      setRequest(updated)
    } catch {
      toast.error('Ошибка при удалении акта')
    }
  }

  const handleDownloadExcel = async () => {
    if (!request) return
    setGeneratingExcel(true)
    try {
      await requestsApi.generateExcelReport(request.requestId, `Отчет_Заявка_${request.requestId}.xlsx`)
      toast.success('Excel отчёт сформирован')
    } catch {
      toast.error('Ошибка при формировании Excel отчёта')
    } finally {
      setGeneratingExcel(false)
    }
  }

  const handleClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  const handleRevert = () => {
    if (!request) return
    setReasonRequest(request.reasonRequest)
    setNecessaryFunds(request.necessaryFunds)
    setManagerId(request.manager?.managerId)
    setInternalInfo(request.internalInfo)
    setStatus(request.status)
    setWorkResultType(request.workResultType)
    setIsFileAttached(request.isFileAttached ?? false)
    setRequestType(request.requestType ?? RequestType.Service)
  }

  if (!requestId) return null

  return (
    <Modal open={!!requestId} onClose={handleClose} title="" huge noHeader>
      {loading ? (
        <div className="loading-container"><div className="loading-spinner" /><p className="loading-text">Загрузка...</p></div>
      ) : request ? (
        <div className="mw-modal">
          <div className="mw-header">
            <button className="mw-back" onClick={handleClose}>←</button>
            {sourceTitle && <span className="mw-source">{sourceTitle}</span>}

            {/* Badges in header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 8 }}>
              {isClosed && request.requestType !== RequestType.Production && (
                <span style={{
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: '#6c757d',
                  color: '#ffffff',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}>
                  Архив (Закрыта актом)
                </span>
              )}
              {request.requestType === RequestType.Guarantee && (
                <span style={{
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: '#f59e0b',
                  color: '#ffffff',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                }}>
                  Гарантия
                </span>
              )}
              {request.requestType === RequestType.Production && (
                <span style={{
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: '#6366f1',
                  color: '#ffffff',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                }}>
                  Производство
                </span>
              )}
            </div>

            <div className="mw-actions">
              {/* 4) Продлить заявку button */}
              <button
                className="mw-action-btn"
                title="Продлить заявку (создать дочернюю заявку по гарантии)"
                onClick={() => setExtendOpen(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '6px 12px',
                  background: 'var(--accent)',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  borderRadius: 6,
                }}
              >
                <span>➕</span>
                <span>Продлить заявку</span>
              </button>

              {!isClosed && (
                <>
                  <button className="mw-action-btn" title="Назначить сотрудников" onClick={() => setAssignOpen(true)}>👥</button>
                  <button className="mw-action-btn" title="Создать выезд" onClick={() => setCreateExpOpen(true)}>🚗</button>
                </>
              )}

              <button className="mw-action-btn" title="Сформировать Excel отчёт" disabled={generatingExcel} onClick={handleDownloadExcel}>{generatingExcel ? '⏳' : '📊'}</button>
              <button className="mw-action-btn" title="Перейти к выездам" onClick={() => { onClose(); navigate(`/experiences?requestId=${request.requestId}&requestTitle=${encodeURIComponent(request.reasonRequest)}`) }}>К выездам</button>
              <button className="mw-action-btn" title="Закрыть" onClick={handleClose}>✕</button>
            </div>
          </div>

          <div className="mw-body" ref={bodyRef}>
            {isClosed && (
              <div style={{
                padding: '10px 14px',
                background: 'rgba(108, 117, 125, 0.12)',
                border: '1px solid #6c757d',
                borderRadius: 6,
                fontSize: '0.85rem',
                color: 'var(--text)',
                marginBottom: 12,
              }}>
                🔒 <strong>Заявка закрыта актом бухгалтерии и находится в архиве.</strong> Редактирование полей и добавление выездов заблокировано. Доступно только прикрепление / замена Акта выполненных работ.
              </div>
            )}

            <div className="info-table">
              {/* 1) Parent Request info */}
              {request.parentId && (
                <div className="info-table-row">
                  <div className="info-table-label">Родительская заявка</div>
                  <div className="info-table-value">
                    <EntityLink
                      type="requests"
                      id={request.parentId}
                      sourceTitle={'Заявка: ' + (request.reasonRequest?.slice(0, 30) || '')}
                    >
                      Заявка №{request.parentId}
                    </EntityLink>
                  </div>
                </div>
              )}

              <div className="info-table-row">
                <div className="info-table-label">Клиент</div>
                <div className="info-table-value">
                  {request.client
                    ? <EntityLink type="clients" id={request.client.clientId} sourceTitle={'Заявка: ' + (request.reasonRequest?.slice(0, 30) || '')}>{request.client.name}</EntityLink>
                    : '—'}
                </div>
              </div>
              <div className="info-table-row">
                <div className="info-table-label">Причина</div>
                <div className="info-table-value">
                  <Textarea
                    minRows={1}
                    value={reasonRequest}
                    disabled={isClosed}
                    onChange={e => setReasonRequest(e.target.value)}
                  />
                </div>
              </div>
              <div className="info-table-row">
                <div className="info-table-label">Статус</div>
                <div className="info-table-value">
                  <select
                    className="info-input"
                    value={status}
                    disabled={isClosed}
                    onChange={e => {
                      const nextStatus = Number(e.target.value)
                      if (nextStatus !== 1 && isFileAttached && !request.isFileAttached) {
                        setIsFileAttached(false)
                      }
                      setStatus(nextStatus)
                    }}
                  >
                    {statusOptions.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* RequestType field */}
              <div className="info-table-row">
                <div className="info-table-label">Тип заявки</div>
                <div className="info-table-value">
                  <select
                    className="info-input"
                    value={requestType}
                    disabled={isClosed}
                    onChange={e => {
                      const nextType = Number(e.target.value) as RequestType
                      if (nextType === RequestType.Production && isFileAttached) {
                        setIsFileAttached(false)
                      }
                      setRequestType(nextType)
                    }}
                  >
                    <option value={RequestType.Service}>Сервис</option>
                    <option value={RequestType.Guarantee}>Гарантия</option>
                    <option value={RequestType.Production}>Производство</option>
                  </select>
                </div>
              </div>

              {requestType !== RequestType.Production && (
                <div className="info-table-row">
                  <div className="info-table-label">Закрыта актом бухгалтерии</div>
                  <div className="info-table-value">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: isClosed ? 'not-allowed' : 'pointer', fontSize: '0.85rem', color: 'var(--text)' }}>
                      <input
                        type="checkbox"
                        checked={isFileAttached}
                        disabled={isClosed}
                        onChange={e => {
                          if (e.target.checked && status !== 1) {
                            toast.error('Закрыть заявку актом бухгалтерии можно только при статусе «Завершён»')
                            return
                          }
                          setIsFileAttached(e.target.checked)
                        }}
                        style={{ accentColor: 'var(--accent)', width: 16, height: 16, cursor: isClosed ? 'not-allowed' : 'pointer' }}
                      />
                      {isFileAttached ? 'Да' : 'Нет'}
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="accordion-block" style={{ marginTop: 12 }}>
              <button className="accordion-header" onClick={() => setAccordionOpen(!accordionOpen)}>
                Дополнительная информация
                <span className="accordion-arrow">{accordionOpen ? '▲' : '▼'}</span>
              </button>
              {accordionOpen && (
                <div className="accordion-body">
                  <div className="info-table">
                    <div className="info-table-row">
                      <div className="info-table-label">Дата</div>
                      <div className="info-table-value">
                        <span>{request.date ? format(new Date(request.date), 'd MMMM yyyy', { locale: ru }) : '—'}</span>
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Необходимые средства</div>
                      <div className="info-table-value">
                        <Textarea
                          minRows={1}
                          value={necessaryFunds}
                          disabled={isClosed}
                          onChange={e => setNecessaryFunds(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Менеджер</div>
                      <div className="info-table-value">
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
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Внутренняя информация</div>
                      <div className="info-table-value">
                        <Textarea
                          minRows={1}
                          value={internalInfo}
                          disabled={isClosed}
                          onChange={e => setInternalInfo(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Тип результата</div>
                      <div className="info-table-value">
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
                      </div>
                    </div>
                    <div className="info-table-row">
                      <div className="info-table-label">Файлы спецификации</div>
                      <div className="info-table-value">
                        {request.files && request.files.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {request.files.map(f => (
                              <div key={f.documentId} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <span onClick={() => downloadFile(f.documentId)}
                                  style={{ color: 'var(--accent)', cursor: 'pointer', fontSize: '0.85rem', flex: '0 1 auto' }}>
                                  {f.title}{f.extension ? `.${f.extension}` : ''}
                                </span>
                                {!isClosed && (
                                  <button className="mw-action-btn mw-action-danger" title="Удалить" onClick={() => handleRemoveSpecFile(f.documentId)}>×</button>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.85rem', color: '#888' }}>Нет файлов</span>
                        )}
                        {!isClosed && (
                          <div style={{ marginTop: 4 }}>
                            <Button variant="secondary" size="sm" onClick={() => specFileRef.current?.click()}>+ Добавить файл</Button>
                          </div>
                        )}
                        <input ref={specFileRef} type="file" hidden onChange={handleUploadSpecFile} />
                      </div>
                    </div>

                    <div className="info-table-row">
                      <div className="info-table-label">Вложения</div>
                      <div className="info-table-value" aria-busy={uploadingAttachment}>
                        {request.attachments?.length ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {request.attachments.map(f => (
                              <div key={f.documentId} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <button type="button" onClick={() => downloadFile(f.documentId)}
                                  style={{ color: 'var(--accent)', cursor: 'pointer', fontSize: '0.85rem', background: 'none', border: 0, padding: 0, textAlign: 'left', overflowWrap: 'anywhere' }}>
                                  {f.title}{f.extension ? `.${f.extension}` : ''}
                                </button>
                                {!isClosed && (
                                  <button type="button" className="mw-action-btn mw-action-danger" title="Удалить" aria-label={`Удалить вложение ${f.title}`} onClick={() => handleRemoveAttachment(f.documentId)}>×</button>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Нет файлов</span>
                        )}
                        {!isClosed && (
                          <div style={{ marginTop: 4 }}>
                            <Button variant="secondary" size="sm" disabled={uploadingAttachment} onClick={() => attachmentFileRef.current?.click()}>
                              {uploadingAttachment ? 'Загрузка...' : '+ Добавить файл'}
                            </Button>
                          </div>
                        )}
                        <input ref={attachmentFileRef} type="file" hidden onChange={handleUploadAttachment} />
                      </div>
                    </div>

                    {/* 5) Act file upload / view - allowed even when closed */}
                    {requestType !== RequestType.Production && (
                      <div className="info-table-row">
                        <div className="info-table-label">Акт выполненных работ</div>
                        <div className="info-table-value">
                          {request.document ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <span onClick={() => downloadFile(request.document!.documentId)}
                                style={{ color: 'var(--accent)', cursor: 'pointer', fontSize: '0.85rem', flex: '0 1 auto' }}>
                                {request.document.title}{request.document.extension ? `.${request.document.extension}` : ''}
                              </span>
                              {!isClosed && (
                                <button className="mw-action-btn mw-action-danger" title="Удалить" onClick={handleRemoveDocument}>×</button>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.85rem', color: '#888' }}>Не прикреплён</span>
                          )}
                          <div style={{ marginTop: 4 }}>
                            <Button variant="secondary" size="sm" onClick={() => docFileRef.current?.click()}>
                              {request.document ? 'Заменить' : 'Прикрепить'}
                            </Button>
                          </div>
                          <input ref={docFileRef} type="file" hidden onChange={handleUploadDocFile} />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mw-tabs">
              <button className={`mw-tab ${tab === 'experiences' ? 'active' : ''}`} onClick={() => setTab('experiences')}>
                Выезды<span className="mw-tab-count">{expInfinite.total}</span>
              </button>
            </div>

            <div className="mw-tab-content">
              {tab === 'experiences' && (
                <div>
                  <div className="mw-sub-table-header">
                    <span className="pagination-info">
                      {expInfinite.loading && expInfinite.data.length === 0 ? 'Загрузка...' : `Всего: ${expInfinite.total}`}
                    </span>
                  </div>
                  <QueryError error={expInfinite.error} retry={expInfinite.retry} />
                  <Table columns={expColumns} data={expInfinite.data} keyExtractor={e => e.experienceId} emptyMessage="Нет выездов"
                    getRowClassName={item => reportStateRowClass(item.reportState)}
                    onRowClick={(item) => {
                      const mode = getDisplayMode('experiences')
                      if (mode === 'page') navigate(`/experiences/${item.experienceId}`)
                      else openEntity('experiences', item.experienceId, `Заявка: ${request?.reasonRequest?.slice(0, 30) || ''}`)
                    }}
                  />
                  {expInfinite.loading && (
                    <div className="infinite-loader">Загрузка...</div>
                  )}
                  {!expInfinite.loading && !expInfinite.hasMore && expInfinite.data.length > 0 && (
                    <div className="infinite-loader infinite-loader-end">Конец списка</div>
                  )}
                </div>
              )}
            </div>
          </div>

          {isDirty && !isClosed && (
            <div className="mw-footer">
              <span style={{ fontSize: '0.8rem', color: '#e74c3c', marginRight: 'auto' }}>Есть несохранённые изменения</span>
              <button className="cm-footer-btn" onClick={handleRevert}>Отмена</button>
              <button className="cm-footer-btn cm-footer-btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Сохранение...' : 'Сохранить'}
              </button>
            </div>
          )}

          <AssignWorkersModal clientId={request.client.clientId} open={assignOpen} onClose={() => setAssignOpen(false)} />
          <CreateExperienceModal
            open={createExpOpen}
            onClose={() => setCreateExpOpen(false)}
            defaultRequestId={request.requestId}
            onCreated={(id) => { openEntity('experiences', id, 'Заявка: ' + (request?.reasonRequest?.slice(0, 30) || '')) }}
          />
          <CreateRequestModal
            open={extendOpen}
            onClose={() => setExtendOpen(false)}
            defaultClientId={request.client.clientId}
            parentId={request.requestId}
            defaultGarant={true}
            onCreated={(id) => {
              openEntity('requests', id, 'Заявка №' + id)
            }}
          />

          <ConfirmDialog
            open={confirmClose}
            onSave={async () => { await handleSave(); setConfirmClose(false); onClose() }}
            onDiscard={() => { setConfirmClose(false); onClose() }}
            onCancel={() => setConfirmClose(false)}
          />
        </div>
      ) : (
        <p className="mw-empty">Заявка не найдена</p>
      )}
    </Modal>
  )
}
