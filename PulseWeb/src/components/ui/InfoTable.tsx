import type { ReactNode } from 'react'
import './InfoTable.css'

export interface InfoRow {
  label: string
  value: ReactNode
}

interface InfoTableProps {
  rows: InfoRow[]
}

export function InfoTable({ rows }: InfoTableProps) {
  return (
    <div className="info-table">
      {rows.map((row, i) => (
        <div key={i} className="info-table-row">
          <div className="info-table-label">{row.label}</div>
          <div className="info-table-value">{row.value ?? '—'}</div>
        </div>
      ))}
    </div>
  )
}
