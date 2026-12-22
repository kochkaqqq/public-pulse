const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function load(relative, imports = {}) {
  const filename = path.join(__dirname, '..', relative);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: name => imports[name] ?? require(name), console, Error }, { filename });
  return exports;
}

const model = load('src/utils/checklistState.ts');
const plain = value => JSON.parse(JSON.stringify(value));
function server(overrides = {}) {
  return {
    CheckListId: 8, ExperienceId: 42, EquipmentWorkedCount: 3,
    EquipmentNames: ['Насос', 'Насос', 'Вентилятор'],
    Items: [
      { CheckListItemId: 1, Name: 'Проверка', ValueType: 'Bool', Value: null, Notes: 'Общее примечание', EquipmentValues: ['true', 'false', ''] },
      { CheckListItemId: 2, Name: 'Давление', ValueType: 'Float', Value: '0', Notes: null, EquipmentValues: ['10', '20', '30'] },
      { CheckListItemId: 3, Name: 'Состояние', ValueType: 'String', Value: 'Общее', Notes: null, EquipmentValues: ['А', 'Б', 'В'] },
    ], ...overrides,
  };
}

test('removing the middle equipment keeps every remaining answer aligned, including duplicate names', () => {
  const original = model.checklistFromServer(server());
  const result = model.checklistPayload(model.removeEquipment(original, original.equipment[1].id));
  assert.deepEqual(plain(result.names), ['Насос', 'Вентилятор']);
  assert.deepEqual(plain(result.items.map(item => item.EquipmentValues)), [['true', ''], ['10', '30'], ['А', 'В']]);
  assert.equal(result.count, 2);
  assert.equal(result.items[0].Notes, 'Общее примечание');
  assert.equal(result.items[1].Value, '0');
  assert.equal(original.equipment.length, 3);
  assert.equal(original.items[1].answers['server-1'], '20');
});

test('adding equipment preserves all existing names, values, and shared fields; new Bool is unanswered', () => {
  const original = model.checklistFromServer(server());
  const next = model.addEquipment(original, 'new');
  const payload = model.checklistPayload(next);
  assert.deepEqual(plain(payload.names), ['Насос', 'Насос', 'Вентилятор', '']);
  assert.deepEqual(plain(payload.items[0].EquipmentValues), ['true', 'false', '', '']);
  assert.deepEqual(plain(payload.items[1].EquipmentValues), ['10', '20', '30', '']);
  assert.equal(payload.items[2].Value, 'Общее');
  assert.equal(original.equipment.length, 3);
});

test('legacy values without names and columns beyond count are never truncated', () => {
  const data = server({ EquipmentWorkedCount: 1, EquipmentNames: ['Первый'] });
  const result = model.checklistPayload(model.checklistFromServer(data));
  assert.equal(result.count, 3);
  assert.deepEqual(plain(result.names), ['Первый', '', '']);
  assert.deepEqual(plain(result.items[1].EquipmentValues), ['10', '20', '30']);
});

test('count without names or values produces unnamed columns with empty answers', () => {
  const data = server({ EquipmentWorkedCount: 5, EquipmentNames: null,
    Items: [{ CheckListItemId: 1, Name: 'Проверка', ValueType: 'Bool', Value: null, EquipmentValues: null }] });
  const result = model.checklistPayload(model.checklistFromServer(data));
  assert.equal(result.count, 5);
  assert.deepEqual(plain(result.items[0].EquipmentValues), ['', '', '', '', '']);
  assert.equal(result.items[0].Value, null);
});

test('no equipment still supports editing and sending shared values and notes', () => {
  let state = model.checklistFromServer(server());
  for (const equipment of [...state.equipment]) state = model.removeEquipment(state, equipment.id);
  const result = model.checklistPayload(state);
  assert.equal(result.count, 0);
  assert.deepEqual(plain(result.items[2].EquipmentValues), []);
  assert.equal(result.items[2].Value, 'Общее');
  assert.equal(result.items[0].Notes, 'Общее примечание');
});

test('progress distinguishes unanswered Bool from explicit No and counts numeric zero', () => {
  assert.equal(model.isChecklistAnswerFilled('Bool', ''), false);
  assert.equal(model.isChecklistAnswerFilled('Bool', 'false'), true);
  assert.equal(model.isChecklistAnswerFilled('Bool', 'true'), true);
  assert.equal(model.isChecklistAnswerFilled('Float', '0'), true);
  assert.equal(model.isChecklistAnswerFilled('String', '  '), false);
});

