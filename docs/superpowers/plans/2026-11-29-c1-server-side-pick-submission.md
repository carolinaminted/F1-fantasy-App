# [C-1] Server-side Pick Submission Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `submitPicks` callable that refuses a member's own lineup after the lock, over budget, or with unknown or inactive IDs, before it writes; a scorer that survives one malformed stored entry; and the app switched to the callable for a member's own picks.

**Architecture:** Four pure CommonJS modules in `functions/` (`league-date`, `pick-lock`, `pick-schema`, `pick-rules`) do the deciding. `functions/submit-picks.js` composes them against Firestore and is unit-tested with `test/helpers/fake-firestore.js`, the same way `admin-role.js` is. `functions/index.js` only wires it into `onCall` behind `requireAuth` and `checkRateLimit`. The scorer in `functions/scoring.js` (merged from `feat/test-oracle` at `32cb538`) learns to skip and log a malformed entry, and a new `scoreLeague` there catches per member. On the client, `services/callableService.ts` gains a `submitPicks` wrapper, a new pure `services/submitPicksErrors.ts` turns refusals into member messages, and `App.tsx` and `components/PicksForm.tsx` use both. A shared JSON fixture keeps the server's lineup rules and the app's `validateLineup` identical, and both test suites run it.

**Tech Stack:** Node 22, `firebase-functions` v6 (v2 `onCall`/`HttpsError`), `firebase-admin` v12, `node:test`; React 19 + TypeScript 5.8, `@firebase/functions` 0.11, Node's `--experimental-transform-types` test runner for the app.

**Spec:** `docs/superpowers/specs/2026-11-29-c1-server-side-pick-submission-design.md` (commit `ed27c49`). Read it before starting. Where this plan and the spec differ, the differences are listed below and this plan wins.

## Global Constraints

- **Build-only.** No deploys of any kind: no `firebase deploy`, no `gcloud` command that mutates anything, and no deploy script run at all, dry-run included (`deploy-portal.sh --dry-run` and `deploy-prod-rules.sh --dry-run` read live production). No Firestore writes. Never production, never staging.
- **No emulators.** Firestore is faked in memory with `functions/test/helpers/fake-firestore.js`. The callable cannot run against Firebase until a staging deploy the user approves; that is out of scope.
- **Each commit touches only the files its task lists.** Use `git add <file> ...` with named paths, never `git add -A` or `git add .`.
- **Every commit message:** a conventional scoped subject (`feat(functions): ...`, `fix(scoring): ...`, `feat(picks): ...`, `test(...)`), a blank line, `Refs: [C-1]`, a blank line, then a `Co-Authored-By:` trailer naming the model doing the work. Pass them as separate `-m` arguments. The commit commands below write the trailer as `Co-Authored-By: <model name> <noreply@anthropic.com>`; substitute the executing model's name (e.g. `Claude Opus 5.5`) before running them.
- **Git:** run every git command as `git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks ...`, one git command per Bash call. Stay on `feat/c1-submit-picks`. Never push. Never sign a release gate.
- **Checks**, all from the worktree root: `npm run lint` (this is the typecheck; there is no ESLint), `npm test`, `npm --prefix functions test`.
- **The slot array is the only record of a pick's class.** Budget usage is counted from the array a stored id sits in (`aTeams`/`aDrivers` are Class A, `bTeam`/`bDrivers` are Class B), never from the entity's current class.
- **Unpaid dues never block submission ([DUES-01]).** `submitPicks` never reads `users/{uid}`.
- **Admins get no lock bypass in `submitPicks`.** The uid is always the caller's and there is no on-behalf parameter. Admin edits of another member keep their direct write in `components/AdminUserProfileView.tsx`, which this plan does not change.
- **Never echo stored picks in errors.** A refusal's `details` is exactly `{ reason }`. A lineup refusal's message is the first issue's message, which names only ids from the submitted payload.
- **Exact values, verbatim from the spec and the code:**
  - Rate limit: `checkRateLimit(request, 'submit_picks', 30, 600)`.
  - Budgets (`constants.ts:50-51`): Class A 10 teams / 8 drivers, Class B 5 teams / 5 drivers.
  - Slot lengths (`components/PicksForm.tsx` `getInitialPicks`): `aTeams` 2, `aDrivers` 3, `bDrivers` 2; `bTeam` and `fastestLap` single.
  - Lock precedence (`App.tsx:367-370`): `customLockAt || (hasSprint ? sprintQualifying || qualifying : qualifying) || lockAtUtc`. Locked when that instant is at or before `now`, when `app_state/form_locks` marks the event, or when it is in `app_state/cancelled_events`. A missing or unparseable lock time counts as locked.
  - Member messages:

    | code | reason | Member sees |
    |---|---|---|
    | `unauthenticated` | — | "Please sign in again." |
    | `resource-exhausted` | `rate_limited` | "Too many attempts — wait a few minutes." |
    | `failed-precondition` | `season_closed` | "Picks are closed until the new season opens." |
    | `failed-precondition` | `not_scored` | "This race isn't open for picks." |
    | `failed-precondition` | `locked` | "Picks for this race are locked." |
    | `invalid-argument` | `bad_shape` / `lineup` | the server's message |
    | network failure or timeout | — | "You're offline — your picks were NOT saved. Reconnect and tap Lock In again." |

- **Do not change:** `firestore.rules` (closing the direct-write path is [SEC-02]), `components/AdminUserProfileView.tsx`, `services/pickValidation.ts` beyond Task 4's type-only import fix, `services/scoringService.ts` and `services/scoringParity.test.ts` (no scoring rule changes, so the client engine and its parity test are untouched), `deploy-data-plane.sh` (the data plane stays triggers-only).
- **Comments** explain a non-obvious "why" only.
- **Release timing (for the record, not an action):** nothing from this branch merges to `staging` before HO-2 ships; the spec recommends after [ROLL-06] closes on Dec 13. The code freeze from Nov 20 applies to `staging`/`prod`, not to this build-only branch.

## Differences from the spec

The code disagreed with the spec's assumed interfaces in these places. Each keeps the spec's intent.

1. **`resolveLockState` takes `calendarEvent` as well as `schedule`.** `hasSprint` falls back to the calendar event (`App.tsx:364`: `sched?.hasSprint !== undefined ? sched.hasSprint : e.hasSprint`), and the last fallback `lockAtUtc` is the calendar event's. `schedule` is this event's entry in `app_state/event_schedules` (the doc `App.tsx:562` reads), and `calendarEvent` is its entry in `app_state/season_calendar`. `parseSeasonCalendar` always sets `lockAtUtc: ''` and the seeded calendar carries none, so in practice an event with no imported schedule is **locked** on the server (fail closed) while `PicksForm` still shows it open (`event.lockAtUtc ? ... : false`). The spec asks for that fail-closed rule; the mismatch is a known consequence, surfaced to the member as "Picks for this race are locked."
2. **`validateLineup` keeps the app's parameter names `allDrivers` / `allConstructors`** (the spec says `drivers` / `constructors`), so one fixture feeds both implementations unchanged.
3. **`existingPicks` is not the double-count guard.** In `services/pickValidation.ts` it exempts an id already stored in the same slot from the class check. Double counting is prevented by excluding the event under edit from the budget (`calculateUsageRollup(..., excludeEventId)`), which the port keeps. `submitPicks` does **not** pass `existingPicks`, matching the member's form (`PicksForm` `checkLineup`), because an upcoming lineup must be fieldable under the current grid. The port still accepts it so the parity fixture covers it.
4. **Server messages are the app's, verbatim** (e.g. "Haas F1 Team has no Class B selections left (5 of 5 used)."), not the spec's example wording "Class B teams: limit reached for Ferrari". The parity test then covers messages as well as codes.
5. **The handler lives in `functions/submit-picks.js`**, exported as `submitPicks(db, { auth, data, now, FieldValue })`. `index.js` cannot be required in tests (it initialises the Admin SDK), so `exports.submitPicks` in `index.js` only runs `requireAuth`, `checkRateLimit`, then the module, as `setAdminRole` does with `admin-role.js`.
6. **`validatePickShape` returns the stripped lineup and also strips `submittedBy`.** The server now writes `submittedBy`, and the form re-sends the stored entry, so `submittedBy` joins `submittedAt`, `penalty` and `penaltyReason` as a tolerated-then-dropped field. The client wrapper also sends only the five lineup fields.
7. **Penalty fields are written only when the stored entry has them.** The Admin SDK refuses `undefined` values, so the spec's literal `{ ..., penalty, penaltyReason }` would throw on every first submission.
8. **`normalizePickRecord` drops unknown fields instead of skipping the entry.** Database Manager (`components/DatabaseManagerPage.tsx`) can leave extra fields on valid lineups; skipping those would change valid scores, which the spec forbids. It returns `null` (skip and log) for a non-object entry, a present slot that is not an array of `string | null`, a present single slot that is not a string, or a present penalty that is not a finite number. Missing slots read as empty, as `calculateEventScore` already treats them.
9. **The defensive scorer builds on `functions/scoring.js`**, which `feat/test-oracle` (merged at `32cb538`) already split out of `index.js`. Normalisation happens inside `scoreUserSeason`, which reports a skipped entry through a new optional seventh argument so `services/scoringParity.test.ts`'s six-argument calls stay unchanged. The per-user catch is a new `scoreLeague` in `scoring.js` rather than in `index.js`'s loop, because only there is it testable without loading the Admin SDK. `normalizePickRecord` lives in a dependency-free `functions/pick-record.js` (re-exported by `pick-schema.js`), because the root suite loads `scoring.js` and must not start requiring `firebase-functions`. `CLAUDE.md`'s "implemented twice" pointer still names `functions/index.js` after that merge and is corrected to `functions/scoring.js`.
10. **The "three deploy lists"** are `CALLABLES` in `functions/deploy-targets.js` (which feeds both the staging and portal targets; `formula-fantasy-1` stays triggers-only), `STAGING_FUNCTIONS` in `deploy-staging.sh`, and `DEPLOY_ORDER` in `deploy-portal.sh`. The post-deploy check is `deploy-portal.sh`'s anonymous probe: `submitPicks` joins the `401` list in `expected_probe_code`, because `requireAuth` refuses an anonymous call. `deploy-data-plane.sh` is unchanged.
11. **`checkRateLimit` gains `details: { reason: 'rate_limited' }`** for every callable. Only the error's details change. The client maps on the code anyway.
12. **`fake-firestore.js` gains `runTransaction` and `set(..., { mergeFields })`.** Writes buffer until the callback resolves, so a refusal inside the transaction writes nothing.
13. **Client details the spec leaves open:** the error mapping is a new pure module `services/submitPicksErrors.ts` (testable; `callableService.ts` imports the Firebase SDK init and cannot load under `node --test`); `getCallable` gains an optional `HttpsCallableOptions` argument so `submitPicks` can set a 30 s timeout instead of the SDK's 70 s; and `PicksForm`'s admin lock bypass (`isFormDisabled = isEffectiveLocked && !user.isAdmin` and the "Admin Override" confirm) is removed, because Decision 4 puts admins under the same lock for their own picks and the server now refuses them.
14. **Duplicate IDs are refused by `validatePickShape` as `bad_shape`**, as the spec lists under `pick-schema`, so the rules' friendlier duplicate message is reached only through the app's own check. The port keeps the duplicate rule for parity.
15. **`services/pickValidation.ts` gets a one-line, behaviour-free import fix.** It imports `Constructor`, `Driver` and `PickSelection` as values, which `tsc` accepts but Node's type stripping (`npm test`) refuses at load (`does not provide an export named 'Constructor'`), so no test could import it. Task 4 marks the three as `type` imports. The spec says the file "stays as the in-form check"; it does.

## Before you start

- [ ] **Install dependencies in the worktree** (it has no `node_modules` yet; this touches only local files):

```bash
cd /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks && npm ci
```

```bash
cd /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks && npm --prefix functions ci
```

- [ ] **Confirm the hooks are active and the branch is right:**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks config core.hooksPath
```

Expected: `.githooks`

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks branch --show-current
```

Expected: `feat/c1-submit-picks`

- [ ] **Baseline:** run `npm run lint`, `npm test` and `npm --prefix functions test` from the worktree root. All three must pass before Task 1. If one fails, stop and report; do not fix unrelated failures.

## File Structure

