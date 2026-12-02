# [SEC-02] + [SEC-08] Rules Lockdown Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `firestore.rules` trusts the admin claim instead of a profile field, gates member reads on a real `users` document, and allows each client write only in the shape the code sends — phase B1 (deployable with SEC-01) and phase B2 (after `[C-1]` and `[SEC-03]`), both proven by a Rules API test harness.

**Architecture:** A pure ESM module (`scripts/rules-test-lib.mjs`) turns compact case rows into Firebase Rules API `TestCase`s; a CLI (`scripts/rules-test.mjs`) sends the working-tree `firestore.rules` plus `scripts/rules-cases.mjs` to `projects.test` for `formula-fantasy-staging` and fails on any mismatch. Nothing is deployed and no data is read or written. Each rules task adds its cases first (they fail against the old rules), then changes the rules until every case passes.

**Tech Stack:** Firestore Security Rules v2, Firebase Rules REST API v1 (`projects.test`), Node 22 (`fetch`, `node:test`), `gcloud auth print-access-token`.

**Spec:** `docs/superpowers/specs/2026-11-30-sec02-sec08-rules-lockdown-design.md` — read it before Task 1.

## Global Constraints

- **The only cloud call allowed is the Rules API `test` method**, via `scripts/rules-test.mjs`. It evaluates; it deploys nothing and touches no data. No `./deploy-staging.sh` (dry-run included), no `firebase`, no `deploy-prod-rules.sh` (even `--dry-run` reads production), no other `gcloud` beyond `auth print-access-token`.
- Run the harness as `--account carolinaminted@gmail.com`. If `gcloud auth print-access-token` fails (expired login), **stop and ask the user** to run `gcloud auth login carolinaminted@gmail.com`; never print a token.
- **No push, no merge, no rebase.** Commit only on `feat/sec-02-rules` in `/Users/jhh/Codebase/jhh-ai/.worktrees/lol-sec-02-rules`.
- **No emulators** (user decision).
- **Never weaken a rule to make a case pass.** If a case and the spec disagree, stop and report.
- Commits are conventional and scoped and end with `Refs:` (`[SEC-02]`, `[SEC-08]`, or both) and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Comments in rules only for a non-obvious "why".
- Run git as `git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-sec-02-rules …`, one command per call, if the session did not start in the worktree.

## Differences from the spec (deliberate)

1. **`rate_limits`, `rate_limits_ip`, `email_verifications`: admin `delete` allowed** (accepted by the user 2026-11-30 and folded into the spec). The Database Manager (`components/DatabaseManagerPage.tsx` → `deleteGenericDocument`) is how an admin clears a member's lockout; closing deletes would remove that. Create and update stay `false`.
2. The harness test file runs directly (`node --test scripts/rules-test-lib.test.mjs`), not through root `npm test`, so `package.json` is untouched — `feat/sec-07-security-headers` changes `npm test` and would conflict.

## Merge and rollout notes (for whoever merges)

- **Phase B1 = this branch up to Task 4's commit; phase B2 = Task 5's commit.** Merge B1 to `staging` with SEC-01 (merge the Task 4 SHA). Merge B2 only after `[C-1]` and `[SEC-03]` are deployed and verified on staging.
- **Production: `[SEC-20]`'s admin-claims bootstrap on `formula-fantasy-1` must run before `./deploy-prod-rules.sh` ships B1**, or every production admin loses admin in the rules at once.
- Before B1's staging deploy, confirm the E2E bot and probe accounts have `users` documents (`isMember()`).
- Database Manager edits that round-trip a `users` document through JSON can change `createdAt`'s type and be refused by the admin update rule. Accepted (`[M-8]`).
- **I-1: under B1, a brand-new sign-up gets refused data listeners until a reload.** `App.tsx` attaches its listeners on `onAuthStateChanged`, before `createUserProfileDocument` commits the `users` doc. Firestore does not retry a refused listener, and `season_config` falls to its "missing" state. B1 must not reach production until `[SEC-03]` is live (`registerMember` writes the `users` doc before the client signs in), or the client attaches data listeners only after the profile exists. Add a fresh-sign-up smoke test to B1's staging checks.
- **Before B1 reaches production, check production `users` docs for a missing or empty `email`.** `EditProfileForm` sends `email` on every save. With `affectedKeys`, an added `email: ''` is a changed key and the owner update is refused. Or drop `email` from the client payload.
- **Before B1 reaches production, compare production `users.email` with the Auth emails, case-sensitively.** Dues create binds `userEmail` to the token email, and the client sends the `users`-doc email. A mismatch blocks the member's Pay button (`handlePay` awaits the log). Alternative: the client sends `auth.currentUser.email`.
- **Before B1 reaches production, confirm every real member has a `users` doc** (count `users` against `public_users` and Auth), because `isMember()` gates member reads.
- **B1 alone does not stop self-enrollment.** Browser sign-up is open and B1's `users` create needs no invite, so a stranger, or a purged member's leftover login, can create a valid `users` doc and then reads as a member. B2 (`users` and `public_users` create `false`) closes it. Consider shipping B1 and B2 to production together once `[C-1]` and `[SEC-03]` are live. Tell the pen-test scoping.
- **Known residual after B2:** members can read rivals' picks before the lock (`userPicks` read is `isMember()`; rules cannot gate by event lock). Track it for the pen test and a later design item.
- **Before B2 or the pen test, add a harness canary row that is meant to evaluation-error, and confirm the harness reports ERROR.** Error detection rests on the undocumented `errorPosition` / `Error: ` format.
- **B2 includes the dues create `isMember()` tightening** (the `fix(rules): require a member to log a dues payment` commit). Before it, any self-created Auth account with no `users` doc could add `initiated` rows.

## File Structure

| File | Responsibility |
|---|---|
| `scripts/rules-test-lib.mjs` (new) | Roles, time sentinels, case → `TestCase` expansion, result comparison. Pure. |
| `scripts/rules-test-lib.test.mjs` (new) | Offline tests for the lib. |
| `scripts/rules-test.mjs` (new) | CLI: token, batches of 50, POST, table, exit code. |
| `scripts/rules-cases.mjs` (new) | The case rows, grouped by collection. |
| `firestore.rules` (modify) | Helpers; B1 per collection (Tasks 2–4); B2 (Task 5). |

---

### Task 1: Rules API harness and spike

