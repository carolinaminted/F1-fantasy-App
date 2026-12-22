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
  assert.deepEqual(tc.functionMocks[0], {
    function: 'exists',
    args: [{ exactValue: `${DOCS}/users/m1` }],
    result: { value: true },
  });
});

test("an admin's profile mirrors the claim through a get() mock", () => {
  const tc = expandCase(['admin read', 'admin', 'get', 'users/m1', null, {}, 'ALLOW']);
  assert.deepEqual(tc.functionMocks[1], {
    function: 'get',
    args: [{ exactValue: `${DOCS}/users/a1` }],
    result: { value: { data: { isAdmin: true } } },
  });
});

test('a removed admin still holds the claim but their profile says otherwise', () => {
  const tc = expandCase(['revoked read', 'revoked', 'get', 'users/m1', null, {}, 'DENY']);
  assert.equal(tc.request.auth.token.admin, true);
  assert.deepEqual(tc.functionMocks[1].result, { value: { data: { isAdmin: false } } });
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

// Result shapes below are copied from Rules API responses (probe, 2026-12-02). A clean deny or
// allow carries only `visitedExpressions`; an evaluation error adds `debugMessages` and
// `errorPosition`, and the API still reports state SUCCESS when a DENY was expected.
const CLEAN_DENY = { state: 'SUCCESS', visitedExpressions: [{ sourcePosition: { line: 6, column: 22, currentOffset: 193, endOffset: 197 }, value: false }] };
const CLEAN_ALLOW = { state: 'SUCCESS', visitedExpressions: [{ sourcePosition: { line: 14, column: 37, currentOffset: 716, endOffset: 719 }, value: true }] };
const ERRORED = {
  state: 'SUCCESS',
  debugMessages: ['Error: firestore.rules line [9], column [43]. Property missing is undefined on object.'],
  errorPosition: { fileName: 'firestore.rules', line: 9, column: 43, currentOffset: 317, endOffset: 324 },
};

test('a DENY expectation does not pass on an evaluation error', () => {
  const [out] = compareResults([['d', 'member', 'get', 'x/1', null, {}, 'DENY']], { testResults: [ERRORED] });
  assert.equal(out.ok, false);
  assert.equal(out.error, true);
  assert.equal(out.detail, 'evaluation error: firestore.rules line [9], column [43]. Property missing is undefined on object.');
});

test('an ALLOW expectation on an evaluation error is also an error, not a plain mismatch', () => {
  const [out] = compareResults([['a', 'member', 'get', 'x/1', null, {}, 'ALLOW']], { testResults: [{ ...ERRORED, state: 'FAILURE' }] });
  assert.equal(out.ok, false);
  assert.equal(out.error, true);
});

test('an error with no message still reports where it happened', () => {
  const [out] = compareResults([['d', 'member', 'get', 'x/1', null, {}, 'DENY']], { testResults: [{ state: 'SUCCESS', errorPosition: ERRORED.errorPosition }] });
  assert.equal(out.ok, false);
  assert.equal(out.detail, 'evaluation error: at line 9, column 43');
});

test('a clean DENY passes', () => {
  const [out] = compareResults([['d', 'member', 'get', 'x/1', null, {}, 'DENY']], { testResults: [CLEAN_DENY] });
  assert.deepEqual(out, { name: 'd', expect: 'DENY', ok: true, detail: '' });
});

test('a clean DENY that expected ALLOW is a plain failure, not an error', () => {
  const [out] = compareResults([['a', 'member', 'get', 'x/1', null, {}, 'ALLOW']], { testResults: [{ ...CLEAN_DENY, state: 'FAILURE' }] });
  assert.deepEqual(out, { name: 'a', expect: 'ALLOW', ok: false, detail: '' });
});

test('an ALLOW passes with benign output: visited expressions, and a debug message that is not an error', () => {
  const rows = [['a', 'member', 'get', 'x/1', null, {}, 'ALLOW'], ['b', 'member', 'get', 'x/2', null, {}, 'ALLOW']];
  // The second shape is synthetic: the API never produced a non-error debug message in the probe.
  const out = compareResults(rows, { testResults: [CLEAN_ALLOW, { ...CLEAN_ALLOW, debugMessages: ['Mock exists() matched'] }] });
  assert.equal(out[0].ok, true);
  assert.equal(out[1].ok, true);
  assert.equal(out[1].error, undefined);
});
