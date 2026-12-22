import { useState, type ReactNode, type DragEvent } from 'react'
import './Table.css'

export interface Column<T> {
  key: string
  label: string
  render: (item: T) => ReactNode
  headerRender?: () => ReactNode
  hideOnMobile?: boolean
  width?: string
}

interface TableProps<T> {
  columns: Column<T>[]
  data: T[]
  keyExtractor: (item: T) => string | number
  emptyMessage?: string
  onReorder?: (fromIndex: number, toIndex: number) => void
  onDropWorker?: (experienceId: number, workerId: number) => void
  onRowClick?: (item: T) => void
  getRowClassName?: (item: T) => string
}

export default function Table<T>({ columns, data, keyExtractor, emptyMessage, onReorder, onDropWorker, onRowClick, getRowClassName }: TableProps<T>) {
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const [workerOverIndex, setWorkerOverIndex] = useState<number | null>(null)

  if (data.length === 0) {
    return (
      <div className="table-wrapper">
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          {emptyMessage || 'Нет данных'}
        </div>
      </div>
    )
  }

  function handleDragStart(index: number) {
    setDragIndex(index)
  }

  function handleDragOver(e: DragEvent<HTMLTableRowElement>, index: number) {
    if (e.dataTransfer.types.includes('workerId')) {
      e.preventDefault()
      setWorkerOverIndex(index)
      return
    }
    e.preventDefault()
    setOverIndex(index)
  }

  function handleDragLeave() {
    setOverIndex(null)
    setWorkerOverIndex(null)
  }

  function handleDrop(e: DragEvent<HTMLTableRowElement>, index: number) {
    e.preventDefault()
    const workerIdStr = e.dataTransfer.getData('workerId')
    if (workerIdStr && onDropWorker) {
      const item = data[index] as any
      if (item?.experienceId) {
        onDropWorker(item.experienceId, Number(workerIdStr))
      }
      setWorkerOverIndex(null)
      return
      setWorkerOverIndex(null)
      return
    }
    if (dragIndex !== null && dragIndex !== index && onReorder) {
      onReorder(dragIndex, index)
    }
    setDragIndex(null)
    setOverIndex(null)
  }

  function handleDragEnd() {
    setDragIndex(null)
    setOverIndex(null)
    setWorkerOverIndex(null)
  }

  return (
    <div className="table-wrapper">
      <table className="data-table">
        <thead>
          <tr>
            {onReorder && <th className="th-drag" />}
            {columns.map(col => (
              <th key={col.key} style={col.width ? { width: col.width } : undefined}>
                {col.headerRender ? col.headerRender() : col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((item, index) => {
            const dragClass =
              workerOverIndex === index ? 'worker-drop-target' :
              overIndex === index && dragIndex !== index ? 'drop-target' :
              dragIndex === index ? 'dragging' : ''
            const rowClass = getRowClassName?.(item) || ''
            return (
              <tr
                  key={keyExtractor(item)}
                  draggable={!!onReorder}
                  onDragStart={() => handleDragStart(index)}
                  onDragOver={e => handleDragOver(e, index)}
                  onDragLeave={handleDragLeave}
                  onDrop={e => handleDrop(e, index)}
                  onDragEnd={handleDragEnd}
                  onClick={() => onRowClick?.(item)}
                  style={{ cursor: onRowClick ? 'pointer' : undefined }}
                  className={[rowClass, dragClass].filter(Boolean).join(' ') || undefined}
                >
              {onReorder && (
                <td className="td-drag" onClick={e => e.stopPropagation()}>
                  <svg className="drag-handle" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="8" y1="6" x2="16" y2="6" />
                    <line x1="8" y1="12" x2="16" y2="12" />
                    <line x1="8" y1="18" x2="16" y2="18" />
                  </svg>
                </td>
              )}
              {columns.map(col => (
                <td key={col.key} data-column={col.key} data-hide={col.hideOnMobile ? 'true' : undefined}>
                  <span className="cell-label">{col.label}</span>
                  <div className="cell-content">{col.render(item)}</div>
                </td>
              ))}
            </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
