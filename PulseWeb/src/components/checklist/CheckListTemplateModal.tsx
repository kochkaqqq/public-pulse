import { useServerQuery } from '../ui/useServerQuery'
import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { checkListsApi } from '../../api'
import type { CheckListTemplate, CheckListValueType } from '../../api'
import { Modal, Button, Select, ConfirmDialog } from '../ui'

interface CheckListTemplateModalProps {
  open: boolean
  templateId?: number | null
  onClose: () => void
  onSaved?: () => void
}

interface ItemRow {
  name: string
  valueType: CheckListValueType
}

const VALUE_TYPE_OPTIONS = [
  { value: 'Bool', label: 'Да/Нет' },
  { value: 'Float', label: 'Число' },
  { value: 'String', label: 'Строка' },
]

export default function CheckListTemplateModal({ open, templateId, onClose, onSaved }: CheckListTemplateModalProps) {
  const [name, setName] = useState('')
  const [items, setItems] = useState<ItemRow[]>([])
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const [nameError, setNameError] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  const isEdit = !!templateId

  const [baseline, setBaseline] = useState({ name: '', items: [] as ItemRow[] })
  const isDirty = name !== baseline.name || JSON.stringify(items) !== JSON.stringify(baseline.items)

  const handleAttemptClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  useEffect(() => {
    if (!open) return
    setName(''); setItems([]); setBaseline({ name: '', items: [] })
    setNameError(false); setConfirmClose(false)
    setUnavailable(false)
  }, [open, templateId])
  useServerQuery({
    queryKey: ['business', 'checklistTemplates', 'detail', templateId],
    queryFn: ({ signal }) => checkListsApi.getTemplate(templateId!, signal),
    enabled: open && !!templateId,
    acceptData: !isDirty && !saving,
    setLoading,
    onData: (t: CheckListTemplate) => {
      setUnavailable(false)
      const next = { name: t.name || '', items: (t.items || []).map(i => ({ name: i.name || '', valueType: i.valueType })) }
      setName(next.name); setItems(next.items); setBaseline(next)
    },
    onError: error => {
      if ((error as { status?: number }).status === 404) setUnavailable(true)
    },
  })

  const updateItem = (index: number, patch: Partial<ItemRow>) => {
    setItems(prev => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)))
  }

  const removeItem = (index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const addItem = () => {
    setItems(prev => [...prev, { name: '', valueType: 'String' }])
  }

  const handleSave = async () => {
    if (unavailable) return
    if (!name.trim()) {
      setNameError(true)
      toast.error('Введите название шаблона')
      return
    }
    setSaving(true)
    try {
      const payloadItems = items.map(i => ({ name: i.name.trim(), valueType: i.valueType }))
      if (isEdit && templateId) {
        await checkListsApi.updateTemplate({ id: templateId, name: name.trim(), items: payloadItems })
        toast.success('Шаблон обновлён')
      } else {
        await checkListsApi.createTemplate({ name: name.trim(), items: payloadItems })
        toast.success('Шаблон создан')
      }
      onSaved?.()
      onClose()
    } catch {
      toast.error(isEdit ? 'Ошибка при сохранении шаблона' : 'Ошибка при создании шаблона')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal open={open} onClose={handleAttemptClose} title={isEdit ? 'Редактирование шаблона' : 'Новый шаблон чеклиста'} wide>
        {unavailable ? <p role="alert">Шаблон больше недоступен</p> : loading ? (
          <div className="loading-container"><div className="loading-spinner" /></div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Название <span style={{ color: '#e74c3c' }}>*</span></span>
              <input
                className={`create-input${nameError ? ' create-input-error' : ''}`}
                value={name}
                onChange={e => { setName(e.target.value); setNameError(false) }}
                placeholder="Название шаблона"
                autoFocus
              />
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Пункты</span>
              {items.length === 0 && (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', margin: 0 }}>
                  Пунктов нет. Нажмите «+ Пункт» для добавления.
                </p>
              )}
              {items.map((item, index) => (
                <div key={index} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="text"
                    className="create-input"
                    value={item.name}
                    placeholder="Название пункта"
                    onChange={e => updateItem(index, { name: e.target.value })}
                    style={{ flex: 1 }}
                  />
                  <Select
                    value={item.valueType}
                    options={VALUE_TYPE_OPTIONS}
                    onChange={e => updateItem(index, { valueType: e.target.value as CheckListValueType })}
                    style={{ width: 120 }}
                  />
                  <button
                    type="button"
                    title="Удалить пункт"
                    className="mw-action-btn mw-action-danger"
                    style={{ width: 28, height: 28, padding: 0, lineHeight: 1, fontSize: 16, borderRadius: '50%', flexShrink: 0 }}
                    onClick={() => removeItem(index)}
                  >×</button>
                </div>
              ))}
              <div>
                <button className="cm-action-btn" onClick={addItem}>+ Пункт</button>
              </div>
            </div>

            <div className="create-actions">
              <Button variant="ghost" onClick={handleAttemptClose}>Отмена</Button>
              <Button onClick={handleSave} disabled={saving || loading || unavailable}>{saving ? 'Сохранение...' : 'Сохранить'}</Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmClose}
        title="Несохранённые данные"
        message="Введённые данные не сохранены и будут потеряны. Вы действительно хотите закрыть окно?"
        cancelText="Продолжить заполнение"
        discardText="Закрыть окно"
        onCancel={() => setConfirmClose(false)}
        onDiscard={() => {
          setConfirmClose(false)
          onClose()
        }}
      />
    </>
  )
}
