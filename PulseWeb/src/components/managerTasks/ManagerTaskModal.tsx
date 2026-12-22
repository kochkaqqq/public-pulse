import { useServerQuery } from '../ui/useServerQuery'
import React, { useState, useEffect, useRef } from 'react'
import { managersApi, managerTasksApi, type ManagerTask, type ManagerDTO } from '../../api'
import Modal from '../ui/Modal'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { InsertLinkModal } from './InsertLinkModal'
import { RichTaskText } from './RichTaskText'
import toast from 'react-hot-toast'
import { EntityChatButton } from '../chat/EntityChatButton'

interface ManagerTaskModalProps {
  isOpen: boolean
  onClose: () => void
  onSaved: (task: ManagerTask) => void
  task?: ManagerTask | null
}

function toLocalInputDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const ManagerTaskModal: React.FC<ManagerTaskModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  task: initialTask,
}) => {
  const [task, setTask] = useState(initialTask)
  const [managers, setManagers] = useState<ManagerDTO[]>([])
  const [assigneeManagerId, setAssigneeManagerId] = useState<number | ''>('')
  const [deadline, setDeadline] = useState('')
  const [desiredResult, setDesiredResult] = useState('')
  const [text, setText] = useState('')
  const [previewMode, setPreviewMode] = useState(false)
  const [linkModalOpen, setLinkModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const isDirty = Boolean(task
    ? (
        assigneeManagerId !== task.assigneeManagerId ||
        deadline !== toLocalInputDateTime(new Date(task.deadline)) ||
        desiredResult !== (task.desiredResult || '') ||
        text !== (task.text || '')
      )
    : (
        assigneeManagerId ||
        desiredResult.trim() ||
        text.trim()
      ))

  const taskQuery = useServerQuery({
    queryKey: ['business', 'managerTasks', 'editor', initialTask?.managerTaskId],
    queryFn: async ({ signal }) => {
      const [my, subordinate] = await Promise.all([
        managerTasksApi.getMyTasks(signal),
        managerTasksApi.getSubordinateTasks(undefined, signal).catch(error => {
          if ((error as { status?: number }).status === 403) return []
          throw error
        }),
      ])
      return [...my, ...subordinate].find(t => t.managerTaskId === initialTask?.managerTaskId) ?? null
    },
    enabled: isOpen && !!initialTask,
    acceptData: !isDirty && !saving,
    onData: latest => {
      if (!latest) return
      setTask(latest); setAssigneeManagerId(latest.assigneeManagerId)
      setDeadline(toLocalInputDateTime(new Date(latest.deadline)))
      setDesiredResult(latest.desiredResult || ''); setText(latest.text || '')
    },
  })

  const deleted = !!initialTask && taskQuery.data === null

  const handleAttemptClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  useServerQuery({ queryKey: ['business', 'managers', 'list'], queryFn: ({ signal }) => managersApi.getList(undefined, signal), enabled: isOpen, onData: list => setManagers(list || []) })

  useEffect(() => {
    if (isOpen) {
      setConfirmClose(false)

      setTask(initialTask)
      if (initialTask) {
        setAssigneeManagerId(initialTask.assigneeManagerId)
        const d = new Date(initialTask.deadline)
        setDeadline(toLocalInputDateTime(d))
        setDesiredResult(initialTask.desiredResult || '')
        setText(initialTask.text || '')
      } else {
        setAssigneeManagerId('')
        const tomorrow = new Date()
        tomorrow.setDate(tomorrow.getDate() + 1)
        tomorrow.setHours(18, 0, 0, 0)
        setDeadline(toLocalInputDateTime(tomorrow))
        setDesiredResult('')
        setText('')
      }
      setPreviewMode(false)
    }
  }, [isOpen, initialTask?.managerTaskId])

  const handleInsertLink = (markdownLink: string) => {
    if (!textareaRef.current) {
      setText(prev => `${prev ? `${prev} ` : ''}${markdownLink}`)
      return
    }

    const start = textareaRef.current.selectionStart ?? text.length
    const end = textareaRef.current.selectionEnd ?? text.length

    const before = text.substring(0, start)
    const after = text.substring(end)

    const updated = `${before}${markdownLink}${after}`
    setText(updated)

    setTimeout(() => {
      if (textareaRef.current) {
        const newPos = start + markdownLink.length
        textareaRef.current.focus()
        textareaRef.current.setSelectionRange(newPos, newPos)
      }
    }, 50)
  }

  const handleSave = async () => {
    if (deleted) return
    if (!assigneeManagerId) {
      toast.error('Выберите исполнителя задачи')
      return
    }
    if (!deadline) {
      toast.error('Укажите дедлайн задачи')
      return
    }
    if (!text.trim()) {
      toast.error('Введите текст задачи')
      return
    }

    setSaving(true)
    try {
      const deadlineStr = deadline.length === 16 ? `${deadline}:00` : deadline
      let saved: ManagerTask

      if (task) {
        saved = await managerTasksApi.updateTask({
          managerTaskId: task.managerTaskId,
          assigneeManagerId: Number(assigneeManagerId),
          deadline: deadlineStr,
          desiredResult: desiredResult.trim() || null,
          text: text.trim(),
        })
        toast.success('Задача обновлена')
      } else {
        saved = await managerTasksApi.createTask({
          assigneeManagerId: Number(assigneeManagerId),
          deadline: deadlineStr,
          desiredResult: desiredResult.trim() || null,
          text: text.trim(),
        })
        toast.success('Задача создана')
      }

      onSaved(saved)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка сохранения задачи')
    } finally {
      setSaving(false)
    }
  }

  if (!isOpen) return null

  return (
    <>
      <Modal open={isOpen} onClose={handleAttemptClose} title={task ? `Редактирование задачи №${task.managerTaskId}` : 'Новая задача менеджеру'}>
        {deleted && <p role="status">Задача удалена или больше недоступна.</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 480, maxWidth: 640 }}>

          {/* Assignee and Deadline row */}
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Исполнитель <span style={{ color: '#e74c3c' }}>*</span>
              </label>
              <select
                value={assigneeManagerId}
                onChange={e => setAssigneeManagerId(e.target.value ? Number(e.target.value) : '')}
                style={{
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: '0.9rem',
                }}
              >
                <option value="">Выберите менеджера</option>
                {task && assigneeManagerId === task.assigneeManagerId && !managers.some(m => m.id === task.assigneeManagerId) &&
                  <option value={task.assigneeManagerId} disabled>{task.assigneeManagerName} (удалён)</option>}
                {managers.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Дедлайн <span style={{ color: '#e74c3c' }}>*</span>
              </label>
              <input
                type="datetime-local"
                value={deadline}
                onChange={e => setDeadline(e.target.value)}
                style={{
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: '0.9rem',
                }}
              />
            </div>
          </div>

          {/* Desired Result */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Желаемый результат
            </label>
            <input
              type="text"
              placeholder="Кратко опишите ожидаемый результат..."
              value={desiredResult}
              onChange={e => setDesiredResult(e.target.value)}
              style={{
                padding: '8px 10px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text)',
                fontSize: '0.9rem',
              }}
            />
          </div>

          {/* Task Description text */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Текст задачи <span style={{ color: '#e74c3c' }}>*</span>
              </label>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(true)}
                  style={{
                    padding: '4px 8px',
                    fontSize: '0.8rem',
                    borderRadius: 4,
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--accent)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <span>🔗</span>
                  <span>Вставить умную ссылку</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewMode(!previewMode)}
                  style={{
                    padding: '4px 8px',
                    fontSize: '0.8rem',
                    borderRadius: 4,
                    border: '1px solid var(--border)',
                    background: previewMode ? 'var(--accent)' : 'var(--surface)',
                    color: previewMode ? '#ffffff' : 'var(--text)',
                    cursor: 'pointer',
                  }}
                >
                  {previewMode ? 'Редактировать' : 'Предпросмотр'}
                </button>
              </div>
            </div>

            {previewMode ? (
              <div
                style={{
                  minHeight: 120,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--surface-secondary, rgba(0,0,0,0.02))',
                  fontSize: '0.9rem',
                  lineHeight: 1.5,
                }}
              >
                {text ? <RichTaskText text={text} /> : <span style={{ color: 'var(--text-secondary)' }}>Текст задачи пуст</span>}
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                rows={5}
                placeholder="Опишите задачу (поддерживаются умные ссылки [[клиент: 123 | ООО Ромашка]])..."
                value={text}
                onChange={e => setText(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: '0.9rem',
                  lineHeight: 1.4,
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
            )}
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
            {task && <EntityChatButton kind="managerTask" entityId={task.managerTaskId} disabled={deleted} />}
            <button
              type="button"
              onClick={handleAttemptClose}
              disabled={saving}
              style={{
                padding: '8px 16px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'transparent',
                color: 'var(--text)',
                cursor: 'pointer',
              }}
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              style={{
                padding: '8px 20px',
                borderRadius: 6,
                border: 'none',
                background: 'var(--accent)',
                color: '#ffffff',
                fontWeight: 600,
                cursor: saving ? 'wait' : 'pointer',
              }}
            >
              {saving ? 'Сохранение...' : task ? 'Сохранить изменения' : 'Создать задачу'}
            </button>
          </div>
        </div>
      </Modal>

      {linkModalOpen && (
        <InsertLinkModal
          isOpen={linkModalOpen}
          onClose={() => setLinkModalOpen(false)}
          onInsert={handleInsertLink}
        />
      )}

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