**Files:**
- Create: `scripts/rules-test-lib.mjs`, `scripts/rules-test-lib.test.mjs`, `scripts/rules-test.mjs`, `scripts/rules-cases.mjs`

**Interfaces:**
- Produces: `PROJECT`, `DOCS`, `REQUEST_TIME`, `OTHER_TIME`, sentinels `NOW` / `EARLIER`, `ROLES`, `encodeTime(iso)`, `expandCase(row)`, `validateCases(rows)`, `buildRequestBody(source, rows)`, `compareResults(rows, response)`. A case row is `[name, role, method, path, incoming|null, existing|null, 'ALLOW'|'DENY']`; `path` is relative to `/databases/(default)/documents`; `incoming` is the full `request.resource.data`; `existing` is `resource.data`. CLI: `node scripts/rules-test.mjs --account <a> [--rules <file>] [--only <substring>]`.

- [ ] **Step 1: Write the failing lib test** — `scripts/rules-test-lib.test.mjs`:

```js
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
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test scripts/rules-test-lib.test.mjs`
Expected: FAIL, cannot find `./rules-test-lib.mjs`.

- [ ] **Step 3: Implement the lib** — `scripts/rules-test-lib.mjs`:

```js
/**
 * Turns compact rule-test rows into Firebase Rules API TestCases ([SEC-02]). The API evaluates a
 * ruleset source server-side; nothing is deployed and no data is touched.
 */
export const PROJECT = 'formula-fantasy-staging';
export const DOCS = '/databases/(default)/documents';
export const REQUEST_TIME = '2026-12-01T12:00:00Z';
export const OTHER_TIME = '2026-11-01T12:00:00Z';

// Sentinels for "the request's own time" (what serverTimestamp() resolves to) and "any other time".
export const NOW = '$REQUEST_TIME';
export const EARLIER = '$OTHER_TIME';

export const ROLES = {
  anon: null,
  member: { uid: 'm1', token: { email: 'member@example.com' }, member: true },
  other: { uid: 'm2', token: { email: 'other@example.com' }, member: true },
  admin: { uid: 'a1', token: { email: 'admin@example.com', admin: true }, member: true },
  orphan: { uid: 'o1', token: { email: 'orphan@example.com' }, member: false },
};

// How a timestamp value is written inside a test case. Settled by the Task 1 spike: a plain
// RFC 3339 string (spike, 2026-11-30).
export const encodeTime = (iso) => iso;

const substitute = (value) => {
  if (value === NOW) return encodeTime(REQUEST_TIME);
  if (value === EARLIER) return encodeTime(OTHER_TIME);
  if (Array.isArray(value)) return value.map(substitute);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substitute(v)]));
  }
  return value;
};

export const validateCases = (rows) => {
  const seen = new Set();
  for (const [name, role, , , , , expect] of rows) {
    if (!(role in ROLES)) throw new Error(`${name}: unknown role ${role}`);
    if (expect !== 'ALLOW' && expect !== 'DENY') throw new Error(`${name}: expect must be ALLOW or DENY`);
    if (seen.has(name)) throw new Error(`duplicate case name: ${name}`);
    seen.add(name);
  }
};

export const expandCase = ([, role, method, path, incoming, existing, expect]) => {
  const who = ROLES[role];
  // A signed-out request has request.auth == null in production; leaving auth out makes it
  // undefined instead, so isSignedIn() errors rather than returning false (seen in the spike).
  const request = { path: `${DOCS}/${path}`, method, time: REQUEST_TIME, auth: who ? { uid: who.uid, token: who.token } : null };
  if (incoming) request.resource = { data: substitute(incoming) };
  const testCase = { expectation: expect, request };
  if (existing) testCase.resource = { data: substitute(existing) };
  if (who) {
    testCase.functionMocks = [{
      function: 'exists',
      args: [{ exactValue: `${DOCS}/users/${who.uid}` }],
      result: { value: who.member },
    }];
  }
  return testCase;
};

export const buildRequestBody = (source, rows) => ({
  source: { files: [{ name: 'firestore.rules', content: source }] },
  testSuite: { testCases: rows.map(expandCase) },
});

export const compareResults = (rows, response) => {
  const results = response.testResults || [];
  if (results.length !== rows.length) throw new Error(`expected ${rows.length} results, got ${results.length}`);
  return rows.map((row, i) => ({
    name: row[0],
    expect: row[6],
    ok: results[i].state === 'SUCCESS',
    detail: (results[i].debugMessages || []).join(' '),
  }));
};
```

- [ ] **Step 4: Run it and see it pass**

Run: `node --test scripts/rules-test-lib.test.mjs`
Expected: PASS, 8 tests.

- [ ] **Step 5: Write the CLI** — `scripts/rules-test.mjs`:

```js
#!/usr/bin/env node
// Checks firestore.rules against scripts/rules-cases.mjs with the Firebase Rules API test method.
// Evaluation only: nothing is deployed and no Firestore data is read or written.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PROJECT, buildRequestBody, compareResults, validateCases } from './rules-test-lib.mjs';
import cases from './rules-cases.mjs';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const account = flag('--account');
if (!account) {
  console.error('usage: node scripts/rules-test.mjs --account <gcloud account> [--rules firestore.rules] [--only <substring>]');
  process.exit(2);
}
const only = flag('--only');
const selected = only ? cases.filter((row) => row[0].includes(only)) : cases;
validateCases(selected);

const token = execFileSync('gcloud', ['auth', 'print-access-token', '--account', account], { encoding: 'utf8' }).trim();
const source = readFileSync(flag('--rules') || 'firestore.rules', 'utf8');

const BATCH = 50;
let failures = 0;
for (let i = 0; i < selected.length; i += BATCH) {
  const batch = selected.slice(i, i + BATCH);
  const res = await fetch(`https://firebaserules.googleapis.com/v1/projects/${PROJECT}:test`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'x-goog-user-project': PROJECT },
    body: JSON.stringify(buildRequestBody(source, batch)),
  });
  const body = await res.json();
  if (!res.ok) {
    console.error(`Rules API ${res.status}:`, JSON.stringify(body.error ?? body, null, 2));
    process.exit(1);
  }
  const errors = (body.issues || []).filter((issue) => issue.severity === 'ERROR');
  (body.issues || []).forEach((issue) => console.error(`${issue.severity}: ${issue.description} (line ${issue.sourcePosition?.line})`));
  if (errors.length) process.exit(1);
  for (const row of compareResults(batch, body)) {
    if (!row.ok) failures += 1;
    console.log(`${row.ok ? 'pass' : 'FAIL'}  ${row.expect.padEnd(5)}  ${row.name}${!row.ok && row.detail ? `  — ${row.detail}` : ''}`);
  }
}
console.log(`\n${selected.length - failures}/${selected.length} cases as expected`);
process.exit(failures ? 1 : 0);
```

- [ ] **Step 6: Spike cases against the CURRENT rules** — `scripts/rules-cases.mjs`:

```js
import { NOW, EARLIER } from './rules-test-lib.mjs';

