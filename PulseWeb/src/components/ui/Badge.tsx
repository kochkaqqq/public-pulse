import './Badge.css'

const reportStateLabels: Record<number, string> = {
  0: 'Нет',
  1: 'Не проверен',
  2: 'Принят',
  3: 'Отклонён',
}

const reportStateClasses: Record<number, string> = {
  0: 'badge-none',
  1: 'badge-not-checked',
  2: 'badge-approved',
  3: 'badge-rejected',
}

interface BadgeProps {
  state: number
}

export function reportStateRowClass(state: number): string {
  const rowClasses: Record<number, string> = {
    0: 'tr-badge-none',
    1: 'tr-badge-not-checked',
    2: 'tr-badge-approved',
    3: 'tr-badge-rejected',
  }
  return rowClasses[state] || 'tr-badge-none'
}

export default function Badge({ state }: BadgeProps) {
  return (
    <span className={`badge ${reportStateClasses[state] || 'badge-none'}`}>
      {reportStateLabels[state] || 'Неизвестно'}
    </span>
  )
}
