const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { QueryClient, QueryObserver } = require('@tanstack/react-query');

function load(relative, imports = {}, globals = {}) {
  const filename = path.join(__dirname, '..', relative);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports, require: name => imports[name] ?? require(name),
    AbortController, FormData, Error, setTimeout, clearTimeout, console, ...globals,
  }, { filename });
  return exports;
}

test('report and relationship changes refresh mounted lists and leave inactive variants stale', async () => {
  const { affectedFamilies } = load('src/data/changes.ts');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } } });
  let serverValue = 1;
  const observer = new QueryObserver(client, {
    queryKey: ['experiences', 'mobile', '2026-10-28', 7], queryFn: async () => serverValue,
  });
  const stop = observer.subscribe(() => {});
  await observer.refetch();
  client.setQueryData(['experiences', 'mobile', '2026-10-27', 7], 1);
  client.setQueryData(['workers', 'selection'], [{ Id: 7 }]);
  serverValue = 2;
  const families = affectedFamilies('reports');
  await client.invalidateQueries({ predicate: query => families.includes(query.queryKey[0]) });
  assert.equal(observer.getCurrentResult().data, 2);
  assert.equal(client.getQueryState(['experiences', 'mobile', '2026-10-27', 7]).isInvalidated, true);
  assert.equal(client.getQueryState(['workers', 'selection']).isInvalidated, false);
  assert.ok(affectedFamilies('clients').includes('requests'));
  assert.ok(affectedFamilies('requests').includes('experiences'));
  assert.ok(affectedFamilies('additional_works').includes('experiences'));
  stop(); client.clear();
});

test('the report query can cache a missing report and later load the saved report', async () => {
  let response = new Response(null, { status: 204 });
  const api = load('src/api/client.ts', {
    '../config': { API_BASE_URL: 'https://test.invalid' },
    '../data/changes': { publishDataChange: () => {} },
  }, { fetch: async () => response });
  const { reportsApi } = load('src/api/reports.ts', { './client': api });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const query = {
    queryKey: ['reports', 'byExperience', 3424],
    queryFn: ({ signal }) => reportsApi.getByExperience(3424, signal),
  };

  try {
    assert.equal(await client.fetchQuery(query), null);
    assert.equal(client.getQueryState(query.queryKey).status, 'success');

    response = Response.json({ id: 3, experienceId: 3424 });
    const report = await client.fetchQuery(query);
    assert.equal(report.Id, 3);
    assert.equal(report.ExperienceId, 3424);
  } finally {
    client.clear();
  }
});

test('domain notifications occur after success and unsuccessful writes are not retried', async () => {
  const changes = [];
  let calls = 0;
  let success = false;
  const api = load('src/api/client.ts', {
    '../config': { API_BASE_URL: 'https://test.invalid' },
    '../data/changes': { publishDataChange: family => changes.push(family) },
  }, {
    fetch: async () => {
      calls++;
      return success
        ? new Response(JSON.stringify({ id: 3 }), { headers: { 'content-type': 'application/json' } })
        : new Response('failure', { status: 500 });
    },
  });
  api.setAuthSession({ accessToken: 'token', refreshToken: 'refresh' });
  await assert.rejects(api.apiRequest('/reports/UpdateReport', { method: 'PUT', changeFamily: 'reports' }));
  assert.equal(calls, 1);
  assert.deepEqual(changes, []);
  success = true;
  await api.apiRequest('/reports/UpdateReport', { method: 'PUT', changeFamily: 'reports' });
  assert.deepEqual(changes, ['reports']);
});

test('late response from previous account cannot publish data changes or expire the new account', async () => {
  let finish;
  let notifications = 0;
  let expired = 0;
  const api = load('src/api/client.ts', {
    '../config': { API_BASE_URL: 'https://test.invalid' },
    '../data/changes': { publishDataChange: () => notifications++ },
  }, { fetch: () => new Promise(resolve => { finish = resolve; }) });
  api.registerSessionExpired(() => expired++);
  api.setAuthSession({ accessToken: 'old', refreshToken: 'old' });
  const request = api.apiRequest('/reports/UpdateReport', { method: 'PUT', changeFamily: 'reports' });
  api.setAuthSession({ accessToken: 'new', refreshToken: 'new' });
  finish(new Response('{}', { status: 401 }));
  await assert.rejects(request, /Сессия изменилась/);
  assert.equal(notifications, 0);
  assert.equal(expired, 0);
  assert.equal(api.getAccessToken(), 'new');
});

test('query cancellation reaches transport and does not trigger retries', async () => {
  let calls = 0;
  const api = load('src/api/client.ts', {
    '../config': { API_BASE_URL: 'https://test.invalid' },
    '../data/changes': { publishDataChange: () => {} },
  }, { fetch: async (_url, options) => {
    calls++;
    return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => {
      const error = new Error('aborted'); error.name = 'AbortError'; reject(error);
    }));
  } });
  const controller = new AbortController();
  const request = api.apiRequest('/Clients/GetClient?id=7', { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, /aborted/);
  assert.equal(calls, 1);
});

