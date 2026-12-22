import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { isChatPath, restoreChatTabs, tabIdForPath } from './tabIdentity'

export interface TabItem {
  id: string       // Unique tab identifier, typically the path (e.g. '/plan')
  path: string     // URL path for the tab
  title: string    // Human-readable title
  closable?: boolean
  revision?: number
}

export const ROUTE_TITLES: Record<string, string> = {
  '/': 'Дашборд',
  '/plan': 'План',
  '/chats': 'Чаты',
  '/manager-tasks': 'Задачи менеджеру',
  '/planned-maintenance': 'Плановое обслуживание',
  '/experiences': 'Выезды',
  '/checklists': 'Шаблоны чеклистов',
  '/clients': 'Клиенты',
  '/requests': 'Заявки',
  '/statistics/workers': 'Статистика: Сотрудники',
  '/statistics/clients': 'Статистика: Клиенты',
  '/salary': 'Расчёт зарплаты',
  '/workers': 'Управление аккаунтами',
  '/developer-tickets': 'Сообщение разработчику',
  '/new-entity': 'Новая сущность',
  '/settings': 'Настройки',
}

export function getTitleForPath(path: string): string {
  path = path.split('?')[0]
  if (ROUTE_TITLES[path]) return ROUTE_TITLES[path]
  if (path.startsWith('/chats/')) return 'Чаты'
  if (path.startsWith('/clients/')) return `Клиент #${path.split('/')[2]}`
  if (path.startsWith('/requests/')) return `Заявка #${path.split('/')[2]}`
  if (path.startsWith('/experiences/')) return `Выезд #${path.split('/')[2]}`
  if (path.startsWith('/workers/')) return `Сотрудник #${path.split('/')[2]}`
  if (path.startsWith('/client-messages/')) return `Запросы #${path.split('/')[2]}`
  return 'Раздел'
}

interface TabsContextValue {
  tabs: TabItem[]
  activeTabId: string | null
  openTab: (path: string, title?: string, options?: { resetContent?: boolean }) => void
  closeTab: (id: string) => void
  closeOtherTabs: (id: string) => void
  closeAllTabs: () => void
  setActiveTabId: (id: string) => void
}

const TabsContext = createContext<TabsContextValue | undefined>(undefined)

const STORAGE_TABS_KEY = 'pulse_open_tabs_v1'
const STORAGE_ACTIVE_TAB_KEY = 'pulse_active_tab_v1'

function loadSavedTabs(accountId: number | undefined): { tabs: TabItem[]; activeTabId: string | null } {
  try {
    const rawTabs = localStorage.getItem(`${STORAGE_TABS_KEY}:${accountId}`)
    const rawActive = localStorage.getItem(`${STORAGE_ACTIVE_TAB_KEY}:${accountId}`)
    if (rawTabs) {
      const parsed = JSON.parse(rawTabs) as TabItem[]
      if (Array.isArray(parsed) && parsed.length > 0) {
        return restoreChatTabs(parsed.map(tab => tab.path === '/workers' ? { ...tab, title: 'Управление аккаунтами' } : tab), rawActive)
      }
    }
  } catch {
    // Ignore storage parse errors
  }
  return { tabs: [], activeTabId: null }
}

