const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename)
const { changedWorkerTimes } = require('../src/utils/workerReportTimes.ts')

test('editing one shift excludes unchanged shifts and employees without times', () => {
  const original = {
    1: { timeStart: '2026-10-20T09:00:00', timeEnd: null },
    2: { timeStart: '2026-10-20T10:00:00', timeEnd: null },
  }
  const current = { ...original, 1: { ...original[1], timeEnd: '2026-10-20T18:00:00' } }
  assert.deepEqual(changedWorkerTimes([1, 2, 3], current, original), [{ workerId: 1, ...current[1] }])
  assert.deepEqual(changedWorkerTimes([1, 2, 3], current, current), [])
})

test('initial filling and clearing a recorded end are changes', () => {
  const filled = { timeStart: '2026-10-20T09:00:00', timeEnd: '2026-10-20T18:00:00' }
  assert.deepEqual(changedWorkerTimes([1], { 1: filled }, {}), [{ workerId: 1, ...filled }])
  const cleared = { ...filled, timeEnd: null }
  assert.deepEqual(changedWorkerTimes([1], { 1: cleared }, { 1: filled }), [{ workerId: 1, ...cleared }])
})
