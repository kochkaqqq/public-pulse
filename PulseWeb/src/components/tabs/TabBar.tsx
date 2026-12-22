import React, { useRef, useEffect, useState } from 'react'
import { useTabs, type TabItem } from '../../contexts/TabsContext'
import './TabBar.css'

interface ContextMenuState {
  open: boolean
  x: number
  y: number
  tabId: string | null
}

export const TabBar: React.FC = () => {
  const {
    tabs,
    activeTabId,
    setActiveTabId,
    closeTab,
    closeOtherTabs,
    closeAllTabs,
  } = useTabs()

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    open: false,
    x: 0,
    y: 0,
    tabId: null,
  })

  // Close context menu on outside click or escape
  useEffect(() => {
    const handleGlobalClick = () => setContextMenu(prev => (prev.open ? { ...prev, open: false } : prev))
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(prev => (prev.open ? { ...prev, open: false } : prev))
    }

    window.addEventListener('click', handleGlobalClick)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('click', handleGlobalClick)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  // Auto-scroll active tab into view
  useEffect(() => {
    if (!activeTabId || !scrollContainerRef.current) return
    const activeEl = scrollContainerRef.current.querySelector<HTMLElement>(`[data-tab-id="${activeTabId}"]`)
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
    }
  }, [activeTabId])

  if (tabs.length === 0) {
    return null
  }

  const handleTabClick = (tab: TabItem) => {
    setActiveTabId(tab.id)
  }

  const handleTabMouseDown = (e: React.MouseEvent, tab: TabItem) => {
    // Middle-click (scrollwheel) closes tab
    if (e.button === 1) {
      e.preventDefault()
      closeTab(tab.id)
    }
  }

  const handleCloseClick = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation()
    closeTab(tabId)
  }

  const handleContextMenu = (e: React.MouseEvent, tabId: string) => {
    e.preventDefault()
    e.stopPropagation()
    setContextMenu({
      open: true,
      x: e.clientX,
      y: e.clientY,
      tabId,
    })
  }

  return (
    <>
      <div className="tab-bar">
        <div className="tab-bar-scroll" ref={scrollContainerRef}>
          {tabs.map(tab => {
            const isActive = tab.id === activeTabId
            return (
              <div
                key={tab.id}
                data-tab-id={tab.id}
                className={`tab-item ${isActive ? 'active' : ''}`}
                onClick={() => handleTabClick(tab)}
                onMouseDown={e => handleTabMouseDown(e, tab)}
                onContextMenu={e => handleContextMenu(e, tab.id)}
                title={tab.title}
              >
                <span className="tab-title">{tab.title}</span>
                {tab.closable !== false && (
                  <button
                    type="button"
                    className="tab-close-btn"
                    onClick={e => handleCloseClick(e, tab.id)}
                    title="Закрыть вкладку (Ctrl+W)"
                    aria-label={`Закрыть ${tab.title}`}
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                      <line x1="1.5" y1="1.5" x2="8.5" y2="8.5" />
                      <line x1="8.5" y1="1.5" x2="1.5" y2="8.5" />
                    </svg>
                  </button>
                )}
              </div>
            )
          })}
        </div>

        {tabs.length > 0 && (
          <div className="tab-bar-actions">
            <button
              type="button"
              className="tab-bar-action-btn"
              onClick={e => {
                e.stopPropagation()
                closeAllTabs()
              }}
              title="Закрыть все вкладки"
            >
              Закрыть все
            </button>
          </div>
        )}
      </div>

      {contextMenu.open && contextMenu.tabId && (
        <div
          className="tab-context-menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={e => e.stopPropagation()}
        >
          <button
            type="button"
            className="tab-context-menu-item"
            onClick={() => {
              if (contextMenu.tabId) closeTab(contextMenu.tabId)
              setContextMenu({ open: false, x: 0, y: 0, tabId: null })
            }}
          >
            Закрыть вкладку
          </button>
          <button
            type="button"
            className="tab-context-menu-item"
            onClick={() => {
              if (contextMenu.tabId) closeOtherTabs(contextMenu.tabId)
              setContextMenu({ open: false, x: 0, y: 0, tabId: null })
            }}
          >
            Закрыть другие
          </button>
          <hr className="tab-context-menu-divider" />
          <button
            type="button"
            className="tab-context-menu-item danger"
            onClick={() => {
              closeAllTabs()
              setContextMenu({ open: false, x: 0, y: 0, tabId: null })
            }}
          >
            Закрыть все
          </button>
        </div>
      )}
    </>
  )
}
