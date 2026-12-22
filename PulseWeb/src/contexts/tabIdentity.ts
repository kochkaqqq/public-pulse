export const isChatPath = (path: string) => {
  const route = path.split('?')[0]
  return route === '/chats' || route.startsWith('/chats/')
}

export const tabIdForPath = (path: string) => isChatPath(path) ? '/chats' : path

// Restore older sessions that stored each conversation as a separate workspace tab.
export function restoreChatTabs<T extends { id: string; path: string; title: string }>(tabs: T[], active: string | null) {
  const chatTabs = tabs.filter(tab => isChatPath(tab.path))
  const selected = chatTabs.find(tab => tab.id === active) ?? chatTabs.at(-1)
  let added = false
  const normalized = tabs.flatMap(tab => {
    if (!isChatPath(tab.path)) return [tab]
    if (added || !selected) return []
    added = true
    return [{ ...selected, id: '/chats', title: 'Чаты' }]
  })
  const activeId = chatTabs.some(tab => tab.id === active) ? '/chats' : active
  return { tabs: normalized, activeTabId: normalized.some(tab => tab.id === activeId) ? activeId : normalized[0]?.id ?? null }
}
