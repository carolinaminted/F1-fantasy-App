# [SEC-03] Server-side Registration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Members can only be created by a `registerMember` callable that requires a verified email and an invitation locked to that email; invitation codes are generated server-side; the browser no longer creates Auth users or writes `users`, `public_users` or `invitation_codes` during sign-up.

**Architecture:** Four pure CommonJS modules in `functions/` decide (`invite-state`, `registration-validation`, `invitation-codes`, and the changed `auth-code`). `functions/registration.js` composes them against Firestore and Auth and is unit-tested with `test/helpers/fake-firestore.js`, the way `admin-role.js` is. `functions/index.js` only wires callables (it cannot be required in tests: it initialises the Admin SDK). The client swaps its sign-up writes for the callables.

**Tech Stack:** Node 22, `firebase-functions` v6 (`onCall`, `HttpsError`), `firebase-admin` v12 (`auth().createUser`, Firestore transactions), `node:test`; React 19 + TypeScript, Firebase JS SDK v10 (`getCallable` in `services/callableService.ts`).

**Spec:** `docs/superpowers/specs/2026-11-30-sec03-server-side-registration-design.md` — read it before Task 1.

## Global Constraints

- **Build-only.** No `./deploy-staging.sh` (dry-run included), no `deploy-portal.sh`, no `firebase`, no mutating `gcloud`, no Firestore reads or writes against any project. Never staging, never production.
- **No push, no merge, no rebase.** Commit only on `feat/sec-03-register-member`, in the worktree `/Users/jhh/Codebase/jhh-ai/.worktrees/lol-sec-03-register`.
- **No emulators** (user decision). Proof is unit tests, `npm run lint`, and a later staging deploy the user approves.
- **Commits** are conventional and scoped and end with:
  ```
  Refs: [SEC-03]

  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```
- **Generic invitation message**, exactly: `Invalid or used invitation code.`
- **Registration window**: 30 minutes (`30 * 60 * 1000` ms) after a successful code check.
- **Invitation code format**: `LOL-XXXX-XXXX`, `X` from `ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789`, via `crypto.randomInt`. Batch size 1–50.
- **Rate limits** (`checkRateLimit(request, op, limit, windowSeconds)` in `functions/index.js`): keep every existing one; new `register_member` 5/600 s, `create_invitation_codes` 10/300 s.
- **Document shapes** are unchanged from today's `createUserProfileDocument`: `users/{uid}` = `displayName, email, firstName, lastName, duesPaidStatus: 'Unpaid', createdAt`; `public_users/{uid}` = `displayName, totalPoints: 0, rank: 999, breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 }`.
- Comments only for a non-obvious "why". No speculative abstractions.
- Run git as `git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-sec-03-register …`, one command per call, if the session did not start in the worktree.

## Known merge notes (for whoever merges, not for the tasks)

- This branch is cut from `feat/sec-01-admin-claim` (`5c26bf7`). `feat/c1-submit-picks` and `feat/sec-09-audit-rows` share that base and edit the same deploy lists (`functions/deploy-targets.js` `CALLABLES`, `deploy-staging.sh` `STAGING_FUNCTIONS`, `deploy-portal.sh` `DEPLOY_ORDER`) and `functions/index.js`. Expect textual conflicts there; keep every name.
- When `[SEC-09]` merges, replace the `logAdminActionServer` + `logger.info('admin_action', …)` pair in `createInvitationCodes` with its `auditAdminAction` helper.

## File Structure

| File | Responsibility |
|---|---|
| `functions/invite-state.js` (new) | What an invitation allows for an email; code well-formedness; the generic message. Pure. |
| `functions/registration-validation.js` (new) | Field rules for `registerMember`, a server copy of `services/validation.ts`. Pure. |
| `functions/auth-code.js` (modify) | Email-code outcomes; a match now marks the record verified instead of deleting it. Pure. |
| `functions/invitation-codes.js` (new) | Generate codes and write them with `create()`, retrying a collision. |
| `functions/registration.js` (new) | `claimInviteForEmail` (for `sendAuthCode`) and `registerMember` against Firestore and Auth. |
| `functions/index.js` (modify) | Wire `validateInvitationCode`, `sendAuthCode`, `verifyAuthCode`, `registerMember`, `createInvitationCodes`. |
| `functions/deploy-targets.js`, `deploy-staging.sh`, `deploy-portal.sh` (modify) | Add the two new callables to every deploy list and the portal probe. |
| `functions/test/helpers/fake-firestore.js` (modify) | Add `runTransaction`; give `create()` on an existing doc gRPC code 6. |
| `services/firestoreService.ts`, `types.ts` (modify) | Drop client-side profile and code creation; add the `createInvitationCodes` wrapper. |
| `components/AdminInvitationPage.tsx` (modify) | Use the wrapper; show email-locked codes. |
| `components/AuthScreen.tsx`, `App.tsx` (modify) | Sign-up through the callables; drop the enumeration pre-check and dead REST branches. |

---

### Task 1: Invitation state

**Files:**
- Create: `functions/invite-state.js`
- Test: `functions/test/invite-state.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `INVITE_ERROR: string`; `isWellFormedCode(code: unknown): boolean`; `isRedeemable(invite: object|null): boolean`; `evaluateInvite(invite: object|null, email: string|null): 'lock'|'allow'|'deny'`; `isReservedFor(invite: object|null, email: string): boolean`.

- [ ] **Step 1: Write the failing test** — `functions/test/invite-state.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  INVITE_ERROR, isWellFormedCode, isRedeemable, evaluateInvite, isReservedFor,
} = require('../invite-state');

const A = 'a@example.com';
const B = 'b@example.com';

test('the generic message names neither the state nor the owner', () => {
  assert.equal(INVITE_ERROR, 'Invalid or used invitation code.');
});

test('a well-formed code is uppercase letters, digits and hyphens, at most 32 long', () => {
  assert.equal(isWellFormedCode('LOL-AB12-CD34'), true);
  ['', 'lol-ab12-cd34', 'LOL/AB12', '../users/x', 'A'.repeat(33), null, undefined, 42, {}]
    .forEach((code) => assert.equal(isWellFormedCode(code), false, String(code)));
});

test('active and reserved invites are redeemable; used and missing ones are not', () => {
  assert.equal(isRedeemable({ status: 'active' }), true);
  assert.equal(isRedeemable({ status: 'reserved', reservedEmail: A }), true);
  assert.equal(isRedeemable({ status: 'used' }), false);
  assert.equal(isRedeemable(null), false);
});

test('an active invite locks to the asking email, even with an admin label', () => {
  assert.equal(evaluateInvite({ status: 'active' }, A), 'lock');
  assert.equal(evaluateInvite({ status: 'active', reservedFor: 'Sam' }, A), 'lock');
});

test('a reserved invite from before SEC-03 has no email and locks to the first asker', () => {
  assert.equal(evaluateInvite({ status: 'reserved' }, A), 'lock');
});

test('a locked invite allows only its own email', () => {
  const invite = { status: 'reserved', reservedEmail: A };
  assert.equal(evaluateInvite(invite, A), 'allow');
  assert.equal(evaluateInvite(invite, B), 'deny');
});

test('used and missing invites are denied', () => {
  assert.equal(evaluateInvite({ status: 'used', reservedEmail: A }, A), 'deny');
  assert.equal(evaluateInvite(null, A), 'deny');
});

