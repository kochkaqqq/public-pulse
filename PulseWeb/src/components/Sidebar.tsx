import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTheme } from '../contexts/ThemeContext'
import { useAuth } from '../contexts/AuthContext'
import { useTabs } from '../contexts/TabsContext'
import './Sidebar.css'

// Linear Monochrome SVG Icons (stroke: 1.8px)
const DashboardIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
  </svg>
)

const PlanIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
)

const TasksIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
  </svg>
)

const ClientsIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
)

const MaintenanceIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  </svg>
)

const RequestsIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
    <polyline points="10 9 9 9 8 9" />
  </svg>
)

const ExperiencesIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13" rx="2" />
    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
    <circle cx="5.5" cy="18.5" r="2.5" />
    <circle cx="18.5" cy="18.5" r="2.5" />
  </svg>
)

const ChecklistIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 11 12 14 22 4" />
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </svg>
)

const WorkersIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
)

const MessagesIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
)

const AnalyticsIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10" />
    <line x1="12" y1="20" x2="12" y2="4" />
    <line x1="6" y1="20" x2="6" y2="14" />
  </svg>
)

const SettingsIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
)

const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
)

const SunIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="5" />
    <line x1="12" y1="1" x2="12" y2="3" />
    <line x1="12" y1="21" x2="12" y2="23" />
    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
    <line x1="1" y1="12" x2="3" y2="12" />
    <line x1="21" y1="12" x2="23" y2="12" />
    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
  </svg>
)

const MoonIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
)

const LogoutIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
)

const CollapseIcon = ({ collapsed }: { collapsed: boolean }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ transform: collapsed ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
  >
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <line x1="9" y1="3" x2="9" y2="21" />
    <polyline points="15 15 12 12 15 9" />
  </svg>
)

const ChevronDownIcon = ({ open }: { open: boolean }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
  >
    <polyline points="6 9 12 15 18 9" />
  </svg>
)

const menuItems = [
  { label: 'Дашборд', icon: DashboardIcon, path: '/' },
  { label: 'План', icon: PlanIcon, path: '/plan' },
  { label: 'Чаты', icon: MessagesIcon, path: '/chats' },
  { label: 'Задачи менеджеру', icon: TasksIcon, path: '/manager-tasks' },
  { label: 'Клиенты', icon: ClientsIcon, path: '/clients' },
  { label: 'Плановое обслуживание', icon: MaintenanceIcon, path: '/planned-maintenance' },
  { label: 'Заявки', icon: RequestsIcon, path: '/requests' },
  { label: 'Выезды', icon: ExperiencesIcon, path: '/experiences' },
  { label: 'Шаблоны чеклистов', icon: ChecklistIcon, path: '/checklists' },
  { label: 'Управление аккаунтами', icon: WorkersIcon, path: '/workers' },
  { label: 'Запросы клиентов', icon: MessagesIcon, path: '/client-messages' },
  { label: 'Настройки', icon: SettingsIcon, path: '/settings' },
]

const statsSubItems = [
  { label: 'По сотрудникам', path: '/statistics/workers' },
  { label: 'По клиентам', path: '/statistics/clients' },
  { label: 'Расчёт зарплаты', path: '/salary' },
]

export default function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()
  const { user, logout } = useAuth()
  const { openTab, activeTabId } = useTabs()

  const isActive = (path: string) => {
    if (activeTabId) {
      if (path === '/') return activeTabId === '/'
      return activeTabId === path || activeTabId.startsWith(path + '/')
    }
    return false
  }

  const isStatsActive = statsSubItems.some(s => isActive(s.path))

  const handleNavClick = (path: string, label: string) => {
    openTab(path, label)
    setMobileOpen(false)
  }

  return (
    <>
      <button className="hamburger" onClick={() => setMobileOpen(v => !v)} aria-label="Открыть меню">
        <span />
        <span />
        <span />
      </button>

      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-header">
          <div className="logo-wrap" onClick={() => handleNavClick('/', 'Дашборд')}>
            <span className="logo-dot" />
            <h2 className="logo">{collapsed ? 'P' : 'Pulse'}</h2>
          </div>
          <button
            className="collapse-btn"
            onClick={() => setCollapsed(v => !v)}
            aria-label={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
            title={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
          >
            <CollapseIcon collapsed={collapsed} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {menuItems.map(item => {
            const IconComponent = item.icon
            const active = isActive(item.path)
            return (
              <button
                key={item.label}
                className={`nav-item ${active ? 'active' : ''}`}
                onClick={() => handleNavClick(item.path, item.label)}
                title={collapsed ? item.label : undefined}
              >
                <span className="nav-icon">
                  <IconComponent />
                </span>
                <span className="nav-label">{item.label}</span>
              </button>
            )
          })}

          {/* Statistics expandable */}
          <div className="nav-group">
            <button
              className={`nav-item nav-group-toggle ${isStatsActive ? 'active' : ''}`}
              onClick={() => setStatsOpen(v => !v)}
              title={collapsed ? 'Статистика' : undefined}
            >
              <span className="nav-icon">
                <AnalyticsIcon />
              </span>
              <span className="nav-label">Статистика</span>
              <span className="nav-chevron">
                <ChevronDownIcon open={statsOpen} />
              </span>
            </button>
            {statsOpen && (
              <div className="nav-sub">
                {statsSubItems.map(sub => (
                  <button
                    key={sub.label}
                    className={`nav-item nav-sub-item ${isActive(sub.path) ? 'active' : ''}`}
                    onClick={() => handleNavClick(sub.path, sub.label)}
                  >
                    <span className="nav-sub-dot" />
                    <span className="nav-label">{sub.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        <div className="sidebar-footer">
          {user?.roles.includes('SuperAdmin') && (
            <button
              className={`nav-item ${isActive('/developer-tickets') ? 'active' : ''}`}
              onClick={() => handleNavClick('/developer-tickets', 'Сообщение разработчику')}
              aria-label="Сообщение разработчику"
              title={collapsed ? 'Сообщение разработчику' : undefined}
            >
              <span className="nav-icon"><MessagesIcon /></span>
              <span className="nav-label">Сообщение разработчику</span>
            </button>
          )}
          <button
            className="sidebar-add-btn"
            onClick={() => handleNavClick('/new-entity', 'Новая сущность')}
            title={collapsed ? 'Новая сущность' : undefined}
          >
            <span className="nav-icon">
              <PlusIcon />
            </span>
            <span className="nav-label">Новая сущность</span>
          </button>
          <hr className="sidebar-footer-sep" />
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            title={collapsed ? (theme === 'light' ? 'Тёмная тема' : 'Светлая тема') : undefined}
          >
            <span className="nav-icon">
              {theme === 'light' ? <MoonIcon /> : <SunIcon />}
            </span>
            <span className="nav-label">{theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}</span>
          </button>
          <button
            className="logout-btn"
            onClick={() => { logout(); navigate('/login', { replace: true }) }}
            title={collapsed ? `Выйти (${user?.login})` : undefined}
          >
            <span className="nav-icon">
              <LogoutIcon />
            </span>
            <span className="nav-label">Выйти ({user?.login})</span>
          </button>
        </div>
      </aside>

      {mobileOpen && <div className="overlay" onClick={() => setMobileOpen(false)} />}
    </>
  )
}
