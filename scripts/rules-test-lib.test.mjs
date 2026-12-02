import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOCS, REQUEST_TIME, NOW, EARLIER, ROLES, encodeTime,
  expandCase, validateCases, buildRequestBody, compareResults,
} from './rules-test-lib.mjs';

test('a signed-out read has null auth and no mocks', () => {
  const tc = expandCase(['anon read', 'anon', 'get', 'app_state/maintenance', null, {}, 'ALLOW']);
  assert.deepEqual(tc, {
    expectation: 'ALLOW',
    request: { path: `${DOCS}/app_state/maintenance`, method: 'get', time: REQUEST_TIME, auth: null },
    resource: { data: {} },
  });
});

test('a member carries uid, token and an exists() mock for their profile', () => {
  const tc = expandCase(['member read', 'member', 'get', 'userPicks/m2', null, {}, 'ALLOW']);
  assert.deepEqual(tc.request.auth, { uid: 'm1', token: ROLES.member.token });
  assert.deepEqual(tc.functionMocks, [{
    function: 'exists',
    args: [{ exactValue: `${DOCS}/users/m1` }],
    result: { value: true },
  }]);
});

test('an orphan login is signed in but has no profile', () => {
  const tc = expandCase(['orphan read', 'orphan', 'get', 'userPicks/m2', null, {}, 'DENY']);
  assert.equal(tc.request.auth.uid, 'o1');
  assert.equal(tc.functionMocks[0].result.value, false);
});

test('incoming data goes to request.resource, existing data to resource, with times substituted', () => {
  const tc = expandCase(['update', 'member', 'update', 'users/m1',
    { a: NOW, nested: [{ b: EARLIER }] }, { a: 'old' }, 'DENY']);
  assert.deepEqual(tc.request.resource, { data: { a: encodeTime(REQUEST_TIME), nested: [{ b: encodeTime('2026-11-01T12:00:00Z') }] } });
  assert.deepEqual(tc.resource, { data: { a: 'old' } });
});

test('a create has no existing resource', () => {
  const tc = expandCase(['create', 'member', 'create', 'users/m1', { a: 1 }, null, 'ALLOW']);
  assert.equal('resource' in tc, false);
});

test('validateCases refuses unknown roles, bad expectations and duplicate names', () => {
  assert.throws(() => validateCases([['x', 'ghost', 'get', 'a/b', null, {}, 'ALLOW']]), /unknown role/);
  assert.throws(() => validateCases([['x', 'anon', 'get', 'a/b', null, {}, 'MAYBE']]), /ALLOW or DENY/);
  assert.throws(() => validateCases([
    ['same', 'anon', 'get', 'a/b', null, {}, 'ALLOW'],
    ['same', 'anon', 'get', 'a/c', null, {}, 'ALLOW'],
  ]), /duplicate/);
});

test('buildRequestBody wraps the source and the expanded cases', () => {
  const body = buildRequestBody('rules_version = \'2\';', [['r', 'anon', 'get', 'a/b', null, {}, 'DENY']]);
  assert.deepEqual(body.source, { files: [{ name: 'firestore.rules', content: 'rules_version = \'2\';' }] });
  assert.equal(body.testSuite.testCases.length, 1);
});

test('compareResults pairs results with cases by position', () => {
  const rows = [['a', 'anon', 'get', 'x/1', null, {}, 'ALLOW'], ['b', 'anon', 'get', 'x/2', null, {}, 'DENY']];
  const out = compareResults(rows, { testResults: [{ state: 'SUCCESS' }, { state: 'FAILURE', debugMessages: ['why'] }] });
  assert.deepEqual(out, [
    { name: 'a', expect: 'ALLOW', ok: true, detail: '' },
    { name: 'b', expect: 'DENY', ok: false, detail: 'why' },
  ]);
  assert.throws(() => compareResults(rows, { testResults: [] }), /expected 2 results/);
});
