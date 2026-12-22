import { useBusinessData } from '../queries/useBusinessData'
import { businessKey } from '../queries/keys'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { checkListsApi } from '../api'
import type { CheckListTemplate } from '../api'
import { Table, Button, Modal } from '../components/ui'
import type { Column } from '../components/ui/Table'
import CheckListTemplateModal from '../components/checklist/CheckListTemplateModal'

export default function CheckListTemplatesPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<CheckListTemplate | null>(null)
  const [deletingLoading, setDeletingLoading] = useState(false)

  const { data: templates, loading, refetch: load } = useBusinessData<CheckListTemplate[]>(
    businessKey('checklistTemplates', 'list'), ({ signal }) => checkListsApi.getTemplates(signal), [])

  const openCreate = () => {
    setEditingId(null)
    setModalOpen(true)
  }

  const openEdit = (t: CheckListTemplate) => {
    setEditingId(t.checkListTemplateId)
    setModalOpen(true)
  }

  const handleDelete = async () => {
    if (!deleting) return
    setDeletingLoading(true)
    try {
      await checkListsApi.deleteTemplate(deleting.checkListTemplateId)
      toast.success('Шаблон удалён')
      setDeleting(null)
      load()
    } catch {
      toast.error('Ошибка при удалении шаблона')
    } finally {
      setDeletingLoading(false)
    }
  }

  const columns: Column<CheckListTemplate>[] = [
    {
      key: 'name',
      label: 'Название',
      render: (t) => <span style={{ fontWeight: 500 }}>{t.name || `Шаблон #${t.checkListTemplateId}`}</span>,
    },
    {
      key: 'count',
      label: 'Пунктов',
      width: '120px',
      render: (t) => <span>{t.items?.length || 0}</span>,
    },
    {
      key: 'actions',
      label: '',
      width: '80px',
      render: (t) => (
        <button
          type="button"
          title="Удалить шаблон"
          className="mw-action-btn mw-action-danger"
          style={{ width: 28, height: 28, padding: 0, lineHeight: 1, fontSize: 16, borderRadius: '50%' }}
          onClick={(e) => { e.stopPropagation(); setDeleting(t) }}
        >×</button>
      ),
    },
  ]

  return (
    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--text)' }}>Шаблоны чеклистов</h1>
        <Button onClick={openCreate}>+ Создать шаблон</Button>
      </div>

      {loading && templates.length === 0 ? (
        <div className="loading-container"><div className="loading-spinner" /></div>
      ) : (
        <Table
          columns={columns}
          data={templates}
          keyExtractor={(t) => t.checkListTemplateId}
          emptyMessage="Шаблоны не найдены"
          onRowClick={openEdit}
        />
      )}

      <CheckListTemplateModal
        open={modalOpen}
        templateId={editingId}
        onClose={() => setModalOpen(false)}
        onSaved={load}
      />

      <Modal open={!!deleting} onClose={() => !deletingLoading && setDeleting(null)} title="Подтверждение удаления">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ color: 'var(--text)', fontSize: '0.9rem', margin: 0 }}>
            Удалить шаблон «{deleting?.name || `#${deleting?.checkListTemplateId}`}»? Все пункты шаблона будут удалены.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button className="cm-footer-btn" onClick={() => setDeleting(null)} disabled={deletingLoading}>Отмена</button>
            <button className="cm-footer-btn" style={{ background: 'var(--danger, #dc2626)', color: '#fff' }} onClick={handleDelete} disabled={deletingLoading}>
              {deletingLoading ? 'Удаление...' : 'Удалить'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}