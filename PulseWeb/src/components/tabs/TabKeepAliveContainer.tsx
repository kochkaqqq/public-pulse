import { TabRouteProvider } from '../../contexts/TabRouteContext'
import React, { useState, useEffect } from 'react'
import { useTabs } from '../../contexts/TabsContext'
import { EmptyTabsView } from './EmptyTabsView'

// Import all page components
import DashboardPage from '../../pages/DashboardPage'
import ChatsPage from '../../pages/ChatsPage'
import PlanPage from '../../pages/PlanPage'
import SettingsPage from '../../pages/SettingsPage'
import ExperiencePage from '../../pages/ExperiencePage'
import ClientPage from '../../pages/ClientPage'
import PlannedMaintenancePage from '../../pages/PlannedMaintenancePage'
import RequestPage from '../../pages/RequestPage'
import WorkerPage from '../../pages/WorkerPage'
import AccountsPage from '../../pages/AccountsPage'
import CheckListTemplatesPage from '../../pages/CheckListTemplatesPage'
import WorkerStatsPage from '../../pages/WorkerStatsPage'
import ClientStatsPage from '../../pages/ClientStatsPage'
import ClientMessagesPage from '../../pages/ClientMessagesPage'
import ManagerTasksPage from '../../pages/ManagerTasksPage'
import NewEntityPage from '../../pages/NewEntityPage'
import DeveloperTicketsPage from '../../pages/DeveloperTicketsPage'

function renderTabContent(path: string, isActive: boolean) {
  path = path.split('?')[0]
  if (path === '/' || path === '') return <DashboardPage />
  if (path === '/chats' || path.startsWith('/chats/')) return <ChatsPage />
  if (path === '/plan') return <PlanPage />
  if (path === '/manager-tasks') return <ManagerTasksPage />
  if (path === '/planned-maintenance') return <PlannedMaintenancePage />
  if (path.startsWith('/experiences')) return <ExperiencePage />
  if (path === '/checklists') return <CheckListTemplatesPage />
  if (path.startsWith('/clients')) return <ClientPage />
  if (path.startsWith('/requests')) return <RequestPage />
  if (path === '/statistics/workers') return <WorkerStatsPage />
  if (path === '/statistics/clients') return <ClientStatsPage />
  if (path === '/workers') return <AccountsPage />
  const workerDetail = /^\/workers\/(\d+)$/.exec(path)
  if (workerDetail) return <WorkerPage workerId={Number(workerDetail[1])} />
  if (path.startsWith('/client-messages')) return <ClientMessagesPage />
  if (path === '/new-entity') return <NewEntityPage />
  if (path === '/developer-tickets') return <DeveloperTicketsPage isActive={isActive} />
  if (path === '/settings') return <SettingsPage />
  return <DashboardPage />
}

export const TabKeepAliveContainer: React.FC = () => {
  const { tabs, activeTabId } = useTabs()

  // Set of tabs that have been activated at least once (Lazy Mount optimization)
  const [mountedTabIds, setMountedTabIds] = useState<Set<string>>(() => {
    return activeTabId ? new Set([activeTabId]) : new Set()
  })

  // Whenever a tab becomes active, ensure it is in mountedTabIds
  useEffect(() => {
    if (activeTabId) {
      setMountedTabIds(prev => {
        if (prev.has(activeTabId)) return prev
        const next = new Set(prev)
        next.add(activeTabId)
        return next
      })
    }
  }, [activeTabId])

  // Clean up unmounted tabs when tabs are closed
  useEffect(() => {
    const currentTabIds = new Set(tabs.map(t => t.id))
    setMountedTabIds(prev => {
      let changed = false
      const next = new Set<string>()
      prev.forEach(id => {
        if (currentTabIds.has(id)) {
          next.add(id)
        } else {
          changed = true
        }
      })
      return changed ? next : prev
    })
  }, [tabs])

  if (tabs.length === 0) {
    return <EmptyTabsView />
  }

  return (
    <div className="tab-keep-alive-container" style={{ minHeight: '100%' }}>
      {tabs.map(tab => {
        const isMounted = mountedTabIds.has(tab.id)
        if (!isMounted) return null

        const isActive = tab.id === activeTabId
        return (
          <div
            key={tab.id}
            className={`tab-pane ${isActive ? 'active' : 'hidden'}`}
            style={{ display: isActive ? 'block' : 'none' }}
          >
            <TabRouteProvider key={tab.revision} path={tab.path}>{renderTabContent(tab.path, isActive)}</TabRouteProvider>
          </div>
        )
      })}
    </div>
  )
}
