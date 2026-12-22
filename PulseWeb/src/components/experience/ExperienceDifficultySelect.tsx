import { EXPERIENCE_DIFFICULTY_OPTIONS, type ExperienceDifficultyType } from '../../api'
import { Select } from '../ui'

const options = EXPERIENCE_DIFFICULTY_OPTIONS.map(({ value, label }) => ({ value: String(value), label }))

interface Props {
  value: ExperienceDifficultyType
  onChange: (value: ExperienceDifficultyType) => void
  className?: string
}

export default function ExperienceDifficultySelect({ value, onChange, className }: Props) {
  return (
    <Select
      aria-label="Категория сложности"
      className={className}
      options={options}
      value={String(value)}
      onChange={event => onChange(Number(event.target.value) as ExperienceDifficultyType)}
    />
  )
}
