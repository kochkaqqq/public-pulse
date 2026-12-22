import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import { ClientModal } from '../components/client/ClientModal'
import { RequestModal } from '../components/request/RequestModal'
import { WorkerModal } from '../components/worker/WorkerModal'
import { ExperienceModal } from '../components/experience/ExperienceModal'
import type { EntityType } from './PreferencesContext'

interface EntityModalState {
  type: EntityType
  id: number
  key: number
  sourceTitle?: string
  includeArchive?: boolean
}

interface EntityModalContextValue {
  open: (type: EntityType, id: number, sourceTitle?: string, includeArchive?: boolean) => void
}

const EntityModalContext = createContext<EntityModalContextValue | undefined>(undefined)

export function useEntityModal() {
  const ctx = useContext(EntityModalContext)
  if (!ctx) throw new Error('useEntityModal must be used within EntityModalProvider')
  return ctx
}

let nextKey = 1

export function EntityModalProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<EntityModalState[]>([])

  const open = useCallback((type: EntityType, id: number, sourceTitle?: string, includeArchive = false) => {
    const key = nextKey++
    setStack(prev => [...prev, { type, id, key, sourceTitle, includeArchive }])
  }, [])

  const close = useCallback((key: number) => {
    setStack(prev => prev.filter(m => m.key !== key))
  }, [])

  return (
    <EntityModalContext.Provider value={{ open }}>
      {children}
      {stack.map(modal => (
        <EntityModalRenderer
          key={modal.key}
          modal={modal}
          onClose={() => close(modal.key)}
        />
      ))}
    </EntityModalContext.Provider>
  )
}

function EntityModalRenderer({ modal, onClose }: {
  modal: EntityModalState
  onClose: () => void
}) {
  switch (modal.type) {
    case 'clients':
      return <ClientModal clientId={modal.id} sourceTitle={modal.sourceTitle} includeArchive={modal.includeArchive} onClose={onClose} />
    case 'requests':
      return <RequestModal requestId={modal.id} sourceTitle={modal.sourceTitle} includeArchive={modal.includeArchive} onClose={onClose} />
    case 'workers':
      return <WorkerModal workerId={modal.id} onClose={onClose} />
    case 'experiences':
      return <ExperienceModal experienceId={modal.id} sourceTitle={modal.sourceTitle} includeArchive={modal.includeArchive} onClose={onClose} />
    default:
      return null
  }
}
