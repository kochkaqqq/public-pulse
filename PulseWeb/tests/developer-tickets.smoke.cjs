const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')

const base = process.env.PULSE_WEB_TEST_URL || 'http://127.0.0.1:5177'
const route = '/developer-tickets'
const title = 'Сообщение разработчику'
const jwt = role => ['test', Buffer.from(JSON.stringify({
  adminId: 1,
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name': 'fixture',
  'http://schemas.microsoft.com/ws/2008/06/identity/claims/role': role,
  exp: 4102444800,
})).toString('base64url'), 'test'].join('.')

async function fixture(browser, { role = 'SuperAdmin', width = 1440, theme = 'light' } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  await context.addInitScript(({ token, theme }) => {
    localStorage.setItem('access_token', token)
    localStorage.setItem('refresh_token', 'fixture')
    localStorage.setItem('theme', theme)
  }, { token: jwt(role), theme })

  const tickets = [
    { id: 4, title: 'Ожидающий тикет', description: 'Проверка исправления', priority: 'urgent', developerComment: 'Готово', status: 'waitingApprove' },
    { id: 3, title: 'Новая задача', description: 'Подробности', priority: 'moderate', developerComment: '', status: 'open' },
    { id: 2, title: 'Предыдущая задача', description: '', priority: 'planned', developerComment: '', status: 'open' },
    { id: 1, title: 'Завершённый тикет', description: 'История изменений', priority: 'planned', developerComment: 'Исправлено', status: 'Archive' },
  ]
  let requests = 0
  let failCreate = false
  const page = await context.newPage()
  await page.route('**/hubs/**', request => request.abort())
  await page.route(/\/DeveloperTickets(?:\/\d+(?:\/archive)?)?$/, async request => {
    requests++
    const [, , id, action] = new URL(request.request().url()).pathname.split('/')
    const method = request.request().method()
    const json = (data, status = 200) => request.fulfill({ json: data, status })
    if (!id && method === 'GET') return json(tickets)
    if (!id && method === 'POST') {
      if (failCreate) {
        failCreate = false
        return json({ message: 'Ошибка сохранения' }, 500)
      }
      const ticket = { ...request.request().postDataJSON(), id: 5, developerComment: '', status: 'open' }
      tickets.unshift(ticket)
      return json(ticket, 201)
    }
    const ticket = tickets.find(item => item.id === Number(id))
    if (method === 'GET') return json(ticket)
    if (action === 'archive') ticket.status = 'Archive'
    if (method === 'PUT') Object.assign(ticket, request.request().postDataJSON(), { status: 'open' })
    return request.fulfill({ status: 204 })
  })
  await page.goto(`${base}${route}`)
  return { context, page, tickets, requests: () => requests, failNextCreate: () => { failCreate = true } }
}

