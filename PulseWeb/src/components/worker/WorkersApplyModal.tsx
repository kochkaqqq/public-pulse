import { useState } from 'react'
import toast from 'react-hot-toast'
import { workersApi } from '../../api'
import { Modal, Button } from '../ui'

interface WorkersApplyModalProps {
  selectedIds: Set<number>
  open: boolean
  onClose: () => void
  onDone: () => void
}

export function WorkersApplyModal({ selectedIds, open, onClose, onDone }: WorkersApplyModalProps) {
  const ids = Array.from(selectedIds)

  const [deleteOpen, setDeleteOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const handleDelete = async () => {
    setSaving(true)
    let success = 0
    for (const id of ids) {
      try {
        await workersApi.deleteWorker(id)
        success++
      } catch { /* skip */ }
    }
    toast.success(`Удалено сотрудников: ${success} из ${ids.length}`)
    setSaving(false)
    setDeleteOpen(false)
    onDone()
  }

  const closeAll = () => {
    setDeleteOpen(false)
    onClose()
  }

  return (
    <>
      <Modal open={open} onClose={closeAll} title="Действия с сотрудниками" wide>
        <div className="apply-modal-body">
          <p>Выбрано сотрудников: {ids.length}</p>
          <div className="apply-actions">
            <Button style={{ width: '100%' }} variant="danger" onClick={() => setDeleteOpen(true)}>
              Удалить
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Удаление сотрудников" wide>
        <div className="apply-modal-body">
          <p style={{ color: 'var(--danger, #dc2626)', fontWeight: 600 }}>
            Вы уверены, что хотите удалить {ids.length} сотрудников?
          </p>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Это действие нельзя отменить.
          </p>
          <div className="filter-actions">
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Отмена</Button>
            <Button variant="danger" onClick={handleDelete} disabled={saving}>
              {saving ? 'Удаление...' : 'Удалить'}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