| File | Status | Responsibility |
|---|---|---|
| `functions/league-date.js` | Create | League wall-clock string → UTC instant; port of the corrected `parseLeagueDate` from `fix/dst-lock-times` |
| `functions/pick-lock.js` | Create | `resolveLockState`: is an event open for a member's own submission |
| `functions/pick-schema.js` | Create | `validatePickShape` (payload shape, strips server fields) and `normalizePickRecord` (stored entry for the scorer and budget) |
| `functions/pick-rules.js` | Create | `validateLineup` and `calculateUsageRollup`, ported from `services/pickValidation.ts` / `services/scoringService.ts`; `USAGE_LIMITS` |
| `functions/submit-picks.js` | Create | The `submitPicks` handler: season, lock, shape, transaction, write |
| `functions/pick-record.js` | Create | `normalizePickRecord`, dependency-free so `scoring.js` can use it inside the root suite |
| `functions/scoring.js` | Modify | `scoreUserSeason` skips unreadable entries; new `scoreLeague` (per-member catch and logging) |
| `functions/index.js` | Modify | Wire `exports.submitPicks`; `checkRateLimit` reason; use `scoreLeague` |
| `functions/deploy-targets.js` | Modify | `submitPicks` in `CALLABLES` |
| `deploy-staging.sh`, `deploy-portal.sh` | Modify | `submitPicks` in their lists; portal probe expects 401 |
| `functions/test/helpers/fake-firestore.js` | Modify | `runTransaction`, `mergeFields` |
| `functions/test/fixtures/pick-rules-parity.json` | Create | Shared lineup cases with the app's expected issues |
| `functions/test/{league-date,pick-lock,pick-schema,pick-rules,submit-picks,scoring}.test.js` | Create | Unit tests |
| `functions/test/deploy-targets.test.js` | Modify | Portal list and probe expectation |
| `services/pickValidation.parity.test.ts` | Create | App side of the parity fixture (picked up by `npm test`'s `services/*.test.ts` glob) |
| `services/pickValidation.ts` | Modify | Type-only import (line 5) so `node --test` can load it; no behaviour change |
| `services/submitPicksErrors.ts` (+ `.test.ts`) | Create | Refusal → member message; `isLockedRefusal` |
| `services/callableService.ts` | Modify | `getCallable` options; `submitPicks` wrapper |
| `App.tsx` | Modify | `handlePicksSubmit` calls the wrapper; error toast |
| `components/PicksForm.tsx` | Modify | Locked refusal flips to the locked view; one error mapping; no admin lock bypass |
| `CLAUDE.md` | Modify | One line: the server scoring engine's new home |

---

### Task 1: League date port (`functions/league-date.js`)

**Files:**
- Create: `functions/league-date.js`
- Test: `functions/test/league-date.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `parseLeagueDate(value: unknown) -> Date | null` and `LEAGUE_TIMEZONE = 'America/New_York'`. A string without a zone is New York wall-clock time; a string with one (`...Z`) is absolute; anything else, empty, or unparseable is `null`.

The corrected source is on another branch. Read it without checking it out, for reference while you work:

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks show origin/fix/dst-lock-times:utils/dateUtils.ts
```

The test cases below are copied from `origin/fix/dst-lock-times:utils/dateUtils.test.ts`. Do not copy `leagueZoneName` or the formatting helpers; the server needs only the parser.

- [ ] **Step 1: Write the failing test**

Create `functions/test/league-date.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseLeagueDate, LEAGUE_TIMEZONE } = require('../league-date');

// Copied from utils/dateUtils.test.ts on fix/dst-lock-times (6d31107), so the server reads every
// lock time exactly as the corrected app does. Cloud Run runs in UTC, but the answer must not
// depend on the process zone, so each case runs from every zone the app test uses.
const ZONES = [
  'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Phoenix',
  'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney', 'UTC',
];

const inZone = (zone, fn) => {
  const prev = process.env.TZ;
  process.env.TZ = zone;
  try {
    // Proves the switch took, so a passing run is not just the machine's own zone ten times.
    const resolve = (timeZone) => new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone;
    assert.equal(resolve(), resolve(zone), `TZ switch to ${zone} did not take`);
    fn();
  } finally {
    if (prev === undefined) delete process.env.TZ;
    else process.env.TZ = prev;
  }
};

const iso = (s) => parseLeagueDate(s)?.toISOString() ?? null;

// 2027: New York springs forward Sun Mar 14 at 02:00 EST (07:00Z), falls back Sun Nov 7 at 02:00 EDT (06:00Z).
const CASES = [
  ['2027-01-15T12:00', '2027-01-15T17:00:00.000Z', 'winter, EST'],
  ['2027-07-15T12:00', '2027-07-15T16:00:00.000Z', 'summer, EDT'],
  ['2027-03-12T10:30', '2027-03-12T15:30:00.000Z', 'Bahrain sprint qualifying, the 2027 round 1 lock'],
  ['2027-03-14T01:30', '2027-03-14T06:30:00.000Z', 'just before spring forward'],
  ['2027-03-14T03:30', '2027-03-14T07:30:00.000Z', 'just after spring forward'],
  ['2027-03-14T11:00', '2027-03-14T15:00:00.000Z', 'Bahrain race, the morning clocks change'],
  ['2027-03-14T02:30', '2027-03-14T07:30:00.000Z', 'never happened (spring gap): read as 03:30 EDT'],
  ['2027-11-07T01:30', '2027-11-07T05:30:00.000Z', 'happens twice (fall overlap): the first, EDT'],
  ['2027-11-07T03:00', '2027-11-07T08:00:00.000Z', 'after fall back'],
  ['2027-03-28T02:30', '2027-03-28T06:30:00.000Z', 'Europe springs forward; New York does not move'],
  ['2027-10-31T01:30', '2027-10-31T05:30:00.000Z', 'Europe falls back; New York does not move'],
  ['2027-04-04T02:30', '2027-04-04T06:30:00.000Z', 'Sydney falls back'],
  ['2027-03-14 03:30', '2027-03-14T07:30:00.000Z', 'space separator'],
  ['2027-03-14T03:30:15', '2027-03-14T07:30:15.000Z', 'with seconds'],
  ['2027-03-14T07:00:00Z', '2027-03-14T07:00:00.000Z', 'already absolute'],
];

for (const zone of ZONES) {
  test(`league wall-clock strings resolve to the same instant from a server in ${zone}`, () => {
    inZone(zone, () => {
      for (const [input, utc, why] of CASES) assert.equal(iso(input), utc, `${input} (${why})`);
    });
  });
}

test('every 2027 session time reads back as the same New York wall clock, from every zone', () => {
  const file = path.join(__dirname, '..', 'scripts', 'data', 'schedule-2027.json');
  const schedule = JSON.parse(fs.readFileSync(file, 'utf8'));
  const times = Object.values(schedule).flatMap((ev) =>
    Object.values(ev).filter((v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)));
  assert.ok(times.length > 100, 'schedule fixture went missing');

  const wallClock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: LEAGUE_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  for (const zone of ZONES) {
    inZone(zone, () => {
      for (const t of times) assert.equal(wallClock.format(parseLeagueDate(t)).replace(' ', 'T'), t, `${t} from ${zone}`);
    });
  }
});

test('missing, unreadable or non-string input is null', () => {
  assert.equal(parseLeagueDate(undefined), null);
  assert.equal(parseLeagueDate(null), null);
  assert.equal(parseLeagueDate(''), null);
  assert.equal(parseLeagueDate('TBA'), null);
  assert.equal(parseLeagueDate(42), null);
  assert.equal(parseLeagueDate({ seconds: 1 }), null);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test functions/test/league-date.test.js`
Expected: FAIL with `Cannot find module '../league-date'`.

- [ ] **Step 3: Write the implementation**

Create `functions/league-date.js`:

```js
/**
 * League wall-clock strings to instants, ported from utils/dateUtils.ts as corrected on
 * fix/dst-lock-times (6d31107). The schedule stores New York times with no zone, and the server
 * must read a lock time exactly as the app does, whatever zone the server runs in.
 */
const LEAGUE_TIMEZONE = 'America/New_York';

const LEAGUE_WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

const leagueParts = new Intl.DateTimeFormat('en-US', {
  timeZone: LEAGUE_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});

/** The league zone's offset from UTC at an instant, in ms (EDT is -4h). */
const leagueOffsetAt = (instant) => {
  const p = {};
  leagueParts.formatToParts(new Date(instant)).forEach(({ type, value }) => { p[type] = Number(value); });
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - (instant - (instant % 1000));
};

/**
 * The offset must be the one in force at the answer, not at the input read as some other zone's
 * time: measuring it at the latter put any lock near a clock change an hour out.
 */
const parseLeagueDate = (value) => {
  if (typeof value !== 'string' || !value) return null;

  const m = LEAGUE_WALL_CLOCK.exec(value.trim());
  if (!m) {
    const absolute = new Date(value);
    return Number.isNaN(absolute.getTime()) ? null : absolute;
  }

  const [, y, mo, d, h, mi, s = '0'] = m;
  const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  const before = leagueOffsetAt(wall);
  const first = wall - before;
  const after = leagueOffsetAt(first);
  if (after === before) return new Date(first);
  // A clock change sits between the two guesses. If the post-change offset holds, that is the
  // answer; if not, the wall time fell in the spring-forward gap and never happened, and `first`
  // reads it on the pre-change offset — 02:30 becomes 03:30 EDT.
  const second = wall - after;
  return new Date(leagueOffsetAt(second) === after ? second : first);
};

module.exports = { LEAGUE_TIMEZONE, parseLeagueDate };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test functions/test/league-date.test.js`
Expected: PASS, 12 tests.

- [ ] **Step 5: Run the whole functions suite**

Run: `npm --prefix functions test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks add functions/league-date.js functions/test/league-date.test.js
```

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks commit -m "feat(functions): read league lock times on the server" -m "Ports the corrected parseLeagueDate from fix/dst-lock-times (6d31107) with its test cases, so the server reads a lock time exactly as the corrected app does." -m "Refs: [C-1]" -m "Co-Authored-By: <model name> <noreply@anthropic.com>"
```

---

### Task 2: Lock rule (`functions/pick-lock.js`)

**Files:**
- Create: `functions/pick-lock.js`
- Test: `functions/test/pick-lock.test.js`

**Interfaces:**
- Consumes: `parseLeagueDate(value) -> Date | null` from `functions/league-date.js` (Task 1).
- Produces: `resolveLockState({ eventId: string, schedule?: object, calendarEvent?: object, formLocks?: object, cancelledEventIds?: Set<string>, now: Date }) -> { locked: boolean, reason: 'cancelled' | 'form_lock' | 'no_deadline' | 'deadline' | null }`. `schedule` is `app_state/event_schedules`'s entry for the event; `calendarEvent` is the event's entry in `app_state/season_calendar`'s `events` array. The reason is for logs and tests; the callable reports every locked state as `locked`.

- [ ] **Step 1: Write the failing test**

Create `functions/test/pick-lock.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveLockState } = require('../pick-lock');

// 12-13 March 2027 fall before New York springs forward on the 14th, so these are EST (UTC-5).
const CUSTOM = '2027-03-12T09:00';       // 14:00Z
const SPRINT_QUALI = '2027-03-12T10:30'; // 15:30Z
const QUALI = '2027-03-13T11:00';        // 16:00Z

const OPEN = { locked: false, reason: null };
const PASSED = { locked: true, reason: 'deadline' };
const NO_DEADLINE = { locked: true, reason: 'no_deadline' };
const at = (iso) => new Date(iso);

const lockFor = (overrides) => resolveLockState({
  eventId: 'bhr_27',
  schedule: undefined,
  calendarEvent: { id: 'bhr_27', hasSprint: false },
  formLocks: {},
  cancelledEventIds: new Set(),
  now: at('2027-03-01T00:00:00Z'),
  ...overrides,
});

