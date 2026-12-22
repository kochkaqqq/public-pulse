// Isolated HTTP/SignalR fixtures: every API request is intercepted; no application data is used.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const base = process.env.PULSE_WEB_TEST_URL || 'http://127.0.0.1:5181'
const output = path.resolve(__dirname, '../test-results/chat-smoke')
const RS = '\x1e'
const ids = { a: '11111111-1111-4111-8111-111111111111', general: '22222222-2222-4222-8222-222222222222',
  task: '33333333-3333-4333-8333-333333333333', experience: '44444444-4444-4444-8444-444444444444', direct: '55555555-5555-4555-8555-555555555555', assistant: '66666666-6666-4666-8666-666666666666' }
const startSequence = 9007199254740992n
const token = id => ['test', Buffer.from(JSON.stringify({ adminId: id,
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name': `fixture-${id}`,
  'http://schemas.microsoft.com/ws/2008/06/identity/claims/role': id === 1 ? 'SuperAdmin' : 'Worker', exp: 4102444800 })).toString('base64url'), 'test'].join('.')
async function until(read, label, timeout = 12000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) { if (await read()) return; await new Promise(r => setTimeout(r, 40)) }
  throw new Error(label)
}
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

async function fixture(browser, initial = `/chats/${ids.a}`, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true })
  await context.tracing.start({ screenshots: true, snapshots: true })
  await context.addInitScript(jwt => { localStorage.setItem('access_token', jwt); localStorage.setItem('refresh_token', 'fixture'); localStorage.setItem('theme', 'light') }, token(1))
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const sockets = new Set(), errors = [], unexpected = [], consoleMessages = [], networkLog = []
  const state = { messages: {}, reads: [], sendBodies: [], historyReads: [], otherReads: 0, listReads: 0,
    assistantResolved: false, assistantDisabled: false, runStatus: null, runId: null, failNext: false, disabled: false, revoked: new Set(), readOnly: new Set(), holdSend: null, entityResolves: 0, detailReads: [] }
  const seq = n => String(startSequence + BigInt(n))
  const message = (chatId, n, text = `Сообщение ${n}`) => ({ id: `${chatId}-m${n}`, chatId, sequence: seq(n), clientMessageId: `existing-${chatId}-${n}`,
    author: { adminId: n % 4 === 0 ? 1 : 2, displayName: n % 4 === 0 ? 'Вы' : 'Алексей Морозов' }, text, attachments: [], replyTo: null,
    createdAt: new Date(Date.UTC(2026, 10, 1, 7, n)).toISOString(), editedAt: null, deletedAt: null, version: '1' })
  state.messages[ids.a] = Array.from({ length: 80 }, (_, i) => message(ids.a, i + 1))
  state.messages[ids.general] = [message(ids.general, 1, 'Добро пожаловать в общий чат.')]
  state.messages[ids.task] = [message(ids.task, 1, 'Обсуждаем задание.')]
  state.messages[ids.experience] = [message(ids.experience, 1, 'Согласуем время выезда.')]
  state.messages[ids.assistant] = []
  state.messages[ids.direct] = []
  state.messages[ids.a][74].attachments = [{ id: 'file-1', fileName: 'План работ.txt', contentType: 'text/plain', size: 1024 }]
  state.messages[ids.a][75].replyTo = { id: 'earlier', sequence: seq(2), author: { adminId: 2, displayName: 'Алексей Морозов' }, preview: 'Уточнение по объекту', isDeleted: false }
  state.messages[ids.a][76].deletedAt = '2026-11-01T09:00:00Z'; state.messages[ids.a][76].text = null
  state.messages[ids.a][77].editedAt = '2026-11-01T09:00:00Z'
  const readState = {}, titles = { [ids.a]: 'Алексей Морозов', [ids.general]: 'Общий', [ids.task]: 'Задание #42', [ids.experience]: 'Выезд #101', [ids.direct]: 'Мария Соколова', [ids.assistant]: 'ИИ-помощник' }
  const summary = id => {
    const rows = state.messages[id], last = rows.filter(m => !m.deletedAt).at(-1), read = readState[id] || '0'
    return { id, kind: id === ids.assistant ? 'assistant' : id === ids.general ? 'general' : id === ids.task ? 'managerTask' : id === ids.experience ? 'experience' : 'direct', title: titles[id],
      context: id === ids.task ? { type: 'managerTask', id: 42, isDeleted: false } : id === ids.experience ? { type: 'experience', id: 101, isDeleted: false } : null,
      lastMessage: last && { id: last.id, sequence: last.sequence, authorAdminId: last.author.adminId, preview: last.text || 'Вложение', createdAt: last.createdAt },
      unreadCount: rows.filter(m => !m.deletedAt && m.author.adminId !== 1 && BigInt(m.sequence) > BigInt(read)).length,
      lastReadSequence: read, isMuted: false, revision: String(rows.length + state.reads.length), permissions: { canSend: !state.readOnly.has(id), canManageMembers: false, canLeave: false, canTransferOwnership: false },
      readOnlyReason: state.readOnly.has(id) ? 'contextDeleted' : null, createdAt: '2026-11-01T07:00:00Z', ownerAdminId: null, memberCount: id === ids.general ? 5 : 2 }
  }
  const task = { managerTaskId: 42, creatorManagerId: 1, assigneeManagerId: 1, creatorManagerName: 'Вы', assigneeManagerName: 'Вы',
    createdAt: '2026-11-01T07:00:00Z', deadline: '2030-01-01T18:00:00Z', text: 'Проверить подготовку выезда', desiredResult: 'Выезд согласован', isCompleted: false }
  const client = { clientId: 7, name: 'Тестовый объект', address: 'Адрес объекта', contact: '', email: '', phone: '', internalInfo: '', additionalInfo: '', children: [] }
  const request = { requestId: 42, client, date: '2026-11-01T00:00:00', reasonRequest: 'Проверка оборудования', manager: { managerId: 1, name: 'Вы' }, status: 0, requestType: 0, files: [] }
  const experience = { experienceId: 101, request, workers: [{ workerId: 9, name: 'Алексей Морозов' }], date: '2026-11-01', workPlan: 'План выезда',
    garant: false, doneWork: '', usedMaterials: '', isWorkDone: false, remainWork: '', isWorkPlaceClean: false, isTaskAccepted: false, reportState: 0,
    reportId: null, workerReportInfos: [], checkList: null, additionalWork: null, emailLogs: [], isArchive: false }
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (['warning', 'error'].includes(msg.type())) consoleMessages.push(msg.text()) })
  await page.routeWebSocket(/\/hubs\/pulse(?:\?|$)/, socket => {
    networkLog.push(`socket: ${socket.url()}`)
    socket.onMessage(raw => {
      networkLog.push(`frame: ${String(raw)}`)
      for (const frame of String(raw).split(RS).filter(Boolean)) {
        const msg = JSON.parse(frame)
        if (msg.protocol === 'json') { socket.send(`{}${RS}`); sockets.add(socket) }
        else if (msg.type === 7) { sockets.delete(socket); socket.close() }
      }
    })
    socket.onClose(() => sockets.delete(socket))
  })
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname.toLowerCase(), method = req.method()
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (!['fetch', 'xhr'].includes(req.resourceType())) return route.continue()
    if (p === '/hubs/pulse/negotiate') { networkLog.push('negotiate'); return json({ negotiateVersion: 1, connectionId: 'fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text'] }] }) }
    if (p.startsWith('/chats')) {
      if (state.disabled) return json({ code: 'chat_disabled', detail: 'Отключено' }, 503)
      if (p === '/chats' && method === 'GET') { state.listReads++; return json({ items: (url.searchParams.has('cursor') ? [ids.task, ids.experience] : [ids.a, ids.general, ...(state.assistantResolved ? [ids.assistant] : [])]).filter(id => !state.revoked.has(id)).map(summary), nextCursor: url.searchParams.has('cursor') ? null : 'more' }) }
      if (p === '/chats/assistant' && method === 'POST') {
        if (state.assistantDisabled) return json({ code: 'assistant_disabled', detail: 'ИИ-помощник временно недоступен.' }, 503)
        state.assistantResolved = true; return json(summary(ids.assistant))
      }
      if (p === '/chats/users') return json({ items: [{ adminId: 2, displayName: 'Алексей Морозов', isManagement: false }, { adminId: 3, displayName: 'Мария Соколова', isManagement: true }].filter(u => u.displayName.toLowerCase().includes((url.searchParams.get('search') || '').toLowerCase())), nextCursor: null })
      if (p === '/chats/direct') return json(summary(req.postDataJSON().peerAdminId === 3 ? ids.direct : ids.a))
      if (p === '/chats/manager-tasks/42') { state.entityResolves++; return state.revoked.has(ids.task) ? json({ code: 'resource_unavailable' }, 404) : json(summary(ids.task)) }
      if (p === '/chats/experiences/101') return json(summary(ids.experience))
      const match = /^\/chats\/([^/]+)(.*)$/.exec(p)
      if (match) {
        const [, id, rest] = match
        if (state.revoked.has(id) || !state.messages[id]) return json({ code: 'resource_unavailable', detail: 'Нет доступа' }, 404)
        if (!rest) return json(summary(id))
        if (id === ids.assistant && rest.startsWith('/assistant-runs/')) {
          if (rest.endsWith('/retry') && method === 'POST') state.runStatus = 'queued'
          return json({ id: state.runId, chatId: id, questionMessageId: state.messages[id].findLast(m => m.author.adminId === 1)?.id,
            answerMessageId: state.runStatus === 'completed' ? state.messages[id].at(-1)?.id : null, status: state.runStatus,
            attempts: 1, errorCode: state.runStatus === 'failed' ? 'assistant_timeout' : null, createdAt: '2026-11-01T09:00:00Z', finishedAt: null })
        }
        if (rest === '/messages' && method === 'GET') {
          const before = url.searchParams.get('beforeSequence')
          state.historyReads.push({ id, before })
          const items = state.messages[id].filter(m => !before || BigInt(m.sequence) < BigInt(before)).slice(-50)
          return json({ items, hasOlder: !!items.length && state.messages[id].some(m => BigInt(m.sequence) < BigInt(items[0].sequence)),
            hasNewer: !!items.length && state.messages[id].some(m => BigInt(m.sequence) > BigInt(items.at(-1).sequence)), oldestSequence: items[0]?.sequence ?? null, newestSequence: items.at(-1)?.sequence ?? null })
        }
        if (rest === '/messages' && method === 'POST') {
          const body = req.postDataJSON(); state.sendBodies.push(body)
          if (state.holdSend) { const hold = state.holdSend; state.holdSend = null; await hold.promise; return json({ ...message(id, 500, body.text), clientMessageId: body.clientMessageId, author: { adminId: 1, displayName: 'Вы' } }) }
          let item = state.messages[id].find(m => m.clientMessageId === body.clientMessageId)
          if (!item) { item = { ...message(id, state.messages[id].length + 1, body.text), clientMessageId: body.clientMessageId, author: { adminId: 1, displayName: 'Вы' } }; state.messages[id].push(item) }
          if (state.failNext) { state.failNext = false; return json({ detail: 'Ответ потерян. Повторите отправку.' }, 500) }
          if (id === ids.assistant) { state.runId = `run-${state.messages[id].length}`; state.runStatus = 'running'; item.assistantRunId = state.runId }
          return json(item, 200)
        }
        if (rest === '/read') { const read = req.postDataJSON().lastReadSequence; state.reads.push({ id, read }); if (BigInt(read) > BigInt(readState[id] || '0')) readState[id] = read; return json({ lastReadSequence: readState[id], unreadCount: summary(id).unreadCount }) }
        if (rest === '/attachments/file-1/content') return route.fulfill({ status: 200, contentType: 'text/plain', body: 'План работ: проверить оборудование.' })
      }
    }
    state.otherReads++
    if (p === '/managertasks/getmytasks' || p === '/managertasks/getsubordinatetasks') return json([task])
    if (p === '/managers/getlist') return json([{ id: 1, adminId: 1, name: 'Вы', description: '', isArchive: false }])
    if (p.startsWith('/requests/getclosingrequests')) return json([])
    if (p === '/experiences/getlist') return json({ item1: [{ experienceId: 101, date: '2026-11-01', clientName: client.name, reasonRequest: request.reasonRequest, workPlan: 'План выезда', workerList: 'Алексей Морозов', reportState: 0 }], item2: 1 })
    if (p === '/experiences/getexperience') { state.detailReads.push({ type: 'experience', archive: url.searchParams.get('includeArchive') }); return json(experience) }
    if (p === '/clients/getclient') { state.detailReads.push({ type: 'client', archive: url.searchParams.get('includeArchive') }); return json(client) }
    if (p === '/requests/getrequest') { state.detailReads.push({ type: 'request', archive: url.searchParams.get('includeArchive') }); return json(request) }
    if (p === '/requests/getlist') return json({ item1: [], item2: 0 })
    if (p.startsWith('/plannedmaintenance/getclientmaintenances/')) return json([])
    if (p.startsWith('/reports/byexperience/') || p.startsWith('/reports/getbyexperience') || p === '/reports/getreportbyexperience') return json(null)
    if (p.includes('getselection') || p.includes('getparentselection')) return json([])
    if (p === '/workers/getworkerdtolist') return json([{ id: 9, name: 'Алексей Морозов' }])
    if (p === '/checklisttemplates/getlist') return json([])
    unexpected.push(`${method} ${url.pathname}`); return json({ message: 'Unmocked fixture request' }, 501)
  })
  await page.goto(base + initial)
  try { await until(() => sockets.size > 0, 'SignalR fixture failed to connect') }
  catch (error) {
    await page.screenshot({ path: path.join(output, 'startup-failed.png'), fullPage: true, animations: 'disabled' })
    await fs.writeFile(path.join(output, 'startup-failed.json'), JSON.stringify({ errors, unexpected, consoleMessages, networkLog, online: await page.evaluate(() => navigator.onLine), body: await page.locator('body').innerText() }, null, 2))
    await context.tracing.stop({ path: path.join(output, 'startup-failed-trace.zip') }); await context.close()
    throw error
  }
  const emit = (target, chatId = ids.a, extra = {}) => {
    for (const socket of sockets) socket.send(JSON.stringify({ type: 1, target, arguments: [{ eventId: crypto.randomUUID(), chatId, revision: '9007199254741999', reason: 'messageCreated', ...extra }] }) + RS)
  }
  const append = (id, text) => { const m = message(id, state.messages[id].length + 1, text); m.author = { adminId: 2, displayName: 'Алексей Морозов' }; state.messages[id].push(m); return m }
  const view = () => page.locator('.tab-pane.active .chat-view').last()
  const verify = () => { assert.deepEqual(errors, [], 'Browser runtime errors'); assert.deepEqual(unexpected, [], 'Unexpected API calls') }
  const close = async name => {
    await page.screenshot({ path: path.join(output, `${name}-last.png`), fullPage: true, animations: 'disabled' })
    await fs.writeFile(path.join(output, `${name}-state.json`), JSON.stringify({ errors, unexpected, body: await page.locator('body').innerText() }, null, 2))
    await context.tracing.stop({ path: path.join(output, `${name}-trace.zip`) }); await context.close()
  }
  return { page, context, state, emit, append, view, verify, close, seq, sockets }
}