test('delete protection covers names, explicit No, zero and text; shared fields alone do not trigger it', () => {
  const state = model.addEquipment(model.checklistFromServer(server()), 'new');
  assert.equal(model.equipmentHasData(state, 'new'), false);
  assert.equal(model.equipmentHasData(state, 'server-1'), true);
  state.items[0].answers.new = 'false';
  assert.equal(model.equipmentHasData(state, 'new'), true);
  state.items[0].answers.new = '';
  state.items[1].answers.new = '0';
  assert.equal(model.equipmentHasData(state, 'new'), true);
});

test('server fingerprints ignore property order and detect shared and structural changes', () => {
  const first = server();
  assert.equal(model.checklistFingerprint(first), model.checklistFingerprint({ ...first, Items: first.Items.map(item => ({ ...item })) }));
  const changed = server();
  changed.Items[0].Notes = 'Изменено другим сотрудником';
  assert.notEqual(model.checklistFingerprint(first), model.checklistFingerprint(changed));
  assert.notEqual(model.checklistFingerprint(first), model.checklistFingerprint(server({ Items: [] })));
});

function storageFixture() {
  const data = new Map();
  let failWrite = false;
  let failRead = false;
  const storage = {
    getItem: async key => { if (failRead) throw new Error('read failure'); return data.get(key) ?? null; },
    setItem: async (key, value) => { if (failWrite) throw new Error('disk full'); data.set(key, value); },
    removeItem: async key => { data.delete(key); },
  };
  return {
    module: load('src/store/checklistDrafts.ts', { '@react-native-async-storage/async-storage': storage }),
    data, failWrite: value => { failWrite = value; }, failRead: value => { failRead = value; },
  };
}
function draft(state = model.checklistFromServer(server()), revision = 'initial') {
  return { version: 1, experienceId: 42, workerId: 7, checklistId: 8, revision, baseFingerprint: model.checklistFingerprint(server()), state };
}

test('drafts survive a storage reload and are isolated per worker and visit', async () => {
  const { module: storage } = storageFixture();
  await storage.writeChecklistDraft(draft());
  assert.deepEqual(plain(await storage.readChecklistDraft(42, 7)), plain(draft()));
  assert.equal(await storage.readChecklistDraft(42, 8), null);
  assert.equal(await storage.readChecklistDraft(43, 7), null);
});

test('rapid writes, immediate read and save cleanup execute in order', async () => {
  const { module: storage } = storageFixture();
  const first = draft();
  const last = draft(model.addEquipment(first.state, 'new'), 'last');
  const writeOne = storage.writeChecklistDraft(first);
  const writeTwo = storage.writeChecklistDraft(last);
  const read = storage.readChecklistDraft(42, 7);
  const clear = storage.clearChecklistDraft(42, 7, last.revision);
  await Promise.all([writeOne, writeTwo, clear]);
  assert.deepEqual(plain(await read), plain(last));
  assert.equal(await storage.readChecklistDraft(42, 7), null);
});

test('a late server response cannot delete input from a reopened screen', async () => {
  const { module: storage } = storageFixture();
  const submitted = draft();
  await storage.writeChecklistDraft(submitted);
  const newer = draft(model.addEquipment(submitted.state, 'newer-screen'), 'newer');
  await storage.writeChecklistDraft(newer);
  await storage.clearChecklistDraft(42, 7, submitted.revision);
  assert.deepEqual(plain(await storage.readChecklistDraft(42, 7)), plain(newer));
});

test('a failed write is reported, preserves the prior draft and does not poison later retries', async () => {
  const fixture = storageFixture();
  await fixture.module.writeChecklistDraft(draft());
  fixture.failWrite(true);
  const changed = draft(model.addEquipment(draft().state, 'new'));
  await assert.rejects(fixture.module.writeChecklistDraft(changed), /disk full/);
  assert.equal((await fixture.module.readChecklistDraft(42, 7)).state.equipment.length, 3);
  fixture.failWrite(false);
  await fixture.module.writeChecklistDraft(changed);
  assert.equal((await fixture.module.readChecklistDraft(42, 7)).state.equipment.length, 4);
});

