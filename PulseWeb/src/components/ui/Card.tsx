import type { ReactNode } from 'react'
import './Card.css'

interface CardProps {
  title?: string
  actions?: ReactNode
  children: ReactNode
  noPadding?: boolean
}

export default function Card({ title, actions, children, noPadding }: CardProps) {
  return (
    <div className={`card ${noPadding ? 'card-no-pad' : ''}`}>
      {(title || actions) && (
        <div className="card-header">
          {title && <h2 className="card-title">{title}</h2>}
          {actions && <div>{actions}</div>}
        </div>
      )}
      <div className="card-body">{children}</div>
    </div>
  )
}