function draftStore() {
  const values = new Map();
  const storage = {
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  };
  return { values, storage, api: load('src/store/reportDrafts.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: storage },
  }) };
}
const draft = (revision, doneWork = revision) => ({
  experienceId: 42, workerId: 7, reportId: 1, updatedAt: revision, revision,
  doneWork, usedMaterials: '', futureEquipment: '', remainWork: '',
  isWorkDone: false, isWorkplaceClean: false, isWorkAccept: false,
  media: [{ id: 'photo', localUri: 'file://photo', fileName: 'photo.jpg', mimeType: 'image/jpeg', description: '', isUploadedToS3: false }],
  existingMedia: [], removedMedia: [],
});

test('finishing queued revision does not delete or mutate a newer draft', async () => {
  const { api } = draftStore();
  await api.saveReportDraft(draft('old'));
  await api.saveReportDraft(draft('new', 'new unsent edit'));
  await api.updateDraftMediaS3Key(42, 7, 'photo', { FileLink: 's3/old', Name: 'photo.jpg' }, 'old');
  await api.clearReportDraft(42, 7, 'old');
  const latest = await api.getReportDraft(42, 7);
  assert.equal(latest.doneWork, 'new unsent edit');
  assert.equal(latest.media[0].isUploadedToS3, false);
  assert.equal(await api.getReportDraft(42, 8), null);
});

test('uploaded media keeps submitted revision eligible for successful cleanup', async () => {
  const { api } = draftStore();
  await api.saveReportDraft(draft('submitted'));
  await api.updateDraftMediaS3Key(42, 7, 'photo', { FileLink: 's3/current', Name: 'photo.jpg' }, 'submitted');
  assert.equal((await api.getReportDraft(42, 7)).media[0].s3Key, 's3/current');
  await api.clearReportDraft(42, 7, 'submitted');
  assert.equal(await api.getReportDraft(42, 7), null);
});

test('concurrent cleanup and newer autosave serialize without losing newer edits', async () => {
  const { api, storage } = draftStore();
  await api.saveReportDraft(draft('submitted'));
  const getItem = storage.getItem;
  let release;
  storage.getItem = async key => {
    const value = await getItem(key);
    await new Promise(resolve => { release = resolve; });
    return value;
  };
  const clearing = api.clearReportDraft(42, 7, 'submitted');
  while (!release) await new Promise(resolve => setImmediate(resolve));
  const saving = api.saveReportDraft(draft('newer'));
  storage.getItem = getItem;
  release();
  await Promise.all([clearing, saving]);
  assert.equal((await api.getReportDraft(42, 7)).revision, 'newer');
});

test('a prior refresh cannot expire a later login or block its own token refresh', async () => {
  let finishOld;
  let refreshCalls = 0;
  let expired = 0;
  const expiredToken = `header.${Buffer.from(JSON.stringify({ exp: 1 })).toString('base64')}.sig`;
  const api = load('src/api/client.ts', {
    '../config': { API_BASE_URL: 'https://test.invalid' },
    '../data/changes': { publishDataChange: () => {} },
  }, { fetch: async () => {
    refreshCalls++;
    if (refreshCalls === 1) return new Promise(resolve => { finishOld = resolve; });
    return new Response(JSON.stringify({ accessToken: 'fresh-new', refreshToken: 'refresh-new' }), {
      headers: { 'content-type': 'application/json' },
    });
  } });
  api.registerSessionExpired(() => expired++);
  api.setAuthSession({ accessToken: expiredToken, refreshToken: 'old' });
  const old = api.getValidAccessToken();
  const rejectedOld = assert.rejects(old, /Сессия изменилась/);
  api.setAuthSession({ accessToken: expiredToken, refreshToken: 'new' });
  assert.equal(await api.getValidAccessToken(), 'fresh-new');
  finishOld(new Response('{}', { status: 401 }));
  await rejectedOld;
  assert.equal(refreshCalls, 2);
  assert.equal(expired, 0);
  assert.equal(api.getAccessToken(), 'fresh-new');
});

test('retry policy excludes validation and cancellation and backs off connection retries', () => {
  const { isTransientError, retryDelay } = load('src/data/policy.ts');
  for (const status of [400, 401, 403, 404, 409, 422]) assert.equal(isTransientError({ status }), false);
  assert.equal(isTransientError({ name: 'AbortError' }), false);
  for (const statusCode of [0, 408, 429, 500, 503]) assert.equal(isTransientError({ statusCode }), true);
  assert.deepEqual([0, 1, 2, 3, 4].map(retryDelay), [2000, 5000, 10000, 30000, 30000]);
});

test('queue processing stops after logout, same-worker relogin, replacement or removal', () => {
  const { isQueueOperationCurrent } = load('src/data/queuePolicy.ts');
  const current = {
    alive: true, startedEpoch: 5, currentEpoch: 5, ownerId: 7,
    itemWorkerId: 7, itemId: 'submission-1', queuedIds: ['submission-1'],
  };
  assert.equal(isQueueOperationCurrent(current), true);
  assert.equal(isQueueOperationCurrent({ ...current, alive: false }), false);
  assert.equal(isQueueOperationCurrent({ ...current, currentEpoch: 6 }), false);
  assert.equal(isQueueOperationCurrent({ ...current, ownerId: 8 }), false);
  assert.equal(isQueueOperationCurrent({ ...current, queuedIds: ['submission-2'] }), false);
  assert.equal(isQueueOperationCurrent({ ...current, queuedIds: [] }), false);
});
