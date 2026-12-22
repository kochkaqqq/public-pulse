import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react'
import type { ComboboxOption } from './Combobox'
import './MultiSelect.css'

interface MultiSelectProps {
  id?: string
  options: ComboboxOption[]
  values: (string | number)[]
  onChange: (values: (string | number)[]) => void
  placeholder?: string
  disabled?: boolean
}

const DROPDOWN_HEIGHT = 300

export default function MultiSelect({ id, options, values, onChange, placeholder, disabled }: MultiSelectProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [dirUp, setDirUp] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const filtered = useMemo(() => {
    if (!search) return options.filter(o => !o.selectionOnly)
    const q = search.toLowerCase()
    return options.filter(
      o => !o.selectionOnly && ( o.label.toLowerCase().includes(q) || (o.sublabel || '').toLowerCase().includes(q))
    )
  }, [options, search])

  const selectedOptions = options.filter(o => values.includes(o.value))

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
      const trigger = containerRef.current?.querySelector('.multiselect-trigger')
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

  const toggleOption = (optValue: string | number) => {
    if (values.includes(optValue)) {
      onChange(values.filter(v => v !== optValue))
    } else {
      onChange([...values, optValue])
    }
  }

  const removeOption = (optValue: string | number) => {
    onChange(values.filter(v => v !== optValue))
  }

  return (
    <div className="multiselect" ref={containerRef}>
      <button
        id={id}
        type="button"
        className="multiselect-trigger"
        onClick={openDropdown}
        disabled={disabled}
      >
        <div className="multiselect-tags">
          {selectedOptions.length === 0 ? (
            <span className="multiselect-placeholder">{placeholder || 'Выберите...'}</span>
          ) : (
            selectedOptions.map(opt => (
              <span key={opt.value} className="multiselect-tag">
                {opt.label}
                <span
                  className="multiselect-tag-remove"
                  onClick={e => { e.stopPropagation(); removeOption(opt.value) }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); removeOption(opt.value) } }}
                >
                  ✕
                </span>
              </span>
            ))
          )}
        </div>
        <svg className={`multiselect-chevron ${open ? 'open' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className={`multiselect-dropdown ${dirUp ? 'dir-up' : ''}`} ref={dropdownRef}>
          <input
            ref={inputRef}
            className="multiselect-search"
            placeholder="Поиск..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') { setOpen(false); setSearch('') }
            }}
          />
          <div className="multiselect-list">
              {filtered.length === 0 ? (
                <div className="multiselect-empty">Ничего не найдено</div>
              ) : (
                filtered.map(opt => (
                  <label
                    key={opt.value}
                    className={`multiselect-option ${values.includes(opt.value) ? 'selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={values.includes(opt.value)}
                      onChange={() => toggleOption(opt.value)}
                      className="multiselect-checkbox"
                    />
                    <div className="multiselect-option-content">
                      <div className="multiselect-option-label">{opt.label}</div>
                      {opt.meta && <span className="multiselect-option-meta">{opt.meta}</span>}
                    </div>
                    {opt.sublabel && <div className="multiselect-option-sublabel">{opt.sublabel}</div>}
                  </label>
                ))
              )}
            </div>
        </div>
      )}
    </div>
  )
}
