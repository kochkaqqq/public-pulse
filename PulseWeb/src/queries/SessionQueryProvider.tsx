import { useLayoutEffect, useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { createSessionQueryClient, getSessionQueryClient, invalidateBusiness, setSessionQueryClient } from './runtime'

/** Mounted with a different React key for each login session. */
export function SessionQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createSessionQueryClient)
  useLayoutEffect(() => {
    setSessionQueryClient(client)
    const catchUp = () => { if (document.visibilityState === 'visible') void invalidateBusiness(client) }
    window.addEventListener('online', catchUp)
    window.addEventListener('focus', catchUp)
    document.addEventListener('visibilitychange', catchUp)
    return () => {
      window.removeEventListener('online', catchUp)
      window.removeEventListener('focus', catchUp)
      document.removeEventListener('visibilitychange', catchUp)
      if (getSessionQueryClient() === client) setSessionQueryClient(null)
      void client.cancelQueries()
      client.clear()
    }
  }, [client])
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
