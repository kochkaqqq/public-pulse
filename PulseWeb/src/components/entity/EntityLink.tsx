import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { usePreferences } from '../../contexts/PreferencesContext'
import { useEntityModal } from '../../contexts/EntityModalContext'
import type { EntityType } from '../../contexts/PreferencesContext'

interface EntityLinkProps {
  type: EntityType
  id: number
  label?: string
  children?: ReactNode
  className?: string
  sourceTitle?: string
}

const routeMap: Record<EntityType, string> = {
  clients: '/clients',
  requests: '/requests',
  experiences: '/experiences',
  workers: '/workers',
  clientMessages: '/client-messages',
  filters: '#',
}

export function EntityLink({ type, id, label, children, className, sourceTitle }: EntityLinkProps) {
  const navigate = useNavigate()
  const { getDisplayMode } = usePreferences()
  const { open } = useEntityModal()

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    const mode = getDisplayMode(type)
    if (mode === 'page') {
      navigate(`${routeMap[type]}/${id}`)
    } else {
      open(type, id, sourceTitle)
    }
  }

  return (
    <a
      href={`${routeMap[type]}/${id}`}
      onClick={handleClick}
      className={`entity-link ${className || ''}`}
    >
      {label || children}
    </a>
  )
}