test('isReservedFor needs reserved status and the same email', () => {
  assert.equal(isReservedFor({ status: 'reserved', reservedEmail: A }, A), true);
  assert.equal(isReservedFor({ status: 'reserved', reservedEmail: A }, B), false);
  assert.equal(isReservedFor({ status: 'reserved' }, A), false);
  assert.equal(isReservedFor({ status: 'active' }, A), false);
  assert.equal(isReservedFor({ status: 'used', reservedEmail: A }, A), false);
  assert.equal(isReservedFor(null, A), false);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test functions/test/invite-state.test.js`
Expected: FAIL, `Cannot find module '../invite-state'`.

- [ ] **Step 3: Implement** — `functions/invite-state.js`:

```js
/**
 * What an invitation allows for a given email. An invite locks to the first email that asks for a
 * verification code with it, so one leaked code cannot be used to send our mail to many
 * addresses ([SEC-03]).
 */
const INVITE_ERROR = 'Invalid or used invitation code.';

// Codes are Firestore document IDs: a slash would address a different document.
const CODE_PATTERN = /^[A-Z0-9-]{1,32}$/;

const isWellFormedCode = (code) => typeof code === 'string' && CODE_PATTERN.test(code);

const isRedeemable = (invite) => !!invite && (invite.status === 'active' || invite.status === 'reserved');

const evaluateInvite = (invite, email) => {
  if (!invite) return 'deny';
  // Codes reserved before [SEC-03] carry no reservedEmail; the first email to use one takes it.
  if (invite.status === 'active' || (invite.status === 'reserved' && !invite.reservedEmail)) return 'lock';
  if (invite.status === 'reserved' && invite.reservedEmail === email) return 'allow';
  return 'deny';
};

const isReservedFor = (invite, email) =>
  !!invite && invite.status === 'reserved' && invite.reservedEmail === email;

module.exports = { INVITE_ERROR, isWellFormedCode, isRedeemable, evaluateInvite, isReservedFor };
```

- [ ] **Step 4: Run it and see it pass**

Run: `node --test functions/test/invite-state.test.js`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add functions/invite-state.js functions/test/invite-state.test.js
```
```bash
git commit -m "feat(functions): decide what an invitation allows for an email" -m "An invite locks to the first email that asks for a verification code with it. Codes reserved before this change carry no email and lock to the first asker." -m "Refs: [SEC-03]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Registration field validation

**Files:**
- Create: `functions/registration-validation.js`
- Test: `functions/test/registration-validation.test.js`
- Test: `services/registrationValidationParity.test.ts` (root suite; holds the server copy to the client's rules)

**Interfaces:**
- Consumes: `normalizeEmail(raw): string|null` from `functions/email-address.js`; `isWellFormedCode`, `INVITE_ERROR` from Task 1.
- Produces: `validateRegistration(data: unknown): { ok: true, values: { email, invitationCode, password, firstName, lastName, displayName } } | { ok: false, field: string, message: string }`; `displayNameError(name: unknown): string|null`; `realNameError(name: unknown, label: string): string|null`.

- [ ] **Step 1: Write the failing server test** — `functions/test/registration-validation.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateRegistration, displayNameError, realNameError } = require('../registration-validation');

const valid = (overrides = {}) => ({
  email: '  Max@Example.com ',
  invitationCode: 'LOL-AB12-CD34',
  password: 'secret1',
  firstName: ' Max ',
  lastName: "O'Connor",
  displayName: ' Lights_Out ',
  ...overrides,
});

test('accepts a valid registration and returns trimmed, normalised values', () => {
  assert.deepEqual(validateRegistration(valid()), {
    ok: true,
    values: {
      email: 'max@example.com',
      invitationCode: 'LOL-AB12-CD34',
      password: 'secret1',
      firstName: 'Max',
      lastName: "O'Connor",
      displayName: 'Lights_Out',
    },
  });
});

test('refuses a missing or malformed email', () => {
  assert.deepEqual(validateRegistration(valid({ email: 'not-an-email' })),
    { ok: false, field: 'email', message: 'A valid email address is required.' });
});

test('refuses a malformed invitation code with the generic message', () => {
  assert.deepEqual(validateRegistration(valid({ invitationCode: 'lol/../x' })),
    { ok: false, field: 'invitationCode', message: 'Invalid or used invitation code.' });
});

test('refuses each bad name field by name', () => {
  assert.equal(validateRegistration(valid({ firstName: '' })).message, 'First Name cannot be empty.');
  assert.equal(validateRegistration(valid({ lastName: 'Smith2' })).message, 'Last Name contains invalid characters.');
  assert.equal(validateRegistration(valid({ displayName: 'ab' })).message, 'Display name must be at least 3 characters.');
  assert.equal(validateRegistration(valid({ displayName: 'BigDickRacing' })).field, 'displayName');
});

test('refuses a password shorter than six characters or not a string', () => {
  assert.equal(validateRegistration(valid({ password: '12345' })).field, 'password');
  assert.equal(validateRegistration(valid({ password: 123456 })).field, 'password');
});

test('treats a non-object payload as invalid rather than throwing', () => {
  assert.equal(validateRegistration(null).ok, false);
  assert.equal(validateRegistration('x').ok, false);
});

test('display-name rules match the client, including whole-word blocking', () => {
  assert.equal(displayNameError('Modena'), null);
  assert.equal(displayNameError('Hancock'), null);
  assert.equal(displayNameError('Team Admin'), 'Display name contains restricted words.');
  assert.equal(displayNameError('a'.repeat(21)), 'Display name must be 20 characters or less.');
});

test('real-name rules accept accented letters, apostrophes and hyphens', () => {
  assert.equal(realNameError('José', 'First Name'), null);
  assert.equal(realNameError('Jean-Luc', 'First Name'), null);
  assert.equal(realNameError('x'.repeat(51), 'Last Name'), 'Last Name must be 50 characters or less.');
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test functions/test/registration-validation.test.js`
Expected: FAIL, `Cannot find module '../registration-validation'`.

- [ ] **Step 3: Implement** — `functions/registration-validation.js`. The lists, regexes and messages are copied from `services/validation.ts`; check them against that file character by character.

```js
const { normalizeEmail } = require('./email-address');
const { INVITE_ERROR, isWellFormedCode } = require('./invite-state');

// A copy of services/validation.ts: the client is TypeScript under Vite and functions are
// CommonJS, so the rules cannot be shared. services/registrationValidationParity.test.ts keeps
// the two in step.
const BLOCKED_SUBSTRINGS = [
  'fuck', 'shit', 'cunt', 'bitch', 'asshole', 'pussy', 'nigger', 'faggot', 'whore',
];
const BLOCKED_WORDS = [
  'admin', 'administrator', 'mod', 'moderator', 'system', 'root', 'support',
  'piss', 'dick', 'cock', 'slut',
];
const DISPLAY_NAME = /^[a-zA-Z0-9 _\-\.]+$/;
const REAL_NAME = /^[a-zA-ZÀ-ÿ '.\-]+$/;
const MIN_PASSWORD = 6;

const toWords = (name) =>
  name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');

const displayNameError = (name) => {
  const value = trimmed(name);
  if (!value) return 'Display name cannot be empty.';
  if (value.length > 20) return 'Display name must be 20 characters or less.';
  if (value.length < 3) return 'Display name must be at least 3 characters.';
  if (!DISPLAY_NAME.test(value)) return 'Display name contains invalid characters.';
  const lower = value.toLowerCase();
  if (BLOCKED_SUBSTRINGS.some((s) => lower.includes(s)) || toWords(value).some((w) => BLOCKED_WORDS.includes(w))) {
    return 'Display name contains restricted words.';
  }
  return null;
};

const realNameError = (name, label) => {
  const value = trimmed(name);
  if (!value) return `${label} cannot be empty.`;
  if (value.length > 50) return `${label} must be 50 characters or less.`;
  if (!REAL_NAME.test(value)) return `${label} contains invalid characters.`;
  return null;
};

const fail = (field, message) => ({ ok: false, field, message });

const validateRegistration = (data) => {
  const input = data && typeof data === 'object' ? data : {};
  const email = normalizeEmail(input.email);
  if (!email) return fail('email', 'A valid email address is required.');
  if (!isWellFormedCode(input.invitationCode)) return fail('invitationCode', INVITE_ERROR);

  const firstNameError = realNameError(input.firstName, 'First Name');
  if (firstNameError) return fail('firstName', firstNameError);
  const lastNameError = realNameError(input.lastName, 'Last Name');
  if (lastNameError) return fail('lastName', lastNameError);
  const displayError = displayNameError(input.displayName);
  if (displayError) return fail('displayName', displayError);

  if (typeof input.password !== 'string' || input.password.length < MIN_PASSWORD) {
    return fail('password', `Password must be at least ${MIN_PASSWORD} characters.`);
  }

  return {
    ok: true,
    values: {
      email,
      invitationCode: input.invitationCode,
      password: input.password,
      firstName: trimmed(input.firstName),
      lastName: trimmed(input.lastName),
      displayName: trimmed(input.displayName),
    },
  };
};

module.exports = { validateRegistration, displayNameError, realNameError };
```

- [ ] **Step 4: Run it and see it pass**

Run: `node --test functions/test/registration-validation.test.js`
Expected: PASS, 8 tests.

- [ ] **Step 5: Write the parity test** — `services/registrationValidationParity.test.ts`:

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validateDisplayName, validateRealName } from './validation.ts';

// The server keeps its own copy of these rules (functions/ is CommonJS); this holds them equal.
const require = createRequire(import.meta.url);
const server = require('../functions/registration-validation.js');

const DISPLAY_NAMES = [
  'Max', 'ab', 'a'.repeat(20), 'a'.repeat(21), 'Lewis_44', 'Team.Red-Bull', '  Padded  ', '',
  'Big Dick Racing', 'BigDickRacing', 'Modena', 'Hancock', 'Dickinson', 'admin', 'Team Admin',
  'SysAdmin', 'Fuckers', 'Emoji😀', 'Café',
];
const REAL_NAMES = ["O'Connor", 'José', 'Jean-Luc', 'Zoë', 'Smith2', '', '   ', 'x'.repeat(50), 'x'.repeat(51), 'St. John'];

for (const name of DISPLAY_NAMES) {
  test(`display name parity: ${JSON.stringify(name)}`, () => {
    assert.equal(server.displayNameError(name) === null, validateDisplayName(name).valid);
  });
}

for (const name of REAL_NAMES) {
  test(`real name parity: ${JSON.stringify(name)}`, () => {
    assert.equal(server.realNameError(name, 'First Name') === null, validateRealName(name, 'First Name').valid);
  });
}
```

- [ ] **Step 6: Run the root suite and the typecheck**

Run: `npm test`
Expected: PASS, including every `parity:` test.
Run: `npm run lint`
Expected: exit 0. If `tsc` rejects `import.meta` or `createRequire` in this file, check `tsconfig.json` `include`/`module`; prefer excluding nothing and fixing the type error over loosening the config, and report it.

- [ ] **Step 7: Commit**

```bash
git add functions/registration-validation.js functions/test/registration-validation.test.js services/registrationValidationParity.test.ts
```
```bash
git commit -m "feat(functions): validate registration fields on the server" -m "A copy of the client's name rules plus a password minimum. A root parity test holds the copy to services/validation.ts." -m "Refs: [SEC-03]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Verified email codes

**Files:**
- Modify: `functions/auth-code.js`
- Test: `functions/test/auth-code.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `REGISTRATION_WINDOW_MS = 1800000`; `evaluateCodeAttempt(record, code, nowMs)` now returns `action: 'verify'` on a first match; `isVerifiedForRegistration(record, nowMs): boolean`. Existing exports stay.

- [ ] **Step 1: Change and add tests** in `functions/test/auth-code.test.js`. Update the import line to:

```js
const {
  MAX_FAILED_ATTEMPTS, REGISTRATION_WINDOW_MS, evaluateCodeAttempt, isVerifiedForRegistration,
} = require('../auth-code');
```

Replace the test `'accepts the right code and consumes it'` with:

```js
test('accepts the right code and asks the caller to mark it verified', () => {
  assert.deepEqual(evaluateCodeAttempt(record(), '123456', NOW), { valid: true, action: 'verify' });
});
```

Append:

```js
test('the registration window is thirty minutes', () => {
  assert.equal(REGISTRATION_WINDOW_MS, 30 * 60 * 1000);
});

test('a repeat check of a verified record passes without changing it', () => {
  assert.deepEqual(evaluateCodeAttempt(record({ verified: true }), '123456', NOW), { valid: true, action: 'none' });
});

test('a wrong code against a verified record fails without counting a miss', () => {
  assert.deepEqual(evaluateCodeAttempt(record({ verified: true }), '000000', NOW),
    { valid: false, message: 'Invalid code', action: 'none' });
});

test('an expired verified record is deleted', () => {
  assert.equal(evaluateCodeAttempt(record({ verified: true, expiresAt: NOW - 1 }), '123456', NOW).action, 'delete');
});

test('isVerifiedForRegistration needs verified true and an open window', () => {
  assert.equal(isVerifiedForRegistration(record({ verified: true }), NOW), true);
  assert.equal(isVerifiedForRegistration(record({ verified: true, expiresAt: NOW - 1 }), NOW), false);
  assert.equal(isVerifiedForRegistration(record(), NOW), false);
  assert.equal(isVerifiedForRegistration(record({ verified: 'true' }), NOW), false);
  assert.equal(isVerifiedForRegistration(null, NOW), false);
});
```

- [ ] **Step 2: Run them and see the new ones fail**

Run: `node --test functions/test/auth-code.test.js`
Expected: FAIL — `REGISTRATION_WINDOW_MS` undefined and the match test still returning `action: 'delete'`.

- [ ] **Step 3: Implement** — in `functions/auth-code.js`, add above `evaluateCodeAttempt`:

```js
// How long a verified email stays good for registerMember ([SEC-03]).
const REGISTRATION_WINDOW_MS = 30 * 60 * 1000;
```

Replace the body of `evaluateCodeAttempt` with:

```js
const evaluateCodeAttempt = (record, code, nowMs) => {
  if (!record) return { valid: false, message: 'Code not found', action: 'none' };
  if (nowMs > record.expiresAt) return { valid: false, message: 'Code expired', action: 'delete' };
  if (record.verified === true) {
    // Already proven: a double tap passes, a stray wrong guess fails, and neither burns a try.
    return record.code === code
      ? { valid: true, action: 'none' }
      : { valid: false, message: 'Invalid code', action: 'none' };
  }
  if (record.code === code) return { valid: true, action: 'verify' };

  const failedAttempts = (record.failedAttempts || 0) + 1;
  if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
    return {
      valid: false,
      message: 'Too many incorrect attempts. Please request a new code.',
      action: 'delete',
    };
  }
  return { valid: false, message: 'Invalid code', action: 'increment', failedAttempts };
};

const isVerifiedForRegistration = (record, nowMs) =>
  !!record && record.verified === true && nowMs <= record.expiresAt;
```

Update the doc comment's `action` sentence to: "`action` tells the caller what to do with the stored record: `delete` it, `verify` it (mark it verified and open the registration window), `increment` its failure count, or leave it alone (`none`)."

Change the export to:

```js
module.exports = { MAX_FAILED_ATTEMPTS, REGISTRATION_WINDOW_MS, evaluateCodeAttempt, isVerifiedForRegistration };
```

- [ ] **Step 4: Run them and see them pass**

Run: `node --test functions/test/auth-code.test.js`
Expected: PASS, all tests. (`functions/index.js` still deletes on `'delete'` and ignores `'verify'` until Task 6; nothing loads it in tests.)

- [ ] **Step 5: Commit**

```bash
git add functions/auth-code.js functions/test/auth-code.test.js
```
```bash
git commit -m "feat(functions): keep a matched email code as proof for registration" -m "A first match now returns verify instead of delete, so registerMember can require a verified, unexpired record. Repeat checks of a verified record neither pass a wrong code nor count a miss." -m "Refs: [SEC-03]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Server-generated invitation codes

**Files:**
- Create: `functions/invitation-codes.js`
- Modify: `functions/test/helpers/fake-firestore.js` (the `create` method only)
- Test: `functions/test/invitation-codes.test.js`

**Interfaces:**
- Consumes: `fakeFirestore` from the helper.
- Produces: `MAX_BATCH = 50`; `generateInvitationCode(randomInt?: (max: number) => number): string`; `createInvitationCodes(db, FieldValue, { count, createdBy }, randomInt?): Promise<string[]>` — throws `HttpsError('invalid-argument')` for a bad count.

- [ ] **Step 1: Make the fake's `create()` fail like Firestore** — in `functions/test/helpers/fake-firestore.js`, change the throw inside `create` to:

```js
      if (docs.has(path)) throw Object.assign(new Error(`create of existing doc ${path}`), { code: 6 });
```

(gRPC code 6 is `ALREADY_EXISTS`, what the Admin SDK reports. Existing tests do not inspect this error.)

- [ ] **Step 2: Write the failing test** — `functions/test/invitation-codes.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore } = require('./helpers/fake-firestore');
const { MAX_BATCH, generateInvitationCode, createInvitationCodes } = require('../invitation-codes');

const FieldValue = { serverTimestamp: () => 'TS' };
// Replays a fixed sequence of indexes into the 36-character alphabet.
const sequence = (values) => { let i = 0; return () => values[i++ % values.length]; };
const hasCode = (code) => (error) => error.code === code;

test('a code is LOL- and two blocks of four from A-Z and 0-9', () => {
  for (let i = 0; i < 200; i++) assert.match(generateInvitationCode(), /^LOL-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal(generateInvitationCode(sequence([0, 25, 26, 35])), 'LOL-AZ09-AZ09');
});

test('writes each code as active with its creator', async () => {
  const db = fakeFirestore();
  const codes = await createInvitationCodes(db, FieldValue, { count: 3, createdBy: 'admin1' });
  assert.equal(codes.length, 3);
  assert.equal(new Set(codes).size, 3);
  codes.forEach((code) => {
    assert.deepEqual(db.docs.get(`invitation_codes/${code}`), {
      code, status: 'active', createdAt: 'TS', createdBy: 'admin1',
    });
  });
});

test('retries a code that already exists instead of overwriting it', async () => {
  const db = fakeFirestore({ 'invitation_codes/LOL-AAAA-AAAA': { code: 'LOL-AAAA-AAAA', status: 'used' } });
  // First eight draws spell the taken code; the next eight spell LOL-BBBB-BBBB.
  const codes = await createInvitationCodes(db, FieldValue, { count: 1, createdBy: 'admin1' },
    sequence([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1]));
  assert.deepEqual(codes, ['LOL-BBBB-BBBB']);
  assert.equal(db.docs.get('invitation_codes/LOL-AAAA-AAAA').status, 'used');
});

test('gives up after five collisions', async () => {
  const db = fakeFirestore({ 'invitation_codes/LOL-AAAA-AAAA': { status: 'used' } });
  await assert.rejects(
    createInvitationCodes(db, FieldValue, { count: 1, createdBy: 'admin1' }, () => 0),
    hasCode(6));
});

test('refuses a count outside 1 to 50', async () => {
  const db = fakeFirestore();
  assert.equal(MAX_BATCH, 50);
  for (const count of [0, 51, 1.5, '3', undefined]) {
    await assert.rejects(createInvitationCodes(db, FieldValue, { count, createdBy: 'a' }), hasCode('invalid-argument'), String(count));
  }
  assert.equal(db.docs.size, 0);
});
```

- [ ] **Step 3: Run it and see it fail**

Run: `node --test functions/test/invitation-codes.test.js`
Expected: FAIL, `Cannot find module '../invitation-codes'`.

- [ ] **Step 4: Implement** — `functions/invitation-codes.js`:

```js
const crypto = require('node:crypto');
const { HttpsError } = require('firebase-functions/v2/https');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAX_BATCH = 50;
const MAX_TRIES = 5;

const block = (randomInt) => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const generateInvitationCode = (randomInt = crypto.randomInt) => `LOL-${block(randomInt)}-${block(randomInt)}`;

// Firestore's ALREADY_EXISTS, raised by create() on an existing document.
const isAlreadyExists = (error) => error && error.code === 6;

const createInvitationCodes = async (db, FieldValue, { count, createdBy }, randomInt = crypto.randomInt) => {
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) {
    throw new HttpsError('invalid-argument', `count must be a whole number from 1 to ${MAX_BATCH}.`);
  }
  const codes = [];
  for (let i = 0; i < count; i++) {
    for (let attempt = 1; ; attempt++) {
      const code = generateInvitationCode(randomInt);
      try {
        await db.doc(`invitation_codes/${code}`).create({
          code, status: 'active', createdAt: FieldValue.serverTimestamp(), createdBy,
        });
        codes.push(code);
        break;
      } catch (error) {
        if (!isAlreadyExists(error) || attempt >= MAX_TRIES) throw error;
      }
    }
  }
  return codes;
};

module.exports = { MAX_BATCH, generateInvitationCode, createInvitationCodes };
```

- [ ] **Step 5: Run it and the full functions suite**

Run: `node --test functions/test/invitation-codes.test.js`
Expected: PASS, 5 tests.
Run: `npm --prefix functions test`
Expected: PASS, no regressions from the fake's change.

- [ ] **Step 6: Commit**

```bash
git add functions/invitation-codes.js functions/test/invitation-codes.test.js functions/test/helpers/fake-firestore.js
```
```bash
git commit -m "feat(functions): generate invitation codes on the server" -m "crypto.randomInt in place of the client's Math.random, written with create() so a collision retries instead of overwriting a code." -m "Refs: [SEC-03]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Claim and register

**Files:**
- Create: `functions/registration.js`
- Modify: `functions/test/helpers/fake-firestore.js` (add `runTransaction`)
- Test: `functions/test/registration.test.js`

**Interfaces:**
- Consumes: Task 1 (`INVITE_ERROR`, `isWellFormedCode`, `evaluateInvite`, `isReservedFor`), Task 2 (`validateRegistration`), Task 3 (`isVerifiedForRegistration`).
- Produces: `claimInviteForEmail(db, FieldValue, code, email): Promise<void>` — throws `HttpsError('not-found', INVITE_ERROR)`; `registerMember({ db, auth, FieldValue, logger }, data, nowMs): Promise<{ ok: true }>`; messages `EXPIRED_MESSAGE = 'Your verification expired. Request a new code.'`, `ALREADY_REGISTERED_MESSAGE = 'This email is already registered. Sign in instead.'`.

- [ ] **Step 1: Add transactions to the fake** — in `functions/test/helpers/fake-firestore.js`, add to the returned object (beside `bulkWriter`), and add `runTransaction` to the header comment's list:

```js
    // Reads go straight through; writes are buffered and applied only if the callback resolves,
    // which is the all-or-nothing behaviour the code under test relies on.
    runTransaction: async (fn) => {
      const ops = [];
      const result = await fn({
        get: (ref) => ref.get(),
        set: (ref, data) => { ops.push(() => docs.set(ref.path, clone(data))); },
        update: (ref, data) => {
          ops.push(() => {
            if (!docs.has(ref.path)) throw new Error(`update of missing doc ${ref.path}`);
            docs.set(ref.path, applyUpdate(docs.get(ref.path), data));
          });
        },
        delete: (ref) => { ops.push(() => docs.delete(ref.path)); },
      });
      ops.forEach((op) => op());
      return result;
    },
```

- [ ] **Step 2: Write the failing test** — `functions/test/registration.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore } = require('./helpers/fake-firestore');
const {
  claimInviteForEmail, registerMember, EXPIRED_MESSAGE, ALREADY_REGISTERED_MESSAGE,
} = require('../registration');

const NOW = 1_000_000;
const EMAIL = 'max@example.com';
const CODE = 'LOL-AB12-CD34';
const FieldValue = { serverTimestamp: () => 'TS' };
const hasCode = (code) => (error) => error.code === code;

const fakeLogger = () => {
  const lines = [];
  return {
    lines,
    info: (message, fields) => lines.push({ level: 'info', message, fields }),
    error: (message, fields) => lines.push({ level: 'error', message, fields }),
  };
};

const fakeAuth = ({ existing = [], onCreate, failDelete = false } = {}) => {
  const calls = { created: [], deleted: [] };
  return {
    calls,
    createUser: async (props) => {
      if (existing.includes(props.email)) throw Object.assign(new Error('exists'), { code: 'auth/email-already-exists' });
      calls.created.push(props);
      if (onCreate) await onCreate();
      return { uid: 'u1' };
    },
    deleteUser: async (uid) => {
      if (failDelete) throw new Error('auth down');
      calls.deleted.push(uid);
    },
  };
};

const seeded = (overrides = {}) => fakeFirestore({
  [`email_verifications/${EMAIL}`]: { code: '123456', email: EMAIL, verified: true, expiresAt: NOW + 60_000 },
  [`invitation_codes/${CODE}`]: { code: CODE, status: 'reserved', reservedEmail: EMAIL },
  ...overrides,
});

const form = (overrides = {}) => ({
  email: EMAIL, invitationCode: CODE, password: 'secret1',
  firstName: ' Max ', lastName: 'Verstappen', displayName: 'Lights_Out', ...overrides,
});

// --- claimInviteForEmail ---

test('claim locks an active invite to the email', async () => {
  const db = fakeFirestore({ [`invitation_codes/${CODE}`]: { code: CODE, status: 'active' } });
  await claimInviteForEmail(db, FieldValue, CODE, EMAIL);
  assert.deepEqual(db.docs.get(`invitation_codes/${CODE}`),
    { code: CODE, status: 'reserved', reservedEmail: EMAIL, reservedAt: 'TS' });
});

test('claim allows the same email again without rewriting the lock', async () => {
  const db = fakeFirestore({ [`invitation_codes/${CODE}`]: { code: CODE, status: 'reserved', reservedEmail: EMAIL, reservedAt: 'OLD' } });
  await claimInviteForEmail(db, FieldValue, CODE, EMAIL);
  assert.equal(db.docs.get(`invitation_codes/${CODE}`).reservedAt, 'OLD');
});

test('claim refuses another email, a used code, a missing code and a malformed one alike', async () => {
  const db = fakeFirestore({
    [`invitation_codes/${CODE}`]: { status: 'reserved', reservedEmail: 'other@example.com' },
    'invitation_codes/LOL-USED-0000': { status: 'used' },
  });
  for (const code of [CODE, 'LOL-USED-0000', 'LOL-NONE-0000', '../users/u1']) {
    await assert.rejects(claimInviteForEmail(db, FieldValue, code, EMAIL),
      (error) => error.code === 'not-found' && error.message === 'Invalid or used invitation code.', code);
  }
});

// --- registerMember ---

test('creates the member, writes both profiles, uses the invite and clears the verification', async () => {
  const db = seeded();
  const auth = fakeAuth();
  const logger = fakeLogger();
  assert.deepEqual(await registerMember({ db, auth, FieldValue, logger }, form(), NOW), { ok: true });

  assert.deepEqual(auth.calls.created, [{ email: EMAIL, password: 'secret1', displayName: 'Lights_Out', emailVerified: true }]);
  assert.deepEqual(db.docs.get('users/u1'), {
    displayName: 'Lights_Out', email: EMAIL, firstName: 'Max', lastName: 'Verstappen',
    duesPaidStatus: 'Unpaid', createdAt: 'TS',
  });
  assert.deepEqual(db.docs.get('public_users/u1'), {
    displayName: 'Lights_Out', totalPoints: 0, rank: 999,
    breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 },
  });
  assert.deepEqual(db.docs.get(`invitation_codes/${CODE}`), {
    code: CODE, status: 'used', reservedEmail: EMAIL, usedBy: 'u1', usedByEmail: EMAIL, usedAt: 'TS',
  });
  assert.equal(db.docs.has(`email_verifications/${EMAIL}`), false);
  assert.deepEqual(logger.lines, [{ level: 'info', message: 'member_registered', fields: { event: 'member_registered', uid: 'u1' } }]);
});

test('refuses an invalid field before touching Auth', async () => {
  const auth = fakeAuth();
  await assert.rejects(registerMember({ db: seeded(), auth, FieldValue, logger: fakeLogger() }, form({ displayName: 'ab' }), NOW),
    (error) => error.code === 'invalid-argument' && /at least 3/.test(error.message));
  assert.equal(auth.calls.created.length, 0);
});

test('refuses an unverified or expired email', async () => {
  const unverified = seeded({ [`email_verifications/${EMAIL}`]: { code: '123456', expiresAt: NOW + 60_000 } });
  const expired = seeded({ [`email_verifications/${EMAIL}`]: { code: '123456', verified: true, expiresAt: NOW - 1 } });
  for (const db of [unverified, expired, fakeFirestore({ [`invitation_codes/${CODE}`]: { status: 'reserved', reservedEmail: EMAIL } })]) {
    const auth = fakeAuth();
    await assert.rejects(registerMember({ db, auth, FieldValue, logger: fakeLogger() }, form(), NOW),
      (error) => error.code === 'failed-precondition' && error.message === EXPIRED_MESSAGE);
    assert.equal(auth.calls.created.length, 0);
  }
});

test('refuses an invite that is not reserved for this email', async () => {
  for (const invite of [{ status: 'active' }, { status: 'reserved', reservedEmail: 'other@example.com' }, { status: 'used', reservedEmail: EMAIL }]) {
    const auth = fakeAuth();
    await assert.rejects(registerMember({ db: seeded({ [`invitation_codes/${CODE}`]: invite }), auth, FieldValue, logger: fakeLogger() }, form(), NOW),
      hasCode('not-found'));
    assert.equal(auth.calls.created.length, 0);
  }
});

test('reports an existing account and leaves the invite and verification alone', async () => {
  const db = seeded();
  await assert.rejects(registerMember({ db, auth: fakeAuth({ existing: [EMAIL] }), FieldValue, logger: fakeLogger() }, form(), NOW),
    (error) => error.code === 'already-exists' && error.message === ALREADY_REGISTERED_MESSAGE);
  assert.equal(db.docs.get(`invitation_codes/${CODE}`).status, 'reserved');
  assert.equal(db.docs.has(`email_verifications/${EMAIL}`), true);
  assert.equal(db.docs.has('users/u1'), false);
});

test('deletes the new Auth user when the invite changed before the commit', async () => {
  const db = seeded();
  const auth = fakeAuth({ onCreate: async () => { db.docs.set(`invitation_codes/${CODE}`, { status: 'used' }); } });
  await assert.rejects(registerMember({ db, auth, FieldValue, logger: fakeLogger() }, form(), NOW), hasCode('not-found'));
  assert.deepEqual(auth.calls.deleted, ['u1']);
  assert.equal(db.docs.has('users/u1'), false);
  assert.equal(db.docs.has('public_users/u1'), false);
});

test('logs an orphan when the rollback delete also fails', async () => {
  const db = seeded();
  const logger = fakeLogger();
  const auth = fakeAuth({ failDelete: true, onCreate: async () => { db.docs.delete(`invitation_codes/${CODE}`); } });
  await assert.rejects(registerMember({ db, auth, FieldValue, logger }, form(), NOW), hasCode('not-found'));
  assert.deepEqual(logger.lines.find((line) => line.message === 'registration_orphan'),
    { level: 'error', message: 'registration_orphan', fields: { event: 'registration_orphan', uid: 'u1' } });
});
```

- [ ] **Step 3: Run it and see it fail**

Run: `node --test functions/test/registration.test.js`
Expected: FAIL, `Cannot find module '../registration'`.

- [ ] **Step 4: Implement** — `functions/registration.js`:

```js
const { HttpsError } = require('firebase-functions/v2/https');
const { INVITE_ERROR, isWellFormedCode, evaluateInvite, isReservedFor } = require('./invite-state');
const { validateRegistration } = require('./registration-validation');
const { isVerifiedForRegistration } = require('./auth-code');

const EXPIRED_MESSAGE = 'Your verification expired. Request a new code.';
const ALREADY_REGISTERED_MESSAGE = 'This email is already registered. Sign in instead.';

const inviteError = () => new HttpsError('not-found', INVITE_ERROR);
const dataOf = (snap) => (snap.exists ? snap.data() : null);

/** Locks the invite to this email, or refuses it. Called by sendAuthCode before any mail goes out. */
const claimInviteForEmail = async (db, FieldValue, code, email) => {
  if (!isWellFormedCode(code)) throw inviteError();
  const ref = db.doc(`invitation_codes/${code}`);
  await db.runTransaction(async (t) => {
    const action = evaluateInvite(dataOf(await t.get(ref)), email);
    if (action === 'deny') throw inviteError();
    if (action === 'lock') {
      t.update(ref, { status: 'reserved', reservedEmail: email, reservedAt: FieldValue.serverTimestamp() });
    }
  });
};

/**
 * Creates a member. The Auth user and the Firestore documents cannot be written atomically, so the
 * user is created first and deleted again if the documents do not commit. Two registrations cannot
 * both succeed: the invite is locked to one email and Auth refuses a duplicate email.
 */
const registerMember = async ({ db, auth, FieldValue, logger }, data, nowMs) => {
  const checked = validateRegistration(data);
  if (!checked.ok) throw new HttpsError('invalid-argument', checked.message);
  const { email, invitationCode, password, firstName, lastName, displayName } = checked.values;

  const verificationRef = db.doc(`email_verifications/${email}`);
  const inviteRef = db.doc(`invitation_codes/${invitationCode}`);
  const [verification, invite] = await Promise.all([verificationRef.get(), inviteRef.get()]);
  if (!isVerifiedForRegistration(dataOf(verification), nowMs)) throw new HttpsError('failed-precondition', EXPIRED_MESSAGE);
  if (!isReservedFor(dataOf(invite), email)) throw inviteError();

  let uid;
  try {
    ({ uid } = await auth.createUser({ email, password, displayName, emailVerified: true }));
  } catch (error) {
    if (error.code === 'auth/email-already-exists') throw new HttpsError('already-exists', ALREADY_REGISTERED_MESSAGE);
    if (error.code === 'auth/invalid-password') throw new HttpsError('invalid-argument', error.message);
    throw error;
  }

  try {
    await db.runTransaction(async (t) => {
      if (!isReservedFor(dataOf(await t.get(inviteRef)), email)) throw inviteError();
      t.set(db.doc(`users/${uid}`), {
        displayName, email, firstName, lastName, duesPaidStatus: 'Unpaid', createdAt: FieldValue.serverTimestamp(),
      });
      t.set(db.doc(`public_users/${uid}`), {
        displayName, totalPoints: 0, rank: 999, breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 },
      });
      t.update(inviteRef, { status: 'used', usedBy: uid, usedByEmail: email, usedAt: FieldValue.serverTimestamp() });
      t.delete(verificationRef);
    });
  } catch (error) {
    try {
      await auth.deleteUser(uid);
    } catch {
      // Structured so a log-based alert can key on it ([SEC-10]): an Auth user with no profile.
      logger.error('registration_orphan', { event: 'registration_orphan', uid });
    }
    if (error instanceof HttpsError) throw error;
    logger.error('registration_failed', { event: 'registration_failed', uid, error: error.message });
    throw new HttpsError('internal', 'Registration failed. Please try again.');
  }

  logger.info('member_registered', { event: 'member_registered', uid });
  return { ok: true };
};

module.exports = { claimInviteForEmail, registerMember, EXPIRED_MESSAGE, ALREADY_REGISTERED_MESSAGE };
```

- [ ] **Step 5: Run it and the full functions suite**

Run: `node --test functions/test/registration.test.js`
Expected: PASS, 10 tests.
Run: `npm --prefix functions test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add functions/registration.js functions/test/registration.test.js functions/test/helpers/fake-firestore.js
```
```bash
git commit -m "feat(functions): register members on the server" -m "registerMember requires a verified email and an invite locked to it, creates the Auth user with the Admin SDK, then writes both profiles, uses the invite and clears the verification in one transaction, deleting the user if that fails. claimInviteForEmail locks an invite for sendAuthCode." -m "Refs: [SEC-03]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Wire the callables and the deploy lists

**Files:**
- Modify: `functions/index.js` (imports near line 25; `sendAuthCode` ~378; `verifyAuthCode` ~453; `validateInvitationCode` ~474; new exports after `setAdminRole` ~364)
- Modify: `functions/deploy-targets.js` (`CALLABLES`)
- Modify: `functions/test/deploy-targets.test.js` (the explicit portal list near line 54)
- Modify: `deploy-staging.sh` (`STAGING_FUNCTIONS`, line 19–22)
- Modify: `deploy-portal.sh` (`DEPLOY_ORDER` line 39–41; `expected_probe_code` line 79–86)

**Interfaces:**
- Consumes: Tasks 1, 3, 4, 5.
- Produces: callables `registerMember` and `createInvitationCodes` (request `{ count }`, response `{ codes: string[] }`), and the changed request of `sendAuthCode` (`{ email, invitationCode }`), which Tasks 7 and 8 call.

- [ ] **Step 1: List the new callables first** — in `functions/deploy-targets.js`, make `CALLABLES`:

```js
const CALLABLES = Object.freeze([
  'createInvitationCodes',
  'manualLeaderboardSync',
  'registerMember',
  'sendAuthCode',
  'sendPasswordResetLink',
  'setAdminRole',
  'validateInvitationCode',
  'verifyAuthCode',
]);
```

In `functions/test/deploy-targets.test.js`, add `'createInvitationCodes'` and `'registerMember'` in sorted position to the explicit list in the test `'the portal deploys every callable and no trigger'`.

- [ ] **Step 2: Run the deploy-targets test and see it fail**

Run: `node --test functions/test/deploy-targets.test.js`
Expected: FAIL in `'every exported function is either a trigger or a callable'` and `'staging deploys every exported function'` — `index.js` does not export the two names yet.

- [ ] **Step 3: Wire `functions/index.js`.** Change line 25, `const { evaluateCodeAttempt } = require("./auth-code");`, to:

```js
const { evaluateCodeAttempt, REGISTRATION_WINDOW_MS } = require("./auth-code");
```

Add beside the other requires (after line 29; `index.js` does not require `crypto` today):

```js
const crypto = require("node:crypto");
const { INVITE_ERROR, isWellFormedCode, isRedeemable } = require("./invite-state");
const invitationCodes = require("./invitation-codes");
const registration = require("./registration");
```

After `exports.setAdminRole = …;`, add:

```js
exports.createInvitationCodes = onCall({ cors: true }, async (request) => {
    const actor = requireAdmin(request, 'create_invitation_codes');
    await checkRateLimit(request, 'create_invitation_codes', 10, 300);

    const codes = await invitationCodes.createInvitationCodes(db, admin.firestore.FieldValue, {
        count: request.data?.count,
        createdBy: actor.uid,
    });
    await guards.logAdminActionServer(db, admin.firestore.FieldValue, actor, {
        action: 'create_invitation_codes',
        changes: `Created ${codes.length} invitation code(s)`,
    });
    logger.info('admin_action', { event: 'admin_action', action: 'create_invitation_codes', uid: actor.uid, count: codes.length });
    return { codes };
});

exports.registerMember = onCall({ cors: true }, async (request) => {
    await checkRateLimit(request, 'register_member', 5, 600);
    return registration.registerMember(
        { db, auth: admin.auth(), FieldValue: admin.firestore.FieldValue, logger },
        request.data,
        Date.now(),
    );
});
```

In `exports.sendAuthCode`, directly after `await checkRateLimit(request, 'send_auth_code', 3, 600);`, add:

```js
  await registration.claimInviteForEmail(db, admin.firestore.FieldValue, request.data?.invitationCode, email);
```

Replace `const code = Math.floor(100000 + Math.random() * 900000).toString();` with:

```js
  const code = crypto.randomInt(100000, 1000000).toString();
```

Delete the demo-mode block (the comment `// Security Fix: Demo Mode Code Exposure in Production`, its follow-up comment line, and the `if (process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEMO_MODE === 'true') { … }` block).

In `exports.verifyAuthCode`, inside the transaction, after the `delete` line, add:

```js
        if (outcome.action === 'verify') {
            t.update(docRef, {
                verified: true,
                verifiedAt: admin.firestore.FieldValue.serverTimestamp(),
                expiresAt: Date.now() + REGISTRATION_WINDOW_MS,
                failedAttempts: 0,
            });
        }
```

Replace all of `exports.validateInvitationCode` with:

```js
exports.validateInvitationCode = onCall({ cors: true }, async (request) => {
    const code = request.data?.code;
    // Kept as invalid-argument: deploy-portal.sh's anonymous probe expects a 400 for empty input.
    if (!code) throw new HttpsError("invalid-argument", "Code required");
    await checkRateLimit(request, 'validate_invitation', 5, 600);

    // Read-only since [SEC-03]: the lock happens in sendAuthCode, against an email.
    if (!isWellFormedCode(code)) throw new HttpsError("not-found", INVITE_ERROR);
    const snap = await db.doc(`invitation_codes/${code}`).get();
    if (!isRedeemable(snap.exists ? snap.data() : null)) throw new HttpsError("not-found", INVITE_ERROR);
    return { valid: true };
});
```

- [ ] **Step 4: Run the functions suite and a syntax check**

Run: `npm --prefix functions test`
Expected: PASS, including both deploy-targets tests that failed in Step 2.
Run: `node --check functions/index.js`
Expected: no output.
Run: `grep -n "Math.random\|ENABLE_DEMO_MODE" functions/index.js`
Expected: no output.

- [ ] **Step 5: Update the two deploy scripts.** In `deploy-staging.sh`, make `STAGING_FUNCTIONS`:

```bash
readonly STAGING_FUNCTIONS=(archiveSeason backupLeague concludeSeason createInvitationCodes manualLeaderboardSync
                            openSeason registerMember sendAuthCode sendPasswordResetLink setAdminRole startNewSeason
                            updateLeaderboardOnCancellation updateLeaderboardOnResults
                            validateInvitationCode verifyAuthCode)
```

In `deploy-portal.sh`, make `DEPLOY_ORDER` (admin-only first, then the sign-up path, mail last, as the comment above it explains):

```bash
readonly DEPLOY_ORDER=(concludeSeason archiveSeason backupLeague startNewSeason openSeason
                       manualLeaderboardSync setAdminRole createInvitationCodes validateInvitationCode
                       verifyAuthCode registerMember sendPasswordResetLink sendAuthCode)
```

and in `expected_probe_code`, change the 401 line to:

```bash
    manualLeaderboardSync|setAdminRole|createInvitationCodes) echo 401 ;;
```

(`registerMember` with `{}` fails validation → `invalid-argument` → 400, the default.)

- [ ] **Step 6: Check the scripts parse and agree with deploy-targets**

Run: `bash -n deploy-staging.sh && bash -n deploy-portal.sh && echo ok`
Expected: `ok`.
Run: `diff <(node functions/deploy-targets.js lights-out-league-prod --list | sort) <(printf '%s\n' concludeSeason archiveSeason backupLeague startNewSeason openSeason manualLeaderboardSync setAdminRole createInvitationCodes validateInvitationCode verifyAuthCode registerMember sendPasswordResetLink sendAuthCode | sort) && echo match`
Expected: `match`. (This is the same comparison `deploy-portal.sh` makes at start-up; do not run the script itself.)

- [ ] **Step 7: Commit**

```bash
git add functions/index.js functions/deploy-targets.js functions/test/deploy-targets.test.js deploy-staging.sh deploy-portal.sh
```
```bash
git commit -m "feat(functions): wire server-side registration and invitation codes" -m "sendAuthCode now requires an invitation and locks it to the email, uses crypto.randomInt and loses the demo-mode echo. verifyAuthCode keeps a matched code as verified for thirty minutes. validateInvitationCode is read-only. registerMember and createInvitationCodes join every deploy list and the portal probe." -m "Refs: [SEC-03], [SEC-15]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Admin invitation codes through the callable

**Files:**
- Modify: `types.ts:124-132` (`InvitationCode`)
- Modify: `services/firestoreService.ts` (delete `createInvitationCode` ~392 and `createBulkInvitationCodes` ~404; add `createInvitationCodes`)
- Modify: `components/AdminInvitationPage.tsx` (import line 4; `handleCreateCode` ~77–94; `stats` ~164; `filteredCodes` ~171; status column ~234; who column ~254)

**Interfaces:**
- Consumes: the `createInvitationCodes` callable from Task 6 (`{ count }` → `{ codes: string[] }`).
- Produces: `createInvitationCodes(count: number): Promise<string[]>` exported from `services/firestoreService.ts`. `createUserProfileDocument` stays until Task 8 removes its only caller, so every commit typechecks.

- [ ] **Step 1: Type** — in `types.ts`, add to `InvitationCode` after `reservedFor`:

```ts
    reservedEmail?: string; // Set when a sign-up asks for a verification code; the invite is locked to it
```

- [ ] **Step 2: Service** — in `services/firestoreService.ts`:
  - Delete `createInvitationCode` and `createBulkInvitationCodes`.
  - Add, where they were:

```ts
export const createInvitationCodes = async (count: number): Promise<string[]> => {
    const create = getCallable<{ count: number }, { codes: string[] }>('createInvitationCodes');
    const result = await create({ count });
    return result.data.codes;
};
```

  - Add `import { getCallable } from './callableService.ts';` with the other imports. (`callableService.ts` imports only `services/firebase.ts`, so there is no cycle.)
  - `writeBatch` stays imported: `purgeUserData` still uses it.

- [ ] **Step 3: Admin page** — in `components/AdminInvitationPage.tsx`:

Import line 4 becomes:

```ts
import { getInvitationCodes, createInvitationCodes, deleteInvitationCode, reserveInvitationCode, clearReservation } from '../services/firestoreService.ts';
```

In `handleCreateCode`, replace the `if (bulkAmount > 1) { … } else { … }` block with:

```ts
            await createInvitationCodes(bulkAmount);
```

`user` is no longer needed by the call; keep the `if (!user) return;` guard (it stops a signed-out render from firing the call).

Add a helper above `stats`:

```ts
    // Held by an admin's label, or locked by a sign-up that asked for a verification code.
    const isHeld = (c: InvitationCode) => c.status === 'reserved' || (c.status === 'active' && !!c.reservedFor);
```

(import `InvitationCode` from `'../types.ts'` if the file does not already.) Then:

```ts
    const stats = useMemo(() => {
        const used = codes.filter(c => c.status === 'used').length;
        const reserved = codes.filter(isHeld).length;
        const active = codes.filter(c => c.status === 'active' && !c.reservedFor).length;
        return { used, reserved, active };
    }, [codes]);
```

In `filteredCodes`, the `'reserved'` line becomes `if (filter === 'reserved') return isHeld(code);`.

Status column `render`:

```tsx
            render: code => {
                const locked = code.status === 'reserved';
                const reserved = code.status === 'active' && !!code.reservedFor;
                return (
                    <Chip
                        label={locked ? 'Locked' : reserved ? 'Reserved' : code.status === 'used' ? 'Used' : 'Available'}
                        tone={locked || reserved ? 'warning' : code.status === 'used' ? 'neutral' : 'success'}
                        size="xs"
                    />
                );
            },
```

Who column: insert a branch between the `usedByEmail` branch and the `reservedFor` branch:

```tsx
                ) : code.reservedEmail ? (
                    <div className="min-w-0">
                        <span className="block truncate text-xs font-bold text-amber-400">
                            {code.reservedEmail}
                        </span>
                        <span className="block text-[10px] text-highlight-silver">Signing up</span>
                    </div>
```

If the bulk `<select>` (~line 288) offers any option above 50, cap its options at 50.

- [ ] **Step 4: Check what compiles**

Run: `npm run lint`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add types.ts services/firestoreService.ts components/AdminInvitationPage.tsx
```
```bash
git commit -m "feat(admin): create invitation codes through the server" -m "The admin page calls createInvitationCodes instead of writing Math.random codes, and shows codes a sign-up has locked to an email." -m "Refs: [SEC-03]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Sign-up through registerMember

**Files:**
- Modify: `components/AuthScreen.tsx` (imports lines 5–18; `handleValidateInvitation` ~123; `handleSendCode` ~170; `handleVerifyCode` ~212; `handleSignup` ~243)
- Modify: `services/firestoreService.ts` (delete `createUserProfileDocument` ~111–157 and the `User as FirebaseUser` import on line 6 if nothing else uses it)
- Modify: `App.tsx` (~line 542, the comment only)

**Interfaces:**
- Consumes: callables `validateInvitationCode`, `sendAuthCode` (`{ email, invitationCode }`), `verifyAuthCode`, `registerMember` (`{ email, invitationCode, password, firstName, lastName, displayName }` → `{ ok: true }`; refusals arrive as `FirebaseError` with `code` `functions/<status>` and the server's message).
- Produces: nothing new.

- [ ] **Step 1: Imports** — lines 5–18 become:

```ts
import { signInWithEmailAndPassword } from '@firebase/auth';
import { getCallable } from '../services/callableService.ts';
import { validateDisplayName, validateRealName, sanitizeString } from '../services/validation.ts';
import { SESSION_STORAGE_KEY } from '../constants.ts';
import { useRaceStartEasterEgg, EasterEggOverlay } from './EasterEgg.tsx';
import { EyeIcon } from './icons/EyeIcon.tsx';
import { EyeOffIcon } from './icons/EyeOffIcon.tsx';
import { sendApiPasswordReset } from '../services/apiService.ts';
```

(keep line 1–3 and the original comment on line 4 only if it still describes the remaining `@firebase/auth` import; `sendApiPasswordReset` stays because the password-reset handler is out of scope.)

- [ ] **Step 2: `handleValidateInvitation`** — replace from `const apiBaseUrl = …` through the end of the `if (apiBaseUrl) { … } else { … }` block with:

```ts
          const validateFn = getCallable('validateInvitationCode');
          const result = await validateFn({ code: codeToSubmit });
          const data = result.data as { valid?: boolean };
```

- [ ] **Step 3: `handleSendCode`** — replace the body of the `try` (the `fetchSignInMethodsForEmail` check and the `apiBaseUrl` branch) with:

```ts
        // No "account already exists" pre-check: it is an enumeration leak, and with email
        // enumeration protection on it always comes back empty. registerMember reports it instead.
        const sendAuthCode = getCallable('sendAuthCode');
        await sendAuthCode({ email, invitationCode });

        setSignupStep('code');
```

- [ ] **Step 4: `handleVerifyCode`** — replace from `const apiBaseUrl = …` through the end of its `if/else` with:

```ts
            const verifyAuthCode = getCallable('verifyAuthCode');
            const result = await verifyAuthCode({ email, code: codeInput });
            const data = result.data as { valid?: boolean; message?: string };
```

- [ ] **Step 5: `handleSignup`** — keep everything up to and including the three `sanitizeString` lines. Replace from `setIsLoading(true);` to the end of the function's outer `try/catch` with:

```ts
      setIsLoading(true);
      try {
          const registerMember = getCallable('registerMember');
          await registerMember({
              email,
              invitationCode,
              password,
              firstName: cleanFirstName,
              lastName: cleanLastName,
              displayName: cleanDisplayName,
          });
      } catch (error: any) {
          console.error(error);
          setIsLoading(false);
          if (error.code === 'functions/already-exists') {
              resetFlows();
              setIsLogin(true);
              setError(error.message);
              return;
          }
          setError(error.message || 'Failed to sign up. Please try again.');
          return;
      }

      try {
          await signInWithEmailAndPassword(auth, email, password);
          // Prime the session guard so we don't immediately expire the fresh session
          localStorage.setItem(SESSION_STORAGE_KEY, Date.now().toString());
      } catch (error) {
          // The account exists; only the automatic sign-in failed.
          console.error(error);
          setIsLoading(false);
          resetFlows();
          setIsLogin(true);
          setError('Your account was created. Please sign in.');
      }
```

`resetFlows` keeps `email`, so the login form arrives prefilled; it clears the password, so the member retypes it.

- [ ] **Step 6a: Remove the old profile writer** — in `services/firestoreService.ts`, delete `createUserProfileDocument` and its comment block. Then `grep -n "FirebaseUser" services/firestoreService.ts`; if the import on line 6 is the only hit, delete that import.

- [ ] **Step 6: `App.tsx` comment** — replace the three-line comment that starts `// No \`else\`: a brand new signup reaches here before createUserProfileDocument has` with:

```ts
          // No `else`: registerMember writes the profile before the client signs in, but a first
          // snapshot can still arrive empty from cache; the listener fires again when the server
          // copy lands, and the grace period above offers the way out when it never does.
```

- [ ] **Step 7: Verify**

Run: `npm run lint`
Expected: exit 0. Fix any unused import it names in the files this plan touched.
Run: `grep -rn "createUserWithEmailAndPassword\|createUserProfileDocument\|fetchSignInMethodsForEmail\|createBulkInvitationCodes" components services App.tsx`
Expected: no output.
Run: `npm test`
Expected: PASS.
Run: `npm run build -- --mode staging`
Expected: build succeeds (reads only the versioned public `.env.staging`; touches no cloud resource).

- [ ] **Step 8: Commit**

```bash
git add components/AuthScreen.tsx services/firestoreService.ts App.tsx
```
```bash
git commit -m "feat(auth): sign up through registerMember" -m "The details step calls registerMember and then signs in, instead of creating the Auth user and writing the profile and invite from the browser. sendAuthCode receives the invitation code. The fetchSignInMethodsForEmail pre-check and the retired REST API branches in these handlers are gone." -m "Refs: [SEC-03]" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Whole-branch verification

**Files:** none changed unless a check fails.

- [ ] **Step 1: Every suite and the typecheck**

Run: `npm --prefix functions test`
Expected: PASS, 0 failures; count higher than the 146 on `5c26bf7` by the tests this plan added.
Run: `npm test` and `npm run lint`
Expected: PASS and exit 0.

- [ ] **Step 2: Nothing on the client still does the old writes**

Run: `grep -rn "status: 'used'\|status: 'active'" components services`
Expected: no output — no client path creates a code or marks one used.
Run: `grep -rn "Math.random" services/firestoreService.ts functions/index.js`
Expected: no output.

- [ ] **Step 3: The branch's own commits carry the trailer**

Run: `git log --format='%h %s%n%b' 5c26bf7..HEAD | grep -c "Refs: \[SEC-03\]"`
Expected: `8` (one per task commit).

- [ ] **Step 4: Files outside the plan are untouched**

Run: `git diff --stat 5c26bf7..HEAD`
Expected: only the files named in Tasks 1–8, plus the spec and this plan under `docs/superpowers/`.

- [ ] **Step 5: Report** — list commits, test counts, and anything a reviewer must know before staging: the merge notes at the top of this plan; the console steps for `[SEC-14]` (sign-up off, email enumeration protection on); the spec's probe additions, which are a separate change on `feat/sec-13-security-probe`, not this branch; and that `[SEC-02]`/`[SEC-08]` can now close the `invitation_codes` update rule and the `users` create rule, since no client path needs them.
