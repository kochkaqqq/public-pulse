// Isolated HTTP + SignalR protocol fixtures. No request reaches application data.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')

const base = process.env.PULSE_WEB_TEST_URL || 'http://127.0.0.1:5178'
const output = process.env.PULSE_WEB_TEST_OUTPUT || path.resolve(__dirname, '../test-results/realtime-smoke')
const separator = '\x1e'
const roleClaim = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'
const nameClaim = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'
const token = ['test', Buffer.from(JSON.stringify({ adminId: 1, [nameClaim]: 'fixture', [roleClaim]: 'SuperAdmin', exp: 4102444800 })).toString('base64url'), 'test'].join('.')

async function until(read, message, timeout = 12000) {
  const deadline = Date.now() + timeout
  let last
  do {
    last = await read()
    if (last) return last
    await new Promise(resolve => setTimeout(resolve, 40))
  } while (Date.now() < deadline)
  throw new Error(`${message}; last value: ${JSON.stringify(last)}`)
}

async function fixture(browser, initialUrl = '/requests', paginated = false) {
  const context = await browser.newContext({ viewport: { width: 1440, height: paginated ? 680 : 1000 } })
  await context.tracing.start({ screenshots: true, snapshots: true })
  await context.addInitScript(token => {
    localStorage.setItem('access_token', token)
    localStorage.setItem('refresh_token', 'isolated-fixture')
    window.__fixtureDocumentId = crypto.randomUUID()
  }, token)
  const client = { clientId: 7, name: 'Клиент фикстура', address: 'Тестовый адрес', contact: '', email: '', phone: '', internalInfo: '', additionalInfo: '', parentId: null, parent: null, children: [] }
  const request = {
    requestId: 42, client: { clientId: 7, name: client.name }, date: '2026-10-28T00:00:00',
    reasonRequest: 'Заявка исходная', necessaryFunds: '', manager: { managerId: 1, name: 'Менеджер фикстура', description: '', isArchive: false },
    internalInfo: '', status: 3, actFilePath: '', workResultType: 0, documentId: null, document: null,
    isFileAttached: false, files: [], parentId: null, parent: null, requestType: 0,
  }
  const experiences = Array.from({ length: 30 }, (_, index) => ({
    experienceId: index + 101, requestId: 42, clientId: 7, clientName: client.name,
    reasonRequest: request.reasonRequest, date: '2026-10-28', startTime: '2026-10-28T09:00:00',
    workPlan: `Выезд фикстура ${String(index + 1).padStart(2, '0')}`, reportState: 0, workerList: 'Сотрудник фикстура',
    doneWork: '', usedMaterials: '',
  }))
  const clients = paginated ? experiences.map((_, index) => ({ ...client, clientId: index + 1, name: `Клиент ${index + 1}` })) : [client]
  const requests = paginated ? experiences.map((_, index) => ({ ...request, requestId: index + 1, reasonRequest: `Заявка ${index + 1}` })) : [request]
  const state = { client, request, experiences, deleted: false, listReads: [], clientReads: [], experienceReads: [], writes: [], unexpected: [], negotiateCount: 0 }
  const paginate = (rows, page, size) => ({ item1: rows.slice((page - 1) * size, page * size), item2: rows.length })
  const errors = []
  const connections = new Set()
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => errors.push(error.message))
  await page.routeWebSocket(/\/hubs\/pulse(?:\?|$)/, socket => {
    let ready = false
    socket.onMessage(raw => {
      for (const frame of String(raw).split(separator).filter(Boolean)) {
        const message = JSON.parse(frame)
        if (message.protocol === 'json') {
          socket.send(`{}${separator}`)
          ready = true
          connections.add(socket)
        } else if (message.type === 7) {
          connections.delete(socket)
          socket.close()
        }
      }
    })
    socket.onClose(() => { if (ready) connections.delete(socket) })
  })
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), pathname = url.pathname
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (pathname === '/hubs/pulse/negotiate') {
      state.negotiateCount++
      return json({ negotiateVersion: 1, connectionId: `fixture-${state.negotiateCount}`, connectionToken: `fixture-token-${state.negotiateCount}`, availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text'] }] })
    }
    if (pathname === '/Requests/GetList') {
      const payload = req.postDataJSON()
      state.listReads.push(payload)
      const filter = payload.requestFilter || {}
      let rows = state.deleted ? [] : requests
      if (filter.status !== undefined && filter.status !== 0) rows = rows.filter(r => r.status === filter.status)
      if (filter.clientId) rows = rows.filter(r => r.client.clientId === filter.clientId)
      if (filter.searchText) rows = rows.filter(r => r.reasonRequest.includes(filter.searchText))
      return json(paginate(rows.map(r => ({ requestId: r.requestId, date: r.date, clientName: r.client.name, reasonRequest: r.reasonRequest, status: r.status, requestType: r.requestType, isFileAttached: r.isFileAttached })), payload.page, payload.pageEntitiesCount))
    }
    if (pathname === '/Requests/GetRequest') return state.deleted ? json({ message: 'Заявка удалена' }, 404) : json(state.request)
    if (pathname === '/Requests/UpdateRequest') {
      assert.equal(req.method(), 'PUT')
      const payload = req.postDataJSON()
      state.writes.push(payload)
      Object.assign(state.request, payload)
      return json(state.request)
    }
    if (pathname === '/Requests/GetSelectionList') return json(state.deleted ? [] : [{ requestId: 42, clientId: 7, clientName: client.name, requestTitle: state.request.reasonRequest }])
    if (pathname === '/Clients/GetSelectionDTOList' || pathname === '/Clients/GetParentSelectionList') return json([{ clientId: 7, name: state.client.name }])
    if (pathname === '/Clients/GetClient') return json(state.client)
    if (pathname === '/Clients/GetList') {
      const payload = req.postDataJSON()
      state.clientReads.push(payload)
      const search = payload.clientFilter?.name || ''
      return json(paginate(clients.filter(row => row.name.includes(search)), payload.page, payload.pageEntitiesCount))
    }
    if (pathname === '/Managers/GetList') return json([{ id: 1, name: 'Менеджер фикстура', description: '', isArchive: false }])
    if (pathname === '/Workers/GetWorkerDTOList') return json([{ id: 9, name: 'Сотрудник фикстура' }])
    if (pathname === '/Experiences/GetSelectionList') return json([])
    if (pathname === '/Experiences/GetList') {
      const payload = req.postDataJSON()
      state.experienceReads.push(payload)
      const search = payload.experienceFilter?.searchText || ''
      return json(paginate(state.experiences.filter(row => row.workPlan.includes(search)), payload.page, payload.pageEntityCount || 25))
    }
    if (pathname.startsWith('/PlannedMaintenance/GetClientMaintenances/')) return json([])
    if (req.resourceType() === 'fetch' || req.resourceType() === 'xhr') {
      state.unexpected.push(`${req.method()} ${pathname}`)
      return json({ message: 'Unmocked fixture request' }, 501)
    }
    return route.continue()
  })
  await page.goto(`${base}${initialUrl}`)
  await until(() => page.locator('.tab-pane.active .clients-table-area tbody tr').count(), 'List did not mount')
  await until(() => connections.size > 0, 'SignalR JSON handshake did not complete')
  const emit = event => {
    assert.ok(connections.size > 0, 'No active mocked SignalR connection')
    for (const socket of connections) socket.send(JSON.stringify({ type: 1, target: 'ReceiveEntityChange', arguments: [{ entityType: 'requests', action: 'updated', entityId: 42, initiatorConnectionId: 'another-account-connection', ...event }] }) + separator)
  }
  const verify = () => { assert.deepEqual(errors, [], 'Browser runtime errors'); assert.deepEqual(state.unexpected, [], 'Unhandled API requests') }
  const close = async name => {
    await page.screenshot({ path: path.join(output, `${name}-last.png`), fullPage: true })
    await fs.writeFile(path.join(output, `${name}-state.txt`), JSON.stringify({ errors, unexpected: state.unexpected, body: await page.locator('body').innerText() }, null, 2))
    await context.tracing.stop({ path: path.join(output, `${name}-trace.zip`) })
    await context.close()
  }
  return { page, context, state, errors, emit, verify, close, connections }
}