// Spike cases against the pre-SEC-02 rules: they settle the request shape and timestamp encoding.
export default [
  ['spike: anon reads maintenance', 'anon', 'get', 'app_state/maintenance', null, {}, 'ALLOW'],
  ['spike: anon cannot read a profile', 'anon', 'get', 'users/m1', null, { displayName: 'X' }, 'DENY'],
  ['spike: owner update reaches request.resource', 'member', 'update', 'users/m1',
    { displayName: 'Lights_Out', firstName: 'A' }, { displayName: 'Lights_Out', firstName: 'B' }, 'ALLOW'],
  ['spike: owner dues change is refused', 'member', 'update', 'users/m1',
    { displayName: 'Lights_Out', duesPaidStatus: 'Paid' }, { displayName: 'Lights_Out', duesPaidStatus: 'Unpaid' }, 'DENY'],
  ['spike: donation stamped at request time', 'member', 'create', 'users/m1/donations/d1',
    { userId: 'm1', createdAt: NOW }, null, 'ALLOW'],
  ['spike: donation stamped at another time', 'member', 'create', 'users/m1/donations/d1',
    { userId: 'm1', createdAt: EARLIER }, null, 'DENY'],
];
```

- [ ] **Step 7: Run the spike**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: `6/6 cases as expected`.

Interpret:
- All six pass → the request shape is right and a plain ISO string works for timestamps. Replace `<record here>` in `encodeTime`'s comment with `a plain RFC 3339 string (spike, <date>)`.
- A `400` naming a field → fix `expandCase`'s shape against https://firebase.google.com/docs/reference/rules/rest/v1/projects/test and the `TestCase` reference it links, update the lib test to match, re-run both.
- Cases 1–4 pass but case 5 fails → the timestamp encoding is wrong. Try the encodings that reference documents for a timestamp `Value` (change only `encodeTime`), re-run. Record the one that works.
- If no encoding makes case 5 pass, **stop and report**: the `== request.time` cases would be untestable before staging, which is the user's call.

- [ ] **Step 8: Commit**

```bash
git add scripts/rules-test-lib.mjs scripts/rules-test-lib.test.mjs scripts/rules-test.mjs scripts/rules-cases.mjs
```
```bash
git commit -m "test(rules): check firestore.rules with the Firebase Rules API" -m "scripts/rules-test.mjs sends the working-tree rules and scripts/rules-cases.mjs to the Rules API test method for formula-fantasy-staging and fails on any mismatch. Evaluation only: nothing is deployed and no data is touched. The first cases settle the request shape and timestamp encoding against the current rules." -m "Refs: [SEC-02]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Helpers, claim-based admin, `users`

**Files:**
- Modify: `firestore.rules` (helpers at lines 7–32; the `users` block at lines 34–63)
- Modify: `scripts/rules-cases.mjs`

**Interfaces:**
- Consumes: Task 1's harness.
- Produces: rules helpers `isSignedIn()`, `isAdmin()`, `isMember()`, `isOwner(uid)`, `validDisplayName(v)`, `validRealName(v)`, `changed()` — used by Tasks 3–5.

- [ ] **Step 1: Replace the cases file with the users cases** — `scripts/rules-cases.mjs` becomes:

```js
import { NOW, EARLIER } from './rules-test-lib.mjs';

const profile = (o = {}) => ({
  displayName: 'Lights_Out', email: 'member@example.com', firstName: 'Max', lastName: 'Verstappen',
  duesPaidStatus: 'Unpaid', createdAt: NOW, ...o,
});
const stored = (o = {}) => ({
  displayName: 'Lights_Out', email: 'member@example.com', firstName: 'Max', lastName: 'Verstappen',
  duesPaidStatus: 'Unpaid', createdAt: EARLIER, ...o,
});

const users = [
  ['users: owner reads own profile', 'member', 'get', 'users/m1', null, stored(), 'ALLOW'],
  ['users: member cannot read another profile', 'member', 'get', 'users/m2', null, stored({ email: 'other@example.com' }), 'DENY'],
  ['users: admin reads any profile', 'admin', 'get', 'users/m1', null, stored(), 'ALLOW'],
  ['users: anon cannot read a profile', 'anon', 'get', 'users/m1', null, stored(), 'DENY'],
  ['users: owner creates a valid profile', 'member', 'create', 'users/m1', profile(), null, 'ALLOW'],
  ['users: C1 create with isAdmin refused', 'member', 'create', 'users/m1', profile({ isAdmin: true }), null, 'DENY'],
  ['users: create as Paid refused', 'member', 'create', 'users/m1', profile({ duesPaidStatus: 'Paid' }), null, 'DENY'],
  ['users: create with another email refused', 'member', 'create', 'users/m1', profile({ email: 'x@example.com' }), null, 'DENY'],
  ['users: create with a client-chosen createdAt refused', 'member', 'create', 'users/m1', profile({ createdAt: EARLIER }), null, 'DENY'],
  ['users: create with a restricted display name refused', 'member', 'create', 'users/m1', profile({ displayName: 'Team Admin' }), null, 'DENY'],
  ['users: create for another uid refused', 'member', 'create', 'users/m2', profile(), null, 'DENY'],
  ['users: owner renames', 'member', 'update', 'users/m1', stored({ displayName: 'New_Name' }), stored(), 'ALLOW'],
  ['users: owner sets an accented first name', 'member', 'update', 'users/m1', stored({ firstName: 'José' }), stored(), 'ALLOW'],
  ["users: owner sets an apostrophe last name", 'member', 'update', 'users/m1', stored({ lastName: "O'Connor" }), stored(), 'ALLOW'],
  ['users: owner dismisses an announcement', 'member', 'update', 'users/m1', stored({ dismissedAnnouncements: ['a1'] }), stored(), 'ALLOW'],
  ['users: C1 owner adds isAdmin refused', 'member', 'update', 'users/m1', stored({ isAdmin: true }), stored(), 'DENY'],
  ['users: owner marks dues Paid refused', 'member', 'update', 'users/m1', stored({ duesPaidStatus: 'Paid' }), stored(), 'DENY'],
  ['users: owner changes email refused', 'member', 'update', 'users/m1', stored({ email: 'x@example.com' }), stored(), 'DENY'],
  ['users: owner renames to a too-short name refused', 'member', 'update', 'users/m1', stored({ displayName: 'ab' }), stored(), 'DENY'],
  ['users: owner renames to a blocked substring refused', 'member', 'update', 'users/m1', stored({ displayName: 'Shitbox' }), stored(), 'DENY'],
  ['users: owner renames to a blocked whole word refused', 'member', 'update', 'users/m1', stored({ displayName: 'Lol Mod' }), stored(), 'DENY'],
  ['users: whole-word block spares Modena', 'member', 'update', 'users/m1', stored({ displayName: 'Modena' }), stored(), 'ALLOW'],
  ['users: SysAdmin passes the rules (accepted camel-case gap)', 'member', 'update', 'users/m1', stored({ displayName: 'SysAdmin' }), stored(), 'ALLOW'],
  ['users: owner sets a digit in a real name refused', 'member', 'update', 'users/m1', stored({ lastName: 'Smith2' }), stored(), 'DENY'],
  ['users: member updates another profile refused', 'member', 'update', 'users/m2', stored({ displayName: 'New_Name' }), stored(), 'DENY'],
  ['users: admin marks dues Paid', 'admin', 'update', 'users/m1', stored({ duesPaidStatus: 'Paid' }), stored(), 'ALLOW'],
  ['users: admin cannot set isAdmin', 'admin', 'update', 'users/m1', stored({ isAdmin: true }), stored(), 'DENY'],
  ['users: admin cannot change email', 'admin', 'update', 'users/m1', stored({ email: 'x@example.com' }), stored(), 'DENY'],
  ['users: admin cannot change createdAt', 'admin', 'update', 'users/m1', stored({ createdAt: NOW }), stored(), 'DENY'],
  ['users: admin deletes a profile', 'admin', 'delete', 'users/m1', null, stored(), 'ALLOW'],
  ['users: owner cannot delete own profile', 'member', 'delete', 'users/m1', null, stored(), 'DENY'],
  ['donations: owner reads', 'member', 'get', 'users/m1/donations/d1', null, { userId: 'm1' }, 'ALLOW'],
  ['donations: owner cannot create', 'member', 'create', 'users/m1/donations/d1', { userId: 'm1', createdAt: NOW }, null, 'DENY'],
];

export default [...users];
```

