import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import CreateClientModal from '../components/create/CreateClientModal'
import CreateRequestModal from '../components/create/CreateRequestModal'
import CreateExperienceModal from '../components/create/CreateExperienceModal'
import CreateWorkerModal from '../components/create/CreateWorkerModal'
import { useEntityModal } from '../contexts/EntityModalContext'

type EntityType = 'client' | 'request' | 'experience' | 'worker'

const entityOptions: { type: EntityType; label: string; icon: string; desc: string }[] = [
  { type: 'client', label: 'Клиент', icon: '👥', desc: 'Добавить нового клиента' },
  { type: 'request', label: 'Заявка', icon: '📝', desc: 'Создать новую заявку' },
  { type: 'experience', label: 'Выезд', icon: '🚗', desc: 'Оформить новый выезд' },
  { type: 'worker', label: 'Сотрудник', icon: '👤', desc: 'Добавить нового сотрудника' },
]

export default function NewEntityPage() {
  const { open } = useEntityModal()
  const { user } = useAuth()
  const [createType, setCreateType] = useState<EntityType | null>(null)

  const handleCreated = (id: number) => {
    if (createType === 'client') {
      open('clients', id, 'Новая сущность')
    } else if (createType === 'request') {
      open('requests', id, 'Новая сущность')
    } else if (createType === 'experience') {
      open('experiences', id, 'Новая сущность')
    } else if (createType === 'worker') {
      open('workers', id, 'Новая сущность')
    }
  }

  return (
    <div style={{ padding: 32 }}>
      <h1 style={{ marginBottom: 24, fontSize: '1.5rem', color: 'var(--text)' }}>Новая сущность</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
        {entityOptions.filter(e => e.type !== 'worker' || user?.roles.includes('SuperAdmin')).map(e => (
          <button
            key={e.type}
            onClick={() => setCreateType(e.type)}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
              padding: '28px 16px', border: '1px solid var(--border)', borderRadius: 12,
              background: 'var(--surface)', cursor: 'pointer', transition: '0.15s',
              color: 'var(--text)', fontSize: '1rem',
            }}
            onMouseEnter={e => { (e.target as HTMLElement).style.borderColor = 'var(--accent)'; (e.target as HTMLElement).style.boxShadow = '0 2px 12px rgba(0,0,0,0.1)' }}
            onMouseLeave={e => { (e.target as HTMLElement).style.borderColor = 'var(--border)'; (e.target as HTMLElement).style.boxShadow = 'none' }}
          >
            <span style={{ fontSize: '2.5rem' }}>{e.icon}</span>
            <span style={{ fontWeight: 600 }}>{e.label}</span>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{e.desc}</span>
          </button>
        ))}
      </div>

      <CreateClientModal open={createType === 'client'} onClose={() => setCreateType(null)} onCreated={handleCreated} />
      <CreateRequestModal open={createType === 'request'} onClose={() => setCreateType(null)} onCreated={handleCreated} />
      <CreateExperienceModal open={createType === 'experience'} onClose={() => setCreateType(null)} onCreated={handleCreated} />
      <CreateWorkerModal open={createType === 'worker'} onClose={() => setCreateType(null)} onCreated={handleCreated} />
    </div>
  )
}
