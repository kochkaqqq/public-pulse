import type { AssistantReference } from '../../api/chats'
import { useEntityModal } from '../../contexts/EntityModalContext'
import type { EntityType } from '../../contexts/PreferencesContext'

const modalTypes: Record<AssistantReference['entityType'], EntityType> = {
  client: 'clients', request: 'requests', experience: 'experiences',
}
const entityLabels = { client: 'Клиент', request: 'Заявка', experience: 'Выезд' } as const

export function AssistantReferences({ references }: { references: AssistantReference[] }) {
  const { open } = useEntityModal()
  return <div className="chat-reference-table-wrapper">
    <table className="chat-reference-table" aria-label="Найденные сущности">
      <thead><tr><th scope="col">Запись</th><th scope="col">Сведения</th></tr></thead>
      <tbody>{references.map((reference, index) => <tr key={`${reference.entityType}:${reference.entityId}`}>
        <td>
          <span className="chat-reference-type">{entityLabels[reference.entityType]}</span>
          <button type="button" className="chat-reference" onClick={() => open(modalTypes[reference.entityType], reference.entityId, 'ИИ-помощник', true)}>
            <span className="chat-reference-title">[{index + 1}] {reference.title}</span>
          </button>
          {reference.isArchive && <span className="chat-archive-badge">Архив</span>}
        </td>
        <td className="chat-reference-evidence">{reference.evidence || '—'}</td>
      </tr>)}</tbody>
    </table>
  </div>
}