- [ ] **Step 2: Run the cases against the old rules and see failures**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: exit 1. At least these FAIL: `users: C1 owner adds isAdmin refused` (old `changedKeys()` ignores an added key), `users: create as Paid refused` (old create rule does not check it), `donations: owner cannot create`. Old `isAdmin()` calls `get()`, which is unmocked, so old admin branches error to DENY — admin ALLOW cases may fail too; that is expected.

- [ ] **Step 3: Replace the helpers** — in `firestore.rules`, replace everything from `function isSignedIn() {` through the end of `function isValidUserUpdate(data) { … }` (lines 7–32) with:

```
    function isSignedIn() {
      return request.auth != null;
    }

    // Authority is the custom claim set by setAdminRole ([SEC-01]). users/{uid}.isAdmin is only a
    // display mirror and no rule reads it.
    function isAdmin() {
      return isSignedIn() && request.auth.token.admin == true;
    }

    // A login alone is not membership: a purged member's login, or one left by a failed
    // registration, is still signed in.
    function isMember() {
      return isSignedIn() && exists(/databases/$(database)/documents/users/$(request.auth.uid));
    }

    function isOwner(userId) {
      return isSignedIn() && request.auth.uid == userId;
    }

    // Mirrors services/validation.ts. Rules cannot split camel case, so "SysAdmin" passes here
    // though the client refuses it.
    function validDisplayName(v) {
      return v is string && v.size() >= 3 && v.size() <= 20
        && v.matches('^[a-zA-Z0-9 _.-]+$')
        && !v.lower().matches('.*(fuck|shit|cunt|bitch|asshole|pussy|nigger|faggot|whore).*')
        && !v.lower().matches('(.*[^a-z0-9])?(admin|administrator|mod|moderator|system|root|support|piss|dick|cock|slut)([^a-z0-9].*)?');
    }

    function validRealName(v) {
      return v is string && v.size() >= 1 && v.size() <= 50
        && v.matches('^[a-zA-Z\\x{00C0}-\\x{00FF} \'.-]+$');
    }

    // affectedKeys, not changedKeys: changedKeys ignores a key being added, which is how a member
    // could add isAdmin to their own profile ([SEC-02]).
    function changed() {
      return request.resource.data.diff(resource.data).affectedKeys();
    }
```

- [ ] **Step 4: Replace the `users` block** — replace `match /users/{userId} { … }` (including its `donations` sub-match) with:

```
    match /users/{userId} {
      allow read: if isOwner(userId) || isAdmin();

      // Until [SEC-03] is live the browser creates the profile at sign-up. Removed in phase B2.
      allow create: if isOwner(userId)
        && request.resource.data.keys().hasOnly(['displayName', 'email', 'firstName', 'lastName', 'duesPaidStatus', 'createdAt'])
        && request.resource.data.duesPaidStatus == 'Unpaid'
        && request.resource.data.email == request.auth.token.email
        && request.resource.data.createdAt == request.time
        && validDisplayName(request.resource.data.displayName)
        && validRealName(request.resource.data.firstName)
        && validRealName(request.resource.data.lastName);

      allow update: if (isOwner(userId)
          && changed().hasOnly(['displayName', 'firstName', 'lastName', 'dismissedAnnouncements'])
          && (!('displayName' in changed()) || validDisplayName(request.resource.data.displayName))
          && (!('firstName' in changed()) || validRealName(request.resource.data.firstName))
          && (!('lastName' in changed()) || validRealName(request.resource.data.lastName))
          && (!('dismissedAnnouncements' in changed()) || request.resource.data.dismissedAnnouncements is list))
        || (isAdmin() && !changed().hasAny(['isAdmin', 'email', 'createdAt']));

      allow delete: if isAdmin();

      match /donations/{donationId} {
        allow read: if isOwner(userId) || isAdmin();
        allow write: if false;
      }
    }
```

