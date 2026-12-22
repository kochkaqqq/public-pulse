import { createContext, useContext, useEffect, type ReactNode } from 'react'

export type DisplayMode = 'modal' | 'page' | 'sidebar'

export type EntityType =
  | 'clients'
  | 'requests'
  | 'experiences'
  | 'workers'
  | 'clientMessages'
  | 'filters'

export type FontFamily = 'inherit' | 'Inter' | 'Roboto' | 'Arial' | 'Segoe UI' | 'Helvetica Neue'

const entityLabels: Record<EntityType, string> = {
  clients: 'Клиенты',
  requests: 'Заявки',
  experiences: 'Выезды',
  workers: 'Сотрудники',
  clientMessages: 'Запросы клиентов',
  filters: 'Фильтры',
}

interface PreferencesContextValue {
  getDisplayMode: (entity: EntityType) => DisplayMode
  setDisplayMode: (entity: EntityType, mode: DisplayMode) => void
  entityLabels: Record<EntityType, string>
  fontSize: number
  setFontSize: (px: number) => void
  fontFamily: FontFamily
  setFontFamily: (f: FontFamily) => void
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined)

export function PreferencesProvider({ children }: { children: ReactNode }) {
  // Clean up any stale custom font / mode overrides from root and storage
  useEffect(() => {
    document.documentElement.style.removeProperty('--info-font-size')
    document.documentElement.style.removeProperty('--info-font-family')
    try {
      localStorage.removeItem('fontPrefs')
      localStorage.removeItem('entityDisplayModes')
    } catch {}
  }, [])

  // Entities are strictly 'modal', filters are strictly 'sidebar'
  const getDisplayMode = (entity: EntityType): DisplayMode => {
    if (entity === 'filters') return 'sidebar'
    return 'modal'
  }

  const setDisplayMode = (_entity: EntityType, _mode: DisplayMode) => {}
  const setFontSize = (_px: number) => {}
  const setFontFamily = (_f: FontFamily) => {}

  return (
    <PreferencesContext.Provider
      value={{
        getDisplayMode,
        setDisplayMode,
        entityLabels,
        fontSize: 14,
        setFontSize,
        fontFamily: 'inherit',
        setFontFamily,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  )
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider')
  return ctx
}
