import { useBusinessData } from '../queries/useBusinessData'
import { businessKey } from '../queries/keys'
import React, { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useEntityModal } from '../contexts/EntityModalContext'
import {
  managerTasksApi,
  managersApi,
  requestsApi,
  RequestType,
  type ManagerTask,
  type ManagerDTO,
  type ClosingRequestDTO,
} from '../api'
import { RichTaskText } from '../components/managerTasks/RichTaskText'
import { ManagerTaskModal } from '../components/managerTasks/ManagerTaskModal'
import { EntityChatButton } from '../components/chat/EntityChatButton'
import { Table, type Column } from '../components/ui'
import toast from 'react-hot-toast'
import './ManagerTasksPage.css'

type TabType = 'my-tasks' | 'closing-requests' | 'subordinate-tasks'
type KanbanColumnType = 'active' | 'overdue' | 'completed'



// Minimal inline SVG icons
const PlusIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
)

const PencilIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
  </svg>
)

const TrashIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
)

const CheckIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
)

const ClockIcon = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
)

const AlertIcon = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
)

const InboxIcon = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
    <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
  </svg>
)

export default function ManagerTasksPage() {
  const { user } = useAuth()
  const isSuperAdmin = user?.roles?.includes('SuperAdmin') ?? false
  const { open: openEntity } = useEntityModal()

  const [tab, setTab] = useState<TabType>('my-tasks')

  // Subordinate filters
  const [filterAssignee, setFilterAssignee] = useState<number | ''>('')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterFromDate, setFilterFromDate] = useState<string>('')
  const [filterToDate, setFilterToDate] = useState<string>('')

  // Closing requests filter
  const [filterClosingManager, setFilterClosingManager] = useState<number | ''>('')

  // Task modal
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<ManagerTask | null>(null)

  // Drag and Drop state
  const [draggingTaskId, setDraggingTaskId] = useState<number | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<KanbanColumnType | null>(null)

  const { data: managers } = useBusinessData<ManagerDTO[]>(businessKey('managers', 'list', true), ({ signal }) => managersApi.getList(true, signal), [])
  const currentManager = managers.find(m => (m.adminId && m.adminId === user?.adminId) || m.id === user?.adminId)
  const { data: myTasks, loading: myLoading, refetch: loadMyTasks } = useBusinessData<ManagerTask[]>(
    businessKey('managerTasks', 'my'), ({ signal }) => managerTasksApi.getMyTasks(signal), [])
  const subordinateFilter = {
    assigneeManagerId: filterAssignee ? Number(filterAssignee) : undefined,
    isCompleted: filterStatus === 'completed' ? true : filterStatus === 'active' ? false : undefined,
    fromDate: filterFromDate ? `${filterFromDate}T00:00:00` : undefined,
    toDate: filterToDate ? `${filterToDate}T23:59:59` : undefined,
  }
  const { data: subordinateList, loading: subordinateLoading, refetch: loadSubordinateTasks } = useBusinessData<ManagerTask[]>(
    businessKey('managerTasks', 'subordinate', subordinateFilter), ({ signal }) => managerTasksApi.getSubordinateTasks(subordinateFilter, signal), [], isSuperAdmin)
  const subordinateTasks = subordinateList.filter(t => filterStatus === 'overdue' ? !t.isCompleted && new Date(t.deadline) < new Date()
    : filterStatus === 'active' ? !t.isCompleted && new Date(t.deadline) >= new Date() : true)
  const { data: closingRequests, loading: closingLoading } = useBusinessData<ClosingRequestDTO[]>(
    businessKey('requests', 'closing', filterClosingManager),
    ({ signal }) => requestsApi.getClosingRequests(filterClosingManager ? Number(filterClosingManager) : undefined, signal), [])
  const loading = tab === 'my-tasks' ? myLoading : tab === 'subordinate-tasks' ? subordinateLoading : closingLoading


  // Toggle task completion
  const handleToggleComplete = async (taskId: number, currentCompleted: boolean) => {
    const nextCompleted = !currentCompleted


    try {
      await managerTasksApi.toggleComplete(taskId, nextCompleted)
      toast.success(nextCompleted ? 'Задача выполнена' : 'Задача возвращена в работу')
      if (tab === 'my-tasks') loadMyTasks()
      else if (tab === 'subordinate-tasks') loadSubordinateTasks()
    } catch {
      toast.error('Не удалось изменить статус задачи')
      if (tab === 'my-tasks') loadMyTasks()
      else if (tab === 'subordinate-tasks') loadSubordinateTasks()
    }
  }

  // Delete task
  const handleDeleteTask = async (taskId: number) => {
    if (!window.confirm('Вы действительно хотите удалить эту задачу?')) return
    try {
      await managerTasksApi.deleteTask(taskId)
      toast.success('Задача удалена')
      if (tab === 'my-tasks') loadMyTasks()
      else if (tab === 'subordinate-tasks') loadSubordinateTasks()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Не удалось удалить задачу')
    }
  }

  // Open modal for task creation
  const handleOpenCreate = () => {
    setEditingTask(null)
    setIsTaskModalOpen(true)
  }

  // Open modal for task editing
  const handleOpenEdit = (task: ManagerTask) => {
    setEditingTask(task)
    setIsTaskModalOpen(true)
  }

  // Handle task saved
  const handleTaskSaved = () => {
    if (tab === 'my-tasks') loadMyTasks()
    else if (tab === 'subordinate-tasks') loadSubordinateTasks()
  }

  // Helper formatting functions
  const formatDateTime = (dateStr?: string | null) => {
    if (!dateStr) return '—'
    const d = new Date(dateStr)
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const formatShortDate = (dateStr?: string | null) => {
    if (!dateStr) return ''
    const d = new Date(dateStr)
    return d.toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'short',
    })
  }

  const getDeadlineInfo = (deadlineStr: string, isCompleted: boolean) => {
    if (isCompleted) {
      return { label: 'Выполнена', className: 'completed', icon: <CheckIcon /> }
    }
    const nowMs = new Date().getTime()
    const dlMs = new Date(deadlineStr).getTime()
    const diffHours = (dlMs - nowMs) / (1000 * 60 * 60)

    if (diffHours < 0) {
      const days = Math.abs(Math.floor(diffHours / 24))
      return {
        label: `Просрочена ${days === 0 ? '< 1 дн.' : `${days} дн.`}`,
        className: 'overdue',
        icon: <AlertIcon />,
      }
    }
    if (diffHours < 24) {
      return {
        label: `Осталось ${Math.ceil(diffHours)} ч.`,
        className: 'warning',
        icon: <ClockIcon />,
      }
    }
    const days = Math.ceil(diffHours / 24)
    return {
      label: `Осталось ${days} дн.`,
      className: 'normal',
      icon: <ClockIcon />,
    }
  }

  // Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent, task: ManagerTask) => {
    e.dataTransfer.setData('taskId', String(task.managerTaskId))
    e.dataTransfer.setData('sourceCompleted', String(task.isCompleted))
    e.dataTransfer.effectAllowed = 'move'
    setDraggingTaskId(task.managerTaskId)
  }

  const handleDragEnd = () => {
    setDraggingTaskId(null)
    setDragOverColumn(null)
  }

  const handleColumnDrop = (e: React.DragEvent, targetCol: KanbanColumnType) => {
    e.preventDefault()
    setDragOverColumn(null)
    setDraggingTaskId(null)

    const taskIdStr = e.dataTransfer.getData('taskId')
    const sourceCompletedStr = e.dataTransfer.getData('sourceCompleted')
    if (!taskIdStr) return

    const taskId = Number(taskIdStr)
    const wasCompleted = sourceCompletedStr === 'true'

    if (targetCol === 'completed' && !wasCompleted) {
      handleToggleComplete(taskId, false)
    } else if ((targetCol === 'active' || targetCol === 'overdue') && wasCompleted) {
      handleToggleComplete(taskId, true)
    }
  }

  // Count active / overdue for tabs
  const now = new Date()
  const myActiveTasks = myTasks.filter(t => !t.isCompleted && new Date(t.deadline) >= now)
  const myOverdueTasks = myTasks.filter(t => !t.isCompleted && new Date(t.deadline) < now)

  const overdueClosingCount = closingRequests.filter(r => r.isOverdue).length

  const closingColumns: Column<ClosingRequestDTO>[] = [
    {
      key: 'date',
      label: 'Дата',
      width: '110px',
      render: (item) => {
        const d = new Date(item.date)
        return d.toLocaleDateString('ru-RU')
      },
    },
    {
      key: 'clientName',
      label: 'Клиент',
      render: (item) => item.clientName,
    },
    {
      key: 'reasonRequest',
      label: 'Причина',
      render: (item) => item.reasonRequest || '—',
    },
    {
      key: 'finishedAt',
      label: 'Завершена в',
      render: (item) => {
        const d = item.finishedAt ? new Date(item.finishedAt) : null
        const dateStr = d ? d.toLocaleDateString('ru-RU') : '—'
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span>{dateStr}</span>
            {item.isOverdue ? (
              <span className="mt-deadline-badge overdue">
                <AlertIcon /> Просрочена ({item.daysSinceFinished} дн.)
              </span>
            ) : (
              <span className="mt-deadline-badge warning">
                <ClockIcon /> {item.daysSinceFinished} дн.
              </span>
            )}
            {item.hasAdditionalWorks && (
              <span className="mt-deadline-badge warning">
                Доп. работы
              </span>
            )}
            {item.requestType === RequestType.Guarantee && (
              <span className="mt-deadline-badge" style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}>
                Гарантия
              </span>
            )}
          </div>
        )
      },
    },
  ]

  // Render a single task card
  const renderTaskCard = (task: ManagerTask, showAssignee: boolean = false) => {
    const deadlineInfo = getDeadlineInfo(task.deadline, task.isCompleted)
    const isDragging = draggingTaskId === task.managerTaskId
    const canEditOrDelete = isSuperAdmin || (currentManager && task.creatorManagerId === currentManager.id)

    return (
      <div
        key={task.managerTaskId}
        className={`mt-task-card ${task.isCompleted ? 'completed' : ''} ${isDragging ? 'dragging' : ''}`}
        draggable
        onDragStart={e => handleDragStart(e, task)}
        onDragEnd={handleDragEnd}
      >
        {/* Card header: checkbox, deadline, actions */}
        <div className="mt-task-header">
          <div className="mt-task-check-title">
            <input
              type="checkbox"
              className="mt-checkbox"
              checked={task.isCompleted}
              onChange={() => handleToggleComplete(task.managerTaskId, task.isCompleted)}
              title={task.isCompleted ? 'Отметить как невыполненную' : 'Отметить как выполненную'}
              onClick={e => e.stopPropagation()}
            />
            <span
              className={`mt-deadline-badge ${deadlineInfo.className}`}
              title={`Дедлайн: ${formatDateTime(task.deadline)}`}
            >
              {deadlineInfo.icon}
              <span>{deadlineInfo.label}</span>
            </span>
          </div>

          {canEditOrDelete && (
            <div className="mt-task-actions">
              <button
                type="button"
                className="mt-action-btn"
                title="Редактировать задачу"
                aria-label="Редактировать задачу"
                onClick={() => handleOpenEdit(task)}
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                className="mt-action-btn danger"
                title="Удалить задачу"
                aria-label="Удалить задачу"
                onClick={() => handleDeleteTask(task.managerTaskId)}
              >
                <TrashIcon />
              </button>
            </div>
          )}
        </div>

        {/* Task Rich text */}
        <div className="mt-task-body">
          <div className="mt-task-text">
            <RichTaskText text={task.text} />
          </div>
        </div>

        {/* Desired result */}
        {task.desiredResult && (
          <div className="mt-task-desired">
            <strong>Результат:</strong> {task.desiredResult}
          </div>
        )}

        {/* Card footer */}
        <div className="mt-task-footer">
          <EntityChatButton kind="managerTask" entityId={task.managerTaskId} showUnread />
          <div className="mt-task-meta">
            <span className="mt-meta-names">
              <span>{task.creatorManagerName}</span>
              {showAssignee && task.assigneeManagerName && (
                <>
                  <span className="mt-meta-arrow">→</span>
                  <span>{task.assigneeManagerName}</span>
                </>
              )}
            </span>
          </div>
          <span className="mt-meta-date" title={`Создана: ${formatDateTime(task.createdAt)}`}>
            {formatShortDate(task.createdAt)}
          </span>
        </div>
      </div>
    )
  }

  /**
   * Calculates the start of the day (00:00:00) of N working days ago (skipping Saturday and Sunday).
   */
  function getWorkingDaysAgoThreshold(workingDaysCount: number = 4): Date {
    const d = new Date()
    d.setHours(0, 0, 0, 0)

    let workingDaysFound = 0
    const todayDay = d.getDay() // 0 = Sun, 6 = Sat
    if (todayDay !== 0 && todayDay !== 6) {
      workingDaysFound = 1
    }

    while (workingDaysFound < workingDaysCount) {
      d.setDate(d.getDate() - 1)
      const dayOfWeek = d.getDay()
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        workingDaysFound++
      }
    }

    return d
  }

  // Render Skeleton Loader
  const renderSkeletons = () => (
    <div className="mt-skeleton-grid">
      {[1, 2, 3].map(colIdx => (
        <div key={colIdx} className="mt-skeleton-column">
          <div className="mt-skeleton-header" />
          <div className="mt-skeleton-card" />
          <div className="mt-skeleton-card" />
        </div>
      ))}
    </div>
  )

  // Render 3-column Kanban Board (Minimalist)
  const renderKanbanBoard = (tasks: ManagerTask[], showAssignee: boolean = false) => {
    const workingDaysThreshold = getWorkingDaysAgoThreshold(4)

    const active = tasks.filter(t => !t.isCompleted && new Date(t.deadline) >= now)
    const overdue = tasks.filter(t => !t.isCompleted && new Date(t.deadline) < now)
    const completed = tasks.filter(t => {
      if (!t.isCompleted) return false
      const completionDate = new Date(t.completedAt || t.createdAt)
      return completionDate >= workingDaysThreshold
    })

    return (
      <div className="mt-kanban-board">
        {/* Column 1: В работе */}
        <div
          className={`mt-kanban-column ${dragOverColumn === 'active' ? 'drag-over' : ''}`}
          onDragOver={e => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            if (dragOverColumn !== 'active') setDragOverColumn('active')
          }}
          onDragLeave={e => {
            if (e.currentTarget.contains(e.relatedTarget as Node)) return
            if (dragOverColumn === 'active') setDragOverColumn(null)
          }}
          onDrop={e => handleColumnDrop(e, 'active')}
        >
          <div className="mt-kanban-column-header">
            <h3 className="mt-kanban-column-title">
              <span className="mt-column-dot active" />
              <span>В работе</span>
            </h3>
            <span className="mt-kanban-column-count">{active.length}</span>
          </div>
          <div className="mt-kanban-column-body">
            {active.length === 0 ? (
              <div className="mt-kanban-empty">Нет задач в работе</div>
            ) : (
              active.map(t => renderTaskCard(t, showAssignee))
            )}
          </div>
        </div>

        {/* Column 2: Просрочены */}
        <div
          className={`mt-kanban-column ${dragOverColumn === 'overdue' ? 'drag-over' : ''}`}
          onDragOver={e => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            if (dragOverColumn !== 'overdue') setDragOverColumn('overdue')
          }}
          onDragLeave={e => {
            if (e.currentTarget.contains(e.relatedTarget as Node)) return
            if (dragOverColumn === 'overdue') setDragOverColumn(null)
          }}
          onDrop={e => handleColumnDrop(e, 'overdue')}
        >
          <div className="mt-kanban-column-header">
            <h3 className="mt-kanban-column-title">
              <span className="mt-column-dot overdue" />
              <span>Просрочены</span>
            </h3>
            <span className="mt-kanban-column-count">{overdue.length}</span>
          </div>
          <div className="mt-kanban-column-body">
            {overdue.length === 0 ? (
              <div className="mt-kanban-empty">Нет просроченных задач</div>
            ) : (
              overdue.map(t => renderTaskCard(t, showAssignee))
            )}
          </div>
        </div>

        {/* Column 3: Выполнены (за последние 4 рабочих дня) */}
        <div
          className={`mt-kanban-column ${dragOverColumn === 'completed' ? 'drag-over' : ''}`}
          onDragOver={e => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            if (dragOverColumn !== 'completed') setDragOverColumn('completed')
          }}
          onDragLeave={e => {
            if (e.currentTarget.contains(e.relatedTarget as Node)) return
            if (dragOverColumn === 'completed') setDragOverColumn(null)
          }}
          onDrop={e => handleColumnDrop(e, 'completed')}
        >
          <div className="mt-kanban-column-header">
            <h3 className="mt-kanban-column-title" title="Отображаются выполненные задачи за последние 4 рабочих дня (без сб и вс)">
              <span className="mt-column-dot completed" />
              <span>Выполнены</span>
            </h3>
            <span className="mt-kanban-column-count" title="За последние 4 рабочих дня">{completed.length}</span>
          </div>
          <div className="mt-kanban-column-body">
            {completed.length === 0 ? (
              <div className="mt-kanban-empty">Нет выполненных задач за 4 дня</div>
            ) : (
              completed.map(t => renderTaskCard(t, showAssignee))
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="manager-tasks-page">
      {/* Page header */}
      <div className="mt-header">
        <h1 className="mt-title">
          <span>Задачи менеджерам</span>
        </h1>

        <button
          type="button"
          className="mt-create-btn"
          onClick={handleOpenCreate}
        >
          <PlusIcon />
          <span>Поставить задачу</span>
        </button>
      </div>

      {/* Tabs (Strictly Preserved) */}
      <div className="mt-tabs">
        <button
          type="button"
          className={`mt-tab-btn ${tab === 'my-tasks' ? 'active' : ''}`}
          onClick={() => setTab('my-tasks')}
        >
          <span>Мои задачи</span>
          {myOverdueTasks.length > 0 && (
            <span className="mt-tab-count urgent">{myOverdueTasks.length}</span>
          )}
          {myActiveTasks.length > 0 && myOverdueTasks.length === 0 && (
            <span className="mt-tab-count">{myActiveTasks.length}</span>
          )}
        </button>

        <button
          type="button"
          className={`mt-tab-btn ${tab === 'closing-requests' ? 'active' : ''}`}
          onClick={() => setTab('closing-requests')}
        >
          <span>Заявки на закрытие</span>
          {closingRequests.length > 0 && (
            <span className={`mt-tab-count ${overdueClosingCount > 0 ? 'urgent' : ''}`}>
              {closingRequests.length}
            </span>
          )}
        </button>

        {isSuperAdmin && (
          <button
            type="button"
            className={`mt-tab-btn ${tab === 'subordinate-tasks' ? 'active' : ''}`}
            onClick={() => setTab('subordinate-tasks')}
          >
            <span>Задачи подчинённых</span>
            {subordinateTasks.length > 0 && (
              <span className="mt-tab-count">{subordinateTasks.length}</span>
            )}
          </button>
        )}
      </div>

      {/* TAB 1: МОИ ЗАДАЧИ (Kanban 3 Columns) */}
      {tab === 'my-tasks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {loading ? (
            renderSkeletons()
          ) : myTasks.length === 0 ? (
            <div className="mt-placeholder-box">
              <div className="mt-placeholder-icon">
                <InboxIcon />
              </div>
              <h3>У вас нет назначенных задач</h3>
              <p>Все задачи выполнены или пока не назначены.</p>
            </div>
          ) : (
            renderKanbanBoard(myTasks, false)
          )}
        </div>
      )}

      {/* TAB 2: ЗАЯВКИ НА ЗАКРЫТИЕ */}
      {tab === 'closing-requests' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* SuperAdmin filter for managers */}
          {isSuperAdmin && (
            <div className="mt-filter-bar">
              <div className="mt-filter-item">
                <span className="mt-filter-label">Менеджер:</span>
                <select
                  className="mt-select"
                  value={filterClosingManager}
                  onChange={e => setFilterClosingManager(e.target.value ? Number(e.target.value) : '')}
                >
                  <option value="">Мои заявки + подчинённые с доп. работами</option>
                  {managers.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {loading ? (
            renderSkeletons()
          ) : closingRequests.length === 0 ? (
            <div className="mt-placeholder-box">
              <div className="mt-placeholder-icon">
                <InboxIcon />
              </div>
              <h3>Нет заявок, ожидающих закрытия</h3>
              <p>Все завершенные заявки закрыты актами бухгалтерии.</p>
            </div>
          ) : (
            <Table
              columns={closingColumns}
              data={closingRequests}
              keyExtractor={r => r.requestId}
              emptyMessage="Нет заявок, ожидающих закрытия"
              onRowClick={(item) => openEntity('requests', item.requestId, 'Заявка: ' + item.clientName)}
            />
          )}
        </div>
      )}

      {/* TAB 3: ЗАДАЧИ ПОДЧИНЁННЫХ (Kanban 3 Columns - SuperAdmin only) */}
      {tab === 'subordinate-tasks' && isSuperAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Filter toolbar */}
          <div className="mt-filter-bar">
            <div className="mt-filter-item">
              <span className="mt-filter-label">Исполнитель:</span>
              <select
                className="mt-select"
                value={filterAssignee}
                onChange={e => setFilterAssignee(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">Все менеджеры</option>
                {managers.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-filter-item">
              <span className="mt-filter-label">Статус:</span>
              <select
                className="mt-select"
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
              >
                <option value="all">Все статусы (доска)</option>
                <option value="active">В работе</option>
                <option value="overdue">Просроченные</option>
                <option value="completed">Выполненные</option>
              </select>
            </div>

            <div className="mt-filter-item">
              <span className="mt-filter-label">Дедлайн с:</span>
              <input
                type="date"
                className="mt-input"
                value={filterFromDate}
                onChange={e => setFilterFromDate(e.target.value)}
              />
            </div>

            <div className="mt-filter-item">
              <span className="mt-filter-label">Дедлайн по:</span>
              <input
                type="date"
                className="mt-input"
                value={filterToDate}
                onChange={e => setFilterToDate(e.target.value)}
              />
            </div>

            <div className="mt-filter-item" style={{ alignSelf: 'flex-end' }}>
              <button
                type="button"
                className="mt-action-btn"
                style={{ padding: '6px 12px', border: '1px solid var(--border)' }}
                onClick={() => {
                  setFilterAssignee('')
                  setFilterStatus('all')
                  setFilterFromDate('')
                  setFilterToDate('')
                }}
              >
                Сбросить
              </button>
            </div>
          </div>

          {/* Subordinate Kanban board */}
          {loading ? (
            renderSkeletons()
          ) : subordinateTasks.length === 0 ? (
            <div className="mt-placeholder-box">
              <div className="mt-placeholder-icon">
                <InboxIcon />
              </div>
              <h3>Задачи не найдены</h3>
              <p>По выбранным фильтрам задач нет.</p>
            </div>
          ) : (
            renderKanbanBoard(subordinateTasks, true)
          )}
        </div>
      )}

      {/* Task Creation / Editing Modal */}
      {isTaskModalOpen && (
        <ManagerTaskModal
          isOpen={isTaskModalOpen}
          onClose={() => setIsTaskModalOpen(false)}
          onSaved={handleTaskSaved}
          task={editingTask ? [...myTasks, ...subordinateList].find(t => t.managerTaskId === editingTask.managerTaskId) ?? editingTask : null}
        />
      )}
    </div>
  )
}
