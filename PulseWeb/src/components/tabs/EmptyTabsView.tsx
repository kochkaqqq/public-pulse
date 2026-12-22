import React from 'react'
import { useTabs } from '../../contexts/TabsContext'
import './EmptyTabsView.css'

interface SectionCard {
  title: string
  description: string
  path: string
}

const SECTIONS: SectionCard[] = [
  {
    title: 'План',
    description: 'Оперативный план работ и распределение выездов',
    path: '/plan',
  },
  {
    title: 'Задачи менеджеру',
    description: 'Поручения, контроль дедлайнов и закрытие заявок',
    path: '/manager-tasks',
  },
  {
    title: 'Выезды',
    description: 'Журнал выездных работ, отчёты и акты',
    path: '/experiences',
  },
  {
    title: 'Заявки',
    description: 'Текущие заявки от клиентов и их статус',
    path: '/requests',
  },
  {
    title: 'Клиенты',
    description: 'База контрагентов, объекты и контакты',
    path: '/clients',
  },
  {
    title: 'Плановое обслуживание',
    description: 'Графики и регламенты периодического ТО',
    path: '/planned-maintenance',
  },
  {
    title: 'Шаблоны чеклистов',
    description: 'Формы и чек-листы для выездных сотрудников',
    path: '/checklists',
  },
  {
    title: 'Управление аккаунтами',
    description: 'Специалисты, графики и назначенные роли',
    path: '/workers',
  },
  {
    title: 'Статистика',
    description: 'Аналитика по выработке, сотрудникам и клиентам',
    path: '/statistics/workers',
  },
  {
    title: 'Настройки',
    description: 'Конфигурация системы и профиль',
    path: '/settings',
  },
]

export const EmptyTabsView: React.FC = () => {
  const { openTab } = useTabs()

  return (
    <div className="empty-tabs-container">
      <div className="empty-tabs-header">
        <h2 className="empty-tabs-title">Рабочая область</h2>
        <p className="empty-tabs-subtitle">
          Нет открытых вкладок. Выберите раздел из меню или нажмите на карточку ниже.
        </p>
      </div>

      <div className="empty-tabs-grid">
        {SECTIONS.map(item => (
          <button
            key={item.path}
            type="button"
            className="empty-tab-card"
            onClick={() => openTab(item.path, item.title)}
          >
            <div className="empty-tab-card-content">
              <span className="empty-tab-card-title">{item.title}</span>
              <span className="empty-tab-card-desc">{item.description}</span>
            </div>
            <span className="empty-tab-card-arrow">→</span>
          </button>
        ))}
      </div>
    </div>
  )
}