test('customLockAt wins over both qualifying times', () => {
  const schedule = { hasSprint: true, customLockAt: CUSTOM, sprintQualifying: SPRINT_QUALI, qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T13:59:59.999Z') }), OPEN);
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T14:00:00Z') }), PASSED);
});

test('a sprint weekend locks at sprint qualifying, and the boundary instant is locked', () => {
  const schedule = { hasSprint: true, sprintQualifying: SPRINT_QUALI, qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T15:29:59.999Z') }), OPEN);
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T15:30:00Z') }), PASSED);
});

test('a sprint weekend with no sprint qualifying time falls back to qualifying', () => {
  const schedule = { hasSprint: true, qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-13T15:59:59.999Z') }), OPEN);
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-13T16:00:00Z') }), PASSED);
});

test('a normal weekend ignores sprint qualifying', () => {
  const schedule = { hasSprint: false, sprintQualifying: SPRINT_QUALI, qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T16:00:00Z') }), OPEN);
});

test('hasSprint comes from the calendar only when the schedule does not say', () => {
  const schedule = { sprintQualifying: SPRINT_QUALI, qualifying: QUALI };
  const now = at('2027-03-12T16:00:00Z');
  assert.deepEqual(lockFor({ schedule, now, calendarEvent: { id: 'bhr_27', hasSprint: true } }), PASSED);
  assert.deepEqual(lockFor({ schedule, now, calendarEvent: { id: 'bhr_27', hasSprint: false } }), OPEN);
  assert.deepEqual(lockFor({ schedule: { ...schedule, hasSprint: false }, now, calendarEvent: { id: 'bhr_27', hasSprint: true } }), OPEN);
});

test('an empty customLockAt is skipped', () => {
  assert.deepEqual(lockFor({ schedule: { customLockAt: '', qualifying: QUALI }, now: at('2027-03-13T16:00:00Z') }), PASSED);
});

test("the calendar's lockAtUtc is the last fallback", () => {
  const calendarEvent = { id: 'bhr_27', hasSprint: false, lockAtUtc: '2027-03-13T16:00:00Z' };
  assert.deepEqual(lockFor({ calendarEvent }), OPEN);
  assert.deepEqual(lockFor({ calendarEvent, schedule: { hasSprint: false } }), OPEN);
  assert.deepEqual(lockFor({ calendarEvent, now: at('2027-03-13T16:00:00Z') }), PASSED);
});

test('a missing or unreadable lock time counts as locked', () => {
  assert.deepEqual(lockFor({}), NO_DEADLINE);
  assert.deepEqual(lockFor({ calendarEvent: undefined }), NO_DEADLINE);
  assert.deepEqual(lockFor({ schedule: { qualifying: 'TBA' } }), NO_DEADLINE);
  assert.deepEqual(lockFor({ schedule: { qualifying: '' } }), NO_DEADLINE);
});

test('a form lock closes an event before its deadline; an explicit false or another event does not', () => {
  const schedule = { qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, formLocks: { bhr_27: true } }), { locked: true, reason: 'form_lock' });
  assert.deepEqual(lockFor({ schedule, formLocks: { bhr_27: false } }), OPEN);
  assert.deepEqual(lockFor({ schedule, formLocks: { aus_27: true } }), OPEN);
});

test('a cancelled event is locked', () => {
  assert.deepEqual(lockFor({ schedule: { qualifying: QUALI }, cancelledEventIds: new Set(['bhr_27']) }), { locked: true, reason: 'cancelled' });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test functions/test/pick-lock.test.js`
Expected: FAIL with `Cannot find module '../pick-lock'`.

- [ ] **Step 3: Write the implementation**

Create `functions/pick-lock.js`:

```js
const { parseLeagueDate } = require('./league-date');

/**
 * The instant picks lock, with the app's precedence (App.tsx mergedEvents): customLockAt, else
 * sprint qualifying on a sprint weekend, else qualifying, else the calendar's lockAtUtc. The
 * schedule's hasSprint wins over the calendar's, as it does in the app.
 */
const lockInstant = (schedule, calendarEvent) => {
  const fallback = calendarEvent ? calendarEvent.lockAtUtc : undefined;
  if (!schedule) return parseLeagueDate(fallback);
  const hasSprint = schedule.hasSprint !== undefined ? schedule.hasSprint : !!(calendarEvent && calendarEvent.hasSprint);
  const raw = schedule.customLockAt
    || (hasSprint ? (schedule.sprintQualifying || schedule.qualifying) : schedule.qualifying)
    || fallback;
  return parseLeagueDate(raw);
};

/**
 * Whether a member may still submit their own picks for an event. Fails closed: the server cannot
 * tell a schedule that was never imported from one that is wrong, so no readable lock time means
 * locked.
 */
const resolveLockState = ({ eventId, schedule, calendarEvent, formLocks = {}, cancelledEventIds = new Set(), now }) => {
  if (cancelledEventIds.has(eventId)) return { locked: true, reason: 'cancelled' };
  if (formLocks && formLocks[eventId]) return { locked: true, reason: 'form_lock' };
  const lockAt = lockInstant(schedule, calendarEvent);
  if (!lockAt) return { locked: true, reason: 'no_deadline' };
  if (lockAt.getTime() <= now.getTime()) return { locked: true, reason: 'deadline' };
  return { locked: false, reason: null };
};

module.exports = { resolveLockState };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test functions/test/pick-lock.test.js`
Expected: PASS, 10 tests.

- [ ] **Step 5: Commit**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks add functions/pick-lock.js functions/test/pick-lock.test.js
```

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks commit -m "feat(functions): decide on the server whether an event's picks are locked" -m "Same precedence as App.tsx (customLockAt, then sprint qualifying on a sprint weekend, then qualifying, then lockAtUtc), plus form locks and cancellations. A missing or unreadable lock time counts as locked." -m "Refs: [C-1]" -m "Co-Authored-By: <model name> <noreply@anthropic.com>"
```

---

### Task 3: Pick shape (`functions/pick-schema.js`)

**Files:**
- Create: `functions/pick-schema.js`
- Create: `functions/pick-record.js` (dependency-free home of `normalizePickRecord`, re-exported by `pick-schema.js`)
- Test: `functions/test/pick-schema.test.js`

**Interfaces:**
- Consumes: `HttpsError` from `firebase-functions/v2/https` (in `pick-schema.js` only).
- Produces:
  - `validatePickShape(picks: unknown) -> { aTeams: (string|null)[2], bTeam: string|null, aDrivers: (string|null)[3], bDrivers: (string|null)[2], fastestLap: string|null }`. Throws `HttpsError('invalid-argument', message, { reason: 'bad_shape' })`. Tolerates and drops `submittedAt`, `submittedBy`, `penalty`, `penaltyReason`.
  - `normalizePickRecord(raw: unknown) -> { aTeams, bTeam, aDrivers, bDrivers, fastestLap, penalty? } | null` for stored entries (scorer and budget). Missing slots read as `[]` / `null`; unknown fields are dropped; unreadable entries are `null`.
  - `BAD_SHAPE_MESSAGE` (string), reused by Task 5 for a bad `eventId`.

- [ ] **Step 1: Write the failing test**

Create `functions/test/pick-schema.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePickShape, normalizePickRecord } = require('../pick-schema');

const VALID = { aTeams: ['mclaren', 'ferrari'], bTeam: 'haas', aDrivers: ['nor', 'pia', 'lec'], bDrivers: ['oco', 'bea'], fastestLap: 'nor' };

const badShape = (error) => {
  assert.equal(error.code, 'invalid-argument');
  assert.deepEqual(error.details, { reason: 'bad_shape' });
  return true;
};

test('accepts a full lineup and returns only the five lineup fields', () => {
  assert.deepEqual(validatePickShape(VALID), VALID);
});

test('accepts a partial lineup', () => {
  const partial = { aTeams: ['mclaren', null], bTeam: null, aDrivers: ['nor', null, null], bDrivers: [null, null], fastestLap: 'nor' };
  assert.deepEqual(validatePickShape(partial), partial);
});

test('drops the fields only the server or an admin may write', () => {
  const echoed = { ...VALID, submittedAt: { seconds: 1, nanoseconds: 0 }, submittedBy: 'someone', penalty: 0, penaltyReason: '' };
  assert.deepEqual(validatePickShape(echoed), VALID);
});

test('refuses anything that is not a lineup', () => {
  [null, undefined, 'mclaren', 7, [], [VALID]].forEach((picks) => assert.throws(() => validatePickShape(picks), badShape));
});

test('refuses unknown keys', () => {
  assert.throws(() => validatePickShape({ ...VALID, bonus: 1 }), badShape);
});

test('refuses slots of the wrong type or length', () => {
  [
    { aTeams: 'mclaren' },
    { aTeams: ['mclaren', 'ferrari', 'williams'] },
    { aDrivers: ['nor', 'pia'] },
    { bDrivers: ['oco', 'bea', 'gas'] },
    { aDrivers: [1, null, null] },
    { aDrivers: ['', null, null] },
    { aDrivers: ['x'.repeat(65), null, null] },
    { bTeam: ['haas'] },
    { fastestLap: 44 },
    { fastestLap: undefined },
  ].forEach((override) => assert.throws(() => validatePickShape({ ...VALID, ...override }), badShape, JSON.stringify(override)));
});

test('refuses the same team or driver twice', () => {
  assert.throws(() => validatePickShape({ ...VALID, aTeams: ['mclaren', 'mclaren'] }), badShape);
  assert.throws(() => validatePickShape({ ...VALID, bDrivers: ['nor', 'bea'] }), badShape);
});

test('normalizePickRecord keeps a stored lineup and its penalty, and drops every other field', () => {
  const stored = { ...VALID, penalty: 0.2, penaltyReason: 'Late', submittedAt: { seconds: 1 }, submittedBy: 'm1', note: 'legacy' };
  assert.deepEqual(normalizePickRecord(stored), { ...VALID, penalty: 0.2 });
});

test('normalizePickRecord reads missing slots as empty, as the scorer always has', () => {
  assert.deepEqual(normalizePickRecord({ aTeams: ['mclaren', null] }), {
    aTeams: ['mclaren', null], bTeam: null, aDrivers: [], bDrivers: [], fastestLap: null,
  });
});

test('normalizePickRecord refuses an entry it cannot read safely', () => {
  [null, 'x', 7, [VALID]].forEach((raw) => assert.equal(normalizePickRecord(raw), null));
  [
    { aDrivers: 5 },
    { aTeams: 'mclaren' },
    { bDrivers: [3, null] },
    { bTeam: ['haas'] },
    { fastestLap: 44 },
    { penalty: '0.2' },
    { penalty: Number.NaN },
  ].forEach((override) => assert.equal(normalizePickRecord({ ...VALID, ...override }), null, JSON.stringify(override)));
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test functions/test/pick-schema.test.js`
Expected: FAIL with `Cannot find module '../pick-schema'`.

- [ ] **Step 3: Write the implementation**

Create `functions/pick-schema.js`:

```js
const { HttpsError } = require('firebase-functions/v2/https');
const { isPlainObject, normalizePickRecord } = require('./pick-record');

/** The lineup PicksForm builds (getInitialPicks): fixed slot counts per category. */
const SLOT_LENGTHS = Object.freeze({ aTeams: 2, aDrivers: 3, bDrivers: 2 });
const SINGLE_SLOTS = Object.freeze(['bTeam', 'fastestLap']);
/** Written by the server or an admin. The form re-sends them from the stored entry; they are dropped. */
const SERVER_FIELDS = Object.freeze(['submittedAt', 'submittedBy', 'penalty', 'penaltyReason']);
const MAX_ID_LENGTH = 64;

const BAD_SHAPE_MESSAGE = 'Your picks could not be read. Reload the page and try again.';
const DUPLICATE_MESSAGE = 'A team or driver is in this lineup twice. One selection each per race.';

const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LENGTH;
const isSlot = (v) => v === null || isId(v);
const hasDuplicate = (ids) => {
  const present = ids.filter(Boolean);
  return new Set(present).size !== present.length;
};
const badShape = (message = BAD_SHAPE_MESSAGE) => new HttpsError('invalid-argument', message, { reason: 'bad_shape' });

const validatePickShape = (picks) => {
  if (!isPlainObject(picks)) throw badShape();
  const allowed = new Set([...Object.keys(SLOT_LENGTHS), ...SINGLE_SLOTS, ...SERVER_FIELDS]);
  if (Object.keys(picks).some((key) => !allowed.has(key))) throw badShape();
  Object.entries(SLOT_LENGTHS).forEach(([field, length]) => {
    const slots = picks[field];
    if (!Array.isArray(slots) || slots.length !== length || !slots.every(isSlot)) throw badShape();
  });
  if (!SINGLE_SLOTS.every((field) => isSlot(picks[field]))) throw badShape();
  if (hasDuplicate([...picks.aTeams, picks.bTeam]) || hasDuplicate([...picks.aDrivers, ...picks.bDrivers])) {
    throw badShape(DUPLICATE_MESSAGE);
  }
  return {
    aTeams: [...picks.aTeams],
    bTeam: picks.bTeam,
    aDrivers: [...picks.aDrivers],
    bDrivers: [...picks.bDrivers],
    fastestLap: picks.fastestLap,
  };
};

module.exports = { validatePickShape, normalizePickRecord, BAD_SHAPE_MESSAGE };
```

Create `functions/pick-record.js`. It has no dependencies on purpose: `functions/scoring.js` will require it in Task 6, and the root suite loads `scoring.js` through `services/scoringParity.test.ts`, so it must not pull in `firebase-functions`:

```js
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const storedList = (v) => {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) && v.every((id) => id === null || typeof id === 'string') ? [...v] : undefined;
};
const storedSingle = (v) => {
  if (v === undefined || v === null) return null;
  return typeof v === 'string' ? v : undefined;
};

/**
 * A stored entry in the shape the scorer and the budget expect, or null when it cannot be read
 * safely. Unknown fields are dropped rather than refused: Database Manager edits can leave them on
 * lineups that have always scored, and skipping those would change a valid score.
 */
const normalizePickRecord = (raw) => {
  if (!isPlainObject(raw)) return null;
  const record = {
    aTeams: storedList(raw.aTeams),
    bTeam: storedSingle(raw.bTeam),
    aDrivers: storedList(raw.aDrivers),
    bDrivers: storedList(raw.bDrivers),
    fastestLap: storedSingle(raw.fastestLap),
  };
  if (Object.values(record).includes(undefined)) return null;
  if (raw.penalty !== undefined && raw.penalty !== null) {
    if (typeof raw.penalty !== 'number' || !Number.isFinite(raw.penalty)) return null;
    record.penalty = raw.penalty;
  }
  return record;
};

module.exports = { isPlainObject, normalizePickRecord };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test functions/test/pick-schema.test.js`
Expected: PASS, 10 tests.

- [ ] **Step 5: Commit**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks add functions/pick-schema.js functions/pick-record.js functions/test/pick-schema.test.js
```

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks commit -m "feat(functions): check the shape of a submitted lineup" -m "validatePickShape refuses anything but the five lineup fields at PicksForm's slot counts, and drops the fields only the server or an admin writes. normalizePickRecord reads a stored entry for the scorer and the budget, or returns null when it cannot." -m "Refs: [C-1]" -m "Co-Authored-By: <model name> <noreply@anthropic.com>"
```

---

### Task 4: Lineup rules and the parity fixture (`functions/pick-rules.js`)

**Files:**
- Create: `functions/test/fixtures/pick-rules-parity.json`
- Create: `services/pickValidation.parity.test.ts`
- Modify: `services/pickValidation.ts:4-6` (type-only import, no behaviour change)
- Create: `functions/pick-rules.js`
- Test: `functions/test/pick-rules.test.js`

**Interfaces:**
- Consumes: nothing from earlier tasks. Reads the app's `services/pickValidation.ts` `validateLineup` (unchanged) as the reference.
- Produces:
  - `validateLineup({ picks, eventId, seasonPicks, scoredEventIds: Set<string>, cancelledEventIds?: Set<string>, allDrivers, allConstructors, existingPicks? }) -> Array<{ code: 'wrong-class' | 'inactive' | 'duplicate' | 'over-limit', entityId: string, message: string }>`, most severe first. `seasonPicks` entries must already be normalised (Task 3's `normalizePickRecord`).
  - `calculateUsageRollup(seasonPicks, scoredEventIds, cancelledEventIds, excludeEventId?) -> { teams: { [id]: { A, B } }, drivers: { [id]: { A, B } } }`.
  - `USAGE_LIMITS = { A: { teams: 10, drivers: 8 }, B: { teams: 5, drivers: 5 } }`.
  - The fixture `functions/test/fixtures/pick-rules-parity.json` with `limits`, `drivers`, `constructors` and `cases[]` (`name`, `eventId`, `picks`, `seasonPicks`, `scoredEventIds`, `cancelledEventIds`, optional `existingPicks`, `expected`). Task 5 reuses its `drivers` and `constructors`.

The fixture's `expected` values are the app's own output. The app side runs first and must pass against the unchanged `services/pickValidation.ts`; that proves the fixture before the port exists.

- [ ] **Step 1: Write the fixture**

Create `functions/test/fixtures/pick-rules-parity.json`:

```json
{
  "about": "Run by functions/test/pick-rules.test.js against functions/pick-rules.js and by services/pickValidation.parity.test.ts against services/pickValidation.ts. Expected issues are the app's own output: change both implementations together.",
  "limits": { "A": { "teams": 10, "drivers": 8 }, "B": { "teams": 5, "drivers": 5 } },
  "drivers": [
    { "id": "nor", "name": "Lando Norris", "constructorId": "mclaren", "class": "A", "isActive": true },
    { "id": "pia", "name": "Oscar Piastri", "constructorId": "mclaren", "class": "A", "isActive": true },
    { "id": "lec", "name": "Charles Leclerc", "constructorId": "ferrari", "class": "A", "isActive": true },
    { "id": "ham", "name": "Lewis Hamilton", "constructorId": "ferrari", "class": "A", "isActive": true },
    { "id": "sai", "name": "Carlos Sainz", "constructorId": "williams", "class": "A", "isActive": false },
    { "id": "oco", "name": "Esteban Ocon", "constructorId": "haas", "class": "B", "isActive": true },
    { "id": "bea", "name": "Oliver Bearman", "constructorId": "haas", "class": "B", "isActive": true },
    { "id": "gas", "name": "Pierre Gasly", "constructorId": "alpine", "class": "B", "isActive": true }
  ],
  "constructors": [
    { "id": "mclaren", "name": "McLaren", "class": "A", "isActive": true, "color": "#FF8000" },
    { "id": "ferrari", "name": "Ferrari", "class": "A", "isActive": true, "color": "#E8002D" },
    { "id": "williams", "name": "Williams", "class": "A", "isActive": false, "color": "#64C4FF" },
    { "id": "haas", "name": "Haas F1 Team", "class": "B", "isActive": true, "color": "#B6BABD" },
    { "id": "alpine", "name": "Alpine", "class": "B", "isActive": true, "color": "#0090FF" }
  ],
  "cases": [
    {
      "name": "a valid lineup with nothing spent",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": []
    },
    {
      "name": "a Class B team with its budget used up",
      "eventId": "e6",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {
        "e1": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e2": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e3": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e4": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e5": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null }
      },
      "scoredEventIds": ["e1", "e2", "e3", "e4", "e5", "e6"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "over-limit", "entityId": "haas", "message": "Haas F1 Team has no Class B selections left (5 of 5 used)." }
      ]
    },
    {
      "name": "re-saving an at-limit lineup for the same event",
      "eventId": "e5",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {
        "e1": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e2": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e3": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e4": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e5": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null }
      },
      "scoredEventIds": ["e1", "e2", "e3", "e4", "e5", "e6"],
      "cancelledEventIds": [],
      "expected": []
    },
    {
      "name": "cancelled events spend no budget",
      "eventId": "e6",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {
        "e1": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e2": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e3": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e4": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e5": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null }
      },
      "scoredEventIds": ["e1", "e2", "e3", "e4", "e5", "e6"],
      "cancelledEventIds": ["e3"],
      "expected": []
    },
    {
      "name": "unscored events spend no budget",
      "eventId": "e6",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {
        "e1": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e2": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e3": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e4": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e5": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null }
      },
      "scoredEventIds": ["e2", "e3", "e4", "e5", "e6"],
      "cancelledEventIds": [],
      "expected": []
    },
    {
      "name": "a lineup for a cancelled event skips the budget",
      "eventId": "e6",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {
        "e1": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e2": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e3": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e4": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null },
        "e5": { "aTeams": [null, null], "bTeam": "haas", "aDrivers": [null, null, null], "bDrivers": [null, null], "fastestLap": null }
      },
      "scoredEventIds": ["e1", "e2", "e3", "e4", "e5", "e6"],
      "cancelledEventIds": ["e6"],
      "expected": []
    },
    {
      "name": "the slot array is the only record of a pick's class",
      "eventId": "e9",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {
        "e1": { "aTeams": [null, null], "bTeam": null, "aDrivers": ["nor", "oco", null], "bDrivers": [null, null], "fastestLap": null },
        "e2": { "aTeams": [null, null], "bTeam": null, "aDrivers": ["nor", "oco", null], "bDrivers": [null, null], "fastestLap": null },
        "e3": { "aTeams": [null, null], "bTeam": null, "aDrivers": ["nor", "oco", null], "bDrivers": [null, null], "fastestLap": null },
        "e4": { "aTeams": [null, null], "bTeam": null, "aDrivers": ["nor", "oco", null], "bDrivers": [null, null], "fastestLap": null },
        "e5": { "aTeams": [null, null], "bTeam": null, "aDrivers": ["nor", "oco", null], "bDrivers": [null, null], "fastestLap": null },
        "e6": { "aTeams": [null, null], "bTeam": null, "aDrivers": ["nor", "oco", null], "bDrivers": [null, null], "fastestLap": null },
        "e7": { "aTeams": [null, null], "bTeam": null, "aDrivers": ["nor", "oco", null], "bDrivers": [null, null], "fastestLap": null },
        "e8": { "aTeams": [null, null], "bTeam": null, "aDrivers": ["nor", "oco", null], "bDrivers": [null, null], "fastestLap": null }
      },
      "scoredEventIds": ["e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "over-limit", "entityId": "nor", "message": "Lando Norris has no Class A selections left (8 of 8 used)." }
      ]
    },
    {
      "name": "an unknown id",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "zzz"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "wrong-class", "entityId": "zzz", "message": "zzz is no longer on the grid and can't fill a Class A driver slot." }
      ]
    },
    {
      "name": "an inactive team",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "williams"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "inactive", "entityId": "williams", "message": "Williams is not active this season and can't be picked." }
      ]
    },
    {
      "name": "an entity in a slot of the wrong class",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["pia", "lec", "ham"], "bDrivers": ["oco", "nor"], "fastestLap": "nor" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "wrong-class", "entityId": "nor", "message": "Lando Norris is now Class A and can't fill a Class B driver slot. Pick someone else for that slot." }
      ]
    },
    {
      "name": "a pick already stored in its slot is not reclassified when existingPicks is given",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["pia", "lec", "ham"], "bDrivers": ["oco", "nor"], "fastestLap": "nor" },
      "existingPicks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["pia", "lec", "ham"], "bDrivers": ["oco", "nor"], "fastestLap": "nor" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": []
    },
    {
      "name": "an inactive Fastest Lap pick",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "sai" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "inactive", "entityId": "sai", "message": "Carlos Sainz is not active this season and can't be your Fastest Lap pick." }
      ]
    },
    {
      "name": "an unknown Fastest Lap pick",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "ferrari"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "zzz" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "wrong-class", "entityId": "zzz", "message": "zzz is no longer on the grid and can't be your Fastest Lap pick." }
      ]
    },
    {
      "name": "the same team twice",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "mclaren"], "bTeam": "haas", "aDrivers": ["nor", "pia", "lec"], "bDrivers": ["oco", "bea"], "fastestLap": "nor" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "duplicate", "entityId": "mclaren", "message": "McLaren is in this lineup twice. One selection per team per race." }
      ]
    },
    {
      "name": "the most severe issue comes first",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", "williams"], "bTeam": "haas", "aDrivers": ["pia", "lec", "ham"], "bDrivers": ["oco", "nor"], "fastestLap": "nor" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": [
        { "code": "wrong-class", "entityId": "nor", "message": "Lando Norris is now Class A and can't fill a Class B driver slot. Pick someone else for that slot." },
        { "code": "inactive", "entityId": "williams", "message": "Williams is not active this season and can't be picked." }
      ]
    },
    {
      "name": "a partial lineup",
      "eventId": "e1",
      "picks": { "aTeams": ["mclaren", null], "bTeam": null, "aDrivers": ["nor", null, null], "bDrivers": [null, null], "fastestLap": "nor" },
      "seasonPicks": {},
      "scoredEventIds": ["e1"],
      "cancelledEventIds": [],
      "expected": []
    }
  ]
}
```

- [ ] **Step 2: Write the app side of the parity test**

Create `services/pickValidation.parity.test.ts` (root `npm test` runs `services/*.test.ts`, so it is picked up with no script change):

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateLineup } from './pickValidation.ts';
import { toScoredEventIds } from './seasonConfig.ts';
import { USAGE_LIMITS } from '../constants.ts';

// The same cases functions/test/pick-rules.test.js runs against the server's port. If this file
// fails after a change to pickValidation.ts, the server's copy needs the same change.
const fixture = JSON.parse(readFileSync(new URL('../functions/test/fixtures/pick-rules-parity.json', import.meta.url), 'utf8'));

test("the parity fixture uses the app's class budgets", () => {
  assert.deepEqual(fixture.limits, USAGE_LIMITS);
});

for (const c of fixture.cases) {
  test(`parity: ${c.name}`, () => {
    const issues = validateLineup({
      picks: c.picks,
      eventId: c.eventId,
      seasonPicks: c.seasonPicks,
      scoredEventIds: toScoredEventIds(c.scoredEventIds),
      cancelledEventIds: new Set(c.cancelledEventIds),
      allDrivers: fixture.drivers,
      allConstructors: fixture.constructors,
      existingPicks: c.existingPicks,
    });
    assert.deepEqual(issues, c.expected);
  });
}
```

- [ ] **Step 3: Run the app side and watch it fail to load**

Run: `node --experimental-transform-types --no-warnings --test services/pickValidation.parity.test.ts`
Expected: FAIL with `SyntaxError: The requested module '../types.ts' does not provide an export named 'Constructor'`. `services/pickValidation.ts` imports three interfaces as values; `tsc` allows it, Node's type stripping does not.

- [ ] **Step 4: Make the app's interface imports type-only**

In `services/pickValidation.ts`, replace:

```ts
import {
  Constructor, Driver, EntityClass, PickSelection,
} from '../types.ts';
```

with:

```ts
import {
  type Constructor, type Driver, EntityClass, type PickSelection,
} from '../types.ts';
```

`EntityClass` is an enum, so it stays a value import. Nothing else in the file changes.

- [ ] **Step 5: Run the app side; it must pass against the app's unchanged logic**

Run: `node --experimental-transform-types --no-warnings --test services/pickValidation.parity.test.ts`
Expected: PASS, 17 tests. If a case fails, the fixture is wrong, not the app: fix the fixture's `expected` to what `validateLineup` returns and re-check that the case still means what its name says.

- [ ] **Step 6: Write the failing server test**

Create `functions/test/pick-rules.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { USAGE_LIMITS, validateLineup } = require('../pick-rules');
const fixture = require('./fixtures/pick-rules-parity.json');

test('the server budgets match the parity fixture (constants.ts USAGE_LIMITS)', () => {
  assert.deepEqual(USAGE_LIMITS, fixture.limits);
});

fixture.cases.forEach((c) => {
  test(`parity: ${c.name}`, () => {
    const issues = validateLineup({
      picks: c.picks,
      eventId: c.eventId,
      seasonPicks: c.seasonPicks,
      scoredEventIds: new Set(c.scoredEventIds),
      cancelledEventIds: new Set(c.cancelledEventIds),
      allDrivers: fixture.drivers,
      allConstructors: fixture.constructors,
      existingPicks: c.existingPicks,
    });
    assert.deepEqual(issues, c.expected);
  });
});

test('the fixture covers every refusal [C-1] names, and a valid lineup', () => {
  const codes = new Set(fixture.cases.flatMap((c) => c.expected.map((issue) => issue.code)));
  assert.deepEqual([...codes].sort(), ['duplicate', 'inactive', 'over-limit', 'wrong-class']);
  assert.ok(fixture.cases.some((c) => c.expected.length === 0));
});
```

- [ ] **Step 7: Run it to verify it fails**

Run: `node --test functions/test/pick-rules.test.js`
Expected: FAIL with `Cannot find module '../pick-rules'`.

- [ ] **Step 8: Write the port**

Create `functions/pick-rules.js`:

```js
/**
 * Lineup rules, ported from services/pickValidation.ts validateLineup with the usage tally from
 * services/scoringService.ts calculateUsageRollup. Same checks, order and messages:
 * test/fixtures/pick-rules-parity.json runs against both, so a change to one fails a test until
 * the other matches.
 *
 * The slot array is the only record of a pick's class. Usage is counted from the array an id sits
 * in, never from the entity's current class, so a driver who changed class keeps two budgets.
 */