async function roundtrip(browser) {
  const f = await fixture(browser)
  try {
    const { page, state } = f, view = f.view()
    await view.getByText('Сообщение 80', { exact: true }).waitFor()
    assert.equal(await view.locator('[data-sequence]').count(), 50)
    await view.getByText('Уточнение по объекту', { exact: true }).waitFor()
    await view.getByText('Сообщение удалено', { exact: true }).waitFor()
    const download = page.waitForEvent('download'); await view.getByRole('button', { name: /План работ.txt/ }).click(); assert.equal((await download).suggestedFilename(), 'План работ.txt')
    await page.screenshot({ path: path.join(output, 'desktop-light.png'), fullPage: true, animations: 'disabled' })
    await view.getByRole('textbox', { name: 'Сообщение', exact: true }).fill('Отправка через Enter')
    await view.getByRole('textbox', { name: 'Сообщение', exact: true }).press('Enter')
    await until(() => view.locator('.chat-message-pending').count().then(n => n === 0), 'Send did not finish')
    assert.equal(await view.getByText('Отправка через Enter', { exact: true }).count(), 1)
    state.failNext = true
    await view.getByRole('textbox', { name: 'Сообщение', exact: true }).fill('Повтор без дубля')
    await view.getByRole('button', { name: 'Отправить', exact: true }).click()
    await view.getByText('Не отправлено', { exact: false }).waitFor()
    await view.locator('.chat-send-error').getByRole('button', { name: 'Повторить' }).click()
    await until(() => view.locator('.chat-message-pending').count().then(n => n === 0), 'Retry did not finish')
    assert.equal(state.sendBodies.at(-1).clientMessageId, state.sendBodies.at(-2).clientMessageId)
    assert.equal(state.messages[ids.a].filter(m => m.text === 'Повтор без дубля').length, 1)
    state.disabled = true
    await view.getByRole('button', { name: 'Обновить чат' }).click()
    await view.getByText('Чаты пока недоступны. Попробуйте позже.', { exact: true }).waitFor()
    assert.equal(await view.getByText('Отправка через Enter', { exact: true }).count(), 1, 'Background error erased loaded history')
    state.disabled = false
    await until(() => view.getByRole('button', { name: 'Обновить чат' }).isEnabled(), 'Refresh did not finish')
    await view.getByRole('button', { name: 'Обновить чат' }).click()
    await until(() => view.getByText('Чаты пока недоступны. Попробуйте позже.', { exact: true }).count().then(n => n === 0), 'Chat did not recover from background error')
    const input = view.getByRole('textbox', { name: 'Сообщение', exact: true })
    await input.fill('Черновик'); await input.press('Shift+Enter'); await input.type('вторая строка')
    assert.equal(await input.inputValue(), 'Черновик\nвторая строка')
    await page.locator('.tab-pane.active').getByRole('button', { name: 'Написать', exact: true }).click()
    const picker = page.getByRole('dialog', { name: 'Написать пользователю' })
    await picker.getByRole('searchbox').fill('Мария')
    await picker.getByRole('button', { name: /Мария Соколова/ }).click()
    await f.view().getByRole('heading', { name: 'Мария Соколова' }).waitFor()
    await page.locator('.chat-list').getByRole('button', { name: /Алексей Морозов/ }).click()
    assert.equal(await f.view().getByRole('textbox', { name: 'Сообщение', exact: true }).inputValue(), 'Черновик\nвторая строка')
    await page.reload(); await f.view().getByText('Сообщение 80', { exact: true }).waitFor()
    assert.equal(await f.view().getByRole('textbox', { name: 'Сообщение', exact: true }).inputValue(), '')
    f.verify()
  } finally { await f.close('roundtrip') }
}