- [ ] **Step 5: Run the cases and see them pass**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: `33/33 cases as expected`, no `ERROR` issues. If only the regex cases fail, check the escaping in `validRealName`/`validDisplayName` against the rules string syntax (https://firebase.google.com/docs/reference/rules/rules.String#matches) — fix the escape, never drop the check.

- [ ] **Step 6: Commit**

```bash
git add firestore.rules scripts/rules-cases.mjs
```
```bash
git commit -m "feat(rules): trust the admin claim and lock down users" -m "isAdmin() reads the custom claim instead of users/{uid}.isAdmin. The users rules allow only the keys the app writes, check names with the client's rules, and use affectedKeys so a member can no longer add isAdmin to their profile. Adds isMember() for member-only reads. Donations take no client writes." -m "Refs: [SEC-02]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: `public_users`, `userPicks` and member reads

**Files:**
- Modify: `firestore.rules` (blocks `public_users`, `userPicks`, `app_state/{document=**}`, `app_state/maintenance`, `season_config`, `season_archives`, `career_stats`, `season_ops`)
- Modify: `scripts/rules-cases.mjs`

**Interfaces:**
- Consumes: Task 2's helpers.
- Produces: nothing new.

- [ ] **Step 1: Add the cases** — in `scripts/rules-cases.mjs`, add above `export default`:

```js
const pub = (o = {}) => ({
  displayName: 'Lights_Out', totalPoints: 0, rank: 999,
  breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 }, ...o,
});
const picks = { bahrain: { gp: ['d1'], quali: ['d2'] } };