const USAGE_LIMITS = Object.freeze({
  A: Object.freeze({ teams: 10, drivers: 8 }),
  B: Object.freeze({ teams: 5, drivers: 5 }),
});

/** Most severe first: a structurally invalid lineup matters more than an over-spent budget. */
const SEVERITY = Object.freeze({ 'wrong-class': 0, inactive: 1, duplicate: 2, 'over-limit': 3 });

const calculateUsageRollup = (seasonPicks, scoredEventIds, cancelledEventIds = new Set(), excludeEventId) => {
  const teams = {};
  const drivers = {};
  const bump = (bucket, id, cls) => {
    const entry = bucket[id] || (bucket[id] = { A: 0, B: 0 });
    entry[cls] += 1;
  };
  Object.entries(seasonPicks).forEach(([eventId, p]) => {
    if (!scoredEventIds.has(eventId)) return;
    if (cancelledEventIds.has(eventId)) return;
    // The lineup under edit is already saved; counting it would refuse every re-save at the limit.
    if (excludeEventId && eventId === excludeEventId) return;
    p.aTeams.forEach((id) => { if (id) bump(teams, id, 'A'); });
    if (p.bTeam) bump(teams, p.bTeam, 'B');
    p.aDrivers.forEach((id) => { if (id) bump(drivers, id, 'A'); });
    p.bDrivers.forEach((id) => { if (id) bump(drivers, id, 'B'); });
  });
  return { teams, drivers };
};

const validateLineup = ({
  picks,
  eventId,
  seasonPicks,
  scoredEventIds,
  cancelledEventIds = new Set(),
  allDrivers,
  allConstructors,
  existingPicks,
}) => {
  const issues = [];

  const storedBucket = (type, entityClass) => {
    if (!existingPicks) return [];
    if (type === 'teams') return entityClass === 'A' ? existingPicks.aTeams : [existingPicks.bTeam];
    return entityClass === 'A' ? existingPicks.aDrivers : existingPicks.bDrivers;
  };

  const buckets = [
    { ids: picks.aTeams, type: 'teams', entityClass: 'A', label: 'Class A team' },
    { ids: [picks.bTeam], type: 'teams', entityClass: 'B', label: 'Class B team' },
    { ids: picks.aDrivers, type: 'drivers', entityClass: 'A', label: 'Class A driver' },
    { ids: picks.bDrivers, type: 'drivers', entityClass: 'B', label: 'Class B driver' },
  ];

  const find = (id, type) => (type === 'teams' ? allConstructors : allDrivers).find((e) => e.id === id);
  const nameOf = (id, type) => find(id, type)?.name ?? id;

  // 1. Wrong class / inactive
  buckets.forEach(({ ids, type, entityClass, label }) => {
    ids.forEach((id) => {
      if (!id) return;
      if (storedBucket(type, entityClass).includes(id)) return;
      const entity = find(id, type);
      if (!entity) {
        issues.push({ code: 'wrong-class', entityId: id, message: `${id} is no longer on the grid and can't fill a ${label} slot.` });
        return;
      }
      if (entity.class !== entityClass) {
        issues.push({
          code: 'wrong-class',
          entityId: id,
          message: `${entity.name} is now Class ${entity.class} and can't fill a ${label} slot. Pick someone else for that slot.`,
        });
        return;
      }
      if (!entity.isActive) {
        issues.push({ code: 'inactive', entityId: id, message: `${entity.name} is not active this season and can't be picked.` });
      }
    });
  });

  if (picks.fastestLap) {
    const fl = find(picks.fastestLap, 'drivers');
    if (!fl) {
      issues.push({ code: 'wrong-class', entityId: picks.fastestLap, message: `${picks.fastestLap} is no longer on the grid and can't be your Fastest Lap pick.` });
    } else if (!fl.isActive) {
      issues.push({ code: 'inactive', entityId: fl.id, message: `${fl.name} is not active this season and can't be your Fastest Lap pick.` });
    }
  }

  // 2. Duplicates across the class pair. Fastest Lap is exempt: it spends no budget.
  ['teams', 'drivers'].forEach((type) => {
    const seen = new Set();
    buckets
      .filter((b) => b.type === type)
      .flatMap((b) => b.ids)
      .forEach((id) => {
        if (!id) return;
        if (seen.has(id)) {
          issues.push({
            code: 'duplicate',
            entityId: id,
            message: `${nameOf(id, type)} is in this lineup twice. One selection per ${type === 'teams' ? 'team' : 'driver'} per race.`,
          });
        }
        seen.add(id);
      });
  });

  // 3. Over budget. Picks for a cancelled event don't count, so there is nothing to enforce.
  if (!cancelledEventIds.has(eventId)) {
    const baseline = calculateUsageRollup(seasonPicks, scoredEventIds, cancelledEventIds, eventId);
    buckets.forEach(({ ids, type, entityClass }) => {
      const counted = new Set();
      ids.forEach((id) => {
        if (!id || counted.has(id)) return;
        counted.add(id);
        const spent = baseline[type][id]?.[entityClass] ?? 0;
        const limit = USAGE_LIMITS[entityClass][type];
        if (spent + 1 > limit) {
          issues.push({
            code: 'over-limit',
            entityId: id,
            message: `${nameOf(id, type)} has no Class ${entityClass} selections left (${spent} of ${limit} used).`,
          });
        }
      });
    });
  }

  return issues.sort((a, b) => SEVERITY[a.code] - SEVERITY[b.code]);
};

