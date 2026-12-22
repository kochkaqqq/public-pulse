import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '../ui'
import type { Report, ReportReview, UpsertReportReviewPayload } from '../../api'

interface ReportEvaluationProps {
  report: Report
  experienceId: number
  existingReview?: ReportReview | null
  onSave: (payload: UpsertReportReviewPayload) => Promise<void>
  saving?: boolean
}

export function ReportEvaluation({ report, experienceId, existingReview, onSave, saving }: ReportEvaluationProps) {
  const [baseline, setBaseline] = useState({ reportId: report.reportId, review: existingReview })
  const [comment, setComment] = useState(existingReview?.comment ?? '')
  const [status, setStatus] = useState<'Approved' | 'Revision' | null>(
    existingReview?.status ?? null
  )
  const [statusError, setStatusError] = useState(false)
  const isDirty = comment !== (baseline.review?.comment ?? '') || status !== (baseline.review?.status ?? null)
  useEffect(() => {
    if (saving || (isDirty && baseline.reportId === report.reportId)) return
    if (baseline.review === existingReview && baseline.reportId === report.reportId) return
    setBaseline({ reportId: report.reportId, review: existingReview })
    setComment(existingReview?.comment ?? '')
    setStatus(existingReview?.status ?? null)
  }, [existingReview, report.reportId, baseline, isDirty, saving])

  const handleSave = async () => {
    if (!status) {
      setStatusError(true)
      toast.error('Укажите решение по отчёту (Принят / Доработка)')
      return
    }
    await onSave({
      reportId: report.reportId,
      experienceId,
      status,
      comment,
    })
    setBaseline({ reportId: report.reportId, review: {
      reportReviewId: existingReview?.reportReviewId ?? 0,
      createdAt: existingReview?.createdAt ?? '', reportId: report.reportId,
      status, comment,
    } })
  }

  return (
    <div className="info-grid">
      <div className="info-row">
        <span className="info-label">Решение</span>
        <div className="info-value">
          <div
            className="status-toggle"
            style={
              statusError && !status
                ? {
                    border: '1px solid #e11d48',
                    padding: '2px 4px',
                    borderRadius: 6,
                    background: 'rgba(225, 29, 72, 0.08)',
                  }
                : undefined
            }
          >
            <button
              type="button"
              className={`toggle-btn ${status === 'Approved' ? 'toggle-active' : ''}`}
              onClick={() => {
                setStatusError(false)
                setStatus('Approved')
              }}
            >
              Принят
            </button>
            <button
              type="button"
              className={`toggle-btn ${status === 'Revision' ? 'toggle-active' : ''}`}
              onClick={() => {
                setStatusError(false)
                setStatus('Revision')
              }}
            >
              Доработка
            </button>
            {status && (
              <button
                type="button"
                className="toggle-btn"
                style={{ color: 'var(--text-secondary)' }}
                onClick={() => setStatus(null)}
              >
                ✕ Сбросить
              </button>
            )}
            {statusError && !status && (
              <span style={{ color: '#e11d48', fontSize: '0.8rem', fontWeight: 500, marginLeft: 6 }}>
                Выберите решение
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="info-row-full">
        <span className="info-label">Комментарий</span>
        <textarea
          className="evaluation-textarea"
          rows={4}
          value={comment}
          onChange={e => setComment(e.target.value)}
          placeholder="Комментарий менеджера..."
        />
      </div>
      <div className="info-row-full" style={{ textAlign: 'right', padding: 8, border: 'none' }}>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Сохранение...' : existingReview ? 'Обновить' : 'Сохранить'}
        </Button>
      </div>
    </div>
  )
}
