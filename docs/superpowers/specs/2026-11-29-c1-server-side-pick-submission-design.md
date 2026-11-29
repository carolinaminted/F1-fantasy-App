# [C-1] Server-side pick submission — design

Date: 2026-11-29. Status: approved in conversation, awaiting spec review.
Branch: `feat/c1-submit-picks`, stacked on `feat/sec-01-admin-claim` (`5c26bf7`). Build-only.
Tracker: [C-1] (absorbs [C-2]); part of the pen-test epic [SEC-00] as its SEC-04 slot.

## Problem

Picks are enforced only in the browser. `firestore.rules` lets a member write their own
`userPicks/{uid}` directly, so from the console a member can save after the lock, exceed class
quotas, reuse a used-up entity or submit unknown or inactive IDs, and the scorer scores whatever
it finds. The security probe confirms it on staging (P-28).

## Scope

In: a `submitPicks` callable that validates before it writes, the server modules it needs, a
defensive scorer, and the app switched to the callable for a member's own picks.

Out:
- Closing the direct-write path in `firestore.rules`. That is [SEC-02] and ships separately, so a
  referee bug after deploy cannot stop members saving.
- Automatic offline retry. An offline Lock In fails with a clear message.
- Changes to admin on-behalf edits, which keep their direct write and existing admin log.

## Decisions (user, 2026-11-29)

1. Referee only; the rules lockdown stays in [SEC-02].
2. Offline or unanswered submission: a clear "not saved, try again" error, no automatic retry.
3. The server's deadline math copies the corrected version from `fix/dst-lock-times`
   (`6d31107`), with a parity test.
4. Admins follow the same lock as everyone for their own picks. Only on-behalf edits of another
   member bypass the lock, through the existing admin path.

## Server units (`functions/`)

| File | Responsibility | Interface |
|---|---|---|
| `league-date.js` | League wall-clock string to UTC instant, ported from the corrected `utils/dateUtils.ts` on `fix/dst-lock-times` | `parseLeagueDate(value) -> Date \| null` |
| `pick-lock.js` | Whether an event is open for a member's submission | `resolveLockState({ eventId, schedule, formLocks, cancelledEventIds, now }) -> { locked, reason }` |
| `pick-schema.js` | Shape of a pick payload | `validatePickShape(picks)` throws `invalid-argument`; `normalizePickRecord(raw) -> PickSelection \| null` for the scorer |
| `pick-rules.js` | Lineup rules, ported from `services/pickValidation.ts` `validateLineup` | `validateLineup({ picks, eventId, seasonPicks, scoredEventIds, cancelledEventIds, drivers, constructors, existingPicks }) -> issues[]` |

Each is pure (no Firestore), so each is unit-tested on its own.

### Lock rule

The lock instant uses the app's precedence (`App.tsx:367-370`):
`customLockAt || (hasSprint ? sprintQualifying || qualifying : qualifying) || lockAtUtc`.
An event is locked when that instant is at or before server `now`, when
`app_state/form_locks` marks it locked, or when it is in `app_state/cancelled_events`.
A missing or unparseable lock time counts as locked (fail closed).

### Lineup rule

Mirrors `validateLineup`: slot counts per category, per-class season budgets
(`constants.ts:50-51`: Class A 10 teams / 8 drivers, Class B 5 / 5) computed from the slot arrays
of the member's other scored, non-cancelled events, and every ID present and active in
`app_state/entities`. **The slot array is the only record of a pick's class**: the server never
reclassifies a stored pick by an entity's current class. An entity already stored in this
event's previous submission does not count against the budget twice (`existingPicks`).

## `submitPicks({ eventId, picks })`

`onCall({ cors: true })` in `functions/index.js`, in this order:

1. `requireAuth(request)` (from `auth-guards.js`); the uid is the caller's. There is no
   on-behalf parameter.
2. `checkRateLimit(request, 'submit_picks', 30, 600)`.
3. Read `season_config/current`: `status` must be `active`, and `eventId` must be in
   `scoredEventIds` (`parseScoredEventIds`). Otherwise `failed-precondition`.
4. Read the schedule, `form_locks` and `cancelled_events`; `resolveLockState`. If locked,
   `failed-precondition` with reason `locked`. Admins get no bypass here.