module.exports = { USAGE_LIMITS, calculateUsageRollup, validateLineup };
```

- [ ] **Step 9: Run the server test to verify it passes**

Run: `node --test functions/test/pick-rules.test.js`
Expected: PASS, 18 tests.

- [ ] **Step 10: Run both suites and the typecheck**

Run: `npm --prefix functions test`, then `npm test`, then `npm run lint`.
Expected: all PASS.

- [ ] **Step 11: Commit**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks add functions/pick-rules.js functions/test/pick-rules.test.js functions/test/fixtures/pick-rules-parity.json services/pickValidation.parity.test.ts services/pickValidation.ts
```

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks commit -m "feat(functions): enforce the lineup rules on the server" -m "Ports validateLineup and the per-class usage tally. A shared fixture runs against both the app's validateLineup and the port, so the two cannot drift. The slot array stays the only record of a pick's class. pickValidation.ts imports its interfaces as types so node --test can load it; no behaviour change." -m "Refs: [C-1]" -m "Co-Authored-By: <model name> <noreply@anthropic.com>"
```

---

### Task 5: The `submitPicks` callable and its deploy lists

**Files:**
- Create: `functions/submit-picks.js`
- Test: `functions/test/submit-picks.test.js`
- Modify: `functions/test/helpers/fake-firestore.js` (header comment, `set`, new `runTransaction`)
- Modify: `functions/index.js` (one require after line 30; the `checkRateLimit` throw at line 181; new export after `exports.setAdminRole`, lines 264-276)
- Modify: `functions/deploy-targets.js` (`CALLABLES`)
- Modify: `functions/test/deploy-targets.test.js` (portal list; new probe test)
- Modify: `deploy-staging.sh` (`STAGING_FUNCTIONS`, line 19-22)
- Modify: `deploy-portal.sh` (`DEPLOY_ORDER`, line 39-41; `expected_probe_code`, line 79-86)

**Interfaces:**
- Consumes: `resolveLockState` (Task 2); `validatePickShape`, `normalizePickRecord`, `BAD_SHAPE_MESSAGE` (Task 3); `validateLineup` and the fixture's `drivers`/`constructors` (Task 4); `parseScoredEventIds(snapshot) -> Set<string>` from `functions/season-config.js` (throws when missing or empty); `requireAuth(request) -> request.auth` from `functions/auth-guards.js`; `checkRateLimit(request, operation, limit, windowSeconds)` in `functions/index.js`.
- Produces: `submitPicks(db, { auth: { uid, token? }, data: { eventId, picks }, now: Date, FieldValue }) -> Promise<{ ok: true }>`, throwing `HttpsError` with `details: { reason }` for `season_closed`, `not_scored`, `locked` (`failed-precondition`) and `bad_shape`, `lineup` (`invalid-argument`). The callable `exports.submitPicks`, deployed to staging and the portal. Task 7's client wrapper calls it by the name `submitPicks`.

Firestore documents read (all exist today): `season_config/current` (`status`, `scoredEventIds`), `app_state/event_schedules` (map of eventId → `EventSchedule`), `app_state/season_calendar` (`events: [{ id, hasSprint, ... }]`), `app_state/form_locks` (map of eventId → boolean), `app_state/cancelled_events` (`events: { [eventId]: {...} }`), `app_state/entities` (`drivers`, `constructors`), `userPicks/{uid}`.

- [ ] **Step 1: Give the fake Firestore transactions and `mergeFields`**

In `functions/test/helpers/fake-firestore.js`, replace the header comment:

```js
/**
 * A minimal in-memory Firestore for season-ops tests. Documents live in a Map keyed by full path.
 * Supports only what the season-ops runners use: doc(path), collection(path), get() on both,
 * doc set (with merge), create, update and delete, and bulkWriter() set/delete/close.
 */
```

with:

```js
/**
 * A minimal in-memory Firestore for season-ops and submitPicks tests. Documents live in a Map
 * keyed by full path. Supports only what those use: doc(path), collection(path), get() on both,
 * doc set (with merge or top-level mergeFields), create, update and delete, bulkWriter()
 * set/delete/close, and runTransaction() get/set.
 */
```

Replace the `set` in `docRef`:

```js
    set: async (data, opts) => {
      docs.set(path, opts?.merge ? { ...(docs.get(path) || {}), ...clone(data) } : clone(data));
    },
```

with:

```js
    set: async (data, opts) => {
      const existing = docs.get(path) || {};
      if (opts?.mergeFields) {
        const next = { ...existing };
        opts.mergeFields.forEach((field) => { next[field] = clone(data[field]); });
        docs.set(path, next);
        return;
      }
      docs.set(path, opts?.merge ? { ...existing, ...clone(data) } : clone(data));
    },
```

And add `runTransaction` to the returned object, after `bulkWriter`:

```js
    // Writes apply only once the callback resolves, so a refusal thrown inside it leaves the store
    // untouched, as a real transaction would.
    runTransaction: async (fn) => {
      const writes = [];
      const result = await fn({
        get: (ref) => ref.get(),
        set: (ref, data, opts) => { writes.push(() => ref.set(data, opts)); },
      });
      for (const write of writes) await write();
      return result;
    },
```

Run: `npm --prefix functions test`
Expected: PASS (existing tests are unaffected).

- [ ] **Step 2: Write the failing handler test**

Create `functions/test/submit-picks.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore } = require('./helpers/fake-firestore');
const { submitPicks } = require('../submit-picks');
const fixture = require('./fixtures/pick-rules-parity.json');

const NOW = new Date('2027-03-01T12:00:00Z');
const FieldValue = { serverTimestamp: () => 'SERVER_TIMESTAMP' };
const MEMBER = { uid: 'm1', token: {} };
const ADMIN = { uid: 'm1', token: { admin: true } };
const VALID = { aTeams: ['mclaren', 'ferrari'], bTeam: 'haas', aDrivers: ['nor', 'pia', 'lec'], bDrivers: ['oco', 'bea'], fastestLap: 'nor' };
const ONLY_HAAS = { aTeams: [null, null], bTeam: 'haas', aDrivers: [null, null, null], bDrivers: [null, null], fastestLap: null };
const activeSeason = (scoredEventIds = ['aus_27', 'bhr_27']) => (
  { activeSeasonId: '2027', label: '2027 Season', status: 'active', scoredEventIds }
);

// aus_27 locked on 27 Feb; bhr_27 is a sprint weekend that locks at sprint qualifying, 12 Mar 15:30Z.
const league = (overrides = {}) => fakeFirestore({
  'season_config/current': activeSeason(),
  'app_state/season_calendar': { events: [{ id: 'aus_27', round: 1, hasSprint: false }, { id: 'bhr_27', round: 2, hasSprint: true }] },
  'app_state/event_schedules': {
    aus_27: { qualifying: '2027-02-27T01:00' },
    bhr_27: { hasSprint: true, sprintQualifying: '2027-03-12T10:30', qualifying: '2027-03-13T11:00' },
  },
  'app_state/form_locks': {},
  'app_state/cancelled_events': { events: {} },
  'app_state/entities': { drivers: fixture.drivers, constructors: fixture.constructors },
  ...overrides,
});

const submit = (db, data, auth = MEMBER) => submitPicks(db, { auth, data, now: NOW, FieldValue });
const storedPicks = (db) => db.docs.get('userPicks/m1');
const refusedWith = (code, reason) => (error) => {
  assert.equal(error.code, code);
  assert.deepEqual(error.details, { reason });
  return true;
};

test('a valid early submission saves only that event, stamped by the server', async () => {
  const db = league({ 'userPicks/m1': { aus_27: { ...VALID, submittedAt: 'earlier' } } });
  const result = await submit(db, { eventId: 'bhr_27', picks: { ...VALID, submittedAt: { seconds: 1 } } });
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(storedPicks(db), {
    aus_27: { ...VALID, submittedAt: 'earlier' },
    bhr_27: { ...VALID, submittedAt: 'SERVER_TIMESTAMP', submittedBy: 'm1' },
  });
});

test('a first submission creates the picks document', async () => {
  const db = league();
  await submit(db, { eventId: 'bhr_27', picks: VALID });
  assert.deepEqual(storedPicks(db), { bhr_27: { ...VALID, submittedAt: 'SERVER_TIMESTAMP', submittedBy: 'm1' } });
});

test('a resubmission keeps the penalty an admin set, whatever the payload says', async () => {
  const db = league({ 'userPicks/m1': { bhr_27: { ...VALID, penalty: 0.2, penaltyReason: 'Late', submittedAt: 'earlier' } } });
  await submit(db, { eventId: 'bhr_27', picks: { ...VALID, bTeam: 'alpine', penalty: 0, penaltyReason: '' } });
  assert.deepEqual(storedPicks(db).bhr_27, {
    ...VALID, bTeam: 'alpine', submittedAt: 'SERVER_TIMESTAMP', submittedBy: 'm1', penalty: 0.2, penaltyReason: 'Late',
  });
});

test('refuses after the lock, for an admin too, and writes nothing', async () => {
  for (const auth of [MEMBER, ADMIN]) {
    const db = league();
    await assert.rejects(submit(db, { eventId: 'aus_27', picks: VALID }, auth), refusedWith('failed-precondition', 'locked'));
    assert.equal(db.docs.has('userPicks/m1'), false);
  }
});

test('a form lock or a cancellation locks an event before its deadline', async () => {
  const formLocked = league({ 'app_state/form_locks': { bhr_27: true } });
  await assert.rejects(submit(formLocked, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'locked'));
  const cancelled = league({ 'app_state/cancelled_events': { events: { bhr_27: { cancelledBy: 'a1' } } } });
  await assert.rejects(submit(cancelled, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'locked'));
});

test('refuses while the season is not active', async () => {
  const concluded = league({ 'season_config/current': { ...activeSeason(), status: 'concluded' } });
  await assert.rejects(submit(concluded, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'season_closed'));
  const setup = league({ 'season_config/current': { activeSeasonId: '2028', label: '2028 Season', status: 'setup', scoredEventIds: [] } });
  await assert.rejects(submit(setup, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'season_closed'));
  const missing = league();
  missing.docs.delete('season_config/current');
  await assert.rejects(submit(missing, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'season_closed'));
});

test('refuses an event the season does not score', async () => {
  await assert.rejects(submit(league(), { eventId: 'aus_26', picks: VALID }), refusedWith('failed-precondition', 'not_scored'));
});

test('refuses a malformed payload and writes nothing', async () => {
  const db = league();
  await assert.rejects(submit(db, { eventId: 'bhr_27', picks: { ...VALID, bonus: 1 } }), refusedWith('invalid-argument', 'bad_shape'));
  await assert.rejects(submit(db, { eventId: 42, picks: VALID }), refusedWith('invalid-argument', 'bad_shape'));
  await assert.rejects(submit(db, undefined), refusedWith('invalid-argument', 'bad_shape'));
  assert.equal(db.docs.has('userPicks/m1'), false);
});

test('refuses a lineup the rules forbid with the first issue only, and writes nothing', async () => {
  const db = league({ 'userPicks/m1': { aus_27: { ...VALID, aDrivers: ['ham', 'pia', 'lec'] } } });
  await assert.rejects(submit(db, { eventId: 'bhr_27', picks: { ...VALID, fastestLap: 'zzz' } }), (error) => {
    assert.equal(error.code, 'invalid-argument');
    assert.deepEqual(error.details, { reason: 'lineup' });
    assert.equal(error.message, "zzz is no longer on the grid and can't be your Fastest Lap pick.");
    return true;
  });
  assert.deepEqual(Object.keys(storedPicks(db)), ['aus_27']);
});

test('counts the budget from the stored picks', async () => {
  const db = league({
    'season_config/current': activeSeason(['e1', 'e2', 'e3', 'e4', 'e5', 'bhr_27']),
    'userPicks/m1': { e1: ONLY_HAAS, e2: ONLY_HAAS, e3: ONLY_HAAS, e4: ONLY_HAAS, e5: ONLY_HAAS },
  });
  await assert.rejects(submit(db, { eventId: 'bhr_27', picks: VALID }), (error) => {
    assert.deepEqual(error.details, { reason: 'lineup' });
    assert.equal(error.message, 'Haas F1 Team has no Class B selections left (5 of 5 used).');
    return true;
  });
});

test('an unpaid member can submit', async () => {
  const db = league({ 'users/m1': { displayName: 'Member', duesPaidStatus: 'Unpaid' } });
  assert.deepEqual(await submit(db, { eventId: 'bhr_27', picks: VALID }), { ok: true });
});

