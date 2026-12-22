const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, filename)
const { QueryObserver } = require('@tanstack/react-query')
const runtime = require('../src/queries/runtime.ts')
const { api } = require('../src/api/client.ts')
const auth = require('../src/api/auth.ts')
const storage = new Map()
global.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
global.window = { location: { href: '' } }
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
function session() {
  const client = runtime.createSessionQueryClient()
  runtime.setSessionQueryClient(client)
  auth.storeTokens('access', 'refresh')
  return client
}
function dispose(client) { runtime.setSessionQueryClient(null); client.clear() }

test('POST list reads never invalidate themselves; successful writes refresh active queries and stale inactive ones', async () => {
  const client = session()
  let reads = 0
  const observer = new QueryObserver(client, { queryKey: ['business', 'requests', 'list'], queryFn: async () => ++reads })
  const stop = observer.subscribe(() => {})
  await observer.refetch()
  client.setQueryData(['business', 'clients', 'detail', 7], { name: 'Before' })
  global.fetch = async () => json([])
  await api.readPost('/WorkersSkip/workerSkips', { dateTime: '2026-10-28' })
  await delay(180)
  assert.equal(reads, 1)
  await api.put('/Requests/UpdateRequest', { id: 42 })
  await delay(180)
  assert.equal(reads, 2)
  assert.equal(client.getQueryState(['business', 'clients', 'detail', 7]).isInvalidated, true)
  stop(); dispose(client)
})

test('failed writes and explicit commands do not invalidate business data', async () => {
  const client = session()
  const key = ['business', 'requests', 'detail', 42]
  client.setQueryData(key, { status: 3 })
  global.fetch = async () => json({ message: 'Validation failed' }, 400)
  await assert.rejects(api.put('/Requests/UpdateRequest', { id: 42 }), error => error.status === 400)
  global.fetch = async () => json({})
  await api.postAction('/Notification/send-to-workers', {})
  await delay(180)
  assert.equal(client.getQueryState(key).isInvalidated, false)
  dispose(client)
})

test('an old 401 cannot refresh or replay a write using a later login', async () => {
  const client = session(), response = deferred()
  let calls = 0
  global.fetch = () => { calls++; return response.promise }
  const pending = api.put('/Requests/UpdateRequest', { id: 42 })
  auth.storeTokens('new-account', 'new-refresh')
  response.resolve(json({}, 401))
  await assert.rejects(pending, error => error.name === 'AbortError')
  assert.equal(calls, 1)
  assert.equal(auth.getStoredToken(), 'new-account')
  dispose(client)
})

test('a late refresh cannot overwrite new login credentials or replay the old request', async () => {
  const client = session(), refresh = deferred(), started = deferred()
  let calls = 0
  global.fetch = async url => {
    calls++
    if (url === '/auth/refresh') { started.resolve(); return refresh.promise }
    return json({}, 401)
  }
  const pending = api.get('/Clients/GetClient?id=7')
  await started.promise
  auth.storeTokens('new-account', 'new-refresh')
  refresh.resolve(json({ accessToken: 'old-rotated', refreshToken: 'old-refresh' }))
  await assert.rejects(pending, error => error.name === 'AbortError')
  assert.equal(auth.getStoredToken(), 'new-account')
  assert.equal(calls, 2)
  dispose(client)
})

test('read cancellation reaches fetch and signal abort does not become a successful write', async () => {
  const client = session(), controller = new AbortController()
  global.fetch = (_url, options) => new Promise((_resolve, reject) => {
    assert.equal(options.signal, controller.signal)
    options.signal.addEventListener('abort', () => reject(new DOMException('Canceled', 'AbortError')), { once: true })
  })
  const pending = api.get('/Clients/GetClient?id=7', { signal: controller.signal })
  controller.abort()
  await assert.rejects(pending, error => error.name === 'AbortError')
  dispose(client)
})

test('a burst of successful mutations coalesces into one refetch, and old sessions cannot invalidate new caches', async () => {
  const client = session()
  let reads = 0
  const observer = new QueryObserver(client, { queryKey: ['business', 'plan'], queryFn: async () => ++reads })
  const stop = observer.subscribe(() => {})
  await observer.refetch()
  for (let i = 0; i < 10; i++) runtime.notifySuccessfulWrite(client, '/Experiences/UpdateExperience')
  await delay(180)
  assert.equal(reads, 2)
  const next = runtime.createSessionQueryClient()
  runtime.setSessionQueryClient(next)
  next.setQueryData(['business', 'plan'], [])
  runtime.notifySuccessfulWrite(client, '/Experiences/UpdateExperience')
  await delay(180)
  assert.equal(next.getQueryState(['business', 'plan']).isInvalidated, false)
  stop(); client.clear(); dispose(next)
})