test('read failure and corrupt drafts are reported without deleting the local copy', async () => {
  const fixture = storageFixture();
  const key = fixture.module.checklistDraftKey(42, 7);
  fixture.failRead(true);
  await assert.rejects(fixture.module.readChecklistDraft(42, 7), /read failure/);
  fixture.failRead(false);
  for (const raw of ['{broken', JSON.stringify({ ...draft(), state: { equipment: [], items: [{}] } })]) {
    fixture.data.set(key, raw);
    await assert.rejects(fixture.module.readChecklistDraft(42, 7));
    assert.equal(fixture.data.get(key), raw);
  }
});

function sheetFixture() {
  const native = Object.fromEntries(['KeyboardAvoidingView', 'Modal', 'Pressable', 'ScrollView', 'TextInput', 'TouchableOpacity', 'View'].map(name => [name, name]));
  native.Platform = { OS: 'android' };
  native.StyleSheet = { create: value => value, absoluteFill: {} };
  return load('src/components/EquipmentChecklistSheet.tsx', {
    react: React, 'react-native': native,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '@expo/vector-icons': { MaterialCommunityIcons: 'Icon' },
    './AppText': { AppText: 'AppText' },
    '../theme/tokens': { colors: {}, radius: {}, spacing: {}, touchTargetMin: 48 },
  }).EquipmentChecklistSheet;
}
function elements(root) {
  if (!root || typeof root !== 'object') return [];
  if (Array.isArray(root)) return root.flatMap(elements);
  if (typeof root.type === 'function') return elements(root.type(root.props));
  return [root, ...elements(root.props?.children)];
}

test('equipment sheets show only individual answers; shared fields are edited from the common sheet', () => {
  const Sheet = sheetFixture();
  let state = model.checklistFromServer(server());
  const props = { state, selection: 'server-1', editable: true, onClose() {}, onChange(update) { state = update(state); } };
  const first = elements(Sheet(props));
  const answer = first.find(element => element.type === 'TextInput' && element.props.accessibilityLabel === 'Ответ для этого оборудования');
  answer.props.onChangeText('25');
  assert.equal(state.items[1].answers['server-1'], '25');
  assert.equal(state.items[1].answers['server-0'], '10');
  assert.equal(first.filter(element => element.props?.accessibilityLabel === 'Главное значение').length, 0);
  assert.equal(first.filter(element => element.type === 'TextInput' && element.props.multiline).length, 0);
  const commonTree = elements(Sheet({ ...props, state, selection: 'common' }));
  const common = commonTree.find(element => element.type === 'TextInput' && element.props.accessibilityLabel === 'Главное значение');
  common.props.onChangeText('Обновлённое общее');
  const other = elements(Sheet({ ...props, state, selection: 'server-0' }));
  assert.equal(other.filter(element => element.props?.accessibilityLabel === 'Главное значение').length, 0);
  assert.equal(other.filter(element => element.type === 'TextInput' && element.props.multiline).length, 0);
  const reopenedCommon = elements(Sheet({ ...props, state, selection: 'common' }));
  assert.equal(reopenedCommon.find(element => element.type === 'TextInput' && element.props.accessibilityLabel === 'Главное значение').props.value, 'Обновлённое общее');
  assert.equal(reopenedCommon.filter(element => element.type === 'TextInput' && element.props.multiline).length, 3);
  assert.equal(state.items[1].answers['server-1'], '25');
});

test('all sheet close actions preserve already entered values; read-only mode disables every input', () => {
  const Sheet = sheetFixture();
  let state = model.checklistFromServer(server());
  let closed = 0;
  const tree = elements(Sheet({ state, selection: 'server-0', editable: false,
    onChange() { throw new Error('read-only'); }, onClose() { closed++; } }));
  assert.ok(tree.filter(element => element.type === 'TextInput').every(element => element.props.editable === false));
  assert.ok(tree.filter(element => element.props?.accessibilityRole === 'radio').every(element => element.props.disabled));
  tree.find(element => element.type === 'Modal').props.onRequestClose();
  tree.find(element => element.type === 'Pressable').props.onPress();
  tree.find(element => element.props?.accessibilityLabel === 'Закрыть чеклист' && element.type === 'TouchableOpacity').props.onPress();
  assert.equal(closed, 3);
  assert.equal(state.items[1].answers['server-0'], '10');
});

test('common sheet is available without equipment and contains no individual answers', () => {
  const Sheet = sheetFixture();
  const state = model.checklistFromServer(server({ EquipmentWorkedCount: 0, EquipmentNames: [],
    Items: server().Items.map(item => ({ ...item, EquipmentValues: [] })) }));
  const tree = elements(Sheet({ state, selection: 'common', editable: true, onChange() {}, onClose() {} }));
  assert.equal(tree.filter(element => element.props?.accessibilityLabel === 'Ответ для этого оборудования').length, 0);
  assert.equal(tree.filter(element => element.type === 'TextInput' && element.props.multiline).length, 3);
});