async function verifyDesktop(browser) {
  const { context, page, tickets, failNextCreate } = await fixture(browser)
  try {
    const menu = page.locator('.sidebar-footer').getByRole('button', { name: title, exact: true })
    await menu.waitFor()
    assert.match(await menu.evaluate(button => button.nextElementSibling?.textContent), /Новая сущность/)
    const groups = page.locator('.developer-tickets-group')
    await groups.last().waitFor()
    assert.deepEqual((await groups.locator('summary').allTextContents()).map(text => text.replace(/\s+\d+$/, '')),
      ['Ждут подтверждения', 'Открытые', 'Архивные'])
    assert.deepEqual(await groups.nth(1).locator('li button span:first-child').allTextContents(),
      ['Новая задача', 'Предыдущая задача'])
    assert.equal(await groups.locator('xpath=self::*[@open]').count(), 3)

    const waiting = groups.first()
    await waiting.locator('summary').press('Enter')
    assert.equal(await waiting.getByRole('button').count(), 0)
    assert.equal(await groups.nth(1).getByRole('button').count(), 2)
    const search = page.getByRole('searchbox', { name: 'Поиск тикетов' })
    await search.fill('ИСТОРИЯ')
    await groups.last().getByRole('button', { name: /Завершённый тикет/ }).waitFor()
    assert.equal(await groups.nth(1).getByRole('button').count(), 0)
    assert.equal(await waiting.getAttribute('open'), null)
    await search.fill('НОВАЯ ЗАДАЧА')
    assert.equal(await groups.nth(1).getByRole('button').count(), 1)
    await search.clear()

    const create = page.getByRole('button', { name: 'Создать тикет' })
    await create.click()
    let dialog = page.getByRole('dialog', { name: 'Новый тикет' })
    await dialog.getByRole('button', { name: 'Закрыть' }).waitFor()
    assert.equal(await dialog.getByRole('button', { name: 'Закрыть' }).evaluate(el => el === document.activeElement), true)
    const submit = dialog.getByRole('button', { name: 'Создать', exact: true })
    await dialog.getByLabel('Заголовок').fill('  ')
    await dialog.getByLabel('Приоритет').selectOption('urgent')
    await submit.click()
    await dialog.getByText('Введите заголовок.').waitFor()
    await dialog.getByLabel('Заголовок').fill('Новый тикет из формы')
    failNextCreate()
    await submit.click()
    await dialog.getByText('Ошибка сохранения').waitFor()
    assert.equal(await dialog.getByLabel('Заголовок').inputValue(), 'Новый тикет из формы')
    await submit.click()
    await dialog.waitFor({ state: 'hidden' })
    await groups.nth(1).getByRole('button', { name: /Новый тикет из формы/ }).waitFor()

    await waiting.locator('summary').click()
    await waiting.getByRole('button', { name: /Ожидающий тикет/ }).click()
    dialog = page.getByRole('dialog', { name: 'Тикет', exact: true })
    const comment = dialog.getByLabel('Комментарий разработчика')
    assert.equal(await comment.inputValue(), 'Готово')
    assert.equal(await comment.getAttribute('readonly'), '')
    await dialog.getByLabel('Заголовок').fill('Ожидающий тикет с правкой')
    await dialog.getByRole('button', { name: 'Сохранить' }).click()
    const edited = groups.nth(1).getByRole('button', { name: /Ожидающий тикет с правкой/ })
    await edited.click()
    assert.equal(await comment.inputValue(), 'Готово')
    await dialog.getByRole('button', { name: 'В архив' }).click()
    await page.getByRole('dialog', { name: 'Отправить тикет в архив?' }).getByRole('button', { name: 'В архив' }).click()
    await groups.last().getByRole('button', { name: /Ожидающий тикет с правкой/ }).click()
    assert.equal(await dialog.getByLabel('Заголовок').getAttribute('readonly'), '')
    assert.equal(await dialog.getByRole('button', { name: 'Сохранить' }).count(), 0)
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })

    tickets[0].status = 'waitingApprove'
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await waiting.getByRole('button', { name: /Новый тикет из формы/ }).waitFor()
    await page.locator('.sidebar-footer').getByRole('button', { name: 'Новая сущность' }).click()
    await page.waitForURL('**/new-entity')
    tickets[0].status = 'open'
    await menu.click()
    await groups.nth(1).getByRole('button', { name: /Новый тикет из формы/ }).waitFor()
  } finally {
    await context.close()
  }
}

async function verifyAccessAndMobile(browser) {
  const admin = await fixture(browser, { role: 'Admin' })
  try {
    await admin.page.getByText('Раздел доступен только SuperAdmin.').waitFor()
    assert.equal(await admin.page.locator('.sidebar-footer').getByRole('button', { name: title }).count(), 0)
    await admin.page.reload()
    await admin.page.getByText('Раздел доступен только SuperAdmin.').waitFor()
    assert.equal(admin.requests(), 0)
  } finally {
    await admin.context.close()
  }

  const { context, page } = await fixture(browser, { width: 390, theme: 'dark' })
  try {
    await page.locator('.developer-tickets-group').last().waitFor()
    await page.getByRole('button', { name: 'Создать тикет' }).click()
    await page.getByRole('dialog', { name: 'Новый тикет' }).waitFor()
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  } finally {
    await context.close()
  }
}

;(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true })
  try {
    await verifyDesktop(browser)
    await verifyAccessAndMobile(browser)
    console.log('Developer ticket browser smoke passed')
  } finally {
    await browser.close()
  }
})().catch(error => { console.error(error); process.exitCode = 1 })
