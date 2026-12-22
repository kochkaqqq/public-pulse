import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'

const TabRouteContext = createContext<string | null>(null)
export function TabRouteProvider({ path, children }: { path: string; children: ReactNode }) {
  return <TabRouteContext.Provider value={path}>{children}</TabRouteContext.Provider>
}
export function useTabParams<T extends string | Record<string, string | undefined> = string>() {
  const path = useContext(TabRouteContext)
  const route = useParams<T>()
  return useMemo(() => path === null ? route : { id: path.split('?')[0].split('/')[2] }, [path, route]) as typeof route
}
export function useTabSearchParams() {
  const path = useContext(TabRouteContext)
  const [routeParams, setRouteParams] = useSearchParams()
  const params = useMemo(() => path === null ? routeParams : new URLSearchParams(path.split('?')[1] || ''), [path, routeParams])
  return [params, setRouteParams] as const
}
