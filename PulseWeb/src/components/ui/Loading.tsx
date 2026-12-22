import './Loading.css'

interface LoadingProps {
  text?: string
  fullPage?: boolean
}

export function Loading({ text = 'Загрузка...', fullPage }: LoadingProps) {
  return (
    <div className={`loading-container ${fullPage ? 'loading-fullpage' : ''}`}>
      <div className="loading-spinner" />
      <p className="loading-text">{text}</p>
    </div>
  )
}
