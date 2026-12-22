import { useParams, useNavigate } from 'react-router-dom'

export default function ClientMessagesPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  return (
    <div className="page-placeholder">
      <button className="back-btn" onClick={() => navigate(-1)}>← Назад</button>
      <h1 className="page-title">Запрос клиента #{id}</h1>
      <p style={{ color: 'var(--text-secondary)', marginTop: 24 }}>Страница в разработке</p>
    </div>
  )
}