// Unit-level lifecycle driver for this hook's three React primitives. Native
// rendering and keyboard behavior still require a device smoke test.
function hookFixture({ initialDraft = null, readError = false } = {}) {
  const slots = [];
  const effects = [];
  let cursor = 0;
  let pending = true;
  let current;
  let savedDraft = initialDraft;
  let writeError = false;
  let cleanupError = false;
  let saveApi = async () => server();
  let calls = 0;
  let cancelled = 0;
  const props = { server: server(), editable: true };
  const hooks = {
    useRef(initial) { const index = cursor++; slots[index] ??= { current: initial }; return slots[index]; },
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => {
        const next = typeof value === 'function' ? value(slots[index]) : value;
        if (!Object.is(next, slots[index])) { slots[index] = next; pending = true; }
      }];
    },
    useEffect(callback, dependencies) {
      const index = cursor++;
      const prior = slots[index];
      if (!prior || dependencies.some((value, position) => !Object.is(value, prior.dependencies[position]))) {
        effects.push(() => { prior?.cleanup?.(); slots[index] = { dependencies, cleanup: callback() }; });
      }
    },
  };
  const storage = {
    async readChecklistDraft() { if (readError) throw new Error('read failed'); return savedDraft; },
    async writeChecklistDraft(value) { if (writeError) throw new Error('write failed'); savedDraft = value; },
    async clearChecklistDraft(_experienceId, _workerId, revision) {
      if (cleanupError) throw new Error('cleanup failed');
      if (savedDraft?.revision === revision) savedDraft = null;
    },
  };
  const { useChecklistEditor } = load('src/hooks/useChecklistEditor.ts', {
    react: hooks,
    '@tanstack/react-query': { useQueryClient: () => ({ async cancelQueries() { cancelled++; } }) },
    '../api/experiences': { experiencesApi: { upsertCheckList: async (...args) => { calls++; return saveApi(...args); } } },
    '../store/checklistDrafts': storage, '../utils/checklistState': model,
  });
  function render() {
    let guard = 0;
    while (pending) {
      assert.ok(guard++ < 20, 'hook must settle without a render loop');
      pending = false; cursor = 0;
      current = useChecklistEditor(42, 7, props.server, props.editable, value => { props.server = value; pending = true; });
      while (effects.length) effects.shift()();
    }
    return current;
  }
  return {
    props, render, get current() { return current; }, get savedDraft() { return savedDraft; },
    get calls() { return calls; }, get cancelled() { return cancelled; },
    async flush() { render(); await new Promise(resolve => setImmediate(resolve)); return render(); },
    refresh(value) { props.server = value; pending = true; render(); },
    lock() { props.editable = false; pending = true; render(); },
    setSave(action) { saveApi = action; }, setWriteError(value) { writeError = value; },
    setReadError(value) { readError = value; }, setCleanupError(value) { cleanupError = value; },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
  };
}

test('push flush awaits the latest input and propagates local storage failure without submitting', async () => {
  const fixture = hookFixture();
  await fixture.flush();
  fixture.current.change(previous => ({ ...previous, items: previous.items.map((item,index) => index ? item : { ...item, notes:'Последний ввод перед push' }) }));
  await fixture.current.flushDraft();
  assert.equal(fixture.savedDraft.state.items[0].notes,'Последний ввод перед push');
  assert.equal(fixture.calls,0);
  fixture.setWriteError(true);
  await assert.rejects(fixture.current.flushDraft(),/write failed/);
  assert.equal(fixture.calls,0);
  fixture.unmount();
});

test('hook restores a draft automatically, flags server changes, and never overwrites edits on refresh', async () => {
  const local = draft();
  local.state.items[0].notes = 'Мой черновик';
  const fixture = hookFixture({ initialDraft: local });
  await fixture.flush();
  assert.equal(fixture.current.ready, true);
  assert.equal(fixture.current.state.items[0].notes, 'Мой черновик');
  const newer = server();
  newer.Items[0].Notes = 'Чужое изменение';
  fixture.refresh(newer);
  assert.equal(fixture.current.serverChanged, true);
  assert.equal(fixture.current.state.items[0].notes, 'Мой черновик');
  const beforeLock = fixture.current;
  fixture.lock();
  beforeLock.change(previous => model.addEquipment(previous, 'forbidden'));
  assert.equal(fixture.current.canEdit, false);
  assert.equal(await beforeLock.save(), false);
  assert.equal(fixture.calls, 0);
  assert.equal(fixture.savedDraft.state.equipment.length, 3);
});

