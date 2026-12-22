// UI contract tests with isolated API fixtures. Backend behavior is covered by
// PulseApi.Accounts.Tests against PostgreSQL; no application data is used here.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs/promises')

const base = process.env.PULSE_WEB_TEST_URL || 'http://127.0.0.1:5177'
const output = path.resolve(__dirname, '../test-results/accounts-smoke')
const roleClaim = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'
const nameClaim = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'
const jwt = role => ['test', Buffer.from(JSON.stringify({ adminId: 1, [nameClaim]: 'test', [roleClaim]: role, exp: 4102444800 })).toString('base64url'), 'test'].join('.')

async function fixture(browser, role = 'SuperAdmin', width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: 1000 } })
  await context.addInitScript(token => { localStorage.setItem('access_token', token); localStorage.setItem('refresh_token', 'fixture'); localStorage.removeItem('pulse_open_tabs_v1') }, jwt(role))
  const accounts = [
    { type: 'worker', id: 37, name: 'Алексей Иванов', description: 'Сервисная бригада', isArchive: false, adminId: 4, login: null, isActive: true, shiftSalary: 3000, hourSalary: 400, isProtected: false },
    { type: 'manager', id: 1, name: 'Мария Петрова', description: 'Работа с заявками', isArchive: false, adminId: 5, login: 'm.petrova', isActive: true, shiftSalary: null, hourSalary: null, isProtected: false },
    { type: 'worker', id: 38, name: 'Сергей Соколов', description: 'История работ', isArchive: true, adminId: 6, login: null, isActive: false, shiftSalary: 2500, hourSalary: 350, isProtected: false },
  ]
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', async route => {
    const u = new URL(route.request().url()), p = u.pathname, method = route.request().method()
    const json = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    if (p.startsWith('/hubs/')) return route.abort()
    if (p === '/Accounts' && method === 'GET') {
      let list = accounts.filter(a => u.searchParams.get('status') === 'all' || a.isArchive === (u.searchParams.get('status') === 'archived'))
      if (u.searchParams.get('type') !== 'all') list = list.filter(a => a.type === u.searchParams.get('type'))
      const search = (u.searchParams.get('search') || '').toLowerCase()
      list = list.filter(a => [a.name, a.description, a.login].some(s => (s || '').toLowerCase().includes(search)))
      return json({ items: list, totalCount: list.length })
    }
    if (/^\/Accounts\/(worker|manager)\/\d+$/.test(p)) {
      const [, , type, id] = p.split('/')
      return json(accounts.find(a => a.type === type && a.id === Number(id)))
    }
    if (/^\/Workers\/\d+\/ApiKey$/.test(p)) return json({ apiKey: 'test-worker-key-for-mobile' })
    if (p === '/Requests/GetList') return json({ item1: [], item2: 0 })
    if (p === '/Managers/AddManager') {
      const data = route.request().postDataJSON(), id = 10
      accounts.push({ ...data, id, type: 'manager', adminId: 10, isArchive: false, isActive: true, isProtected: false, shiftSalary: null, hourSalary: null })
      return json({ managerId: id })
    }
    if (p === '/Workers/AddWorker') {
      const data = route.request().postDataJSON(), id = 40
      accounts.push({ ...data, id, type: 'worker', adminId: null, login: null, isArchive: false, isActive: null, isProtected: false })
      return json({ workerId: id })
    }
    if (p === '/Managers/UpdateManager' || p === '/Workers/UpdateWorker') {
      const data = route.request().postDataJSON(), type = p.startsWith('/Managers') ? 'manager' : 'worker'
      const item = accounts.find(a => a.type === type && a.id === data.id)
      Object.assign(item, data)
      return json(item)
    }
    if (p === '/Managers/DeleteManager' || p === '/Workers/DeleteWorker') {
      const type = p.startsWith('/Managers') ? 'manager' : 'worker'
      accounts.find(a => a.type === type && a.id === Number(u.searchParams.get('id'))).isArchive = true
      return json({})
    }
    if (p === '/Accounts/LinkCandidates') return json([{ adminId: 90, login: 'existing.manager' }])
    if (/^\/Managers\/\d+\/(Credentials|LinkAccount)$/.test(p)) {
      const item = accounts.find(a => a.type === 'manager' && a.id === Number(p.split('/')[2]))
      const data = route.request().postDataJSON()
      Object.assign(item, { adminId: data.adminId || 99, login: data.login || 'existing.manager' })
      return json(item)
    }
    return route.continue()
  })
  await page.goto(`${base}/workers`)
  try { await page.getByRole('button', { name: 'Алексей Иванов', exact: true }).waitFor() }
  catch (e) {
    await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true })
    console.error('UI state:', await page.locator('body').innerText(), errors)
    throw e
  }
  return { page, context, accounts, errors }
}

