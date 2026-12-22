import Modal from './Modal'

interface ConfirmDialogProps {
  open: boolean
  onSave?: () => void
  onDiscard: () => void
  onCancel: () => void
  saving?: boolean
  message?: string
  title?: string
  cancelText?: string
  discardText?: string
  saveText?: string
}

export function ConfirmDialog({
  open,
  onSave,
  onDiscard,
  onCancel,
  saving,
  message,
  title = 'Несохранённые изменения',
  cancelText = 'Отмена',
  discardText = 'Не сохранять',
  saveText = 'Сохранить',
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ color: 'var(--text)', fontSize: '0.9rem', margin: 0 }}>
          {message || 'Есть несохранённые изменения. Что вы хотите сделать?'}
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="cm-footer-btn" onClick={onCancel}>{cancelText}</button>
          <button className="cm-footer-btn" onClick={onDiscard}>{discardText}</button>
          {onSave && (
            <button className="cm-footer-btn cm-footer-btn-primary" onClick={onSave} disabled={saving}>
              {saving ? 'Сохранение...' : saveText}
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