const modal = page => page.getByRole('dialog', { name: 'Карточка', exact: true }).last()
const field = (dialog, title, control = 'textarea') => dialog.locator('.info-table-label').filter({ hasText: new RegExp(`^${title}$`) }).locator('..').locator(control)
async function openRequest(page) {
  await page.locator('.request-page tbody tr').first().click()
  const dialog = modal(page)
  await until(() => field(dialog, 'Причина').inputValue().then(value => value === 'Заявка исходная'), 'Request modal did not load')
  return dialog
}
async function saveAndRefresh(browser) {
  const fx = await fixture(browser, '/requests?status=3')
  try {
    const { page, state } = fx
    const documentId = await page.evaluate(() => window.__fixtureDocumentId)
    const dialog = await openRequest(page)
    await field(dialog, 'Причина').fill('Сохранено из модалки')
    await field(dialog, 'Статус', 'select').selectOption('1')
    await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await until(() => state.writes.length === 1, 'Modal save was not sent')
    await until(() => page.locator('.request-page .pagination-info').first().innerText().then(text => text === '0 из 0'), 'Filtered list total was not updated')
    assert.equal(await page.locator('.request-page tbody tr').count(), 0)
    assert.equal(state.request.reasonRequest, 'Сохранено из модалки')
    assert.equal(state.request.status, 1)
    assert.equal(await page.evaluate(() => window.__fixtureDocumentId), documentId, 'Page reloaded during refresh')
    await page.screenshot({ path: path.join(output, 'save-filtered-count.png'), fullPage: true })
    fx.verify()
  } finally { await fx.close('save-filtered-count') }
}
async function externalChanges(browser) {
  const fx = await fixture(browser)
  try {
    const { page, state, emit } = fx
    const dialog = await openRequest(page)
    state.request.reasonRequest = 'Изменено другим аккаунтом'
    emit({})
    await until(() => field(dialog, 'Причина').inputValue().then(value => value === state.request.reasonRequest), 'Clean modal did not refresh after foreign event')
    await until(() => page.locator('.request-page tbody').innerText().then(text => text.includes(state.request.reasonRequest)), 'Underlying list did not refresh after foreign event')
    await field(dialog, 'Причина').fill('Мой несохранённый ввод')
    state.request.reasonRequest = 'Повторное внешнее изменение'
    const readsBefore = state.listReads.length
    emit({})
    await until(() => state.listReads.length > readsBefore, 'Foreign event did not refetch list')
    await until(() => page.locator('.request-page tbody').innerText().then(text => text.includes(state.request.reasonRequest)), 'List did not show second foreign change')
    assert.equal(await field(dialog, 'Причина').inputValue(), 'Мой несохранённый ввод', 'Background refresh overwrote draft')
    assert.equal(await dialog.locator('.conflict-banner').count(), 0, 'Unwanted conflict workflow appeared')
    await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await until(() => state.request.reasonRequest === 'Мой несохранённый ввод', 'Last save did not win')
    await until(() => page.locator('.request-page tbody').innerText().then(text => text.includes('Мой несохранённый ввод')), 'Own save did not update list after foreign event')
    state.deleted = true
    emit({ action: 'deleted' })
    await dialog.getByText('Заявка не найдена', { exact: true }).waitFor()
    await until(() => page.locator('.request-page tbody tr').count().then(count => count === 0), 'Deleted request remained in list')
    assert.equal(await dialog.getByRole('button', { name: 'Сохранить', exact: true }).count(), 0)
    fx.verify()
    await page.screenshot({ path: path.join(output, 'external-delete.png'), fullPage: true })
  } finally { await fx.close('external-changes') }
}
async function reconnectAndBurst(browser) {
  const fx = await fixture(browser)
  try {
    const { page, state, emit, connections } = fx
    const dialog = await openRequest(page)
    const readsBefore = state.listReads.length
    state.request.reasonRequest = 'Пакет внешних изменений'
    for (let index = 0; index < 20; index++) emit({})
    await until(() => field(dialog, 'Причина').inputValue().then(value => value === state.request.reasonRequest), 'Burst did not refresh clean form')
    await until(() => page.locator('.request-page tbody').innerText().then(text => text.includes(state.request.reasonRequest)), 'Burst did not refresh list')
    assert.equal(state.listReads.length - readsBefore, 1, 'SignalR burst was not coalesced into one list refresh')
    state.request.reasonRequest = 'Изменение пропущено при обрыве'
    const negotiations = state.negotiateCount
    for (const socket of [...connections]) {
      connections.delete(socket)
      await socket.close({ code: 1012, reason: 'Isolated fixture reconnect' })
    }
    await until(() => state.negotiateCount > negotiations && connections.size > 0, 'SignalR connection did not reconnect')
    await until(() => field(dialog, 'Причина').inputValue().then(value => value === state.request.reasonRequest), 'Reconnect did not recover missed change in clean form')
    await until(() => page.locator('.request-page tbody').innerText().then(text => text.includes(state.request.reasonRequest)), 'Reconnect did not recover missed list change')
    fx.verify()
  } finally { await fx.close('reconnect-and-burst') }
}
async function nestedInfinite(browser) {
  const fx = await fixture(browser)
  try {
    const { page, state, emit } = fx
    const requestDialog = await openRequest(page)
    await requestDialog.getByRole('link', { name: state.client.name, exact: true }).click()
    const clientDialog = modal(page)
    await clientDialog.getByRole('button', { name: /^Выезды/ }).click()
    await until(() => clientDialog.locator('.mw-tab-content tbody tr').count().then(count => count === 25), 'First client experience page not loaded')
    const scrollBody = clientDialog.locator('.mw-body')
    await scrollBody.evaluate(element => { element.scrollTop = element.scrollHeight; element.dispatchEvent(new Event('scroll')) })
    await until(() => clientDialog.locator('.mw-tab-content tbody tr').count().then(count => count === 30), 'Nested infinite second page not loaded')
    const topBefore = await scrollBody.evaluate(element => element.scrollTop)
    assert.ok(topBefore > 0, 'Fixture did not exercise scrolling')
    const pageTwoReadsBefore = state.experienceReads.filter(payload => payload.page === 2 && !payload.experienceFilter?.request).length
    state.experiences[25].workPlan = 'Внешняя правка второй страницы'
    emit({ entityType: 'experiences', entityId: state.experiences[25].experienceId })
    await until(() => clientDialog.locator('.mw-tab-content tbody').innerText().then(text => text.includes('Внешняя правка второй страницы')), 'Loaded infinite pages were not refreshed')
    assert.equal(await clientDialog.locator('.mw-tab-content tbody tr').count(), 30, 'Refresh reset loaded page depth')
    assert.ok(state.experienceReads.filter(payload => payload.page === 2 && !payload.experienceFilter?.request).length > pageTwoReadsBefore, 'Page 2 was not refetched')
    assert.ok(await scrollBody.evaluate(element => element.scrollTop) > 0, 'Refresh reset scroll position')
    fx.verify()
    await page.screenshot({ path: path.join(output, 'nested-infinite.png'), fullPage: true })
  } finally { await fx.close('nested-infinite') }
}
async function topLevelPagination(browser) {
  const lists = [
    { route: 'clients', reads: 'clientReads', filter: payload => payload.clientFilter?.name },
    { route: 'requests', reads: 'listReads', filter: payload => payload.requestFilter?.searchText },
    { route: 'experiences', reads: 'experienceReads', filter: payload => payload.experienceFilter?.searchText },
  ]
  for (const { route, reads, filter } of lists) {
    const fx = await fixture(browser, `/${route}`, true)
    const { page, state } = fx
    try {
      const table = page.locator('.tab-pane.active .clients-table-area')
      const rows = table.locator('tbody tr')
      assert.equal(await rows.count(), 25, `${route}: initial page length`)
      const firstRow = await rows.first().innerText()
      await table.locator('.infinite-list-footer').scrollIntoViewIfNeeded()
      await until(async () => await rows.count() === 30, `${route}: next page did not append`)
      assert.equal(await rows.first().innerText(), firstRow, `${route}: first page was replaced`)
      assert.equal(await table.locator('.pagination-info').innerText(), '30 из 30')
      assert.deepEqual([...new Set(state[reads].map(payload => payload.page))], [1, 2])

      await page.locator('.tab-pane.active .search-input').fill('30')
      await until(async () => await rows.count() === 1, `${route}: filtered results retained previous rows`)
      assert.equal(await table.locator('.pagination-info').innerText(), '1 из 1')
      assert.deepEqual(state[reads].filter(payload => filter(payload) === '30').map(payload => payload.page), [1])
      fx.verify()
    } finally { await fx.close(`pagination-${route}`) }
  }
}

async function main() {
  await fs.mkdir(output, { recursive: true })
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true })
  try {
    await saveAndRefresh(browser)
    console.log('PASS: modal save refreshes filtered list and count without a page reload.')
    await externalChanges(browser)
    console.log('PASS: foreign-account SignalR refreshes clean form/list, preserves dirty draft, last save wins, deletion disables editing.')
    await reconnectAndBurst(browser)
    console.log('PASS: SignalR burst coalesces and reconnect recovers changes missed while disconnected.')
    await nestedInfinite(browser)
    console.log('PASS: nested infinite loaded pages refresh and preserve loaded depth/scroll.')
    await topLevelPagination(browser)
    console.log('PASS: client, request and experience lists append the next page and restart for a new search.')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