test('a malformed stored entry for another event does not block a submission', async () => {
  const db = league({ 'userPicks/m1': { aus_27: { aTeams: 'garbage' } } });
  assert.deepEqual(await submit(db, { eventId: 'bhr_27', picks: VALID }), { ok: true });
  assert.deepEqual(storedPicks(db).aus_27, { aTeams: 'garbage' });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `node --test functions/test/submit-picks.test.js`
Expected: FAIL with `Cannot find module '../submit-picks'`.

- [ ] **Step 4: Write the handler**

Create `functions/submit-picks.js`:

```js
const { HttpsError } = require('firebase-functions/v2/https');
const { parseScoredEventIds } = require('./season-config');
const { resolveLockState } = require('./pick-lock');
const { validatePickShape, normalizePickRecord, BAD_SHAPE_MESSAGE } = require('./pick-schema');
const { validateLineup } = require('./pick-rules');

const MAX_EVENT_ID_LENGTH = 64;

const refuse = (code, reason, message) => new HttpsError(code, message, { reason });

/** The scored set while the season is active, else null. A malformed config counts as closed. */
const activeScoredEventIds = (seasonSnap) => {
  let ids;
  try {
    ids = parseScoredEventIds(seasonSnap);
  } catch {
    return null;
  }
  return seasonSnap.data().status === 'active' ? ids : null;
};

const readCalendarEvent = (snap, eventId) => {
  const events = snap.exists ? snap.data().events : undefined;
  return Array.isArray(events) ? events.find((e) => e && e.id === eventId) : undefined;
};

/**
 * A member's own lineup for one event, checked before it is written ([C-1]).
 *
 * The uid is always the caller's and there is no on-behalf parameter, so an admin gets no lock
 * bypass here; Admin > Users keeps its own direct write for editing another member. Refusals carry
 * a stable details.reason and never include stored picks.
 */
const submitPicks = async (db, { auth, data, now, FieldValue }) => {
  const { uid } = auth;
  const { eventId, picks } = data || {};
  if (typeof eventId !== 'string' || !eventId || eventId.length > MAX_EVENT_ID_LENGTH) {
    throw refuse('invalid-argument', 'bad_shape', BAD_SHAPE_MESSAGE);
  }

  const [seasonSnap, schedulesSnap, calendarSnap, locksSnap, cancelledSnap] = await Promise.all([
    db.doc('season_config/current').get(),
    db.doc('app_state/event_schedules').get(),
    db.doc('app_state/season_calendar').get(),
    db.doc('app_state/form_locks').get(),
    db.doc('app_state/cancelled_events').get(),
  ]);

  const scoredEventIds = activeScoredEventIds(seasonSnap);
  if (!scoredEventIds) {
    throw refuse('failed-precondition', 'season_closed', 'Picks are closed until the new season opens.');
  }
  if (!scoredEventIds.has(eventId)) {
    throw refuse('failed-precondition', 'not_scored', "This race isn't open for picks.");
  }

  const cancelledEventIds = new Set(Object.keys((cancelledSnap.exists && cancelledSnap.data().events) || {}));
  const lock = resolveLockState({
    eventId,
    schedule: schedulesSnap.exists ? schedulesSnap.data()[eventId] : undefined,
    calendarEvent: readCalendarEvent(calendarSnap, eventId),
    formLocks: locksSnap.exists ? locksSnap.data() : {},
    cancelledEventIds,
    now,
  });
  if (lock.locked) {
    throw refuse('failed-precondition', 'locked', 'Picks for this race are locked.');
  }

  const lineup = validatePickShape(picks);
  const picksRef = db.doc(`userPicks/${uid}`);
  const entitiesRef = db.doc('app_state/entities');

  await db.runTransaction(async (t) => {
    const picksSnap = await t.get(picksRef);
    const entitiesSnap = await t.get(entitiesRef);
    const stored = picksSnap.exists ? picksSnap.data() : {};

    const seasonPicks = {};
    Object.entries(stored).forEach(([id, raw]) => {
      const record = normalizePickRecord(raw);
      if (record) seasonPicks[id] = record;
    });
    const entities = entitiesSnap.exists ? entitiesSnap.data() : {};
    const issues = validateLineup({
      picks: lineup,
      eventId,
      seasonPicks,
      scoredEventIds,
      cancelledEventIds,
      allDrivers: Array.isArray(entities.drivers) ? entities.drivers : [],
      allConstructors: Array.isArray(entities.constructors) ? entities.constructors : [],
    });
    if (issues.length > 0) throw refuse('invalid-argument', 'lineup', issues[0].message);

    const previous = stored[eventId] && typeof stored[eventId] === 'object' ? stored[eventId] : {};
    const entry = { ...lineup, submittedAt: FieldValue.serverTimestamp(), submittedBy: uid };
    // Penalties are an admin's; a resubmission must not clear one. Firestore refuses undefined.
    if (previous.penalty !== undefined) entry.penalty = previous.penalty;
    if (previous.penaltyReason !== undefined) entry.penaltyReason = previous.penaltyReason;
    t.set(picksRef, { [eventId]: entry }, { mergeFields: [eventId] });
  });

  return { ok: true };
};

module.exports = { submitPicks };
```

- [ ] **Step 5: Run the handler test to verify it passes**

Run: `node --test functions/test/submit-picks.test.js`
Expected: PASS, 12 tests.

- [ ] **Step 6: Add `submitPicks` to the deploy lists' source of truth and its tests (red first)**

In `functions/deploy-targets.js`, in `CALLABLES`, add `'submitPicks',` after `'setAdminRole',`:

```js
const CALLABLES = Object.freeze([
  'manualLeaderboardSync',
  'sendAuthCode',
  'sendPasswordResetLink',
  'setAdminRole',
  'submitPicks',
  'validateInvitationCode',
  'verifyAuthCode',
]);
```

In `functions/test/deploy-targets.test.js`, in the `'the portal deploys every callable and no trigger'` test, add `'submitPicks',` after `'startNewSeason',`. Then add this test after `'deploy-portal.sh deploys exactly the portal target'`:

```js
test('deploy-portal.sh expects an anonymous submitPicks probe to be refused as unauthenticated', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', '..', 'deploy-portal.sh'), 'utf8');
  assert.match(script, /^\s*manualLeaderboardSync\|setAdminRole\|submitPicks\) echo 401 ;;$/m);
});
```

Run: `node --test functions/test/deploy-targets.test.js`
Expected: FAIL — `every exported function is either a trigger or a callable` (index.js has no `submitPicks` export yet), `staging deploys every exported function`, both shell-list tests, and the new probe test.

- [ ] **Step 7: Wire the callable into `functions/index.js`**

After `const { resolvePointsSystem, scoreUserSeason } = require("./scoring");` (line 30) add:

```js
const { submitPicks } = require("./submit-picks");
```

In `checkRateLimit`, replace:

```js
                throw new HttpsError('resource-exhausted', `Too many attempts. Please try again in ${Math.ceil((data.resetTime.seconds - now.seconds) / 60)} minutes.`);
```

with:

```js
                throw new HttpsError('resource-exhausted', `Too many attempts. Please try again in ${Math.ceil((data.resetTime.seconds - now.seconds) / 60)} minutes.`, { reason: 'rate_limited' });
```

After the closing `});` of `exports.setAdminRole` add:

```js
// A member's own picks only: there is no on-behalf parameter and no admin lock bypass. Admins edit
// another member's lineup from Admin > Users, which keeps its direct write and admin log.
exports.submitPicks = onCall({ cors: true }, async (request) => {
    const auth = guards.requireAuth(request);
    await checkRateLimit(request, 'submit_picks', 30, 600);
    return submitPicks(db, { auth, data: request.data, now: new Date(), FieldValue: admin.firestore.FieldValue });
});
```

- [ ] **Step 8: Add `submitPicks` to the two shell lists and the portal probe**

In `deploy-staging.sh`, `STAGING_FUNCTIONS` (lines 19-22), change the second line:

```bash
                            sendAuthCode sendPasswordResetLink setAdminRole startNewSeason
```

to:

```bash
                            sendAuthCode sendPasswordResetLink setAdminRole startNewSeason submitPicks
```

In `deploy-portal.sh`, `DEPLOY_ORDER` (lines 39-41), change:

```bash
                       manualLeaderboardSync setAdminRole validateInvitationCode verifyAuthCode
```

to:

```bash
                       manualLeaderboardSync setAdminRole submitPicks validateInvitationCode verifyAuthCode
```

(It sits after the admin-only callables and before every sign-in path, which the comment above `DEPLOY_ORDER` requires.)

In `expected_probe_code`, change:

```bash
    manualLeaderboardSync|setAdminRole) echo 401 ;;
```

to:

```bash
    manualLeaderboardSync|setAdminRole|submitPicks) echo 401 ;;
```

- [ ] **Step 9: Run the checks**

Run: `node --test functions/test/deploy-targets.test.js`
Expected: PASS.

Run: `bash -n deploy-staging.sh` and then `bash -n deploy-portal.sh`
Expected: no output, exit 0 (syntax only; neither script runs).

Run: `node functions/deploy-targets.js formula-fantasy-1 --list`
Expected: exactly `updateLeaderboardOnCancellation` and `updateLeaderboardOnResults`.

Run: `npm --prefix functions test`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks add functions/submit-picks.js functions/test/submit-picks.test.js functions/test/helpers/fake-firestore.js functions/index.js functions/deploy-targets.js functions/test/deploy-targets.test.js deploy-staging.sh deploy-portal.sh
```

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks commit -m "feat(functions): submitPicks validates a member's lineup before writing it" -m "Checks the season, the lock (no admin bypass), the payload shape and the lineup rules, then writes only that event in a transaction with a server submittedAt, keeping any admin penalty. Refusals carry a stable details.reason and never echo stored picks. Unpaid dues do not block. submitPicks joins CALLABLES, the staging and portal lists, and the portal's 401 probe ([SEC-15] remainder). checkRateLimit now reports reason rate_limited." -m "Refs: [C-1]" -m "Co-Authored-By: <model name> <noreply@anthropic.com>"
```

---

### Task 6: Defensive scorer (`functions/scoring.js`)

**Files:**
- Modify: `functions/scoring.js` (one require after the header comment; `scoreUserSeason`; new `scoreLeague`; exports)
- Test: `functions/test/scoring.test.js`
- Modify: `functions/index.js` (the `./scoring` require, line 30; the per-user loop in `recalculateEntireLeague`, lines 117-128 once Task 5 has added its require)
- Modify: `CLAUDE.md` (line 304)

**Interfaces:**
- Consumes: `normalizePickRecord(raw) -> record | null` from `functions/pick-record.js` (Task 3); `calculateEventScore`, `scoreUserSeason` already in `functions/scoring.js` (merged from `feat/test-oracle`).
- Produces:
  - `scoreUserSeason(allUserPicks, raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds, onSkippedEntry?: (eventId) => void) -> { totalPoints, breakdown }`. The new seventh argument is optional, so `services/scoringParity.test.ts`'s six-argument calls are unchanged.
  - `scoreLeague(pickDocs: Array<{ id, data() }>, { raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds }, logger) -> Array<{ userId, totalPoints, breakdown }>` in `pickDocs` order. Logs `scorer_skipped_entry` (`warn`, fields `{ event, uid, eventId }`) and `scorer_skipped_user` (`error`, fields `{ event, uid, error }`).

The per-user catch goes in `scoreLeague` in `scoring.js`, not in `index.js`'s loop, because `index.js` cannot be loaded in a test. `calculateEventScore` is not changed, and no scoring rule changes, so `services/scoringService.ts` is not touched. "Valid scores unchanged" is proven by `services/scoringParity.test.ts` (root `npm test`), which drives `scoreUserSeason` against the client engine and must still pass, plus the new tests below.

- [ ] **Step 1: Write the failing test**

Create `functions/test/scoring.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateEventScore, scoreUserSeason, scoreLeague } = require('../scoring');

const SYSTEM = { grandPrixFinish: [25, 18, 15], sprintFinish: [8, 7], fastestLap: 3, gpQualifying: [3, 2, 1], sprintQualifying: [3, 2, 1] };
const DRIVERS = [{ id: 'nor', constructorId: 'mclaren' }, { id: 'oco', constructorId: 'haas' }, { id: 'lec', constructorId: 'ferrari' }];
const RESULT = { grandPrixFinish: ['nor', 'oco', 'lec'], gpQualifying: ['lec', 'nor'], fastestLap: 'nor', p22Driver: 'oco' };
const PICKS = { aTeams: ['mclaren', null], bTeam: 'haas', aDrivers: ['nor', null, null], bDrivers: ['oco', null], fastestLap: 'nor' };
// Teams: McLaren 25 + Haas 18 (GP), McLaren 2 (quali). Drivers: Norris 25 + Ocon 18 (GP), Norris 2
// (quali). Fastest lap 3. Ocon is the P22 driver.
const BREAKDOWN = { gp: 86, sprint: 0, quali: 4, fl: 3, p22: 1 };

const SEASON = {
  raceResults: { e1: RESULT, e2: RESULT },
  pointsSystem: SYSTEM,
  driversList: DRIVERS,
  scoredEventIds: new Set(['e1', 'e2', 'e3']),
  cancelledEventIds: new Set(),
};

const recordingLogger = () => {
  const lines = [];
  return {
    lines,
    warn: (message, fields) => lines.push({ level: 'warn', message, fields }),
    error: (message, fields) => lines.push({ level: 'error', message, fields }),
  };
};
const pickDoc = (id, data) => ({ id, data: () => data });

test('a valid entry scores exactly as before', () => {
  assert.deepEqual(calculateEventScore(PICKS, RESULT, SYSTEM, DRIVERS), { total: 93, breakdown: BREAKDOWN });
  assert.deepEqual(calculateEventScore({ ...PICKS, penalty: 0.5 }, RESULT, SYSTEM, DRIVERS), { total: 46, breakdown: BREAKDOWN });
  const { raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds } = SEASON;
  assert.deepEqual(
    scoreUserSeason({ e1: PICKS }, raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds),
    { totalPoints: 93, breakdown: BREAKDOWN },
  );
});

test('an entry with a field the scorer does not know still scores', () => {
  const logger = recordingLogger();
  const rows = scoreLeague([pickDoc('m1', { e1: { ...PICKS, note: 'legacy', submittedBy: 'm1' } })], SEASON, logger);
  assert.deepEqual(rows, [{ userId: 'm1', totalPoints: 93, breakdown: BREAKDOWN }]);
  assert.deepEqual(logger.lines, []);
});

test('a malformed entry is skipped and logged with uid and eventId while everyone else scores', () => {
  const malformed = { ...PICKS, aDrivers: 5 };
  // The unguarded engine throws on it, which used to abort the whole recalculation.
  assert.throws(() => calculateEventScore(malformed, RESULT, SYSTEM, DRIVERS), TypeError);

  const logger = recordingLogger();
  const rows = scoreLeague([pickDoc('m1', { e1: PICKS, e2: malformed }), pickDoc('m2', { e1: PICKS })], SEASON, logger);
  assert.deepEqual(rows, [
    { userId: 'm1', totalPoints: 93, breakdown: BREAKDOWN },
    { userId: 'm2', totalPoints: 93, breakdown: BREAKDOWN },
  ]);
  assert.deepEqual(logger.lines, [
    { level: 'warn', message: 'scorer_skipped_entry', fields: { event: 'scorer_skipped_entry', uid: 'm1', eventId: 'e2' } },
  ]);
});

test('a member whose picks still throw is left out, and the rest of the league scores', () => {
  const unreadable = {};
  Object.defineProperty(unreadable, 'e1', { enumerable: true, get() { throw new Error('unreadable'); } });
  const logger = recordingLogger();
  const rows = scoreLeague([pickDoc('m1', unreadable), pickDoc('m2', { e1: PICKS })], SEASON, logger);
  assert.deepEqual(rows, [{ userId: 'm2', totalPoints: 93, breakdown: BREAKDOWN }]);
  assert.deepEqual(logger.lines, [
    { level: 'error', message: 'scorer_skipped_user', fields: { event: 'scorer_skipped_user', uid: 'm1', error: 'unreadable' } },
  ]);
});

test('entries that would not score are neither read nor logged', () => {
  const logger = recordingLogger();
  const rows = scoreLeague(
    [pickDoc('m1', { e1: PICKS, e2: { aDrivers: 5 }, e3: 'no result yet', old_25: 5 })],
    { ...SEASON, cancelledEventIds: new Set(['e2']) },
    logger,
  );
  assert.deepEqual(rows, [{ userId: 'm1', totalPoints: 93, breakdown: BREAKDOWN }]);
  assert.deepEqual(logger.lines, []);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test functions/test/scoring.test.js`
Expected: FAIL — `scoreLeague is not a function` in the four `scoreLeague` tests; the first test passes.

- [ ] **Step 3: Make `scoreUserSeason` read entries through `normalizePickRecord`, and add `scoreLeague`**

In `functions/scoring.js`, directly after the header comment (`... holds the two to identical results.\n */`), add:

```js

const { normalizePickRecord } = require('./pick-record');
```

Replace:

```js
/** One member's season total from their userPicks doc. */
const scoreUserSeason = (allUserPicks, raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds) => {
```

with:

```js
/**
 * One member's season total from their userPicks doc. A stored entry that cannot be read safely is
 * skipped and reported through `onSkippedEntry`; valid entries score exactly as before.
 */
const scoreUserSeason = (allUserPicks, raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds, onSkippedEntry = () => {}) => {
```

Replace:

```js
        if (result) {
            const systemToUse = result.scoringSnapshot || pointsSystem;
            const score = calculateEventScore(allUserPicks[eventId], result, systemToUse, driversList);
```

with:

```js
        if (result) {
            const picks = normalizePickRecord(allUserPicks[eventId]);
            if (!picks) {
                onSkippedEntry(eventId);
                return;
            }
            const systemToUse = result.scoringSnapshot || pointsSystem;
            const score = calculateEventScore(picks, result, systemToUse, driversList);
```

Replace the last line:

```js
module.exports = { DEFAULT_POINTS, calculateEventScore, resolvePointsSystem, scoreUserSeason };
```

with:

```js
/**
 * One row per member, in pickDocs order. A skipped entry is logged with uid and eventId only, and a
 * member whose picks still throw is left out of this run (their public_users row keeps its last
 * value), so one bad document no longer aborts the whole recalculation.
 */
const scoreLeague = (pickDocs, { raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds }, logger) => {
    const rows = [];
    pickDocs.forEach(pickDoc => {
        const uid = pickDoc.id;
        const skipEntry = (eventId) => logger.warn('scorer_skipped_entry', { event: 'scorer_skipped_entry', uid, eventId });
        try {
            const { totalPoints, breakdown } = scoreUserSeason(
                pickDoc.data() || {}, raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds, skipEntry);
            rows.push({ userId: uid, totalPoints, breakdown });
        } catch (error) {
            logger.error('scorer_skipped_user', { event: 'scorer_skipped_user', uid, error: error.message });
        }
    });
    return rows;
};

module.exports = { DEFAULT_POINTS, calculateEventScore, resolvePointsSystem, scoreUserSeason, scoreLeague };
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test functions/test/scoring.test.js`
Expected: PASS, 5 tests.

- [ ] **Step 5: Use `scoreLeague` in `recalculateEntireLeague`**

In `functions/index.js`, change line 30:

```js
const { resolvePointsSystem, scoreUserSeason } = require("./scoring");
```

to:

```js
const { resolvePointsSystem, scoreLeague } = require("./scoring");
```

In `recalculateEntireLeague`, replace (lines 117-128 after Task 5):

```js
    const leaderboardScores = [];

    picksSnap.forEach(pickDoc => {
        const userId = pickDoc.id;
        const { totalPoints, breakdown } = scoreUserSeason(
            pickDoc.data(), raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds);

        // Use the name from the users collection, fallback to ID if completely missing
        const displayName = userProfileMap[userId] || `Team ${userId.substring(0, 4)}`;

        leaderboardScores.push({ userId, displayName, totalPoints, breakdown });
    });
```

with:

```js
    const leaderboardScores = scoreLeague(
        picksSnap.docs, { raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds }, logger,
    ).map(({ userId, totalPoints, breakdown }) => ({
        userId,
        // Use the name from the users collection, fallback to ID if completely missing
        displayName: userProfileMap[userId] || `Team ${userId.substring(0, 4)}`,
        totalPoints,
        breakdown,
    }));
```

Run: `grep -n "scoreUserSeason" functions/index.js`
Expected: no output.

- [ ] **Step 6: Point `CLAUDE.md` at the server engine's file**

`feat/test-oracle` moved the server engine to `functions/scoring.js` but left the pointer. In `CLAUDE.md` line 304, change `` `functions/index.js` (server) implement the same math independently. `` to `` `functions/scoring.js` (server) implement the same math independently. ``

- [ ] **Step 7: Run both suites**

Run: `npm --prefix functions test`, then `npm test`.
Expected: both PASS. `npm test` includes `services/scoringParity.test.ts`, which must pass unchanged: that is the proof valid scores did not move.

- [ ] **Step 8: Commit**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks add functions/scoring.js functions/test/scoring.test.js functions/index.js CLAUDE.md
```

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks commit -m "fix(scoring): one malformed pick entry no longer aborts the league recalculation" -m "scoreUserSeason reads each stored entry through normalizePickRecord and skips one it cannot read, logged as scorer_skipped_entry with uid and eventId only. The new scoreLeague catches per member, logging scorer_skipped_user, so the rest of the league still scores. Valid entries score exactly as before; scoringParity still passes." -m "Refs: [C-1]" -m "Co-Authored-By: <model name> <noreply@anthropic.com>"
```

---


### Task 7: Client error mapping and the callable wrapper

**Files:**
- Create: `services/submitPicksErrors.ts`
- Test: `services/submitPicksErrors.test.ts`
- Modify: `services/callableService.ts`

**Interfaces:**
- Consumes: the callable name `submitPicks` and its refusal `code` / `details.reason` values (Task 5). The Firebase JS SDK reports codes as `functions/<code>` and maps a network failure to `functions/internal` and a client timeout to `functions/deadline-exceeded`.
- Produces:
  - `submitPicksErrorMessage(err: unknown, online: boolean): string`, `isLockedRefusal(err: unknown): boolean`, `OFFLINE_MESSAGE`, `NOT_SAVED_MESSAGE` from `services/submitPicksErrors.ts`.
  - `submitPicks(eventId: string, picks: PickSelection): Promise<void>` from `services/callableService.ts`, resolving only on `{ ok: true }`.
  - `getCallable(name, options?: HttpsCallableOptions)` (existing callers unaffected).

- [ ] **Step 1: Write the failing test**

Create `services/submitPicksErrors.test.ts`:

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { submitPicksErrorMessage, isLockedRefusal, OFFLINE_MESSAGE, NOT_SAVED_MESSAGE } from './submitPicksErrors.ts';

// Shaped like the SDK's FunctionsError: code is "functions/<code>", details is the server's.
const refusal = (code: string, reason?: string, message = code) =>
  ({ code: `functions/${code}`, message, details: reason ? { reason } : undefined });

test('each server refusal maps to its member message', () => {
  assert.equal(submitPicksErrorMessage(refusal('unauthenticated'), true), 'Please sign in again.');
  assert.equal(submitPicksErrorMessage(refusal('resource-exhausted', 'rate_limited'), true), 'Too many attempts — wait a few minutes.');
  assert.equal(submitPicksErrorMessage(refusal('failed-precondition', 'season_closed'), true), 'Picks are closed until the new season opens.');
  assert.equal(submitPicksErrorMessage(refusal('failed-precondition', 'not_scored'), true), "This race isn't open for picks.");
  assert.equal(submitPicksErrorMessage(refusal('failed-precondition', 'locked'), true), 'Picks for this race are locked.');
});

test("an invalid-argument refusal shows the server's message", () => {
  const message = 'Haas F1 Team has no Class B selections left (5 of 5 used).';
  assert.equal(submitPicksErrorMessage(refusal('invalid-argument', 'lineup', message), true), message);
  assert.equal(submitPicksErrorMessage(refusal('invalid-argument', 'bad_shape', ''), true), NOT_SAVED_MESSAGE);
});

test('no answer from the server says the picks were not saved', () => {
  assert.equal(submitPicksErrorMessage(refusal('internal'), false), OFFLINE_MESSAGE);
  assert.equal(submitPicksErrorMessage(refusal('deadline-exceeded'), true), OFFLINE_MESSAGE);
  assert.equal(submitPicksErrorMessage(refusal('unavailable'), true), OFFLINE_MESSAGE);
  assert.equal(submitPicksErrorMessage(refusal('internal'), true), NOT_SAVED_MESSAGE);
});

test('anything unrecognised is still "not saved"', () => {
  assert.equal(submitPicksErrorMessage(new Error('boom'), true), NOT_SAVED_MESSAGE);
  assert.equal(submitPicksErrorMessage(null, true), NOT_SAVED_MESSAGE);
  assert.equal(submitPicksErrorMessage(refusal('failed-precondition', 'constructor'), true), NOT_SAVED_MESSAGE);
});

test('only a locked refusal flips the form to its locked view', () => {
  assert.equal(isLockedRefusal(refusal('failed-precondition', 'locked')), true);
  assert.equal(isLockedRefusal(refusal('failed-precondition', 'season_closed')), false);
  assert.equal(isLockedRefusal(refusal('invalid-argument', 'locked')), false);
  assert.equal(isLockedRefusal(new Error('locked')), false);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --experimental-transform-types --no-warnings --test services/submitPicksErrors.test.ts`
Expected: FAIL with `Cannot find module` for `./submitPicksErrors.ts`.

- [ ] **Step 3: Write the mapping**

Create `services/submitPicksErrors.ts`:

```ts
/**
 * What a member sees when Lock In does not save. The reasons are the stable `details.reason`
 * values functions/submit-picks.js throws. Pure, so it is tested without Firebase.
 */
export const OFFLINE_MESSAGE = "You're offline — your picks were NOT saved. Reconnect and tap Lock In again.";
export const NOT_SAVED_MESSAGE = 'Your picks were NOT saved. Check your connection and tap Lock In again.';

const PRECONDITION_MESSAGES = new Map<string, string>([
  ['season_closed', 'Picks are closed until the new season opens.'],
  ['not_scored', "This race isn't open for picks."],
  ['locked', 'Picks for this race are locked.'],
]);

const codeOf = (err: unknown): string => {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code.replace(/^functions\//, '') : '';
};

const reasonOf = (err: unknown): string => {
  const reason = (err as { details?: { reason?: unknown } } | null)?.details?.reason;
  return typeof reason === 'string' ? reason : '';
};

export const isLockedRefusal = (err: unknown): boolean =>
  codeOf(err) === 'failed-precondition' && reasonOf(err) === 'locked';

export const submitPicksErrorMessage = (err: unknown, online: boolean): string => {
  // The SDK reports a request that never left the device as `internal`, the same code as a server
  // crash, so the browser's own offline flag is the only way to tell the two apart.
  if (!online) return OFFLINE_MESSAGE;
  const code = codeOf(err);
  if (code === 'unauthenticated') return 'Please sign in again.';
  if (code === 'resource-exhausted') return 'Too many attempts — wait a few minutes.';
  if (code === 'failed-precondition') return PRECONDITION_MESSAGES.get(reasonOf(err)) ?? NOT_SAVED_MESSAGE;
  if (code === 'invalid-argument') {
    const message = (err as { message?: unknown } | null)?.message;
    return typeof message === 'string' && message ? message : NOT_SAVED_MESSAGE;
  }
  if (code === 'deadline-exceeded' || code === 'unavailable') return OFFLINE_MESSAGE;
  return NOT_SAVED_MESSAGE;
};
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --experimental-transform-types --no-warnings --test services/submitPicksErrors.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Add the wrapper to `services/callableService.ts`**

Replace the whole file with:

```ts
import {
  httpsCallable,
  httpsCallableFromURL,
  type HttpsCallable,
  type HttpsCallableOptions,
} from '@firebase/functions';
import { functions } from './firebase.ts';
import type { PickSelection } from '../types.ts';

const portalFunctionsBaseUrl = import.meta.env.VITE_PORTAL_FUNCTIONS_BASE_URL?.trim();

const callableUrl = (name: string): string | null => {
  if (!portalFunctionsBaseUrl) return null;

  const baseUrl = new URL(portalFunctionsBaseUrl);
  if (baseUrl.protocol !== 'https:') {
    throw new Error('VITE_PORTAL_FUNCTIONS_BASE_URL must use HTTPS.');
  }

  return `${baseUrl.toString().replace(/\/$/, '')}/${encodeURIComponent(name)}`;
};

/**
 * Uses the Firebase project's named callable by default. A portal build can
 * opt into the same callable contract in another Google Cloud project by
 * supplying the stable Cloud Functions base URL.
 */
export const getCallable = <RequestData = unknown, ResponseData = unknown>(
  name: string,
  options?: HttpsCallableOptions,
): HttpsCallable<RequestData, ResponseData> => {
  const url = callableUrl(name);
  return url
    ? httpsCallableFromURL<RequestData, ResponseData>(functions, url, options)
    : httpsCallable<RequestData, ResponseData>(functions, name, options);
};

/** Room for a cold start, but short enough that an unanswered Lock In ends in "not saved". */
const SUBMIT_PICKS_TIMEOUT_MS = 30_000;

type Lineup = Pick<PickSelection, 'aTeams' | 'bTeam' | 'aDrivers' | 'bDrivers' | 'fastestLap'>;

/**
 * Saves the signed-in member's own lineup through the server, which checks the lock and the league
 * rules first. Only the five lineup fields are sent: submittedAt, submittedBy and penalties are the
 * server's. Resolves only when the server confirms the save.
 */
export const submitPicks = async (eventId: string, picks: PickSelection): Promise<void> => {
  const { aTeams, bTeam, aDrivers, bDrivers, fastestLap } = picks;
  const call = getCallable<{ eventId: string; picks: Lineup }, { ok: boolean }>(
    'submitPicks',
    { timeout: SUBMIT_PICKS_TIMEOUT_MS },
  );
  const { data } = await call({ eventId, picks: { aTeams, bTeam, aDrivers, bDrivers, fastestLap } });
  if (data?.ok !== true) throw new Error('submitPicks did not confirm the save.');
};
```

- [ ] **Step 6: Run the app checks**

Run: `npm run lint`, then `npm test`.
Expected: both PASS.

- [ ] **Step 7: Commit**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks add services/submitPicksErrors.ts services/submitPicksErrors.test.ts services/callableService.ts
```

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks commit -m "feat(picks): client wrapper and member messages for submitPicks" -m "submitPicks sends only the five lineup fields with a 30s timeout and resolves only on the server's ok. submitPicksErrorMessage turns each refusal reason, and a request that never got an answer, into the member's message." -m "Refs: [C-1]" -m "Co-Authored-By: <model name> <noreply@anthropic.com>"
```

---

### Task 8: Lock In goes through the server (`App.tsx`, `PicksForm.tsx`)

**Files:**
- Modify: `App.tsx` (import line 52; two new imports; `handlePicksSubmit`, lines 723-734)
- Modify: `components/PicksForm.tsx` (imports; lines 24-35; ~line 117; lines 127-138; ~line 147; lines 282-286; lines 317-343; ~line 375)

**Interfaces:**
- Consumes: `submitPicks(eventId, picks)` from `services/callableService.ts`; `submitPicksErrorMessage(err, online)`, `isLockedRefusal(err)`, `OFFLINE_MESSAGE` from `services/submitPicksErrors.ts` (Task 7).
- Produces: `handlePicksSubmit(eventId, picks): Promise<void>` keeps its signature and still rethrows, so `PicksForm`'s `onPicksSubmit` contract (and `RacePage`, `HomePage`) is unchanged.

`components/AdminUserProfileView.tsx` keeps `saveUserPicks(targetUser.id, selectedEventId, adminPicks, true)` and `logAdminAction`. Do not touch it.

- [ ] **Step 1: `App.tsx` — swap the write for the callable**

In the `firestoreService` import (line 52), remove `saveUserPicks, ` so it reads:

```ts
import { getUserProfile, getUserPicks, saveFormLocks, saveRaceResults, saveEventRaceResults, saveScoringSettings, saveLeagueEntities, getEventSchedules, getAllUsersAndPicks, DEFAULT_PAGE_SIZE, onCancelledEvents } from './services/firestoreService.ts';
```

Directly below it add:

```ts
import { submitPicks } from './services/callableService.ts';
import { submitPicksErrorMessage } from './services/submitPicksErrors.ts';
```

Replace `handlePicksSubmit` and the comment above it:

```ts
  // Rethrows so PicksForm only shows "locked in" once Firestore has acknowledged the write.
  const handlePicksSubmit = async (eventId: string, picks: PickSelection): Promise<void> => {
    if (!user) throw new Error('Not signed in');
    try {
      await saveUserPicks(user.id, eventId, picks, !!user.isAdmin);
      const eventName = mergedEvents.find(e => e.id === eventId)?.name ?? 'this event';
      showToast(`Picks for the ${eventName} are locked in.`, 'success');
    } catch (error) {
      console.error("Failed to submit picks:", error);
      throw error;
    }
  };
```

with:

```ts
  // Rethrows so PicksForm only shows "locked in" once the server has accepted the lineup.
  const handlePicksSubmit = async (eventId: string, picks: PickSelection): Promise<void> => {
    if (!user) throw new Error('Not signed in');
    try {
      await submitPicks(eventId, picks);
      const eventName = mergedEvents.find(e => e.id === eventId)?.name ?? 'this event';
      showToast(`Picks for the ${eventName} are locked in.`, 'success');
    } catch (error) {
      console.error("Failed to submit picks:", error);
      showToast(submitPicksErrorMessage(error, navigator.onLine), 'error');
      throw error;
    }
  };
```

Run: `grep -n "saveUserPicks" App.tsx`
Expected: no output.

- [ ] **Step 2: `PicksForm.tsx` — imports and the old error mapping**

After `import { validateLineup } from '../services/pickValidation.ts';` add:

```ts
import { submitPicksErrorMessage, isLockedRefusal, OFFLINE_MESSAGE } from '../services/submitPicksErrors.ts';
```

Replace:

```ts
/** After this long without an ack the sheet says it is still waiting; the write keeps retrying. */
const SLOW_SAVE_MS = 8000;

const friendlySaveError = (err: unknown): string => {
  const code = (err as { code?: string } | null)?.code;
  if (code === 'permission-denied' || code === 'unauthenticated') {
    return 'Your session has expired. Sign in again to lock in your picks.';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return "Couldn't reach the server. Check your connection and try again.";
  }
  return 'Your picks were not saved. Try again.';
};
```

with:

```ts
/** After this long without an answer the sheet says it is still waiting; the call gives up at 30s. */
const SLOW_SAVE_MS = 8000;
```

- [ ] **Step 3: `PicksForm.tsx` — a server-reported lock, and no admin bypass**

After the `isTimeLocked` state:

```ts
  const [isTimeLocked, setIsTimeLocked] = useState(() => {
      return event.lockAtUtc ? parseLeagueDate(event.lockAtUtc).getTime() <= Date.now() : false;
  });
```

add:

```ts
  /** The server refused a save as locked, which the local clock or listeners may not know yet. */
  const [serverLocked, setServerLocked] = useState(false);
```

Replace:

```ts
  const isEffectiveLocked = formLocks[event.id] || isTimeLocked || isEventCancelled;
  const isFormDisabled = isEffectiveLocked && !user.isAdmin;
```

with:

```ts
  const isEffectiveLocked = formLocks[event.id] || isTimeLocked || isEventCancelled || serverLocked;
  // No admin exception: submitPicks holds everyone's own picks to the lock. Admins change another
  // member's lineup from Admin > Users, which has its own path.
  const isFormDisabled = isEffectiveLocked;
```

In `handleTimerExpire`, replace:

```ts
          if (isEditing && !user.isAdmin) {
              showToast("Time's up! Picks for this event are now locked.", 'error');
          }
      }
  }, [isTimeLocked, isEditing, user.isAdmin, showToast]);
```

with:

```ts
          if (isEditing) {
              showToast("Time's up! Picks for this event are now locked.", 'error');
          }
      }
  }, [isTimeLocked, isEditing, showToast]);
```

In the sync effect, replace:

```ts
    if (eventChanged) {
      holdDraft.current = false;
      setJustConfirmed(false);
```

with:

```ts
    if (eventChanged) {
      holdDraft.current = false;
      setServerLocked(false);
      setJustConfirmed(false);
```

In `handleSubmit`, delete these five lines (the server would refuse the override anyway):

```ts
    if (user.isAdmin && isTimeLocked) {
        if (!confirm("Admin Override: This event is time-locked. Submit anyway?")) {
            return;
        }
    }
```

Change the lock-gate comment `// PRIMARY LOCK GATE: If locked for a non-admin, show the lock screen immediately.` to `// PRIMARY LOCK GATE: If locked, show the lock screen immediately.`

- [ ] **Step 4: `PicksForm.tsx` — `confirmSubmit`**

Replace:

```ts
    // Offline, setDoc would neither resolve nor reject; say so rather than spin.
    if (!navigator.onLine) {
        setSubmitState('error');
        setSubmitError("You're offline. Reconnect and try again.");
        return;
    }
```

with:

```ts
    if (!navigator.onLine) {
        setSubmitState('error');
        setSubmitError(OFFLINE_MESSAGE);
        return;
    }
```

Replace:

```ts
    // No hard timeout: Firestore keeps retrying a pending write, so "failed" could be untrue.
```

with:

```ts
    // The call rejects at its own timeout, so an unanswered save ends as an error, never as saved.
```

Replace:

```ts
    } catch (err) {
        setSubmitState('error');
        setSubmitError(friendlySaveError(err));
    } finally {
```

with:

```ts
    } catch (err) {
        if (isLockedRefusal(err)) {
            // The lock passed while the sheet was open: show the locked view, not a retry button.
            holdDraft.current = false;
            setShowReview(false);
            setIsEditing(false);
            setSubmitState('idle');
            setServerLocked(true);
            return;
        }
        setSubmitState('error');
        setSubmitError(submitPicksErrorMessage(err, navigator.onLine));
    } finally {
```

On any other error the draft stays on screen with the sheet's "Your picks are not locked in." message (`components/picks/LineupReview.tsx`, unchanged), and Lock In stays in its "Locking In…" state until the call answers.

- [ ] **Step 5: Check nothing still uses the removed names**

Run: `grep -n "friendlySaveError\|user.isAdmin\|Admin Override" components/PicksForm.tsx`
Expected: no output.

- [ ] **Step 6: Run the app checks and a staging-mode build**

Run: `npm run lint`, then `npm test`, then `npm run build -- --mode staging`.
Expected: all PASS. The build writes only `dist/`. Do not deploy it. There is no local way to exercise the callable (no emulators, and staging does not have `submitPicks` until a deploy the user approves), so stop at the build.

- [ ] **Step 7: Commit**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks add App.tsx components/PicksForm.tsx
```

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks commit -m "feat(picks): Lock In saves through submitPicks" -m "A member's own picks now go through the server. Each refusal shows its own toast; a locked refusal flips the form to its locked view; any other failure keeps the draft on screen. Admins no longer get a lock override for their own picks, matching the server. Admin on-behalf edits keep their direct write." -m "Refs: [C-1]" -m "Co-Authored-By: <model name> <noreply@anthropic.com>"
```

---

### Task 9: Whole-branch checks

**Files:** none, unless a check fails. A fix goes in the file the failing task owns, with its own commit in the same message format.

**Interfaces:**
- Consumes: everything above.
- Produces: a report of each command and its result.

- [ ] **Step 1: The three checks and the build**

Run, from the worktree root: `npm run lint`, `npm test`, `npm --prefix functions test`, `npm run build -- --mode staging`.
Expected: all PASS.

- [ ] **Step 2: Files that must be untouched**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks diff --stat 5c26bf7 HEAD -- firestore.rules components/AdminUserProfileView.tsx services/scoringService.ts services/scoringParity.test.ts services/firestoreService.ts deploy-data-plane.sh
```

Expected: no output.

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks diff --unified=0 5c26bf7 HEAD -- services/pickValidation.ts
```

Expected: one removed and one added line, the `Constructor, Driver, EntityClass, PickSelection,` import becoming type-only. Nothing else.

- [ ] **Step 3: The constraints the code must show**

Run: `grep -n "token\|isAdmin" functions/submit-picks.js`
Expected: no output (no admin branch in the handler).

Run: `grep -n "users/\|dues" functions/submit-picks.js`
Expected: no output (dues are never read).

Run: `node functions/deploy-targets.js lights-out-league-prod --list` and `node functions/deploy-targets.js formula-fantasy-staging --list`
Expected: both include `submitPicks`.

Run: `node functions/deploy-targets.js formula-fantasy-1 --list`
Expected: only `updateLeaderboardOnCancellation` and `updateLeaderboardOnResults`.

- [ ] **Step 4: Every commit carries the work item**

```bash
git -C /Users/jhh/Codebase/jhh-ai/.worktrees/lol-c1-submit-picks log --format=%B 5c26bf7..HEAD
```

Expected: every message (the spec, this plan, and Tasks 1-8) has a `Refs: [C-1]` line and a `Co-Authored-By:` trailer.

- [ ] **Step 5: Report**

Report each command and its result. Then list what remains outside this branch, unchanged from the spec's Rollout section:
- Nothing merges to `staging` before HO-2 ships; recommended after [ROLL-06] closes on Dec 13.
- The first real proof is a staging deploy the user runs (`./deploy-staging.sh`), then the security probe (P-28 keeps failing until [SEC-02] closes the direct-write rule) and the E2E journeys. J4 and J5 on `feat/e2e-harness` still test the old offline queueing and need updating there to expect the "not saved" error.
- A production portal deploy carrying this rides with SEC-01, so it needs the admin-claims bootstrap for `formula-fantasy-1` ([SEC-20]) first, and must not block Season Control for [ROLL-07]. `submitPicks` will be a new function on the portal, so `deploy-portal.sh` takes its create path for it.
- `submitPicks` reads the lock from `app_state/event_schedules`. An event whose schedule has not been imported is refused as locked by the server while the form still shows it open (Difference 1). Import each schedule before members pick.