async function main() {
  await fs.mkdir(output, { recursive: true })
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true })
  try {
    const { page, context, accounts, errors } = await fixture(browser)
    await page.screenshot({ path: path.join(output, 'accounts-desktop.png'), fullPage: true })
    await page.getByRole('button', { name: 'Добавить аккаунт' }).click()
    let dialog = page.getByRole('dialog', { name: 'Новый аккаунт', exact: true })
    await dialog.getByLabel('Тип аккаунта').selectOption('manager')
    await dialog.getByLabel('Имя', { exact: true }).fill('Новый менеджер')
    await dialog.getByLabel('Описание', { exact: true }).fill('Новые заявки')
    await dialog.getByLabel('Логин', { exact: true }).fill('new.manager')
    await dialog.getByLabel('Начальный пароль').fill('password123')
    await dialog.getByRole('button', { name: 'Создать аккаунт', exact: true }).click()
    await page.getByRole('dialog', { name: 'Новый менеджер', exact: true }).waitFor()
    await page.getByRole('dialog', { name: 'Новый менеджер', exact: true }).getByRole('button', { name: 'Закрыть', exact: true }).last().click()
    await page.getByRole('button', { name: 'Новый менеджер', exact: true }).click()
    dialog = page.getByRole('dialog', { name: 'Новый менеджер', exact: true })
    await dialog.getByLabel('Имя', { exact: true }).fill('Новый менеджер после изменения')
    await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click()
    dialog = page.getByRole('dialog', { name: 'Новый менеджер после изменения', exact: true })
    await dialog.getByRole('button', { name: 'Удалить аккаунт', exact: true }).click()
    await page.getByRole('dialog', { name: 'Удалить аккаунт?', exact: true }).getByRole('button', { name: 'Удалить аккаунт', exact: true }).click()
    await page.getByRole('dialog', { name: 'Удалить аккаунт?', exact: true }).waitFor({ state: 'hidden' })
    assert.equal(accounts.find(a => a.id === 10).isArchive, true)
    await page.getByLabel('Статус').selectOption('archived')
    await page.getByRole('button', { name: 'Сергей Соколов', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Сергей Соколов', exact: true }).click()
    dialog = page.getByRole('dialog', { name: 'Сергей Соколов', exact: true })
    await dialog.waitFor()
    assert.equal(await dialog.getByLabel('Имя', { exact: true }).getAttribute('readonly'), '')
    assert.equal(await dialog.getByRole('button', { name: 'Сохранить', exact: true }).count(), 0)
    assert.equal(await dialog.getByRole('button', { name: 'Удалить аккаунт', exact: true }).count(), 0)
    await page.screenshot({ path: path.join(output, 'accounts-archived.png'), fullPage: true })
    assert.deepEqual(errors, [])
    await context.close()

    const read = await fixture(browser, 'Admin')
    assert.equal(await read.page.getByRole('button', { name: 'Добавить аккаунт' }).count(), 0)
    await read.page.getByRole('button', { name: 'Алексей Иванов', exact: true }).click()
    dialog = read.page.getByRole('dialog', { name: 'Алексей Иванов', exact: true })
    assert.equal(await dialog.getByLabel('Имя', { exact: true }).getAttribute('readonly'), '')
    assert.equal(await dialog.getByRole('button', { name: 'Удалить аккаунт', exact: true }).count(), 0)
    await dialog.getByRole('button', { name: 'Показать ключ входа' }).click()
    await dialog.getByLabel('Ключ для мобильного приложения').waitFor()
    assert.equal(await dialog.getByLabel('Ключ для мобильного приложения').inputValue(), 'test-worker-key-for-mobile')
    assert.deepEqual(read.errors, [])
    await read.page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await read.page.getByRole('button', { name: 'Тёмная тема', exact: true }).click()
    await read.page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await read.page.screenshot({ path: path.join(output, 'accounts-dark.png'), fullPage: true })
    await read.context.close()

    const narrow = await fixture(browser, 'SuperAdmin', 390)
    assert.ok(await narrow.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Page overflows mobile viewport')
    await narrow.page.screenshot({ path: path.join(output, 'accounts-mobile.png'), fullPage: true })
    await narrow.page.getByRole('button', { name: 'Добавить аккаунт' }).click()
    await narrow.page.getByRole('dialog', { name: 'Новый аккаунт', exact: true }).getByLabel('Имя', { exact: true }).fill('Новый сотрудник')
    await narrow.page.getByRole('dialog', { name: 'Новый аккаунт', exact: true }).getByRole('button', { name: 'Создать аккаунт', exact: true }).click()
    await narrow.page.getByRole('dialog', { name: 'Новый сотрудник', exact: true }).waitFor()
    assert.deepEqual(narrow.errors, [])
    await narrow.context.close()
    console.log('PASS: manager creation/edit/archive, archived read-only, Admin read-only and key access, employee creation, mobile layout.')
  } finally { await browser.close() }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