test('hook blocks edits and duplicate saves immediately while a slow request is in flight', async () => {
  const fixture = hookFixture();
  await fixture.flush();
  fixture.current.change(previous => model.addEquipment(previous, 'new'));
  await fixture.flush();
  let complete;
  fixture.setSave(() => new Promise(resolve => { complete = resolve; }));
  const beforeRender = fixture.current;
  const saving = beforeRender.save();
  beforeRender.change(previous => model.addEquipment(previous, 'must-not-appear'));
  assert.equal(await beforeRender.save(), false);
  fixture.render();
  assert.equal(fixture.current.canEdit, false);
  assert.equal(fixture.calls, 1);
  assert.equal(fixture.current.state.equipment.length, 4);
  const payload = model.checklistPayload(fixture.current.state);
  complete(server({ EquipmentWorkedCount: payload.count, EquipmentNames: payload.names,
    Items: payload.items.map(item => ({ ...item, CheckListItemId: item.Id })) }));
  assert.equal(await saving, true);
  await fixture.flush();
  assert.equal(fixture.cancelled, 1);
  assert.equal(fixture.savedDraft, null);
  assert.equal(fixture.current.storageStatus, 'server');
  assert.equal(fixture.current.state.equipment.length, 4);
});

test('failed server save retains the local draft, unlocks input, and exposes the error', async () => {
  const fixture = hookFixture();
  await fixture.flush();
  fixture.current.change(previous => model.addEquipment(previous, 'offline'));
  await fixture.flush();
  fixture.setSave(async () => { throw new Error('Нет сети'); });
  assert.equal(await fixture.current.save(), false);
  await fixture.flush();
  assert.equal(fixture.current.error, 'Нет сети');
  assert.equal(fixture.current.canEdit, true);
  assert.equal(fixture.current.storageStatus, 'local');
  assert.equal(fixture.savedDraft.state.equipment.length, 4);
});

test('hook reports storage failures and retry writes the latest state', async () => {
  const fixture = hookFixture();
  await fixture.flush();
  fixture.setWriteError(true);
  fixture.current.change(previous => model.addEquipment(previous, 'retry'));
  await fixture.flush();
  assert.equal(fixture.current.storageStatus, 'error');
  assert.equal(fixture.current.state.equipment.length, 4);
  fixture.setWriteError(false);
  fixture.current.retryStorage();
  await fixture.flush();
  assert.equal(fixture.current.storageStatus, 'local');
  assert.equal(fixture.savedDraft.state.equipment.length, 4);
});

test('hook prevents editing until storage can be read, and ignores a late read after unmount', async () => {
  const fixture = hookFixture({ readError: true });
  await fixture.flush();
  assert.equal(fixture.current.ready, false);
  assert.match(fixture.current.loadError, /read failed/);
  assert.equal(fixture.current.canEdit, false);
  fixture.setReadError(false);
  fixture.current.retryLoad();
  await fixture.flush();
  assert.equal(fixture.current.ready, true);
  assert.equal(fixture.current.loadError, null);
  const unmounted = hookFixture({ initialDraft: draft(model.addEquipment(draft().state, 'unmounted')) });
  unmounted.render();
  unmounted.unmount();
  await unmounted.flush();
  assert.equal(unmounted.current.ready, false);
});

test('a failed cleanup can be retried after server normalization without leaving an obsolete draft', async () => {
  const fixture = hookFixture();
  await fixture.flush();
  fixture.current.change(previous => model.addEquipment(previous, 'local-identity'));
  await fixture.flush();
  const revision = fixture.savedDraft.revision;
  fixture.setCleanupError(true);
  assert.equal(await fixture.current.save(), true);
  await fixture.flush();
  assert.equal(fixture.current.storageStatus, 'error');
  assert.match(fixture.current.error, /Не удалось удалить/);
  assert.equal(fixture.savedDraft.revision, revision);
  fixture.setCleanupError(false);
  assert.equal(await fixture.current.save(), true);
  await fixture.flush();
  assert.equal(fixture.current.storageStatus, 'server');
  assert.equal(fixture.savedDraft, null);
});
