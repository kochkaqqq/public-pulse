export function QueryError({ error, retry }: { error: Error | null; retry: () => void }) {
  if (!error) return null
  return <p role="alert">Не удалось обновить данные: {error.message} <button type="button" onClick={retry}>Повторить</button></p>
}
