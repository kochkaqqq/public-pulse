import { useServerQuery } from '../ui/useServerQuery'
import { useState, useEffect, useRef, useMemo } from 'react'
import { format } from 'date-fns'
import { ru } from 'date-fns/locale/ru'
import toast from 'react-hot-toast'
import { clientsApi } from '../../api'
import type { ClientFull, UpdateClientPayload } from '../../api'
import { EntityLink } from '../entity'
import { Button, Modal } from '../ui'

interface ClientInfoProps {
  client: ClientFull
  onSave?: (payload: UpdateClientPayload) => Promise<void>
}

export function ClientInfo({ client: incomingClient, onSave }: ClientInfoProps) {
  const [client, setAcceptedSource] = useState(incomingClient)
  const acceptSavedSource = useRef(false)
  const [name, setName] = useState(client.name)
  const [address, setAddress] = useState(client.address || '')
  const [contact, setContact] = useState(client.contact || '')
  const [email, setEmail] = useState(client.email || '')
  const [phone, setPhone] = useState(client.phone || '')
  const [parentId, setParentId] = useState<number | null>(client.parent?.clientId || null)
  const [saving, setSaving] = useState(false)

  const [parentModalOpen, setParentModalOpen] = useState(false)
  const [parentSearch, setParentSearch] = useState('')
  const [allClients, setAllClients] = useState<{ clientId: number; name: string }[]>([])

  useServerQuery({ queryKey: ['business', 'clients', 'selection'], queryFn: ({ signal }) => clientsApi.getSelectionList(signal), onData: list => setAllClients(list.filter(c => c.clientId !== client.clientId)) })

  const isDirty = name !== client.name
    || address !== (client.address || '')
    || contact !== (client.contact || '')
    || email !== (client.email || '')
    || phone !== (client.phone || '')
    || parentId !== (client.parent?.clientId || null)

  const filteredParents = useMemo(() => {
    if (!parentSearch) return allClients
    const q = parentSearch.toLowerCase()
    return allClients.filter(c => c.name.toLowerCase().includes(q))
  }, [allClients, parentSearch])

  const selectedParentName = allClients.find(c => c.clientId === parentId)?.name

  useEffect(() => {
    if (saving || incomingClient === client) return
    if (isDirty && incomingClient.clientId === client.clientId && !acceptSavedSource.current) return
    acceptSavedSource.current = false
    setAcceptedSource(incomingClient)
    setName(incomingClient.name)
    setAddress(incomingClient.address || '')
    setContact(incomingClient.contact || '')
    setEmail(incomingClient.email || '')
    setPhone(incomingClient.phone || '')
    setParentId(incomingClient.parent?.clientId || null)

  }, [incomingClient, client, isDirty, saving])

  const handleRevert = () => {
    setName(client.name)
    setAddress(client.address || '')
    setContact(client.contact || '')
    setEmail(client.email || '')
    setPhone(client.phone || '')
    setParentId(client.parent?.clientId || null)
  }

  const handleSave = async () => {
    if (!onSave || !isDirty) return
    setSaving(true)
    try {
      const payload: UpdateClientPayload = { clientId: client.clientId }
      if (name !== client.name) payload.name = name
      if (address !== (client.address || '')) payload.address = address
      if (contact !== (client.contact || '')) payload.contact = contact
      if (email !== (client.email || '')) payload.email = email
      if (phone !== (client.phone || '')) payload.phone = phone
      if (parentId !== (client.parent?.clientId || null)) payload.parentId = parentId
      await onSave(payload)
      acceptSavedSource.current = true
      toast.success('Клиент сохранён')
    } catch {
      toast.error('Ошибка при сохранении клиента')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="info-grid">
        <div className="info-row">
          <span className="info-label">Название</span>
          <span className="info-value">
            <input className="info-input" value={name} onChange={e => setName(e.target.value)} />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Адрес</span>
          <span className="info-value">
            <input className="info-input" value={address} onChange={e => setAddress(e.target.value)} />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Контакты</span>
          <span className="info-value">
            <input className="info-input" value={contact} onChange={e => setContact(e.target.value)} />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Email</span>
          <span className="info-value">
            <input className="info-input" value={email} onChange={e => setEmail(e.target.value)} />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Телефон</span>
          <span className="info-value">
            <input className="info-input" value={phone} onChange={e => setPhone(e.target.value)} />
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Дата создания</span>
          <span className="info-value">
            {client.createdDate
              ? format(new Date(client.createdDate), 'd MMMM yyyy', { locale: ru })
              : '—'}
          </span>
        </div>
        <div className="info-row">
          <span className="info-label">Родитель</span>
          <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {parentId && selectedParentName ? (
              <EntityLink type="clients" id={parentId}>
                {selectedParentName}
              </EntityLink>
            ) : (
              <span style={{ color: 'var(--text-secondary)' }}>Не выбран</span>
            )}
            <button className="entity-select-btn" onClick={() => setParentModalOpen(true)} title="Выбрать родителя">
              +
            </button>
            {parentId && (
              <button className="entity-clear-btn" onClick={() => setParentId(null)} title="Очистить">
                ✕
              </button>
            )}
          </span>
        </div>
      </div>
      <div className="client-form-actions">
        <Button variant="ghost" onClick={handleRevert} disabled={!isDirty || saving}>
          Отменить
        </Button>
        <Button onClick={handleSave} disabled={!isDirty || saving}>
          {saving ? 'Сохранение...' : 'Сохранить'}
        </Button>
      </div>

      <Modal open={parentModalOpen} onClose={() => { setParentModalOpen(false); setParentSearch('') }} title="Выбор родительского клиента">
        <div className="entity-picker-modal-body">
          <input
            className="entity-picker-search"
            placeholder="Поиск клиентов..."
            value={parentSearch}
            onChange={e => setParentSearch(e.target.value)}
            autoFocus
          />
          <div className="entity-picker-list">
            {filteredParents.length === 0 ? (
              <div className="entity-picker-empty">Ничего не найдено</div>
            ) : (
              filteredParents.map(c => (
                <button
                  key={c.clientId}
                  type="button"
                  className={`entity-picker-option ${parentId === c.clientId ? 'selected' : ''}`}
                  onClick={() => {
                    setParentId(c.clientId)
                    setParentModalOpen(false)
                    setParentSearch('')
                  }}
                >
                  {c.name}
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  )
}