async function visibilityAndScroll(browser) {
  const f = await fixture(browser)
  try {
    const { page, state } = f, view = f.view(), timeline = view.locator('.chat-timeline')
    await view.getByText('Сообщение 80', { exact: true }).waitFor()
    await until(() => state.reads.some(r => r.id === ids.a && r.read === f.seq(80)), 'Visible bottom was not marked read')
    await timeline.evaluate(el => { el.scrollTop = 0 })
    await view.getByRole('button', { name: 'Загрузить предыдущие' }).click()
    await until(() => view.locator('[data-sequence]').count().then(n => n === 80), 'Older page not loaded')
    const sample = view.locator('[data-sequence]').filter({ hasText: 'Сообщение 31' }).first()
    await sample.scrollIntoViewIfNeeded()
    await timeline.evaluate(el => { el.scrollTop += 1 })
    const before = await sample.evaluate(el => el.getBoundingClientRect().top)
    const incoming = f.append(ids.a, 'Новое без прыжка')
    f.emit('ChatChanged')
    await view.getByRole('button', { name: 'Новые сообщения ↓' }).waitFor()
    assert.ok(Math.abs((await sample.evaluate(el => el.getBoundingClientRect().top)) - before) < 4, 'Incoming message moved the reading anchor')
    assert.ok(!state.reads.some(r => r.read === incoming.sequence), 'Offscreen incoming message was marked read')
    await view.getByRole('button', { name: 'Новые сообщения ↓' }).click()
    await until(() => state.reads.some(r => r.read === incoming.sequence), 'Jumping to bottom did not mark new message')
    await page.locator('.tab-pane.active').getByRole('button', { name: 'Написать', exact: true }).click()
    const covered = f.append(ids.a, 'За перекрывающим окном'); f.emit('ChatChanged')
    await until(() => view.getByText('За перекрывающим окном', { exact: true }).count(), 'Covered chat did not update')
    await pause(400)
    assert.ok(!state.reads.some(r => r.read === covered.sequence), 'Covered chat marked a message read')
    await page.getByRole('dialog', { name: 'Написать пользователю' }).getByRole('button', { name: 'Закрыть', exact: true }).click()
    await until(() => state.reads.some(r => r.read === covered.sequence), 'Uncovered chat did not mark visible message')
    await page.locator('.sidebar').getByText('Задачи менеджеру', { exact: true }).click()
    await page.getByRole('button', { name: 'Редактировать задачу', exact: true }).first().waitFor()
    const hidden = f.append(ids.a, 'Для скрытой вкладки'); f.emit('ChatChanged')
    await until(() => state.historyReads.filter(r => r.id === ids.a).length > 4, 'Hidden history was not refreshed')
    await pause(400)
    assert.ok(!state.reads.some(r => r.read === hidden.sequence), 'Hidden keep-alive tab marked a message read')
    const otherReads = state.otherReads
    await page.locator('[data-tab-id="/chats"]').click()
    await until(() => state.reads.some(r => r.read === hidden.sequence), 'Reactivated chat did not recover bottom/read state')
    await f.view().getByRole('textbox', { name: 'Сообщение', exact: true }).fill('Без обновления задач')
    await f.view().getByRole('button', { name: 'Отправить', exact: true }).click()
    await until(() => f.view().locator('.chat-message-pending').count().then(n => n === 0), 'Send did not complete')
    await pause(250); assert.equal(state.otherReads, otherReads, 'Chat write refetched business data')
    for (const socket of [...f.sockets]) socket.close()
    f.append(ids.a, 'Пропущено при отключении')
    await until(() => f.sockets.size > 0, 'SignalR did not reconnect', 15000)
    await f.view().getByText('Пропущено при отключении', { exact: true }).waitFor()
    f.verify()
  } finally { await f.close('visibility-scroll') }
}

