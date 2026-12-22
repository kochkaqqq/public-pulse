import type { SelectHTMLAttributes } from 'react'
import './Select.css'

interface SelectOption {
  value: string
  label: string
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: SelectOption[]
  placeholder?: string
}

export default function Select({ options, placeholder, className, ...props }: SelectProps) {
  return (
    <select className={`ui-select ${className || ''}`} {...props}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map(opt => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  )
}
