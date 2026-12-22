import { useQuery } from '@tanstack/react-query'
import { workersApi } from '../../api'
import { MultiSelect } from '../ui'

// Archived values are visible as removable existing tags, never dropdown choices.
export default function WorkerAssignmentPicker({ existing, values, onChange }: {
  existing: { workerId: number; name: string; isArchive?: boolean }[]
  values: (string | number)[]
  onChange: (values: (string | number)[]) => void
}) {
  const query = useQuery({ queryKey: ['business', 'workers', 'selection'], queryFn: ({ signal }) => workersApi.getWorkerDTOList(undefined, signal) })
  const workers = query.data ?? []
  const loaded = query.data !== undefined
  const error = query.isError
  const load = () => query.refetch()
  const options = workers.map(w => ({ value: w.id, label: w.name, selectionOnly: false }))
  for (const w of existing) {
    if (values.includes(w.workerId) && !options.some(o => o.value === w.workerId))
      options.push({ value: w.workerId, label: loaded ? `${w.name} (удалён)` : w.name, selectionOnly: true })
  }
  return <div><MultiSelect options={options} values={values} onChange={onChange} disabled={!loaded || error} placeholder="Выберите сотрудников…" />
    {error && <span role="alert">Не удалось загрузить сотрудников. <button type="button" onClick={() => void load()}>Повторить</button></span>}
  </div>
}
