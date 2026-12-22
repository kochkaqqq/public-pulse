import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useEntityModal } from '../../contexts/EntityModalContext'
import type { EntityType } from '../../contexts/PreferencesContext'

interface RichTaskTextProps {
  text: string
  className?: string
  style?: React.CSSProperties
}

interface ParsedChunk {
  type: 'text' | 'entity-link' | 'page-link' | 'external-link'
  content: string
  label?: string
  url?: string
  entityType?: EntityType
  entityId?: number
  pagePath?: string
}

function normalizeEntityType(typeStr: string): EntityType | null {
  const clean = typeStr.toLowerCase().trim()
  if (clean === 'request' || clean === 'requests') return 'requests'
  if (clean === 'experience' || clean === 'experiences') return 'experiences'
  if (clean === 'client' || clean === 'clients') return 'clients'
  if (clean === 'worker' || clean === 'workers') return 'workers'
  return null
}

function getEntityIcon(entityType: EntityType): string {
  switch (entityType) {
    case 'requests':
      return '📝'
    case 'experiences':
      return '🚗'
    case 'clients':
      return '👥'
    case 'workers':
      return '👤'
    default:
      return '📌'
  }
}

export function parseRichText(text: string): ParsedChunk[] {
  if (!text) return []

  const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g
  const chunks: ParsedChunk[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      chunks.push({
        type: 'text',
        content: text.slice(lastIndex, match.index),
      })
    }

    const label = match[1]
    const url = match[2].trim()

    if (url.startsWith('app://entity/')) {
      const rest = url.replace('app://entity/', '')
      const [typeRaw, idRaw] = rest.split('/')
      const normalizedType = normalizeEntityType(typeRaw)
      const entityId = parseInt(idRaw, 10)

      if (normalizedType && !isNaN(entityId)) {
        chunks.push({
          type: 'entity-link',
          content: match[0],
          label,
          url,
          entityType: normalizedType,
          entityId,
        })
      } else {
        chunks.push({ type: 'text', content: match[0] })
      }
    } else if (url.startsWith('app://page/')) {
      const pageRest = url.replace('app://page/', '')
      const [pageName, queryString] = pageRest.split('?')
      const pagePath = `/${pageName}${queryString ? `?${queryString}` : ''}`

      chunks.push({
        type: 'page-link',
        content: match[0],
        label,
        url,
        pagePath,
      })
    } else if (url.startsWith('http://') || url.startsWith('https://')) {
      chunks.push({
        type: 'external-link',
        content: match[0],
        label,
        url,
      })
    } else {
      chunks.push({
        type: 'text',
        content: match[0],
      })
    }

    lastIndex = linkRegex.lastIndex
  }

  if (lastIndex < text.length) {
    chunks.push({
      type: 'text',
      content: text.slice(lastIndex),
    })
  }

  return chunks
}

export const RichTaskText: React.FC<RichTaskTextProps> = ({ text, className, style }) => {
  const entityModal = useEntityModal()
  const navigate = useNavigate()

  const chunks = parseRichText(text)

  return (
    <span
      className={className}
      style={{
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        lineHeight: 1.5,
        ...style,
      }}
    >
      {chunks.map((chunk, idx) => {
        if (chunk.type === 'entity-link' && chunk.entityType && chunk.entityId) {
          return (
            <button
              key={idx}
              type="button"
              className="rich-link-chip entity-chip"
              onClick={(e) => {
                e.stopPropagation()
                entityModal.open(chunk.entityType!, chunk.entityId!)
              }}
              title={`Открыть ${chunk.label}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 8px',
                borderRadius: 6,
                background: 'var(--accent-bg, rgba(52, 152, 219, 0.12))',
                border: '1px solid var(--accent, #3498db)',
                color: 'var(--accent, #2980b9)',
                fontWeight: 500,
                fontSize: '0.875em',
                cursor: 'pointer',
                margin: '0 2px',
                verticalAlign: 'baseline',
                transition: 'all 0.15s ease',
              }}
            >
              <span>{getEntityIcon(chunk.entityType)}</span>
              <span>{chunk.label}</span>
            </button>
          )
        }

        if (chunk.type === 'page-link' && chunk.pagePath) {
          return (
            <button
              key={idx}
              type="button"
              className="rich-link-chip page-chip"
              onClick={(e) => {
                e.stopPropagation()
                navigate(chunk.pagePath!)
              }}
              title={`Перейти: ${chunk.pagePath}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 8px',
                borderRadius: 6,
                background: 'var(--surface-hover, rgba(46, 204, 113, 0.12))',
                border: '1px solid #2ecc71',
                color: '#27ae60',
                fontWeight: 500,
                fontSize: '0.875em',
                cursor: 'pointer',
                margin: '0 2px',
                verticalAlign: 'baseline',
                transition: 'all 0.15s ease',
              }}
            >
              <span>🔗</span>
              <span>{chunk.label}</span>
            </button>
          )
        }

        if (chunk.type === 'external-link' && chunk.url) {
          return (
            <a
              key={idx}
              href={chunk.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              style={{
                color: 'var(--accent, #3498db)',
                textDecoration: 'underline',
                margin: '0 2px',
              }}
            >
              {chunk.label || chunk.url}
            </a>
          )
        }

        return <span key={idx}>{chunk.content}</span>
      })}
    </span>
  )
}
