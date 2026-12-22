import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react'
import './Combobox.css'

export interface ComboboxOption {
  value: string | number
  label: string
  selectionOnly?: boolean
  sublabel?: string
  meta?: string
}

interface ComboboxProps {
  options: ComboboxOption[]
  value?: string | number
  onChange: (value: string | number) => void
  placeholder?: string
  disabled?: boolean
}

const DROPDOWN_HEIGHT = 300

export default function Combobox({ options, value, onChange, placeholder, disabled }: ComboboxProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [dirUp, setDirUp] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    if (!search) return options
    const q = search.toLowerCase()
    return options.filter(
      o => o.label.toLowerCase().includes(q) || (o.sublabel || '').toLowerCase().includes(q)
    )
  }, [options, search])

  const selected = options.find(o => o.value === value)

  const openDropdown = useCallback(() => {
    if (disabled) return
    setOpen(v => !v)
  }, [disabled])

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus()
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    setDirUp(spaceBelow < DROPDOWN_HEIGHT)
  }, [open])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      const target = e.target as Node
      const trigger = containerRef.current?.querySelector('.combobox-trigger')
      if (dropdownRef.current && !dropdownRef.current.contains(target) && trigger && !trigger.contains(target)) {
        setOpen(false)
        setSearch('')
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClick)
    }
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  return (
    <div className="combobox" ref={containerRef}>
      <button
        type="button"
        className="combobox-trigger"
        onClick={openDropdown}
        disabled={disabled}
      >
        {selected ? (
          <>
            <span className="combobox-value">{selected.label}</span>
            <span className="combobox-trigger-right">
              <span
                className="combobox-clear"
                onClick={e => { e.stopPropagation(); onChange('') }}
              >✕</span>
              <svg className={`combobox-chevron ${open ? 'open' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </span>
          </>
        ) : (
          <>
            <span className="combobox-placeholder">{placeholder || 'Выберите...'}</span>
            <svg className={`combobox-chevron ${open ? 'open' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </>
        )}
      </button>

      {open && (
        <div className={`combobox-dropdown ${dirUp ? 'dir-up' : ''}`} ref={dropdownRef}>
          <input
            ref={inputRef}
            className="combobox-search"
            placeholder="Поиск..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') { setOpen(false); setSearch('') }
              if (e.key === 'Enter' && filtered.length === 1) {
                onChange(filtered[0].value)
                setOpen(false)
                setSearch('')
              }
            }}
          />
          <div className="combobox-list">
            {filtered.length === 0 ? (
              <div className="combobox-empty">Ничего не найдено</div>
            ) : (
              filtered.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  className={`combobox-option ${value === opt.value ? 'selected' : ''}`}
                  onClick={() => { onChange(opt.value); setOpen(false); setSearch('') }}
                >
                  <div className="combobox-option-main">
                    <div className="combobox-option-label">{opt.label}</div>
                    {opt.meta && <span className="combobox-option-meta">{opt.meta}</span>}
                  </div>
                  {opt.sublabel && <div className="combobox-option-sublabel">{opt.sublabel}</div>}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
