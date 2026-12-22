import { useEffect, useRef, type ReactNode } from 'react'
import './Modal.css'
import { lockScroll, unlockScroll } from './scroll-lock'

interface ModalProps {
  open: boolean
  onClose: () => void
  title?: string
  wide?: boolean
  huge?: boolean
  noHeader?: boolean
  children: ReactNode
}

export default function Modal({ open, onClose, title, wide, huge, noHeader, children }: ModalProps) {
  const contentRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const dialog = contentRef.current
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]') ?? [])
      .filter(el => el.getClientRects().length > 0)
    focusable()[0]?.focus()
    const handleKey = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[data-pulse-dialog]')
      if (dialogs[dialogs.length - 1] !== dialog) return
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current() }
      if (e.key !== 'Tab') return
      const elements = focusable()
      const first = elements[0], last = elements[elements.length - 1]
      if (!first) { e.preventDefault(); dialog?.focus(); return }
      if (e.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', handleKey)
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus() }
  }, [open])
  useEffect(() => {
    if (open) lockScroll()
    return () => unlockScroll()
  }, [open])

  useEffect(() => {
    if (!open) return

    const handler = (e: WheelEvent | TouchEvent) => {
      if (!(e.target as HTMLElement).closest('.modal-content')) {
        e.preventDefault()
      }
    }

    window.addEventListener('wheel', handler, { passive: false })
    window.addEventListener('touchmove', handler, { passive: false })

    return () => {
      window.removeEventListener('wheel', handler)
      window.removeEventListener('touchmove', handler)
    }
  }, [open])

  if (!open) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div ref={contentRef} role="dialog" aria-modal="true" aria-label={title || 'Карточка'} data-pulse-dialog tabIndex={-1} className={`modal-content${wide ? ' modal-content-wide' : ''}${huge ? ' modal-content-huge' : ''}`} onClick={e => e.stopPropagation()}>
        {!noHeader && (
          <div className="modal-header">
            {title && <h2 className="modal-title">{title}</h2>}
            <button className="modal-close" aria-label="Закрыть" onClick={onClose}>✕</button>
          </div>
        )}
        <div className="modal-body">
          {children}
        </div>
      </div>
    </div>
  )
}
