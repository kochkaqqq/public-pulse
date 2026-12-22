import { useBusinessData } from '../queries/useBusinessData'
import { businessKey } from '../queries/keys'
import { useEffect, useState } from 'react'
import { accountsApi, type Account, type AccountListQuery } from '../api/accounts'
import { Button, Select, Table } from '../components/ui'
import type { Column } from '../components/ui/Table'
import { useAuth } from '../contexts/AuthContext'
import AccountDialog from '../components/accounts/AccountDialog'
import './AccountsPage.css'

export default function AccountsPage() {
  const { user } = useAuth()
  const canManage = !!user?.roles.includes('SuperAdmin')
  const canRead = canManage || !!user?.roles.includes('Admin')
  const [query, setQuery] = useState<AccountListQuery>({ type: 'all', status: 'active', search: '', page: 1, pageSize: 25 })
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Account | 'new' | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(q => ({ ...q, search, page: 1 })), 250)
    return () => clearTimeout(timer)
  }, [search])

  const { data: result, loading, error: loadError, refetch: load } = useBusinessData(
    businessKey('accounts', 'list', query), ({ signal }) => accountsApi.getList(query, signal), { items: [] as Account[], totalCount: 0 }, canRead)
  const items = result.items, total = result.totalCount
  const error = loadError?.message || ''
  useEffect(() => {
    if (!loading && total > 0) {
      const last = Math.max(1, Math.ceil(total / query.pageSize))
      if (query.page > last) setQuery(q => ({ ...q, page: last }))
    }
  }, [loading, total, query.pageSize, query.page])
  const openAccount = (item: Account) => { setSelected(item) }


  const columns: Column<Account>[] = [
    { key: 'name', label: 'Имя', render: a => <button className="accounts-name" onClick={e => { e.stopPropagation(); void openAccount(a) }}>{a.name}</button> },
    { key: 'type', label: 'Тип', render: a => a.type === 'worker' ? 'Сотрудник' : 'Менеджер' },
    { key: 'description', label: 'Описание', render: a => <span className="accounts-description">{a.description || '—'}</span>, hideOnMobile: true },
    { key: 'login', label: 'Логин', render: a => a.type === 'worker' ? 'Вход по ключу' : a.login || 'Не настроен', hideOnMobile: true },
    { key: 'status', label: 'Статус', render: a => <span className="accounts-status">{a.isArchive ? 'Удалён' : a.isActive === false ? 'Вход отключён' : 'Активен'}</span> },
  ]
  if (!canRead) return <div className="accounts-page">Раздел доступен менеджерам.</div>

  return <div className="accounts-page">
    <div className="accounts-heading">
      <h1>Управление аккаунтами</h1>
      {canManage && <Button variant="secondary" onClick={() => setSelected('new')}>Добавить аккаунт</Button>}
    </div>
    <div className="accounts-toolbar">
      <label className="accounts-search"><span className="accounts-label">Поиск</span>
        <input type="search" className="search-input" placeholder="Имя, описание или логин" value={search} onChange={e => setSearch(e.target.value)} />
      </label>
      <label><span className="accounts-label">Тип аккаунта</span>
        <Select value={query.type} onChange={e => setQuery(q => ({ ...q, type: e.target.value as AccountListQuery['type'], page: 1 }))}
          options={[{ value: 'all', label: 'Все типы' }, { value: 'worker', label: 'Сотрудники' }, { value: 'manager', label: 'Менеджеры' }]} />
      </label>
      <label><span className="accounts-label">Статус</span>
        <Select value={query.status} onChange={e => setQuery(q => ({ ...q, status: e.target.value as AccountListQuery['status'], page: 1 }))}
          options={[{ value: 'active', label: 'Активные' }, { value: 'archived', label: 'Удалённые' }, { value: 'all', label: 'Все аккаунты' }]} />
      </label>
    </div>
    <div className="accounts-list" aria-busy={loading}>
      <div className="accounts-pagination">
        <span role="status">{loading ? 'Загрузка…' : total ? `${(query.page - 1) * query.pageSize + 1}–${Math.min(query.page * query.pageSize, total)} из ${total}` : '0 аккаунтов'}</span>
        <div>
          <Select aria-label="Аккаунтов на странице" value={String(query.pageSize)} options={[10, 25, 50, 100].map(n => ({ value: String(n), label: String(n) }))}
            onChange={e => setQuery(q => ({ ...q, pageSize: Number(e.target.value), page: 1 }))} />
          <Button variant="ghost" aria-label="Предыдущая страница" disabled={query.page === 1 || loading} onClick={() => setQuery(q => ({ ...q, page: q.page - 1 }))}>←</Button>
          <span>{query.page} / {Math.max(1, Math.ceil(total / query.pageSize))}</span>
          <Button variant="ghost" aria-label="Следующая страница" disabled={query.page * query.pageSize >= total || loading} onClick={() => setQuery(q => ({ ...q, page: q.page + 1 }))}>→</Button>
        </div>
      </div>
      {error ? <div className="accounts-empty" role="alert"><p>{error}</p><Button variant="secondary" onClick={() => void load()}>Повторить загрузку</Button></div>
        : <Table onRowClick={a => void openAccount(a)} columns={columns} data={items} keyExtractor={a => `${a.type}:${a.id}`} emptyMessage={loading ? 'Загрузка аккаунтов…' : 'Аккаунты не найдены. Измените поиск или фильтры.'} />}
    </div>
    {selected && <AccountDialog key={selected === 'new' ? 'new' : `${selected.type}:${selected.id}`} account={selected === 'new' ? null : selected}
      canManage={canManage} onClose={() => setSelected(null)} onChanged={() => void load()} />}
  </div>
}
