const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, filename)
const runtime = require('../src/queries/runtime.ts')
const auth = require('../src/api/auth.ts')
const { api } = require('../src/api/client.ts')
const { chatsApi } = require('../src/api/chats.ts')
const { chatKeys, compareSequence, fetchHistory, historyMessages } = require('../src/components/chat/chatData.ts')
const storage = new Map()
global.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
global.window = { location: { href: '' } }
const json = value => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } })
function session() { const client = runtime.createSessionQueryClient(); runtime.setSessionQueryClient(client); auth.storeTokens('a', 'r'); return client }
function dispose(client) { runtime.setSessionQueryClient(null); client.clear() }

test('sequence comparison and sorting preserve integers beyond Number.MAX_SAFE_INTEGER', () => {
  assert.equal(compareSequence('9007199254740992', '9007199254740993'), -1)
  assert.deepEqual(historyMessages({ pages: [{ items: [
    { id: 'b', sequence: '9007199254740993' }, { id: 'a', sequence: '9007199254740992' }, { id: 'b', sequence: '9007199254740993' },
  ] }] }).map(m => m.id), ['a', 'b'])
})

test('refetch recovers the entire loaded range after a burst, including edited old messages', async () => {
  const client = session(), calls = []
  client.setQueryData(chatKeys.history('room'), { pages: [{ oldestSequence: '51' }, { oldestSequence: '1' }] })
  global.fetch = async url => {
    const before = new URL(url, 'http://fixture').searchParams.get('beforeSequence')
    calls.push(before)
    const max = before ? Number(before) - 1 : 180, min = Math.max(1, max - 49)
    return json({ items: Array.from({ length: max - min + 1 }, (_, i) => ({ id: String(min + i), sequence: String(min + i), text: min + i === 2 ? 'edited' : '' })),
      hasOlder: min > 1, hasNewer: max < 180, oldestSequence: String(min), newestSequence: String(max) })
  }
  const data = await fetchHistory(client, 'room', new AbortController().signal)
  assert.deepEqual(calls, [null, '131', '81', '31'])
  assert.equal(historyMessages(data).length, 180)
  assert.equal(historyMessages(data).find(m => m.id === '2').text, 'edited')
  dispose(client)
})

test('chat sends, reads and resolution never trigger broad business invalidation', async () => {
  const client = session()
  const key = ['business', 'requests', 'detail', 42]
  client.setQueryData(key, { name: 'unchanged' })
  global.fetch = async () => json({})
  await chatsApi.direct(2)
  await chatsApi.send('room', { clientMessageId: 'key', text: 'text', replyToMessageId: null, attachmentIds: [] })
  await chatsApi.read('room', '9007199254740993')
  await new Promise(resolve => setTimeout(resolve, 180))
  assert.equal(client.getQueryState(key).isInvalidated, false)
  dispose(client)
})

test('download completion from an old session is rejected before producing a usable blob', async () => {
  const client = session()
  let complete
  const body = new Promise(resolve => { complete = resolve })
  global.fetch = async () => ({ ok: true, blob: () => body })
  const download = api.downloadBlob('/Chats/room/attachments/file/content')
  await new Promise(resolve => setTimeout(resolve, 0))
  auth.storeTokens('new-account', 'new-refresh')
  complete(new Blob(['private']))
  await assert.rejects(download, e => e.name === 'AbortError')
  dispose(client)
})

const { tabIdForPath, restoreChatTabs } = require('../src/contexts/tabIdentity.ts')
test('all conversation URLs share one workspace tab; unrelated routes keep their identity', () => {
  for (const path of ['/chats', '/chats/room-one', '/chats/room-two?message=1']) assert.equal(tabIdForPath(path), '/chats')
  assert.equal(tabIdForPath('/clients/42'), '/clients/42')
  assert.equal(tabIdForPath('/chatsettings'), '/chatsettings')
})
test('restoration merges old conversation tabs and preserves the active conversation', () => {
  const saved = [
    { id: '/chats/one', path: '/chats/one', title: 'one' },
    { id: '/plan', path: '/plan', title: 'Plan' },
    { id: '/chats/two', path: '/chats/two', title: 'two' },
  ]
  const restored = restoreChatTabs(saved, '/chats/one')
  assert.equal(restored.tabs.length, 2)
  assert.deepEqual(restored.tabs[0], { id: '/chats', path: '/chats/one', title: 'Чаты' })
  assert.equal(restored.activeTabId, '/chats')
  assert.equal(restoreChatTabs(saved, '/plan').activeTabId, '/plan')
})
test('assistant API writes do not invalidate business queries and use backend run endpoints', async () => {
  const client = session(), calls = []
  const key = ['business', 'clients', 'detail', 42]
  client.setQueryData(key, { name: 'keep' })
  global.fetch = async url => { calls.push(url); return json({}) }
  await chatsApi.assistant()
  await chatsApi.assistantRun('room', 'run')
  await chatsApi.retryAssistant('room', 'run')
  await chatsApi.assistantEntity('experience', 42)
  await new Promise(resolve => setTimeout(resolve, 180))
  assert.equal(client.getQueryState(key).isInvalidated, false)
  assert.ok(calls.some(url => url.endsWith('/Chats/assistant')))
  assert.ok(calls.some(url => url.endsWith('/Chats/room/assistant-runs/run/retry')))
  dispose(client)
})