async function modalAndAccess(browser) {
  const f = await fixture(browser, '/manager-tasks')
  try {
    const { page } = f
    await page.getByRole('button', { name: 'Редактировать задачу', exact: true }).first().click()
    const editor = page.getByRole('dialog', { name: 'Редактирование задачи №42' })
    await editor.waitFor()
    await editor.locator('textarea').fill('Несохранённая правка задания')
    await editor.getByRole('button', { name: 'Чат', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Чат задания', exact: true })
    await dialog.getByText('Обсуждаем задание.', { exact: true }).waitFor()
    await dialog.getByRole('textbox', { name: 'Сообщение', exact: true }).fill('Черновик в модальном окне')
    await page.screenshot({ path: path.join(output, 'task-modal.png'), fullPage: true, animations: 'disabled' })
    await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click()
    assert.equal(await editor.locator('textarea').inputValue(), 'Несохранённая правка задания')
    await editor.getByRole('button', { name: 'Чат', exact: true }).click()
    assert.equal(await dialog.getByRole('textbox', { name: 'Сообщение', exact: true }).inputValue(), 'Черновик в модальном окне')
    f.state.readOnly.add(ids.task); f.emit('ChatChanged', ids.task, { reason: 'metadataChanged' })
    await dialog.getByText('Выезд удалён. Переписка доступна только для чтения.').waitFor()
    assert.equal(await dialog.getByRole('textbox', { name: 'Сообщение', exact: true }).count(), 0)
    f.state.revoked.add(ids.task); f.emit('ChatAccessChanged', ids.task, { hasAccess: false })
    await dialog.getByText('Чат больше недоступен.', { exact: true }).waitFor()
    assert.equal(await dialog.getByText('Обсуждаем задание.', { exact: true }).count(), 0)
    f.verify()
  } finally { await f.close('modal-access') }
}

async function narrowAndDisabled(browser) {
  const f = await fixture(browser, '/chats', { width: 390, height: 844 })
  try {
    const { page } = f
    await page.getByRole('button', { name: /Алексей Морозов/ }).first().click()
    await f.view().getByText('Сообщение 80', { exact: true }).waitFor()
    assert.ok(await page.locator('.tab-pane.active .chat-sidebar').isHidden())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Narrow layout has horizontal overflow')
    await page.screenshot({ path: path.join(output, 'mobile-light.png'), fullPage: true, animations: 'disabled' })
    await f.view().getByRole('button', { name: 'К списку чатов' }).click()
    await page.locator('.tab-pane.active .chat-list-header').waitFor({ state: 'visible' })
    f.verify()
  } finally { await f.close('narrow') }
  const dark = await fixture(browser)
  try {
    await dark.view().getByText('Сообщение 80', { exact: true }).waitFor()
    await dark.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
    await dark.page.screenshot({ path: path.join(output, 'desktop-dark.png'), fullPage: true, animations: 'disabled' }); dark.verify()
  } finally { await dark.close('dark') }
  const off = await fixture(browser, '/chats')
  try {
    off.state.disabled = true
    for (const socket of off.sockets) socket.send(JSON.stringify({ type: 1, target: 'ReceiveEntityChange', arguments: [{ entityType: 'unknown', action: 'updated' }] }) + RS)
    await off.page.getByText('Чаты пока недоступны. Попробуйте позже.', { exact: true }).waitFor()
    off.verify()
  } finally { await off.close('disabled') }
}

async function sessionIsolation(browser) {
  const f = await fixture(browser)
  try {
    const { page } = f
    await f.view().getByText('Сообщение 80', { exact: true }).waitFor()
    let release; f.state.holdSend = { promise: new Promise(r => { release = r }) }
    await f.view().getByRole('textbox', { name: 'Сообщение', exact: true }).fill('Отложенный ответ старой сессии')
    await f.view().getByRole('button', { name: 'Отправить', exact: true }).click()
    await until(() => f.state.sendBodies.length === 1, 'Send was not started')
    await page.evaluate(jwt => { localStorage.setItem('access_token', jwt); dispatchEvent(new StorageEvent('storage', { key: 'access_token' })) }, token(2))
    release()
    await f.view().getByText('Сообщение 80', { exact: true }).waitFor()
    await pause(250)
    assert.equal(await f.view().getByRole('textbox', { name: 'Сообщение', exact: true }).inputValue(), '')
    assert.equal(await f.view().getByText('Отложенный ответ старой сессии', { exact: true }).count(), 0)
    f.verify()
  } finally { await f.close('session-isolation') }
}

async function experienceEntry(browser) {
  const f = await fixture(browser, '/experiences')
  try {
    const { page } = f
    await page.locator('.experience-page tbody tr').first().click()
    const editor = page.getByRole('dialog', { name: 'Карточка', exact: true }).last()
    await editor.getByRole('button', { name: 'Чат', exact: true }).waitFor()
    const field = editor.locator('textarea').first()
    await field.fill('Несохранённый план выезда')
    await editor.getByRole('button', { name: 'Чат', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Чат выезда', exact: true })
    await dialog.getByText('Согласуем время выезда.', { exact: true }).waitFor()
    await page.screenshot({ path: path.join(output, 'experience-modal.png'), fullPage: true, animations: 'disabled' })
    await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click()
    assert.equal(await field.inputValue(), 'Несохранённый план выезда')
    await page.goto(`${base}/experiences/101`)
    await page.getByRole('heading', { name: 'Выезд #101', exact: true }).waitFor()
    await page.locator('.page-header').getByRole('button', { name: 'Чат', exact: true }).click()
    await dialog.getByText('Согласуем время выезда.', { exact: true }).waitFor()
    f.verify()
  } finally { await f.close('experience-entry') }
}

async function taskCardChat(browser) {
  const f = await fixture(browser, '/manager-tasks')
  try {
    const { page } = f
    const card = page.locator('.mt-task-card:visible').first()
    await card.getByRole('button', { name: 'Чат, непрочитанных сообщений: 1', exact: true }).waitFor()
    assert.equal(f.state.entityResolves, 0, 'Rendering cards must not create entity chats')
    const otherReads = f.state.otherReads
    f.append(ids.task, 'Новое сообщение в задаче')
    f.emit('ChatChanged', ids.task)
    const button = card.getByRole('button', { name: 'Чат, непрочитанных сообщений: 2', exact: true })
    await button.waitFor()
    await button.click()
    const dialog = page.getByRole('dialog', { name: 'Чат задания', exact: true })
    await dialog.getByText('Новое сообщение в задаче', { exact: true }).waitFor()
    assert.equal(f.state.entityResolves, 1)
    await until(() => f.state.reads.some(read => read.id === ids.task), 'Card chat did not mark visible messages as read')
    await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click()
    await card.getByRole('button', { name: 'Чат', exact: true }).waitFor()
    assert.equal(await card.locator('.chat-unread').count(), 0)
    assert.equal(f.state.otherReads, otherReads, 'Chat badges must not refresh business data')
    await page.setViewportSize({ width: 390, height: 844 })
    await card.getByRole('button', { name: 'Чат', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: path.join(output, 'task-card-chat-mobile.png'), fullPage: true })
    f.verify()
  } finally { await f.close('task-card-chat') }
}

async function assistantAndSingleTab(browser) {
  const f = await fixture(browser, '/chats')
  try {
    const { page, state } = f
    const pin = page.getByRole('button', { name: 'ИИ-помощник, закреплённый чат', exact: true })
    await pin.waitFor()
    assert.match(await page.locator('.tab-pane.active .chat-list button').first().innerText(), /ИИ-помощник/)
    state.assistantDisabled = true
    await pin.click()
    await page.getByText('ИИ-помощник пока не включён. Попробуйте позже.').waitFor()
    state.assistantDisabled = false
    await page.locator('.chat-assistant-entry-error').getByRole('button', { name: 'Повторить' }).click()
    await f.view().getByRole('heading', { name: 'ИИ-помощник', exact: true }).waitFor()
    await f.view().getByRole('button', { name: 'Попробовать пример запроса' }).click()
    const input = f.view().getByRole('textbox', { name: 'Сообщение', exact: true })
    assert.match(await input.inputValue(), /ТЦ Ромашка/)
    await f.view().getByRole('button', { name: 'Отправить', exact: true }).click()
    await f.view().getByText('ИИ-помощник ищет записи…', { exact: true }).waitFor()
    assert.equal(await f.view().getByRole('button', { name: 'Отправить', exact: true }).isDisabled(), true)
    state.runStatus = 'failed'
    await f.view().getByRole('button', { name: 'Повторить запрос', exact: true }).click()
    await until(() => state.runStatus === 'queued', 'Agent retry did not reach backend')
    const answer = { id: 'assistant-answer', chatId: ids.assistant, sequence: f.seq(2), clientMessageId: 'answer',
      author: { adminId: null, kind: 'assistant', displayName: 'ИИ-помощник' }, text: 'Найден выезд с заменой фильтров [1].',
      references: [{ entityType: 'experience', entityId: 101, title: 'Выезд #101 — ТЦ Ромашка', isArchive: true, parentExperienceId: 101,
        url: 'javascript:alert(1)', evidence: 'Выполнено: замена фильтров; назначен Иванов; участие Кузнецова.' },
        { entityType: 'client', entityId: 7, title: 'Тестовый объект', isArchive: false, parentExperienceId: null, url: '/unused', evidence: 'Адрес объекта' },
        { entityType: 'request', entityId: 42, title: 'Заявка #42', isArchive: false, parentExperienceId: null, url: '/unused', evidence: 'Проверка оборудования' }],
      attachments: [], replyTo: null, createdAt: '2026-11-01T09:00:00Z', editedAt: null, deletedAt: null, version: '1' }
    state.messages[ids.assistant].push(answer); state.runStatus = 'completed'
    // No SignalR event: polling must recover the completed response.
    const table = f.view().getByRole('table', { name: 'Найденные сущности' })
    await table.waitFor()
    assert.equal(await f.view().getByText(answer.text, { exact: true }).count(), 0, 'Assistant list text duplicates the result table')
    assert.equal(await table.locator('tbody tr').count(), 3)
    for (const [type, title, control] of [
      ['experience', /Выезд #101 — ТЦ Ромашка/, 'Сформировать отчёт'],
      ['client', /Тестовый объект/, 'Создать заявку'],
      ['request', /Заявка #42/, 'Сформировать Excel отчёт'],
    ]) {
      const entry = table.getByRole('button', { name: title })
      await entry.click()
      const detail = page.getByRole('dialog', { name: 'Карточка', exact: true }).last()
      await detail.getByTitle(control, { exact: true }).waitFor()
      assert.ok(state.detailReads.some(r => r.type === type && r.archive === 'true'), `Missing native ${type} detail request with archive support`)
      await detail.getByTitle('Закрыть', { exact: true }).click()
      await until(() => entry.evaluate(el => el === document.activeElement), 'Modal did not restore focus')
      assert.equal(new URL(page.url()).pathname, `/chats/${ids.assistant}`)
      assert.equal(await page.locator('.tab-item').count(), 1)
    }
    await page.screenshot({ path: path.join(output, 'assistant-desktop.png'), fullPage: true, animations: 'disabled' })
    const chatTab = page.locator('.tab-item[data-tab-id="/chats"]')
    assert.equal(await chatTab.count(), 1)
    await page.locator('.chat-list').getByRole('button', { name: /Алексей Морозов/ }).click()
    await f.view().getByRole('heading', { name: 'Алексей Морозов', exact: true }).waitFor()
    assert.equal(await page.locator('.tab-item').count(), 1)
    await page.goBack()
    await f.view().getByRole('heading', { name: 'ИИ-помощник', exact: true }).waitFor()
    assert.equal(await page.locator('.tab-item').count(), 1)
    await page.evaluate(({ a, assistant }) => {
      localStorage.setItem('pulse_open_tabs_v1:1', JSON.stringify([
        { id: `/chats/${a}`, path: `/chats/${a}`, title: 'Old direct tab' },
        { id: `/chats/${assistant}`, path: `/chats/${assistant}`, title: 'Old assistant tab' },
      ]))
      localStorage.setItem('pulse_active_tab_v1:1', `/chats/${assistant}`)
    }, ids)
    await page.reload()
    await f.view().getByRole('table', { name: 'Найденные сущности' }).waitFor()
    assert.equal(await f.view().getByText(answer.text, { exact: true }).count(), 0)
    assert.equal(await page.locator('.tab-item').count(), 1)
    f.verify()
  } finally { await f.close('assistant-single-tab') }
}

async function assistantNarrow(browser) {
  const f = await fixture(browser, '/chats', { width: 390, height: 844 })
  try {
    await f.page.getByRole('button', { name: 'ИИ-помощник, закреплённый чат', exact: true }).click()
    await f.view().getByRole('textbox', { name: 'Сообщение', exact: true }).fill('Найди выезд с заменой фильтров')
    await f.view().getByRole('button', { name: 'Отправить', exact: true }).click()
    await until(() => !!f.state.runId, 'Agent question was not accepted')
    const answer = f.append(ids.assistant, 'Найден подходящий выезд [1].')
    answer.author = { adminId: null, kind: 'assistant', displayName: 'ИИ-помощник' }
    answer.references = [{ entityType: 'experience', entityId: 101, title: 'Выезд #101 — ТЦ Ромашка', isArchive: true,
      parentExperienceId: 101, url: '/unused', evidence: 'Иванов и Кузнецов. Замена фильтров вентиляции.' }]
    f.state.runStatus = 'completed'
    await f.view().getByRole('table', { name: 'Найденные сущности' }).waitFor()
    assert.equal(await f.view().getByText(answer.text, { exact: true }).count(), 0)
    assert.ok(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Assistant narrow layout overflows')
    await f.page.screenshot({ path: path.join(output, 'assistant-mobile.png'), fullPage: true, animations: 'disabled' })
    await f.view().getByRole('button', { name: /Выезд #101 — ТЦ Ромашка/ }).click()
    const detail = f.page.getByRole('dialog', { name: 'Карточка', exact: true }).last()
    await detail.getByTitle('Сформировать отчёт', { exact: true }).waitFor()
    await detail.getByTitle('Закрыть', { exact: true }).click()
    const clarification = f.append(ids.assistant, 'Уточните название клиента.')
    clarification.author = { adminId: null, kind: 'assistant', displayName: 'ИИ-помощник' }
    clarification.references = []
    f.emit('ChatChanged', ids.assistant)
    await f.view().getByText(clarification.text, { exact: true }).waitFor()

    await f.view().getByRole('button', { name: 'К списку чатов' }).click()
    await f.page.getByRole('button', { name: 'ИИ-помощник, закреплённый чат', exact: true }).waitFor({ state: 'visible' })
    assert.equal(await f.page.locator('.tab-item').count(), 1)
    f.verify()
  } finally { await f.close('assistant-narrow') }
}

async function main() {
  await fs.mkdir(output, { recursive: true })
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true })
  try {
    for (const [name, run] of Object.entries({ assistantAndSingleTab, assistantNarrow, roundtrip, visibilityAndScroll, modalAndAccess, narrowAndDisabled, sessionIsolation, experienceEntry, taskCardChat })) {
      if (process.env.PULSE_CHAT_TESTS && !process.env.PULSE_CHAT_TESTS.split(',').includes(name)) continue
      await run(browser); console.log(`PASS: ${name}`)
    }
  } finally { await browser.close() }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
