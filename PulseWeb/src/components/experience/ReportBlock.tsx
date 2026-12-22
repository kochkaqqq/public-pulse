import { useState } from 'react'
import { format } from 'date-fns'
import type { Report } from '../../api'
import { MediaFilePreview } from '../media/MediaFilePreview'
import { downloadAllMediaAsZip } from '../../utils/fileDownload'
import toast from 'react-hot-toast'

interface ReportBlockProps {
  report: Report
  workers?: { workerId: number; name: string }[]
  defaultOpen?: boolean
  experienceDate: string
}

export function ReportBlock({ report, workers, defaultOpen = false, experienceDate }: ReportBlockProps) {
  const [open, setOpen] = useState(defaultOpen)
  const [downloadingZip, setDownloadingZip] = useState(false)

  const handleDownloadAllMedia = async () => {
    if (!report.mediaFiles?.length) return
    setDownloadingZip(true)
    const toastId = toast.loading('Подготовка файлов...')
    try {
      const success = await downloadAllMediaAsZip(
        report.mediaFiles,
        `фото-${format(new Date(experienceDate), 'dd.MM.yyyy')}.zip`,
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
    <div className="accordion-block">
      <button className="accordion-header" onClick={() => setOpen(v => !v)}>
        <span>Отчёт</span>
        <span className="accordion-arrow">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="accordion-body">
          <div className="info-grid">
            <div className="info-row">
              <span className="info-label">Дата отчёта</span>
              <span className="info-value">
                {new Date(report.date).toLocaleDateString('ru-RU')}
              </span>
            </div>
            <div className="info-row">
              <span className="info-label">Начало / Конец</span>
              <span className="info-value">
                {report.startTime
                  ? `${new Date(report.startTime).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })} — ${report.endTime ? new Date(report.endTime).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '…'}`
                  : '—'}
              </span>
            </div>
            <div className="info-row">
              <span className="info-label">Выполненная работа</span>
              <span className="info-value">{report.doneWork || '—'}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Использованные материалы</span>
              <span className="info-value">{report.usedMaterials || '—'}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Необходимые средства на будущее</span>
              <span className="info-value" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {report.futureEquipment?.trim() || '—'}
              </span>
            </div>
            <div className="info-row">
              <span className="info-label">План выполнен</span>
              <span className="info-value">{report.isWorkDone ? 'Да' : 'Нет'}</span>
            </div>
            {!report.isWorkDone && (
              <div className="info-row">
                <span className="info-label">Остаток работы</span>
                <span className="info-value">{report.remainWork || '—'}</span>
              </div>
            )}
            <div className="info-row">
              <span className="info-label">Рабочее место чисто</span>
              <span className="info-value">{report.isWorkplaceClean ? 'Да' : 'Нет'}</span>
            </div>
          </div>

          {report.workerReportInfos?.length > 0 && (
            <div className="worker-info-section">
              <div className="section-divider" />
              <h4>Сотрудники</h4>
              <div className="worker-info-grid">
                {report.workerReportInfos.map(info => {
                  const w = workers?.find(w => w.workerId === info.workerId)
                  return (
                    <div key={info.workerId} className="worker-info-row">
                      <span>{w?.name || `Сотрудник #${info.workerId}`}</span>
                      <span>
                        {info.timeStart
                          ? new Date(info.timeStart).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
                          : '—'} — {info.timeEnd
                            ? new Date(info.timeEnd).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
                            : '—'}
                        {(info.location || (info.latitude && info.longitude)) && (
                          <div className="worker-info-location">
                            <span>{info.location || '—'}</span>
                            {info.latitude && info.longitude ? (
                              <a
                                href={`https://yandex.ru/maps/?whatshere[point]=${info.longitude},${info.latitude}&whatshere[zoom]=16`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rd-map-link"
                                style={{ marginLeft: 6 }}
                                title="Открыть точку на Яндекс Картах"
                              >
                                На карте
                              </a>
                            ) : null}
                          </div>
                        )}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {report.mediaFiles?.length > 0 && (
            <div className="media-section">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <h4 style={{ margin: 0 }}>Файлы ({report.mediaFiles.length})</h4>
                <button
                  type="button"
                  className="cm-action-btn"
                  disabled={downloadingZip}
                  onClick={handleDownloadAllMedia}
                  style={{ fontSize: '0.8rem', padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <span>📥</span>
                  <span>{downloadingZip ? 'Скачивание...' : `Скачать все (${report.mediaFiles.length})`}</span>
                </button>
              </div>
              <div className="media-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {report.mediaFiles.map(file => (
                  <div key={file.name} style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 160 }}>
                    <MediaFilePreview file={file} />
                    {file.description && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.description}>
                        {file.description}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
