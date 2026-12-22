import { useServerQuery } from '../ui/useServerQuery'
import { useState, useEffect, useMemo } from 'react'
import toast from 'react-hot-toast'
import { clientsApi } from '../../api'
import type { CreateClientPayload } from '../../api'
import { Modal, Button, ConfirmDialog } from '../ui'
import './CreateModal.css'

interface CreateClientModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (id: number) => void
}

export default function CreateClientModal({ open, onClose, onCreated }: CreateClientModalProps) {
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [contact, setContact] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [internalInfo, setInternalInfo] = useState('')
  const [additionalInfo, setAdditionalInfo] = useState('')
  const [parentId, setParentId] = useState<number | null>(null)
  const [parentSearch, setParentSearch] = useState('')
  const [allClients, setAllClients] = useState<{ clientId: number; name: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, boolean>>({})
  const [confirmClose, setConfirmClose] = useState(false)

  const clearError = (field: string) => {
    setErrors(prev => { const next = { ...prev }; delete next[field]; return next })
  }

  const isDirty = Boolean(
    name.trim() ||
    address.trim() ||
    contact.trim() ||
    email.trim() ||
    phone.trim() ||
    internalInfo.trim() ||
    additionalInfo.trim() ||
    parentId
  )

  const handleAttemptClose = () => {
    if (isDirty) {
      setConfirmClose(true)
    } else {
      onClose()
    }
  }

  const validate = () => {
    const errs: Record<string, boolean> = {}
    if (!name.trim()) errs.name = true
    setErrors(errs)
    if (Object.keys(errs).length > 0) toast.error('Заполните обязательные поля')
    return Object.keys(errs).length === 0
  }

  useServerQuery({ queryKey: ['business', 'clients', 'selection'], queryFn: ({ signal }) => clientsApi.getSelectionList(signal), enabled: open, onData: list => setAllClients(list) })

  useEffect(() => {
    if (open) {
      setName(''); setAddress(''); setContact(''); setEmail(''); setPhone('')
      setInternalInfo(''); setAdditionalInfo('')
      setParentId(null); setParentSearch(''); setErrors({})
      setConfirmClose(false)

    }
  }, [open])

  const filteredParents = useMemo(() => {
    if (!parentSearch) return allClients
    const q = parentSearch.toLowerCase()
    return allClients.filter(c => c.name.toLowerCase().includes(q))
  }, [allClients, parentSearch])

  const handleCreate = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      const payload: CreateClientPayload = { name: name.trim() }
      if (address.trim()) payload.address = address.trim()
      if (contact.trim()) payload.contact = contact.trim()
      if (email.trim()) payload.email = email.trim()
      if (phone.trim()) payload.phone = phone.trim()
      if (internalInfo.trim()) payload.internalInfo = internalInfo.trim()
      if (additionalInfo.trim()) payload.additionalInfo = additionalInfo.trim()
      if (parentId) payload.parentId = parentId
      const created = await clientsApi.addClient(payload)
      toast.success('Клиент создан')
      onCreated?.(created.clientId)
      onClose()
    } catch { toast.error('Ошибка при создании клиента') }
    finally { setSaving(false) }
  }

  return (
    <>
      <Modal open={open} onClose={handleAttemptClose} title="Новый клиент" wide>
        <div className="create-form">
          <label className={`create-field${errors.name ? ' create-field-error' : ''}`}>
            <span className="create-label">Название <span className="create-required">*</span></span>
            <input className={`create-input${errors.name ? ' create-input-error' : ''}`} value={name} onChange={e => { setName(e.target.value); clearError('name') }} placeholder="Название клиента" autoFocus />
          </label>
          <label className="create-field">
            <span className="create-label">Адрес</span>
            <input className="create-input" value={address} onChange={e => setAddress(e.target.value)} placeholder="Адрес" />
          </label>
          <label className="create-field">
            <span className="create-label">Контактное лицо</span>
            <input className="create-input" value={contact} onChange={e => setContact(e.target.value)} placeholder="Контактное лицо" />
          </label>
          <label className="create-field">
            <span className="create-label">E-mail</span>
            <input className="create-input" value={email} onChange={e => setEmail(e.target.value)} placeholder="E-mail" />
          </label>
          <label className="create-field">
            <span className="create-label">Телефон</span>
            <input className="create-input" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Телефон" />
          </label>
          <label className="create-field">
            <span className="create-label">Внутренняя информация</span>
            <input className="create-input" value={internalInfo} onChange={e => setInternalInfo(e.target.value)} placeholder="Внутренняя информация" />
          </label>
          <label className="create-field">
            <span className="create-label">Дополнительные сведения</span>
            <input className="create-input" value={additionalInfo} onChange={e => setAdditionalInfo(e.target.value)} placeholder="Дополнительные сведения" />
          </label>
          <label className="create-field">
            <span className="create-label">Родительский клиент</span>
            <div style={{ position: 'relative' }}>
              <input className="create-input" value={parentSearch} onChange={e => setParentSearch(e.target.value)} placeholder="Поиск..." />
              {parentSearch && (
                <div className="create-dropdown">
                  {filteredParents.length === 0
                    ? <div className="create-dropdown-empty">Ничего не найдено</div>
                    : filteredParents.map(c => (
                        <button key={c.clientId} type="button" className={`create-dropdown-item ${parentId === c.clientId ? 'selected' : ''}`}
                          onClick={() => { setParentId(c.clientId); setParentSearch(c.name) }}>
                          {c.name}
                        </button>
                      ))
                  }
                </div>
              )}
              {parentId && <button type="button" className="create-clear-btn" onClick={() => { setParentId(null); setParentSearch('') }}>✕</button>}
            </div>
          </label>
          <div className="create-actions">
            <Button variant="ghost" onClick={handleAttemptClose}>Отмена</Button>
            <Button onClick={handleCreate} disabled={saving}>{saving ? 'Создание...' : 'Создать'}</Button>
          </div>
        </div>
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