5. `validatePickShape(picks)`; strip any client `submittedAt`, `penalty` or `penaltyReason`.
6. In a transaction: read `userPicks/{uid}` and `app_state/entities`, run `validateLineup`.
   Any issue gives `invalid-argument` with the first issue's member-safe message. Otherwise write
   `{ [eventId]: { ...lineup, submittedAt: serverTimestamp(), submittedBy: uid, penalty,
   penaltyReason } }` with `mergeFields: [eventId]`, carrying over any existing penalty fields.
7. Return `{ ok: true }`. Never return or echo stored picks in an error.

Unpaid dues never block submission ([DUES-01]).

Errors are `HttpsError` with a stable `details.reason`:

| code | reason | Member sees |
|---|---|---|
| `unauthenticated` | — | "Please sign in again." |
| `resource-exhausted` | `rate_limited` | "Too many attempts — wait a few minutes." |
| `failed-precondition` | `season_closed` | "Picks are closed until the new season opens." |
| `failed-precondition` | `not_scored` | "This race isn't open for picks." |
| `failed-precondition` | `locked` | "Picks for this race are locked." |
| `invalid-argument` | `bad_shape` / `lineup` | the server's message, e.g. "Class B teams: limit reached for Ferrari" |
| network failure or timeout | — | "You're offline — your picks were NOT saved. Reconnect and tap Lock In again." |

## Defensive scorer

`calculateEventScore` reads each entry through `normalizePickRecord`. A malformed entry (a
non-array slot, unknown fields) is skipped with a `scorer_skipped_entry` log line carrying
uid and eventId only, and the per-user loop in `recalculateEntireLeague` catches per user, so
one bad entry no longer aborts the league recalculation. For valid entries scores are unchanged;
the client scorer `services/scoringService.ts` needs no change because no scoring rule changes.

## App changes

- `services/callableService.ts`: a `submitPicks` wrapper through `getCallable()`.
- `App.tsx` `handlePicksSubmit`: calls the wrapper instead of `saveUserPicks`, and maps the
  error table above to a toast. A `locked` reason also flips the form to its locked view.
- `components/PicksForm.tsx`: Lock In stays in its busy "Locking In" state until the callable
  answers; picks show as saved only on `{ ok: true }`; on error the draft stays on screen.
- `components/AdminUserProfileView.tsx`: unchanged. It keeps `saveUserPicks(..., true)` and
  `logAdminAction`. After [SEC-02] it is the only direct `userPicks` write the rules allow.
- `services/pickValidation.ts` stays as the in-form check; the callable is the backstop.

## Deploy lists ([SEC-15] remainder)

`submitPicks` is added to the three deploy lists in `functions/deploy-targets.js` and the
scripts that read them, in the same change, with its post-deploy check.

## Testing

All in `functions/test/` with `helpers/fake-firestore.js`; no emulator.

- `pick-lock`: each precedence branch, form lock, cancelled event, missing and unparseable
  times, the boundary instant.
- `pick-schema`: accepted shape; rejected non-arrays, unknown keys, oversize arrays, duplicate
  IDs; `normalizePickRecord` on malformed stored data.
- `pick-rules`: every [C-1] refusal: over quota, used-up entity, unknown ID, inactive ID; and a
  valid lineup.
- `submitPicks` handler: a valid early submission saves only that event, stamps `submittedAt`
  server-side and keeps an existing penalty; refuses after the lock (including for an admin),
  with a closed season and for an unscored event; lets an unpaid member through.
- Parity: `league-date` against the corrected `utils/dateUtils.test.ts` cases from
  `fix/dst-lock-times`; `pick-rules` against the app's `validateLineup` on a committed shared
  fixture (`functions/test/fixtures/pick-rules-parity.json`), run by both test suites.
- Scorer: a malformed entry is skipped and logged while everyone else scores; valid scores
  unchanged.
- App: `npm run lint`, `npm test`.

The callable cannot run against Firebase until a staging deploy; that is the first real proof.

## Rollout

- Build-only. Nothing merges to `staging` before HO-2 ships; recommended after [ROLL-06]
  closes on Dec 13.
- Staging, when allowed: SEC-01's claims bootstrap is already applied (2026-11-29);
  `./deploy-staging.sh`; the probe (P-28 keeps failing until [SEC-02]); the E2E journeys. J4
  and J5 on `feat/e2e-harness` test the old offline queueing and are updated to expect the
  "not saved" error.
- Production: [C-1] rides with SEC-01, so a production portal deploy carrying it needs the
  admin-claims bootstrap path for `formula-fantasy-1` ([SEC-20]) first, and must not block
  Season Control for [ROLL-07].
