import { useServerQuery } from '../ui/useServerQuery'
import { useEffect, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { accountsApi, type Account, type AccountType } from '../../api/accounts'
import { managersApi, requestsApi, workersApi } from '../../api'
import type { RequestListElement } from '../../api'
import { Button, Modal, Select, Table, ConfirmDialog } from '../ui'
import { useEntityModal } from '../../contexts/EntityModalContext'

function message(e: unknown) { return e instanceof Error ? e.message : 'Не удалось сохранить аккаунт. Повторите попытку.' }

export default function AccountDialog({ account: initial, canManage, onClose, onChanged }: {
  account: Account | null; canManage: boolean; onClose: () => void; onChanged: () => void
}) {
  const { open } = useEntityModal()
  const [account, setAccount] = useState(initial)
  const [type, setType] = useState<AccountType>(initial?.type ?? 'worker')
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [shift, setShift] = useState(String(initial?.shiftSalary ?? 0))
  const [hour, setHour] = useState(String(initial?.hourSalary ?? 0))
  const [login, setLogin] = useState(initial?.login ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [key, setKey] = useState('')
  const [keyLoading, setKeyLoading] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [credentialOpen, setCredentialOpen] = useState(false)
  const [linkMode, setLinkMode] = useState(false)
  const [candidates, setCandidates] = useState<{ adminId: number; login: string }[]>([])
  const [candidateId, setCandidateId] = useState('')
  const [requests, setRequests] = useState<RequestListElement[]>([])
  const [requestPage, setRequestPage] = useState(1)
  const [requestTotal, setRequestTotal] = useState(0)
  const [requestsLoading, setRequestsLoading] = useState(false)
  const [requestsError, setRequestsError] = useState('')
  const editable = canManage && !account?.isArchive && !account?.isProtected
  const dirty = name !== (account?.name ?? '') || description !== (account?.description ?? '')
    || shift !== String(account?.shiftSalary ?? 0) || hour !== String(account?.hourSalary ?? 0)
    || login !== (account?.login ?? '') || password !== ''

  const close = () => { if (busy) return; if (dirty && editable) setCloseOpen(true); else onClose() }
  const requestPayload = { page: requestPage, pageEntitiesCount: 10, requestFilter: { managerId: account?.id } }
  useServerQuery({
    queryKey: ['business', 'requests', 'list', requestPayload],
    queryFn: ({ signal }) => requestsApi.getList(requestPayload, signal),
    enabled: account?.type === 'manager',
    onData: r => { setRequests(r.item1); setRequestTotal(r.item2); setRequestsError('') },
    setLoading: setRequestsLoading,
    onError: e => setRequestsError(message(e)),
  })
  const accountQuery = useServerQuery({
    queryKey: ['business', 'accounts', 'detail', account?.type, account?.id],
    queryFn: ({ signal }) => accountsApi.get(account!.type, account!.id, signal),
    enabled: !!account,
    acceptData: !dirty && !busy,
    onData: latest => {
      setAccount(latest); setName(latest.name); setDescription(latest.description)
      setShift(String(latest.shiftSalary ?? 0)); setHour(String(latest.hourSalary ?? 0))
      setLogin(latest.login ?? '')
    },
  })
  useEffect(() => {
    const latest = accountQuery.data
    if (latest && (latest.isArchive || latest.isProtected)) {
      setAccount(latest); setPassword(''); setCredentialOpen(false)
    }
  }, [accountQuery.data])
  useServerQuery({
    queryKey: ['business', 'accounts', 'linkCandidates'],
    queryFn: ({ signal }) => accountsApi.getLinkCandidates(signal),
    enabled: linkMode && credentialOpen,
    onData: setCandidates,
    onError: e => setError(message(e)),
  })

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!editable || busy) return
    setBusy(true); setError('')
    try {
      if (!account) {
        const created = type === 'worker'
          ? await workersApi.addWorker({ name: name.trim(), description, shiftSalary: Number(shift), hourSalary: Number(hour) })
          : await managersApi.add({ name: name.trim(), description, login: login.trim(), password })
        const id = 'workerId' in created ? created.workerId : created.managerId
        const result = await accountsApi.get(type, id)
        setAccount(result); setLogin(result.login ?? ''); setPassword('')
        setName(result.name); setDescription(result.description)
        toast.success('Аккаунт создан')
      } else {
        if (type === 'worker') await workersApi.updateWorker({ id: account.id, name: name.trim(), description, shiftSalary: Number(shift), hourSalary: Number(hour) })
        else await managersApi.update({ id: account.id, name: name.trim(), description })
        const result = await accountsApi.get(type, account.id)
        setAccount(result); setName(result.name); setDescription(result.description)
        toast.success('Аккаунт сохранён')
      }
      onChanged()
    } catch (e) { setError(message(e)) }
    finally { setBusy(false) }
  }

  async function credentials(e: FormEvent) {
    e.preventDefault()
    if (!account || !editable || busy) return
    setBusy(true); setError('')
    try {
      const result = linkMode ? await accountsApi.link(account.id, Number(candidateId))
        : account.adminId ? await accountsApi.updateCredentials(account.id, login.trim(), password || undefined)
          : await accountsApi.createCredentials(account.id, login.trim(), password)
      setAccount(result); setLogin(result.login ?? ''); setPassword(''); setCredentialOpen(false)
      toast.success('Настройки входа сохранены'); onChanged()
    } catch (e) { setError(message(e)) }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!account || !editable || busy) return
    setBusy(true); setError('')
    try {
      if (type === 'worker') await workersApi.deleteWorker(account.id)
      else await managersApi.remove(account.id)
      toast.success('Аккаунт удалён'); onChanged(); onClose()
    } catch (e) { setDeleteOpen(false); setError(message(e)) }
    finally { setBusy(false) }
  }

  async function showKey() {
    if (!account) return
    setKeyLoading(true); setError('')
    try { setKey((await accountsApi.getKey(account.id)).apiKey) }
    catch (e) { setError(message(e)) }
    finally { setKeyLoading(false) }
  }

  return <>
    <Modal open onClose={close} title={account ? account.name : 'Новый аккаунт'} wide>
      <div className="account-dialog">
        {account && <p className="account-caption">{type === 'worker' ? 'Сотрудник' : 'Менеджер'} #{account.id}{account.isArchive ? ' · Удалён' : account.isProtected ? ' · Главный менеджер' : ''}</p>}
        {account?.isArchive && <p className="account-note">Аккаунт удалён. История и существующие назначения сохранены.</p>}
        {error && <p className="account-error" role="alert">{error}</p>}
        <form onSubmit={save} className="account-form">
          {!account && <label>Тип аккаунта<Select value={type} onChange={e => setType(e.target.value as AccountType)} options={[{ value: 'worker', label: 'Сотрудник' }, { value: 'manager', label: 'Менеджер' }]} /></label>}
          <label>Имя<input value={name} onChange={e => setName(e.target.value)} required maxLength={128} readOnly={!editable} autoFocus={!account} /></label>
          <label>Описание<textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={256} rows={3} readOnly={!editable} /></label>
          {type === 'worker' && <div className="account-fields-row">
            <label>За смену, ₽<input type="number" min="0" step="1" required value={shift} onChange={e => setShift(e.target.value)} readOnly={!editable} /></label>
            <label>За час, ₽<input type="number" min="0" step="1" required value={hour} onChange={e => setHour(e.target.value)} readOnly={!editable} /></label>
          </div>}
          {!account && type === 'manager' && <>
            <label>Логин<input value={login} onChange={e => setLogin(e.target.value)} required maxLength={64} autoComplete="off" /></label>
            <label>Начальный пароль<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} maxLength={128} autoComplete="new-password" /></label>
          </>}
          {editable && <div className="account-actions"><Button type="submit" variant="secondary" disabled={busy || (account !== null && !dirty)}>{busy ? 'Сохранение…' : account ? 'Сохранить' : 'Создать аккаунт'}</Button></div>}
        </form>
        {account && type === 'worker' && <section className="account-section">
          <h3>Доступ и история</h3>
          <div className="account-actions account-actions-start">
            <Button variant="ghost" onClick={() => void showKey()} disabled={keyLoading}>{keyLoading ? 'Загрузка…' : 'Показать ключ входа'}</Button>
            <Button variant="ghost" onClick={() => { if (dirty && editable) { setError('Сохраните изменения перед открытием истории.'); return } onClose(); open('workers', account.id, 'Управление аккаунтами') }}>Выезды и заявки</Button>
          </div>
          {key && <label className="account-key">Ключ для мобильного приложения<input readOnly value={key} onFocus={e => e.currentTarget.select()} /></label>}
        </section>}
        {account && type === 'manager' && <>
          <section className="account-section">
            <h3>Вход в приложение</h3>
            <p className="account-caption">{account.login ? `Логин: ${account.login}` : 'Вход не настроен'}{account.isActive === false ? ' · Вход отключён' : ''}</p>
            {editable && !credentialOpen && <div className="account-actions account-actions-start">
              <Button variant="ghost" onClick={() => { setLinkMode(false); setCredentialOpen(true) }}>{account.adminId ? 'Изменить вход' : 'Создать вход'}</Button>
              {!account.adminId && <Button variant="ghost" disabled={busy} onClick={async () => {
                setBusy(true); setError('')
                try { setLinkMode(true); setCredentialOpen(true) }
                catch (e) { setError(message(e)) } finally { setBusy(false) }
              }}>Связать с логином</Button>}
            </div>}
            {editable && credentialOpen && <form className="account-form" onSubmit={credentials}>
              {linkMode ? <label>Учётная запись<Select value={candidateId} onChange={e => setCandidateId(e.target.value)} options={[{ value: '', label: 'Выберите логин' }, ...candidates.map(a => ({ value: String(a.adminId), label: a.login }))]} /></label>
                : <><label>Логин<input value={login} onChange={e => setLogin(e.target.value)} required maxLength={64} autoComplete="off" /></label>
                  <label>{account.adminId ? 'Новый пароль' : 'Начальный пароль'}<input type="password" value={password} onChange={e => setPassword(e.target.value)} required={!account.adminId} minLength={8} maxLength={128} autoComplete="new-password" /></label>
                  <p className="account-caption">{account.adminId ? 'Оставьте пароль пустым, чтобы сохранить текущий. Изменение входа завершит действующие сеансы.' : 'Пароль — от 8 символов.'}</p></>}
              <div className="account-actions"><Button type="button" variant="ghost" disabled={busy} onClick={() => { setCredentialOpen(false); setLogin(account.login ?? ''); setPassword('') }}>Отмена</Button>
                <Button type="submit" variant="secondary" disabled={busy || (linkMode && !candidateId)}>Сохранить вход</Button></div>
            </form>}
          </section>
          <section className="account-section">
            <h3>Заявки менеджера</h3>
            {requestsError ? <p role="alert">{requestsError}</p> : <Table onRowClick={r => open('requests', r.requestId, account.name)} data={requests} keyExtractor={r => r.requestId} emptyMessage={requestsLoading ? 'Загрузка заявок…' : 'Заявок нет'} columns={[
              { key: 'date', label: 'Дата', render: r => new Date(r.date).toLocaleDateString('ru-RU') },
              { key: 'client', label: 'Клиент', render: r => <button className="accounts-name" onClick={e => { e.stopPropagation(); open('requests', r.requestId, account.name) }}>{r.clientName}</button> },
              { key: 'reason', label: 'Причина', render: r => r.reasonRequest },
            ]} />}
            {requestTotal > 10 && <div className="account-actions"><Button variant="ghost" disabled={requestPage === 1 || requestsLoading} onClick={() => setRequestPage(p => p - 1)}>Назад</Button><span>{requestPage} / {Math.ceil(requestTotal / 10)}</span><Button variant="ghost" disabled={requestPage * 10 >= requestTotal || requestsLoading} onClick={() => setRequestPage(p => p + 1)}>Далее</Button></div>}
          </section>
        </>}
        <div className="account-footer">
          {account && editable && <Button variant="ghost" onClick={() => setDeleteOpen(true)} disabled={busy}>Удалить аккаунт</Button>}
          <Button variant="ghost" onClick={close} disabled={busy}>Закрыть</Button>
        </div>
      </div>
    </Modal>
    <Modal open={deleteOpen} onClose={() => { if (!busy) setDeleteOpen(false) }} title="Удалить аккаунт?">
      <p>Доступ к приложению будет закрыт. История и существующие назначения сохранятся.</p>
      <div className="account-actions"><Button variant="ghost" disabled={busy} onClick={() => setDeleteOpen(false)}>Отмена</Button><Button variant="danger" disabled={busy} onClick={() => void remove()}>{busy ? 'Удаление…' : 'Удалить аккаунт'}</Button></div>
    </Modal>
    <ConfirmDialog open={closeOpen} title="Несохранённые изменения" message="Закрыть карточку без сохранения?" cancelText="Продолжить редактирование" discardText="Закрыть без сохранения" onCancel={() => setCloseOpen(false)} onDiscard={onClose} />
  </>
}
