import { useServerQuery } from '../ui/useServerQuery'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { requestsApi, managersApi, workersApi, experiencesApi } from '../../api'
import type { ManagerDTO } from '../../api'
import { Modal, Button, MultiSelect } from '../ui'
import type { ComboboxOption } from '../ui/Combobox'

interface RequestsApplyModalProps {
  selectedIds: Set<number>
  open: boolean
  onClose: () => void
  onDone: () => void
}

export function RequestsApplyModal({ selectedIds, open, onClose, onDone }: RequestsApplyModalProps) {
  const navigate = useNavigate()
  const ids = Array.from(selectedIds)

  const [managers, setManagers] = useState<ManagerDTO[]>([])
  const [workerOptions, setWorkerOptions] = useState<ComboboxOption[]>([])

  const [statusOpen, setStatusOpen] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)
  const [workersOpen, setWorkersOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const [managerId, setManagerId] = useState<number | ''>('')
  const [status, setStatus] = useState<number | ''>('')
  const [workerIds, setWorkerIds] = useState<(string | number)[]>([])
  const [assignWorkerStatus, setAssignWorkerStatus] = useState('')
  const [saving, setSaving] = useState(false)

  useServerQuery({ queryKey: ['business', 'managers', 'list'], queryFn: ({ signal }) => managersApi.getList(undefined, signal), enabled: open, onData: setManagers })
  useServerQuery({ queryKey: ['business', 'workers', 'selection'], queryFn: ({ signal }) => workersApi.getWorkerDTOList(undefined, signal), enabled: open, onData: list =>
      setWorkerOptions(list.map(w => ({ value: w.id, label: w.name })))
     })

  const handleDelete = async () => {
    setSaving(true)
    let success = 0
    for (const id of ids) {
      try {
        await requestsApi.deleteRequest(id)
        success++
      } catch { /* skip */ }
    }
    toast.success(`Удалено заявок: ${success} из ${ids.length}`)
    setSaving(false)
    setDeleteOpen(false)
    setManagerId('')
    setStatus('')
    setWorkerIds([])
    onDone()
  }

  const handleSetStatus = async () => {
    if (status === '') return
    setSaving(true)
    let success = 0
    for (const id of ids) {
      try {
        await requestsApi.updateRequest({ id, status: Number(status) })
        success++
      } catch { /* skip */ }
    }
    toast.success(`Статус изменён для ${success} из ${ids.length} заявок`)
    setSaving(false)
    setStatusOpen(false)
    setStatus('')
    onDone()
  }

  const handleSetManager = async () => {
    if (managerId === '') return
    setSaving(true)
    let success = 0
    for (const id of ids) {
      try {
        await requestsApi.updateRequest({ id, managerId: Number(managerId) })
        success++
      } catch { /* skip */ }
    }
    toast.success(`Менеджер назначен для ${success} из ${ids.length} заявок`)
    setSaving(false)
    setManagerOpen(false)
    setManagerId('')
    onDone()
  }

  const handleAssignWorkers = async () => {
    if (workerIds.length === 0) return
    setSaving(true)
    setAssignWorkerStatus('Получение данных заявок...')
    const clientIds = new Set<number>()
    for (const id of ids) {
      try {
        const req = await requestsApi.getRequest(id)
        clientIds.add(req.client.clientId)
      } catch { /* skip */ }
    }
    let success = 0
    for (const clientId of clientIds) {
      try {
        await experiencesApi.assignWorkersToClientExperiences({
          clientId,
          allClient: true,
          allChildren: false,
          workerIds: workerIds.map(Number),
        })
        success++
      } catch { /* skip */ }
    }
    toast.success(`Сотрудники назначены на выезды для ${success} из ${clientIds.size} клиентов`)
    setSaving(false)
    setWorkersOpen(false)
    setWorkerIds([])
    setAssignWorkerStatus('')
    onDone()
  }

  const handleGoToExperiences = () => {
    const searchText = ids.join(',')
    navigate(`/experiences?requestIds=${searchText}`)
  }

  const closeAll = () => {
    setStatusOpen(false)
    setManagerOpen(false)
    setWorkersOpen(false)
    setDeleteOpen(false)
    setManagerId('')
    setStatus('')
    setWorkerIds([])
    setAssignWorkerStatus('')
    onClose()
  }

  return (
    <>
      <Modal open={open} onClose={closeAll} title="Действия с заявками" wide>
        <div className="apply-modal-body">
          <p>Выбрано заявок: {ids.length}</p>
          <div className="apply-actions">
            <Button style={{ width: '100%' }} onClick={() => setStatusOpen(true)}>
              Установить статус
            </Button>
            <Button style={{ width: '100%' }} onClick={() => setManagerOpen(true)}>
              Назначить менеджера
            </Button>
            <Button style={{ width: '100%' }} onClick={() => setWorkersOpen(true)}>
              Назначить сотрудников на выезды
            </Button>
            <Button style={{ width: '100%' }} variant="secondary" onClick={handleGoToExperiences}>
              Перейти к выездам
            </Button>
            <Button style={{ width: '100%' }} variant="danger" onClick={() => setDeleteOpen(true)}>
              Удалить
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={statusOpen} onClose={() => setStatusOpen(false)} title="Установить статус" wide>
        <div className="apply-modal-body">
          <p>Выбрано заявок: {ids.length}</p>
          <label className="filter-field">
            <span>Новый статус</span>
            <select className="filter-select" value={status} onChange={e => setStatus(e.target.value === '' ? '' : Number(e.target.value))}>
              <option value="">Выберите статус</option>
              <option value="0">Нет</option>
              <option value="1">Завершён</option>
              <option value="2">Отложен</option>
              <option value="3">В работе</option>
            </select>
          </label>
          <div className="filter-actions">
            <Button variant="ghost" onClick={() => setStatusOpen(false)}>Отмена</Button>
            <Button onClick={handleSetStatus} disabled={status === '' || saving}>
              {saving ? 'Сохранение...' : 'Применить'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={managerOpen} onClose={() => setManagerOpen(false)} title="Назначить менеджера" wide>
        <div className="apply-modal-body">
          <p>Выбрано заявок: {ids.length}</p>
          <label className="filter-field">
            <span>Менеджер</span>
            <select className="filter-select" value={managerId} onChange={e => setManagerId(Number(e.target.value))}>
              <option value="">Выберите менеджера</option>
              {managers.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </label>
          <div className="filter-actions">
            <Button variant="ghost" onClick={() => setManagerOpen(false)}>Отмена</Button>
            <Button onClick={handleSetManager} disabled={managerId === '' || saving}>
              {saving ? 'Сохранение...' : 'Применить'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={workersOpen} onClose={() => setWorkersOpen(false)} title="Назначить сотрудников на выезды" wide>
        <div className="apply-modal-body">
          <p>Выбрано заявок: {ids.length}</p>
          {assignWorkerStatus && <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{assignWorkerStatus}</p>}
          <label className="filter-field">
            <span>Сотрудники</span>
            <MultiSelect
              options={workerOptions}
              values={workerIds}
              onChange={setWorkerIds}
              placeholder="Выберите сотрудников..."
            />
          </label>
          <div className="filter-actions">
            <Button variant="ghost" onClick={() => setWorkersOpen(false)}>Отмена</Button>
            <Button onClick={handleAssignWorkers} disabled={workerIds.length === 0 || saving}>
              {saving ? 'Назначение...' : 'Назначить'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Удаление заявок" wide>
        <div className="apply-modal-body">
          <p style={{ color: 'var(--danger, #dc2626)', fontWeight: 600 }}>
            Вы уверены, что хотите удалить {ids.length} заявок?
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