export function TabsProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const tabsStorageKey = `${STORAGE_TABS_KEY}:${user?.adminId}`
  const activeStorageKey = `${STORAGE_ACTIVE_TAB_KEY}:${user?.adminId}`
  const currentLocation = `${location.pathname}${location.search}`

  const [initialData] = useState(() => loadSavedTabs(user?.adminId))
  const [tabs, setTabs] = useState<TabItem[]>(initialData.tabs)
  const [activeTabId, setActiveTabIdState] = useState<string | null>(initialData.activeTabId)

  const isNavigatingRef = useRef(false)

  // Save tabs & active tab to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(tabsStorageKey, JSON.stringify(tabs))
      if (activeTabId) {
        localStorage.setItem(activeStorageKey, activeTabId)
      } else {
        localStorage.removeItem(activeStorageKey)
      }
    } catch {
      // Ignore storage write errors
    }
  }, [tabs, activeTabId, tabsStorageKey, activeStorageKey])

  // Switch tab and navigate
  const setActiveTabId = useCallback((id: string) => {
    setActiveTabIdState(id)
    const targetTab = tabs.find(t => t.id === id)
    if (targetTab && currentLocation !== targetTab.path) {
      isNavigatingRef.current = true
      navigate(targetTab.path)
      setTimeout(() => {
        isNavigatingRef.current = false
      }, 100)
    }
  }, [tabs, currentLocation, navigate])

  // Open or focus a tab
  const openTab = useCallback((path: string, customTitle?: string, options?: { resetContent?: boolean }) => {
    const id = tabIdForPath(path)
    const title = isChatPath(path) ? 'Чаты' : customTitle || getTitleForPath(path)

    setTabs(prev => {
      const existing = prev.find(t => t.id === id)
      if (existing) {
        if (options?.resetContent) {
          return prev.map(tab => tab.id === id ? { ...tab, path, title, revision: (tab.revision ?? 0) + 1 } : tab)
        }
        return isChatPath(path) && existing.path !== path
          ? prev.map(tab => tab.id === id ? { ...tab, path, title } : tab) : prev
      }
      return [...prev, { id, path, title, closable: true }]
    })

    setActiveTabIdState(id)
    if (currentLocation !== path) {
      isNavigatingRef.current = true
      navigate(path)
      setTimeout(() => {
        isNavigatingRef.current = false
      }, 100)
    }
  }, [currentLocation, navigate])

  // Close a specific tab
  const closeTab = useCallback((id: string) => {
    isNavigatingRef.current = true
    setTabs(prev => {
      const index = prev.findIndex(t => t.id === id)
      if (index === -1) return prev

      const newTabs = prev.filter(t => t.id !== id)

      // If closing the active tab, pick a new active tab
      if (activeTabId === id) {
        if (newTabs.length > 0) {
          // Choose adjacent tab (left if available, else first)
          const nextIndex = Math.max(0, index - 1)
          const nextTab = newTabs[nextIndex]
          setActiveTabIdState(nextTab.id)
          navigate(nextTab.path)
        } else {
          setActiveTabIdState(null)
          navigate('/')
        }
      }

      return newTabs
    })

    setTimeout(() => {
      isNavigatingRef.current = false
    }, 150)
  }, [activeTabId, navigate])

  // Close all other tabs
  const closeOtherTabs = useCallback((id: string) => {
    isNavigatingRef.current = true
    setTabs(prev => {
      const keepTab = prev.find(t => t.id === id)
      if (!keepTab) return prev
      setActiveTabIdState(keepTab.id)
      if (currentLocation !== keepTab.path) {
        navigate(keepTab.path)
      }
      return [keepTab]
    })
    setTimeout(() => {
      isNavigatingRef.current = false
    }, 150)
  }, [currentLocation, navigate])

  // Close all tabs (reset to empty state and show EmptyTabsView)
  const closeAllTabs = useCallback(() => {
    isNavigatingRef.current = true
    setTabs([])
    setActiveTabIdState(null)
    navigate('/')
    try {
      localStorage.setItem(tabsStorageKey, JSON.stringify([]))
      localStorage.removeItem(activeStorageKey)
    } catch {
      // Ignore
    }
    setTimeout(() => {
      isNavigatingRef.current = false
    }, 200)
  }, [navigate, tabsStorageKey, activeStorageKey])

  // Synchronize on browser Back/Forward or direct URL entry
  useEffect(() => {
    const currentPath = currentLocation

    if (isNavigatingRef.current) return
    if (currentPath.split('?')[0] === '/login') return

    // If there are no tabs and user is at root, stay in empty state
    if (tabs.length === 0) {
      if (currentPath === '/' || currentPath === '') {
        if (activeTabId !== null) setActiveTabIdState(null)
        return
      }
    }

    const matchingTab = tabs.find(t => t.id === tabIdForPath(currentPath))
    if (matchingTab) {
      if (isChatPath(currentPath) && matchingTab.path !== currentPath) {
        setTabs(previous => previous.map(tab => tab.id === '/chats' ? { ...tab, path: currentPath, title: 'Чаты' } : tab))
      }
      if (activeTabId !== matchingTab.id) {
        setActiveTabIdState(matchingTab.id)
      }
    } else if (currentPath !== '/' && currentPath !== '') {
      // An explicit deep link must win over tabs restored from an earlier visit.
      // Auto-open tab for current URL if valid app path visited from URL bar
      const title = getTitleForPath(currentPath)
      const newTab: TabItem = {
        id: tabIdForPath(currentPath),
        path: currentPath,
        title,
        closable: true,
      }
      setTabs(prev => prev.some(t => t.id === newTab.id) ? prev : [...prev, newTab])
      setActiveTabIdState(newTab.id)
    }
  }, [currentLocation, tabs, activeTabId])

  return (
    <TabsContext.Provider
      value={{
        tabs,
        activeTabId,
        openTab,
        closeTab,
        closeOtherTabs,
        closeAllTabs,
        setActiveTabId,
      }}
    >
      {children}
    </TabsContext.Provider>
  )
}

export function useTabs() {
  const ctx = useContext(TabsContext)
  if (!ctx) throw new Error('useTabs must be used within TabsProvider')
  return ctx
}