const reads = [
  ['public_users: member reads the leaderboard', 'member', 'get', 'public_users/m2', null, pub(), 'ALLOW'],
  ['public_users: anon cannot read', 'anon', 'get', 'public_users/m2', null, pub(), 'DENY'],
  ['public_users: orphan login cannot read', 'orphan', 'get', 'public_users/m2', null, pub(), 'DENY'],
  ['public_users: owner creates a zeroed entry', 'member', 'create', 'public_users/m1', pub(), null, 'ALLOW'],
  ['public_users: owner creates with points refused', 'member', 'create', 'public_users/m1', pub({ totalPoints: 500 }), null, 'DENY'],
  ['public_users: owner creates ranked first refused', 'member', 'create', 'public_users/m1', pub({ rank: 1 }), null, 'DENY'],
  ['public_users: owner creates with an extra key refused', 'member', 'create', 'public_users/m1', pub({ isAdmin: true }), null, 'DENY'],
  ['public_users: owner renames', 'member', 'update', 'public_users/m1', pub({ displayName: 'New_Name', totalPoints: 120, rank: 3 }), pub({ totalPoints: 120, rank: 3 }), 'ALLOW'],
  ['public_users: owner sets a photo', 'member', 'update', 'public_users/m1', pub({ photoURL: 'https://example.com/a.png' }), pub(), 'ALLOW'],
  ['public_users: owner sets own points refused', 'member', 'update', 'public_users/m1', pub({ totalPoints: 9999 }), pub(), 'DENY'],
  ['public_users: owner adds an unknown key refused', 'member', 'update', 'public_users/m1', pub({ isAdmin: true }), pub(), 'DENY'],
  ['public_users: owner renames to a restricted name refused', 'member', 'update', 'public_users/m1', pub({ displayName: 'Admin' }), pub(), 'DENY'],
  ['public_users: member updates another entry refused', 'member', 'update', 'public_users/m2', pub({ displayName: 'New_Name' }), pub(), 'DENY'],
  ['public_users: admin sets points', 'admin', 'update', 'public_users/m1', pub({ totalPoints: 50 }), pub(), 'ALLOW'],
  ['userPicks: member reads rival picks', 'member', 'get', 'userPicks/m2', null, picks, 'ALLOW'],
  ['userPicks: anon cannot read', 'anon', 'get', 'userPicks/m2', null, picks, 'DENY'],
  ['userPicks: orphan login cannot read', 'orphan', 'get', 'userPicks/m2', null, picks, 'DENY'],
  ['userPicks: owner writes own picks (until B2)', 'member', 'update', 'userPicks/m1', picks, {}, 'ALLOW'],
  ['userPicks: member writes another member picks refused', 'member', 'update', 'userPicks/m2', picks, {}, 'DENY'],
  ['userPicks: admin writes picks on behalf', 'admin', 'update', 'userPicks/m1', picks, {}, 'ALLOW'],
  ['app_state: member reads entities', 'member', 'get', 'app_state/entities', null, {}, 'ALLOW'],
  ['app_state: orphan login cannot read entities', 'orphan', 'get', 'app_state/entities', null, {}, 'DENY'],
  ['app_state: anon reads maintenance', 'anon', 'get', 'app_state/maintenance', null, {}, 'ALLOW'],
  ['app_state: member cannot write results', 'member', 'update', 'app_state/race_results', { x: 1 }, {}, 'DENY'],
  ['app_state: admin writes results', 'admin', 'update', 'app_state/race_results', { x: 1 }, {}, 'ALLOW'],
  ['season_config: member reads', 'member', 'get', 'season_config/current', null, {}, 'ALLOW'],
  ['season_config: orphan login cannot read', 'orphan', 'get', 'season_config/current', null, {}, 'DENY'],
  ['season_config: admin cannot write', 'admin', 'update', 'season_config/current', { a: 1 }, {}, 'DENY'],
  ['season_archives: member reads a nested document', 'member', 'get', 'season_archives/2026/standings/m1', null, {}, 'ALLOW'],
  ['season_archives: orphan login cannot read', 'orphan', 'get', 'season_archives/2026', null, {}, 'DENY'],
  ['season_archives: admin cannot write', 'admin', 'update', 'season_archives/2026', { a: 1 }, {}, 'DENY'],
  ['career_stats: member reads', 'member', 'get', 'career_stats/m2', null, {}, 'ALLOW'],
  ['career_stats: admin cannot write', 'admin', 'update', 'career_stats/m2', { a: 1 }, {}, 'DENY'],
  ['career_stats: admin deletes', 'admin', 'delete', 'career_stats/m2', null, {}, 'ALLOW'],
  ['season_ops: member cannot read', 'member', 'get', 'season_ops/2026', null, {}, 'DENY'],
  ['season_ops: admin reads', 'admin', 'get', 'season_ops/2026', null, {}, 'ALLOW'],
];
```

and change the export to `export default [...users, ...reads];`.

- [ ] **Step 2: Run and see the new cases fail**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com --only "public_users:"`
Expected: exit 1 — at least `public_users: anon cannot read` and `public_users: orphan login cannot read` FAIL (today's rule is `read: if true`).
Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com --only "userPicks:"`
Expected: exit 1 — `userPicks: anon cannot read` FAILs.

- [ ] **Step 3: Replace the `public_users` block** with:

```
    match /public_users/{userId} {
      allow read: if isMember();

      // Until [SEC-03] is live. Removed in phase B2, with the rank sentinel ([L-5]).
      allow create: if isAdmin() || (isOwner(userId)
        && request.resource.data.keys().hasOnly(['displayName', 'totalPoints', 'rank', 'breakdown'])
        && request.resource.data.totalPoints == 0
        && request.resource.data.rank == 999
        && request.resource.data.breakdown is map
        && validDisplayName(request.resource.data.displayName));

      allow update: if isAdmin() || (isOwner(userId)
        && changed().hasOnly(['displayName', 'photoURL'])
        && (!('displayName' in changed()) || validDisplayName(request.resource.data.displayName))
        && (!('photoURL' in changed()) || (request.resource.data.photoURL is string && request.resource.data.photoURL.size() <= 500)));

      allow delete: if isAdmin();
    }
```

- [ ] **Step 4: Replace the `userPicks` block** with:

```
    match /userPicks/{userId} {
      allow read: if isMember();
      // Until [C-1] is live members save their own picks directly. Admin-only in phase B2.
      allow write: if isOwner(userId) || isAdmin();
    }
```

- [ ] **Step 5: Member reads elsewhere** — in the blocks `app_state/{document=**}`, `season_config/{document}`, `season_archives/{seasonId}` (both its `read` lines) and `career_stats/{uid}`, change every `allow read: if isSignedIn();` to `allow read: if isMember();`. Leave `app_state/maintenance` (`read: if true`), `season_ops` (`read: if isAdmin()`) and every `write` line as they are.

- [ ] **Step 6: Run everything and see it pass**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: `69/69 cases as expected`.

- [ ] **Step 7: Commit**

```bash
git add firestore.rules scripts/rules-cases.mjs
```
```bash
git commit -m "feat(rules): members-only reads and a locked-down leaderboard" -m "Picks, the leaderboard, app state, the season config, archives and career stats need a real member, not just a login. public_users takes only a zeroed self-entry and owner changes to displayName and photoURL." -m "Refs: [SEC-02]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The [SEC-08] sweep

**Files:**
- Modify: `firestore.rules` (blocks `dues_payments`, `admin_logs`, `invitation_codes`, `email_verifications`, `rate_limits_ip`, `rate_limits`)
- Modify: `scripts/rules-cases.mjs`

**Interfaces:**
- Consumes: Task 2's helpers.
- Produces: the B1 ruleset — this task's commit is what merges to `staging` with SEC-01.

- [ ] **Step 1: Add the cases** — in `scripts/rules-cases.mjs`, add above `export default`:

```js
const memo = 'Dues Payment • 2026-11-30 • member@example.com [VENMO]';
const dues = (o = {}) => ({
  uid: 'm1', userEmail: 'member@example.com', amount: 50, season: '2026', memo,
  status: 'initiated', timestamp: NOW, ...o,
});
const log = (o = {}) => ({
  adminId: 'a1', adminName: 'Admin', eventId: 'bahrain', eventName: 'Bahrain',
  action: 'update', changes: 'Edited results', timestamp: NOW, ...o,
});
const code = (o = {}) => ({ code: 'LOL-AB12-CD34', status: 'active', createdAt: EARLIER, createdBy: 'a1', ...o });
const usedBy = (uid, email) => ({ status: 'used', usedBy: uid, usedByEmail: email, usedAt: NOW });

const sweep = [
  ['dues: member logs own payment', 'member', 'create', 'dues_payments/p1', dues(), null, 'ALLOW'],
  ['dues: payment for another uid refused', 'member', 'create', 'dues_payments/p1', dues({ uid: 'm2' }), null, 'DENY'],
  ['dues: payment with another email refused', 'member', 'create', 'dues_payments/p1', dues({ userEmail: 'x@example.com' }), null, 'DENY'],
  ['dues: amount 0 refused', 'member', 'create', 'dues_payments/p1', dues({ amount: 0 }), null, 'DENY'],
  ['dues: amount over 1000 refused', 'member', 'create', 'dues_payments/p1', dues({ amount: 1001 }), null, 'DENY'],
  ['dues: amount as text refused', 'member', 'create', 'dues_payments/p1', dues({ amount: '50' }), null, 'DENY'],
  ['dues: status confirmed refused', 'member', 'create', 'dues_payments/p1', dues({ status: 'confirmed' }), null, 'DENY'],
  ['dues: memo over 120 characters refused', 'member', 'create', 'dues_payments/p1', dues({ memo: 'x'.repeat(121) }), null, 'DENY'],
  ['dues: extra key refused', 'member', 'create', 'dues_payments/p1', dues({ verified: true }), null, 'DENY'],
  ['dues: client-chosen timestamp refused', 'member', 'create', 'dues_payments/p1', dues({ timestamp: EARLIER }), null, 'DENY'],
  ['dues: owner reads own payment', 'member', 'get', 'dues_payments/p1', null, dues(), 'ALLOW'],
  ['dues: member cannot read another payment', 'member', 'get', 'dues_payments/p1', null, dues({ uid: 'm2' }), 'DENY'],
  ['dues: member cannot update a payment', 'member', 'update', 'dues_payments/p1', dues({ status: 'confirmed' }), dues(), 'DENY'],
  ['dues: admin confirms a payment', 'admin', 'update', 'dues_payments/p1', dues({ status: 'confirmed' }), dues(), 'ALLOW'],
  ['admin_logs: admin writes own row', 'admin', 'create', 'admin_logs/l1', log(), null, 'ALLOW'],
  ['admin_logs: admin forging another adminId refused', 'admin', 'create', 'admin_logs/l1', log({ adminId: 'a2' }), null, 'DENY'],
  ['admin_logs: member cannot write', 'member', 'create', 'admin_logs/l1', log({ adminId: 'm1' }), null, 'DENY'],
  ['admin_logs: extra key refused', 'admin', 'create', 'admin_logs/l1', log({ source: 'server' }), null, 'DENY'],
  ['admin_logs: client-chosen timestamp refused', 'admin', 'create', 'admin_logs/l1', log({ timestamp: EARLIER }), null, 'DENY'],
  ['admin_logs: admin cannot edit a row', 'admin', 'update', 'admin_logs/l1', log({ changes: 'Rewritten' }), log(), 'DENY'],
  ['admin_logs: admin cannot delete a row', 'admin', 'delete', 'admin_logs/l1', null, log(), 'DENY'],
  ['admin_logs: member cannot read', 'member', 'get', 'admin_logs/l1', null, log(), 'DENY'],
  ['admin_logs: admin reads', 'admin', 'get', 'admin_logs/l1', null, log(), 'ALLOW'],
  ['invites: member cannot read a code', 'member', 'get', 'invitation_codes/LOL-AB12-CD34', null, code(), 'DENY'],
  ['invites: admin creates a code (until SEC-03)', 'admin', 'create', 'invitation_codes/LOL-AB12-CD34', code(), null, 'ALLOW'],
  ['invites: member cannot create a code', 'member', 'create', 'invitation_codes/LOL-AB12-CD34', code(), null, 'DENY'],
  ['invites: member marks a code used at sign-up (until B2)', 'member', 'update', 'invitation_codes/LOL-AB12-CD34',
    code(usedBy('m1', 'member@example.com')), code(), 'ALLOW'],
  ['invites: member marks a reserved code used (until B2)', 'member', 'update', 'invitation_codes/LOL-AB12-CD34',
    code({ ...usedBy('m1', 'member@example.com'), reservedAt: EARLIER }), code({ status: 'reserved', reservedAt: EARLIER }), 'ALLOW'],
  ['invites: member takes over a used code refused', 'member', 'update', 'invitation_codes/LOL-AB12-CD34',
    code(usedBy('m1', 'member@example.com')), code({ ...usedBy('m2', 'other@example.com'), usedAt: EARLIER }), 'DENY'],
  ['invites: member marks a code used for someone else refused', 'member', 'update', 'invitation_codes/LOL-AB12-CD34',
    code(usedBy('m2', 'other@example.com')), code(), 'DENY'],
  ['invites: member reactivates a reserved code refused', 'member', 'update', 'invitation_codes/LOL-AB12-CD34',
    code({ status: 'active' }), code({ status: 'reserved' }), 'DENY'],
  ['invites: member rewrites createdBy refused', 'member', 'update', 'invitation_codes/LOL-AB12-CD34',
    code({ ...usedBy('m1', 'member@example.com'), createdBy: 'm1' }), code(), 'DENY'],
  ['invites: admin deletes a code', 'admin', 'delete', 'invitation_codes/LOL-AB12-CD34', null, code(), 'ALLOW'],
  ['email_verifications: admin reads', 'admin', 'get', 'email_verifications/x', null, { code: '1' }, 'ALLOW'],
  ['email_verifications: member cannot read', 'member', 'get', 'email_verifications/x', null, { code: '1' }, 'DENY'],
  ['email_verifications: admin cannot edit', 'admin', 'update', 'email_verifications/x', { code: '1' }, { code: '2' }, 'DENY'],
  ['rate_limits: admin clears a lockout', 'admin', 'delete', 'rate_limits/x', null, {}, 'ALLOW'],
  ['rate_limits: admin cannot create', 'admin', 'create', 'rate_limits/x', { a: 1 }, null, 'DENY'],
  ['rate_limits_ip: member cannot read', 'member', 'get', 'rate_limits_ip/x', null, {}, 'DENY'],
  ['rate_limits_ip: admin cannot edit', 'admin', 'update', 'rate_limits_ip/x', { a: 1 }, {}, 'DENY'],
  ['unlisted collection denied even to an admin', 'admin', 'get', 'something_else/x', null, {}, 'DENY'],
];
```

and change the export to `export default [...users, ...reads, ...sweep];`.

- [ ] **Step 2: Run and see the new cases fail**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com --only "dues:"`
Expected: exit 1 — e.g. `dues: amount 0 refused`, `dues: extra key refused` FAIL.
Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com --only "admin_logs:"`
Expected: exit 1 — e.g. `admin_logs: admin cannot delete a row` FAILs.

- [ ] **Step 3: Replace the `dues_payments` block** with:

```
    match /dues_payments/{paymentId} {
      allow read: if isAdmin() || (isSignedIn() && resource.data.uid == request.auth.uid);
      // Exactly what logDuesPaymentInitiation writes; the memo is 37 characters plus the email.
      allow create: if isSignedIn()
        && request.resource.data.keys().hasOnly(['uid', 'userEmail', 'amount', 'season', 'memo', 'status', 'timestamp'])
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.userEmail == request.auth.token.email
        && request.resource.data.amount is number
        && request.resource.data.amount > 0
        && request.resource.data.amount <= 1000
        && request.resource.data.season is string
        && request.resource.data.memo is string
        && request.resource.data.memo.size() <= 120
        && request.resource.data.status == 'initiated'
        && request.resource.data.timestamp == request.time;
      allow update, delete: if isAdmin();
    }
```

- [ ] **Step 4: Replace the `admin_logs` block** with:

```
    match /admin_logs/{logId} {
      allow read: if isAdmin();
      // The browser's rows. Server rows (logAdminActionServer) bypass rules.
      allow create: if isAdmin()
        && request.resource.data.keys().hasOnly(['adminId', 'adminName', 'eventId', 'eventName', 'action', 'changes', 'timestamp'])
        && request.resource.data.adminId == request.auth.uid
        && request.resource.data.timestamp == request.time;
      allow update, delete: if false;
    }
```

- [ ] **Step 5: Replace the `invitation_codes` block** with:

```
    match /invitation_codes/{code} {
      // Admins create codes in the browser until [SEC-03] moves that to a callable.
      allow read, create, delete: if isAdmin();
      // The member clause lets sign-up mark the code used; removed in phase B2.
      allow update: if isAdmin() || (isSignedIn()
        && resource.data.status in ['active', 'reserved']
        && changed().hasOnly(['status', 'usedBy', 'usedByEmail', 'usedAt'])
        && request.resource.data.status == 'used'
        && request.resource.data.usedBy == request.auth.uid);
    }
```

- [ ] **Step 6: Replace the three system blocks** (`email_verifications`, `rate_limits_ip`, `rate_limits`) with:

```
    // Written only by the Functions. Admins may delete, which is how the Database Manager clears a
    // member's lockout.
    match /email_verifications/{id} {
      allow read, delete: if isAdmin();
      allow create, update: if false;
    }
    match /rate_limits_ip/{id} {
      allow read, delete: if isAdmin();
      allow create, update: if false;
    }
    match /rate_limits/{id} {
      allow read, delete: if isAdmin();
      allow create, update: if false;
    }
```

- [ ] **Step 7: Run everything and see it pass**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: `110/110 cases as expected`.
Run: `grep -n "isSignedIn()" firestore.rules`
Expected: only inside the helpers, `dues_payments`, and the `invitation_codes` member clause — no member read relies on it.

- [ ] **Step 8: Commit**

```bash
git add firestore.rules scripts/rules-cases.mjs
```
```bash
git commit -m "feat(rules): tighten dues, admin logs, invitations and system collections" -m "dues_payments accepts exactly what logDuesPaymentInitiation writes, bound to the caller. admin_logs rows are create-only and bound to the writing admin. A member can mark only an active or reserved code used, for themselves. Verification codes and rate limits take no client writes; admins may delete to clear a lockout. This completes phase B1." -m "Refs: [SEC-08], [SEC-02]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Phase B2

**Files:**
- Modify: `firestore.rules` (`users` create; `public_users` create; `userPicks` write; `invitation_codes`)
- Modify: `scripts/rules-cases.mjs`

**Interfaces:**
- Consumes: Tasks 2–4. Deployed only after `[C-1]` (`submitPicks`) and `[SEC-03]` (`registerMember`, `createInvitationCodes`) are live on staging.

- [ ] **Step 1: Flip and add cases** — in `scripts/rules-cases.mjs`, change exactly these rows:

| Old name | New name | New expect |
|---|---|---|
| `users: owner creates a valid profile` | `users: browser cannot create a profile (registerMember does)` | `DENY` |
| `public_users: owner creates a zeroed entry` | `public_users: browser cannot create an entry (registerMember does)` | `DENY` |
| `userPicks: owner writes own picks (until B2)` | `userPicks: owner cannot write picks directly (submitPicks does)` | `DENY` |
| `invites: admin creates a code (until SEC-03)` | `invites: admin cannot create a code in the browser (callable does)` | `DENY` |
| `invites: member marks a code used at sign-up (until B2)` | `invites: member cannot mark a code used (registerMember does)` | `DENY` |
| `invites: member marks a reserved code used (until B2)` | `invites: member cannot mark a reserved code used` | `DENY` |

and add to `reads`:

```js
  ['public_users: admin cannot create an entry in the browser', 'admin', 'create', 'public_users/m1', pub(), null, 'DENY'],
  ['invites: admin still reserves a code with a label', 'admin', 'update', 'invitation_codes/LOL-AB12-CD34', code({ reservedFor: 'Sam' }), code(), 'ALLOW'],
```

(the second goes in `sweep`, after `invites: admin deletes a code`).

- [ ] **Step 2: Run and see the flipped cases fail**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: exit 1 — the six flipped rows and `public_users: admin cannot create an entry in the browser` FAIL; everything else passes.

- [ ] **Step 3: Change the rules**

In the `users` block, replace the comment and the whole `allow create: if isOwner(userId) …;` statement with:

```
      // registerMember creates the profile ([SEC-03]).
      allow create: if false;
```

In the `public_users` block, replace the comment and the whole `allow create: …;` statement with:

```
      // registerMember creates the entry ([SEC-03]); the scorer owns points and rank.
      allow create: if false;
```

In the `userPicks` block, replace the comment and the `allow write` line with:

```
      // Members write through submitPicks ([C-1]); admins edit on a member's behalf directly.
      allow write: if isAdmin();
```

Replace the whole `invitation_codes` block with:

```
    match /invitation_codes/{code} {
      // createInvitationCodes and registerMember write codes ([SEC-03]); admins reserve, reissue and delete.
      allow read, update, delete: if isAdmin();
      allow create: if false;
    }
```

- [ ] **Step 4: Run and see everything pass**

Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: `112/112 cases as expected`.
Run: `grep -in "999\|until \[SEC-03\]\|until \[C-1\]\|phase B2" firestore.rules`
Expected: no output — the sentinel and every "until" comment are gone.

- [ ] **Step 5: Commit**

```bash
git add firestore.rules scripts/rules-cases.mjs
```
```bash
git commit -m "feat(rules): close the browser's sign-up, pick and invitation writes" -m "Phase B2, for after submitPicks and registerMember are live: the browser can no longer create users or public_users documents, write its own picks, or create or claim invitation codes. Admin on-behalf pick edits and invitation reserve, reissue and delete stay. Drops the rank sentinel." -m "Refs: [SEC-02], [SEC-08]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Whole-branch verification

**Files:** none changed unless a check fails.

- [ ] **Step 1: The harness and the app**

Run: `node --test scripts/rules-test-lib.test.mjs`
Expected: PASS, 8 tests.
Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: `112/112 cases as expected`.
Run: `npm run lint` and `npm --prefix functions test`
Expected: exit 0 and PASS — this branch changes no app or functions code, so both match `5c26bf7`.

- [ ] **Step 2: B1 is intact at Task 4's commit**

Run: `git log --format='%h %s' 5c26bf7..HEAD`
Expected: five commits — harness, users, member reads, SEC-08 sweep, B2. Note the sweep commit's SHA: that is what merges as phase B1.
Confirm `git status --short` is empty, then:
```bash
git checkout <sweep SHA> -- firestore.rules scripts/rules-cases.mjs
```
Run: `node scripts/rules-test.mjs --account carolinaminted@gmail.com`
Expected: `110/110 cases as expected` — B1 alone is green.
```bash
git checkout HEAD -- firestore.rules scripts/rules-cases.mjs
```
Run: `git status --short`
Expected: no output.

- [ ] **Step 3: Scope and trailers**

Run: `git diff --stat 5c26bf7..HEAD`
Expected: only `firestore.rules`, the four `scripts/rules-*` files, and the spec and plan under `docs/superpowers/`.
Run: `git log --format='%b' 5c26bf7..HEAD | grep -c '^Refs: '`
Expected: `5`.

- [ ] **Step 4: Report** — commits; case counts per phase; the two "Differences from the spec"; the merge and rollout notes at the top of this plan, especially that `[SEC-20]`'s production claims bootstrap must precede B1's production rules deploy; and that the E2E bot and probe accounts need `users` documents before B1 reaches staging.
