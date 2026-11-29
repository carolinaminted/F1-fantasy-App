# E2E-08 Batch 2: Pick Locks, Save Resilience, Limits, Sign-up Refusals and Harness Reach Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cover [E2E-08] batch 2. J1–J7 cover pick locks, offline and stuck saves, persistence and usage limits. J15 covers sign-up refusals. A6 lets capture click, A7 runs journeys against a production build and A8 runs member journeys on WebKit. Every scenario must be seen to fail once with the behaviour deliberately broken.

**Architecture:** The lock tests reuse the A5 method from `spikes/lock-clock.spec.ts`. They pin the idle guard's session keys, then use `page.clock.setFixedTime` to jump half a day before or after the first race's lock. That lock arithmetic moves into `lib/season-clock.ts`. Pick form actions (open, review, read lineup, slot group, event selector) join `lib/picks-ui.ts`. Staging reads and seeds for picks go in a new `lib/picks-store.ts`. Read-only tests rely on the request guard aborting the app's write. Write tests (J6, J7, J15) use the existing opt-in and the `restoring` fixture. J15 also spends a per-IP rate budget, so it gets a second opt-in, `@rate-limited`. Capture surfaces gain an optional `steps` function that opens a sheet, modal or menu and never confirms it. `E2E_BUILD=1` swaps the dev server for `vite build` and `vite preview`. A `webkit-mobile` project runs tests tagged `@member`, and its failures are reported as warnings.

**Tech Stack:** Playwright 1.63, TypeScript run by `node --experimental-transform-types`, `node:test`, the staging Firestore and Identity Toolkit REST APIs through `gcloud` impersonation.

**Spec:** [E2E-08] https://app.notion.com/p/4250c2f763aa8141b387cee9c6fbef62 (Part A rows A6–A8, Part B rows J1–J7 and J15, "Order of work" step 2, "Done when"). Parent: [E2E-00] https://app.notion.com/p/cc1aeab8b6304e5a972f5de137ceb6a4 ("Standing limits", "Guards"). Batch 1 plan: `e2e/PLAN-E2E-08.md`.

## Global Constraints

- **Staging only.** Allowed hosts: `127.0.0.1`, `localhost`, `f1.staging.carolinaminted.net`. Forbidden anywhere: `formula-fantasy-1`, `lights-out-league-prod`, `lights-out-league-web`, host `f1.carolinaminted.net`. Nothing here loosens those guards.
- **Writes stay inside the standing approval.** Journey writes go only to e2e-member's own documents and to throwaway `+run-*` accounts and their `E2E-` invitation codes. J7's seed writes only e2e-member's `userPicks`. Results, schedule, scoring, entities, maintenance, Database Manager, Season Control and pay buttons are never clicked.
- **A write test opts in three ways:** `test.use({ readOnly: false })`, the `@write` tag, and `E2E_WRITES=1`. It skips every project but `desktop`. It calls `restoring([...paths])` before its first write, or cleans throwaway accounts in `afterAll`.
- **Read-only tests never save.** J1–J5 and every capture step run with the default `readOnly: true`. They open forms, sheets and modals and may edit a draft locally, but a confirm either never happens or is aborted by the guard.
- **Rate limits (per IP, per 10 minutes):** `send_auth_code` 3, `validate_invitation` 5, `password_reset` 3, `verify_auth_code` 10 (`functions/index.js`, `checkRateLimit`). A default write run spends 1 send and 1 validation (the sign-up journey). J15 spends 3 validations and 1 send, which is why it needs `E2E_RATE_LIMITED=1`.
- **Sign-in throttle.** Firebase throttles password sign-ins per account. `setup` reuses a session younger than 30 minutes. Never loop a run. If setup reports "Invalid email or password", stop and probe at most every 5 minutes.
- **No committed app code.** Commits touch `e2e/**` only. The root `package.json` and `package-lock.json` do not change. A probe edits an app file only to watch a test fail. It is reverted in the same task with `git checkout -- <file>` and never committed.
- **No merge to `staging`** before HO-2 has shipped and [ROLL-06] closes (Dec 13). Work stays on `feat/e2e-harness` in `/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-harness`. Pushing needs the user's confirmation.
- **Secrets.** Never print a write body, a token, a verification code, a password or `.env.e2e`. Traces under `e2e-results/` hold passwords and tokens.
- **Git in this worktree:** enter it with `EnterWorktree` (`path`), then run one git command per Bash call. Each commit message ends with `Refs: [E2E-08]` and the `Co-Authored-By` trailer the session specifies. An agent never signs a release gate.
- **Staging reads** use `gcloud` impersonation of the harness service account. If one fails with an expired login, ask the user to log in. Do not work around it.
- Every command runs from the worktree root unless its step says otherwise.

## Facts established while planning (2026-11-28)

| Fact | Source |
|---|---|
| A non-admin's form is replaced by `h2` "Picks Are Locked" once `formLocks[id] \|\| isTimeLocked \|\| cancelled`. The text is "This event has been locked. Picks can no longer be submitted." without saved picks, or "Your submitted picks for this event are final and cannot be edited." with them. An admin is never shown this screen (`isFormDisabled = isEffectiveLocked && !user.isAdmin`) | `components/PicksForm.tsx:126-127,378-398` |
| The toast "Time's up! Picks for this event are now locked." fires from `Countdown`'s `onExpire`, and only while editing. A member with saved picks gets editing by clicking "Edit Picks" | `PicksForm.tsx:131-138,420,483` |
| The picks view opens on the first event that is neither time-locked nor form-locked. After the first lock it opens on the second race. Its header has an `EventSelector`: the trigger button is named after the selected event; the dropdown has filter buttons "Upcoming", "Completed" and "All"; options are buttons whose text starts `R{round}: {name}` | `components/HomePage.tsx:27-58,122-135`, `components/ui/EventSelector.tsx:110-160`, `utils/eventStatus.ts:55-59` |
| There is no URL for a single event: `targetEventId` is App state only | `App.tsx:260`, `components/RacePage.tsx:78` |
| Confirming offline sets "You're offline. Reconnect and try again." without calling `setDoc`. The review then shows "Your picks are not locked in." and its button reads "Try Again" | `PicksForm.tsx:318-322`, `components/picks/LineupReview.tsx:85-89,151-156` |
| While a save is pending, the review button reads "Locking In…" and is disabled (`aria-busy`). After `SLOW_SAVE_MS` = 8000 it adds "Still waiting for the server to confirm. Keep this screen open." There is no hard timeout | `PicksForm.tsx:27,324-345`, `LineupReview.tsx:48,79-89,146-150` |
| A saved event reopens on `h2` "Picks Submitted" ("Picks Locked In" only in the session that just saved). "Edit Picks" reopens the form, which is a local change | `PicksForm.tsx:400-431` |
| The member's own save writes `{ ...lineup, submittedAt: serverTimestamp() }` under the event id in `userPicks/{uid}` | `services/firestoreService.ts:220-229` |
| Usage counts every `userPicks` event in `season_config/current.scoredEventIds` that is not cancelled. Limits: Class A teams 10, drivers 8; Class B teams 5, drivers 5. An exhausted option is disabled and reads "Limit reached", unless it is the slot's current pick | `services/scoringService.ts:17-46`, `constants.ts:49-52`, `hooks/useFantasyData.ts:59-70`, `components/picks/OptionSheet.tsx:70-84` |
| Entities live in `app_state/entities` as `{ drivers, constructors }`. A constructor has `id`, `name`, `class` (`'A'` or `'B'`) and `isActive` | `services/firestoreService.ts:266-276`, `types.ts:4-7` |
| An empty lineup is `{ aTeams: [null, null], bTeam: null, aDrivers: [null, null, null], bDrivers: [null, null], fastestLap: null }` | `PicksForm.tsx:40-46` |
| Slot groups are titled by an `h3`: "Class A Teams", "Class A Drivers", "Class B Team", "Class B Drivers". A filled slot has a "Clear {name}" button. The option sheet is a `role="dialog"` with a "Close" button and closes on Escape | `PicksForm.tsx:545-576`, `components/picks/SlotGroup.tsx:41-52`, `SlotCard.tsx:83-93`, `components/ui/Sheet.tsx:21,32,48` |
| `validateInvitationCode` throws `not-found` "Invalid code" for an unknown code and `failed-precondition` "Code used" for any status but `active`. The client shows `err.message` and calls `console.error("Invitation validation failed:", err)` | `functions/index.js:466-479`, `components/AuthScreen.tsx:150-164` |
| `verifyAuthCode` returns `{ valid: false, message: 'Invalid code' }` with HTTP 200 for a wrong code. The client shows the message and stays on the code step | `functions/index.js:446-464`, `functions/auth-code.js:24`, `AuthScreen.tsx:226-234` |
| Rate limits are keyed by client IP in `rate_limits_ip/{operation}_{ip}` | `functions/index.js:260-274` |
| The Profile header's "Manage Account" opens a menu with "Edit Details" | `components/profile/AccountMenu.tsx:14,70` |
| `surfaces.test.ts` pins the surface count at 25 | `e2e/lib/surfaces.test.ts:13` |
| The root `package.json` has `build` (`vite build`) and `preview` (`vite preview`) | `package.json:8,11` |
| The `journeys` projects leave out `@write` unless `E2E_WRITES=1`, through `grepInvert` | `e2e/playwright.config.ts:43-46` |

## Differences from the spec

- **J1 and J3 pick the locked race by hand.** After the first lock the picks view opens on the next open race, and no URL names a single event. The tests open the header's event selector, switch to "All" and choose round 1.
- **J4 "draft kept"** means the names in the form's slots are the same after the refused confirm. The review stays open, so it is read from the form behind it.
- **J6 and J7 run on desktop only.** The standing write rule is one write per run, on desktop. "Done when" asks for J1–J9 green on desktop and mobile; for J6 and J7 that is desktop.
- **J7 uses a Class B team.** It has the smallest budget (5), so the seed is five race entries. "Nothing saved" is checked on the open race's stored entry.
- **J15 needs `E2E_RATE_LIMITED=1` as well as `E2E_WRITES=1`.** It spends 3 of the 5 invitation validations and 1 of the 3 code sends per IP per 10 minutes. Without the second opt-in, two write runs in a row would fail on the rate limit. Approved by the user on 2026-11-28. It adds a tag and an environment variable to the run rules.
- **A8's "warning only"** is a separate script whose exit code is always 0. It is not a gate and is never part of `journeys`.

## File Structure

| File | Responsibility | Task |
|---|---|---|
| `e2e/lib/season-clock.ts`, `.test.ts` | Each race's lock instant from the calendar and schedules; the first lock with half a day either side | 1 |
| `e2e/lib/app.ts` | Add `pinSession` | 1 |
| `e2e/lib/picks-ui.ts` | Add `escapeRe`, `openPickForm`, `openReview`, `lineupNames`, `slotGroup`, `selectEvent`; `lockIn` uses `openReview` | 1 |
| `e2e/lib/picks-store.ts`, `.test.ts` | Read submitted picks; find an active Class B team; spend its budget | 1, 5 |
| `e2e/spikes/lock-clock.spec.ts`, `e2e/journeys/picks.spec.ts` | Use the shared helpers instead of local copies | 1 |
| `e2e/journeys/pick-locks.spec.ts` | J1, J2, J3 (read-only) | 2 |
| `e2e/journeys/pick-saves.spec.ts` | J4, J5 (read-only) | 3 |
| `e2e/fixtures.ts` | Add `secondMemberPage` | 4 |
| `e2e/journeys/pick-persistence.spec.ts` | J6 (write) | 4 |
| `e2e/journeys/pick-limits.spec.ts` | J7 (write) | 5 |
| `e2e/lib/run-mode.ts`, `.test.ts`, `e2e/playwright.config.ts` | `journeyGrepInvert`: leave out `@write` and `@rate-limited` unless opted in | 6 |
| `e2e/journeys/signup-refusals.spec.ts` | J15 (write, rate-limited) | 6 |
| `e2e/lib/capture-steps.ts`, `e2e/surfaces.ts`, `e2e/lib/capture.ts`, `e2e/lib/surfaces.test.ts` | Click steps and four click surfaces; `settle` runs steps before `ready` | 7 |
| `e2e/playwright.config.ts`, `e2e/harness/server-mode.spec.ts` | `E2E_BUILD=1` production build server, and its proof | 8 |
| `e2e/playwright.config.ts`, `e2e/package.json`, five existing journey files | `webkit-mobile` project, `journeys:webkit` script, `@member` tags | 9 |
| `e2e/README.md` | Each task adds its rows; Task 10 checks the whole | 2–10 |

---

### Task 1: Shared lock-clock and pick helpers

**Files:**
- Create: `e2e/lib/season-clock.ts`, `e2e/lib/season-clock.test.ts`, `e2e/lib/picks-store.ts`
- Modify: `e2e/lib/app.ts` (append after `stampSession`), `e2e/lib/picks-ui.ts`, `e2e/spikes/lock-clock.spec.ts`, `e2e/journeys/picks.spec.ts`

**Interfaces:**
- Produces:
  - `season-clock.ts`: `HALF_DAY: number`; `type Schedule`; `type CalendarEvent = { id: string; name: string; round: number; hasSprint?: boolean }`; `type SeasonEvent = { id: string; name: string; round: number; lockAt: number }`; `lockOf(event: CalendarEvent, sched?: Schedule): SeasonEvent`; `seasonEvents(): Promise<SeasonEvent[]>`; `firstLock(): Promise<{ first: SeasonEvent; events: SeasonEvent[]; before: number; after: number }>`
  - `app.ts`: `pinSession(page: Page, latest: number): Promise<void>`
  - `picks-ui.ts`: `escapeRe(s: string): string`; `openPickForm(page: Page): Promise<void>`; `openReview(page: Page): Promise<Locator>`; `lineupNames(page: Page): Promise<string[]>`; `slotGroup(page: Page, title: string): Locator`; `selectEvent(page: Page, events: { name: string }[], target: { name: string; round: number }): Promise<void>`. `emptySlots`, `fillEmptySlots` and `lockIn` keep their signatures.
  - `picks-store.ts`: `type Lineup = Record<string, unknown>`; `submittedPicks(uid: string): Promise<Record<string, Lineup>>`; `withoutTime(l: Lineup): string`

- [ ] **Step 1: Write the failing unit test**

Create `e2e/lib/season-clock.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockOf } from './season-clock.ts';

const race = { id: 'bahrain', name: 'Bahrain Grand Prix', round: 1, hasSprint: false };

test('a race locks at qualifying, read as UTC', () => {
  assert.equal(lockOf(race, { qualifying: '2027-03-13T15:00:00' }).lockAt, Date.parse('2027-03-13T15:00:00Z'));
});

test('a sprint weekend locks at sprint qualifying', () => {
  const e = lockOf({ ...race, hasSprint: true }, { sprintQualifying: '2027-03-12T16:30:00', qualifying: '2027-03-13T15:00:00' });
  assert.equal(e.lockAt, Date.parse('2027-03-12T16:30:00Z'));
});

test('the schedule hasSprint overrides the calendar', () => {
  const e = lockOf({ ...race, hasSprint: true }, { hasSprint: false, sprintQualifying: '2027-03-12T16:30:00', qualifying: '2027-03-13T15:00:00' });
  assert.equal(e.lockAt, Date.parse('2027-03-13T15:00:00Z'));
});

test('a custom lock wins, and the schedule name overrides the calendar name', () => {
  const e = lockOf(race, { customLockAt: '2027-03-12T10:00:00Z', qualifying: '2027-03-13T15:00:00', name: 'Gulf Air Bahrain GP' });
  assert.equal(e.lockAt, Date.parse('2027-03-12T10:00:00Z'));
  assert.equal(e.name, 'Gulf Air Bahrain GP');
});

test('a race with no lock time has a NaN lock', () => {
  assert.ok(Number.isNaN(lockOf(race).lockAt));
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm --prefix e2e run unit`
Expected: FAIL, "Cannot find module" for `./season-clock.ts`.

- [ ] **Step 3: Write `e2e/lib/season-clock.ts`**

```ts
import { getDoc } from './staging-admin.ts';

export const HALF_DAY = 12 * 60 * 60 * 1000;

export type Schedule = { name?: string; hasSprint?: boolean; customLockAt?: string; sprintQualifying?: string; qualifying?: string };
export type CalendarEvent = { id: string; name: string; round: number; hasSprint?: boolean };
export type SeasonEvent = { id: string; name: string; round: number; lockAt: number };

// The lock is chosen the way App.tsx chooses it. Schedule times are league-local (New York), and reading
// one as UTC puts it 4 or 5 hours early; HALF_DAY on each side of a lock absorbs that.
export function lockOf(event: CalendarEvent, sched: Schedule = {}): SeasonEvent {
  const hasSprint = sched.hasSprint ?? event.hasSprint;
  const local = sched.customLockAt || (hasSprint ? sched.sprintQualifying || sched.qualifying : sched.qualifying);
  const lockAt = local ? Date.parse(local.endsWith('Z') ? local : `${local}Z`) : Number.NaN;
  return { id: event.id, name: sched.name || event.name, round: event.round, lockAt };
}

export async function seasonEvents(): Promise<SeasonEvent[]> {
  const calendar = await getDoc('app_state/season_calendar');
  const schedules = (await getDoc('app_state/event_schedules')) ?? {};
  const events = (calendar?.events ?? []) as CalendarEvent[];
  return events.map((e) => lockOf(e, (schedules[e.id] ?? {}) as Schedule)).sort((a, b) => a.round - b.round);
}

// The first race, and the instants half a day before and after its lock.
export async function firstLock(): Promise<{ first: SeasonEvent; events: SeasonEvent[]; before: number; after: number }> {
  const events = await seasonEvents();
  const first = events[0];
  if (!first || !Number.isFinite(first.lockAt)) throw new Error('the first race has no lock time in app_state/event_schedules');
  return { first, events, before: first.lockAt - HALF_DAY, after: first.lockAt + HALF_DAY };
}
```

- [ ] **Step 4: Run the unit tests**

Run: `npm --prefix e2e run unit`
Expected: PASS, including the 5 new `season-clock` cases.

- [ ] **Step 5: Add `pinSession` to `e2e/lib/app.ts`**

Insert directly after the `stampSession` declaration:

```ts
// Pins the idle guard's activity stamp at `latest`, the furthest fake time the test will reach, on this
// page and on every later load (stampSession reads the pin). The app's origin must already be loaded.
export async function pinSession(page: Page, latest: number): Promise<void> {
  await page.evaluate(({ keys, at }) => keys.forEach((key) => localStorage.setItem(key, at)),
    { keys: [SESSION_PIN_KEY, SESSION_STORAGE_KEY], at: String(latest) });
}
```

- [ ] **Step 6: Replace `e2e/lib/picks-ui.ts`**

```ts
import { expect, type Locator, type Page } from '@playwright/test';

export const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Empty pick slots are buttons named only by their kind; Fastest Lap's placeholder is "Select Driver".
export const emptySlots = (page: Page) => page.getByRole('button', { name: /^(Team|Driver|Select Driver)$/ });

// The pick form for the selected event. Saved picks open on a confirmation screen, so this clicks
// Edit Picks; editing stays local until a confirm.
export async function openPickForm(page: Page): Promise<void> {
  const form = page.getByRole('heading', { level: 3, name: 'Class A Teams' });
  const edit = page.getByRole('button', { name: 'Edit Picks', exact: true });
  await expect(form.or(edit)).toBeVisible({ timeout: 30_000 });
  if (await edit.isVisible()) await edit.click();
  await expect(form).toBeVisible();
}

// Fills every empty slot with the first selectable option, skipping any option whose text names one in `avoid`.
export async function fillEmptySlots(page: Page, avoid: string[] = []): Promise<void> {
  for (let i = 0; i < 9 && (await emptySlots(page).count()) > 0; i++) {
    await emptySlots(page).first().click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    // Options carry text; the sheet's Close button is icon-only. Disabled options read "Already picked" or "Limit reached".
    let options = sheet.getByRole('button', { disabled: false }).filter({ hasText: /\w/ });
    for (const name of avoid) options = options.filter({ hasNotText: name });
    await options.first().click();
    await expect(sheet).toBeHidden();
  }
  await expect(emptySlots(page)).toHaveCount(0);
}

// Opens the Review Lineup modal from the form's own Lock In Picks button.
export async function openReview(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
  const review = page.getByRole('dialog').filter({ hasText: 'Review Lineup' });
  await expect(review).toBeVisible();
  return review;
}

// Confirms inside the review (the form's own button stays behind the modal) and returns the event name.
export async function lockIn(page: Page): Promise<string> {
  const review = await openReview(page);
  await review.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Picks Locked In' })).toBeVisible({ timeout: 30_000 });
  const line = await page.getByText(/Your picks for the .+ are locked in\./).first().textContent();
  const name = /Your picks for the (.+?) are locked in\./.exec(line ?? '')?.[1];
  if (!name) throw new Error(`could not read the event name from: ${line}`);
  return name;
}

// The names in filled slots, from their Clear buttons, sorted. A CSS query, so it still reads the
// form while a dialog is open over it.
export async function lineupNames(page: Page): Promise<string[]> {
  const labels = await page.locator('button[aria-label^="Clear "]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
  return labels.map((l) => l.slice('Clear '.length)).sort();
}

// One slot group ("Class B Team" and so on): the innermost element holding both its heading and a
// button. The group's header row holds no button, so it is never the match.
export const slotGroup = (page: Page, title: string): Locator =>
  page.locator('div')
    .filter({ has: page.getByRole('heading', { level: 3, name: title, exact: true }) })
    .filter({ has: page.getByRole('button') })
    .last();

// Chooses an event in the picks header's selector, under its All filter. The trigger is named after
// whichever event is selected, so any season event name matches it.
export async function selectEvent(page: Page, events: { name: string }[], target: { name: string; round: number }): Promise<void> {
  const trigger = page.getByRole('button', { name: new RegExp(`^(${events.map((e) => escapeRe(e.name)).join('|')})$`) });
  await trigger.click();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(`^R${target.round}: ${escapeRe(target.name)}`) }).click();
  await expect(page.getByRole('button', { name: target.name, exact: true })).toBeVisible();
}
```

- [ ] **Step 7: Create `e2e/lib/picks-store.ts`**

```ts
import { getDoc } from './staging-admin.ts';

export type Lineup = Record<string, unknown>;

// Events in userPicks/{uid} that carry a submittedAt, keyed by event id.
export async function submittedPicks(uid: string): Promise<Record<string, Lineup>> {
  const doc = (await getDoc(`userPicks/${uid}`)) ?? {};
  return Object.fromEntries(Object.entries(doc).filter(([, v]) => !!v && typeof v === 'object' && 'submittedAt' in (v as object))) as Record<string, Lineup>;
}

export const withoutTime = ({ submittedAt: _t, ...rest }: Lineup): string => JSON.stringify(rest);
```

- [ ] **Step 8: Point `e2e/journeys/picks.spec.ts` at the shared helpers**

Replace the imports and the local helpers (lines 1–14) with:

```ts
import { test, expect } from '../fixtures.ts';
import { MEMBER_EMAIL } from '../lib/identities.ts';
import { uidOf } from '../lib/staging-admin.ts';
import { escapeRe, fillEmptySlots, lockIn, openPickForm } from '../lib/picks-ui.ts';
import { submittedPicks as submitted, withoutTime } from '../lib/picks-store.ts';
```

Replace the opening block:

```ts
    await page.goto('/race?view=picks');
    const form = page.getByRole('heading', { level: 3, name: 'Class A Teams' });
    const edit = page.getByRole('button', { name: 'Edit Picks', exact: true });
    // A leftover submission opens on its confirmation screen; edit it so the test always starts from the form.
    await expect(form.or(edit)).toBeVisible({ timeout: 20_000 });
    if (await edit.isVisible()) await edit.click();
    await expect(form).toBeVisible();
    await fillEmptySlots(page);
```

with:

```ts
    await page.goto('/race?view=picks');
    // A leftover submission opens on its confirmation screen; edit it so the test always starts from the form.
    await openPickForm(page);
    await fillEmptySlots(page);
```

Replace `escape(eventName)` with `escapeRe(eventName)`. The import aliases `submittedPicks` as `submitted`, so every other line of the test stays as it is. The deleted lines 1–14 held `type Lineup`, `escape`, `submitted` and `withoutTime`, which now come from the two libraries.

- [ ] **Step 9: Point the spike at the shared helpers**

In `e2e/spikes/lock-clock.spec.ts`, replace everything above the `test(` line with:

```ts
import { test, expect } from '../fixtures.ts';
import { pinSession } from '../lib/app.ts';
import { firstLock } from '../lib/season-clock.ts';
```

In the test body, replace:

```ts
  const lock = await firstLock();
  const before = lock.at - HALF_DAY;
  const after = lock.at + HALF_DAY;
```

with `const { first, before, after } = await firstLock();`. Replace the `memberPage.evaluate(...)` call (the two lines after the "Both keys" comment) with `await pinSession(memberPage, after);`. Replace `lock.name` with `first.name`.

- [ ] **Step 10: Typecheck, then run the spike and the picks journey**

Run: `npm --prefix e2e run typecheck`
Expected: no output, exit 0.

Run: `npm --prefix e2e run spikes -- spikes/lock-clock.spec.ts`
Expected: 1 passed. This is the same result as batch 1 and shows the moved helpers still work.

Run: `E2E_WRITES=1 npm run e2e:journeys -- journeys/picks.spec.ts`
Expected: 1 passed (desktop), 1 skipped (mobile). Spends nothing rate-limited.

- [ ] **Step 11: Commit**

```bash
git add e2e/lib/season-clock.ts e2e/lib/season-clock.test.ts e2e/lib/picks-store.ts e2e/lib/app.ts e2e/lib/picks-ui.ts e2e/spikes/lock-clock.spec.ts e2e/journeys/picks.spec.ts
```
```bash
git commit -m "test(e2e): shared lock-clock and pick form helpers

Refs: [E2E-08]"
```

(Add the session's `Co-Authored-By` trailer to the message.)

---

### Task 2: J1–J3, pick locks by time

**Files:**
- Create: `e2e/journeys/pick-locks.spec.ts`
- Modify: `e2e/README.md` (groups table)

**Interfaces:**
- Consumes: `firstLock` (Task 1), `pinSession`, `emptySlots`, `openPickForm`, `selectEvent`.

- [ ] **Step 1: Write the tests**

```ts
import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures.ts';
import { pinSession } from '../lib/app.ts';
import { emptySlots, openPickForm, selectEvent } from '../lib/picks-ui.ts';
import { firstLock } from '../lib/season-clock.ts';

const LOCKED = { level: 2, name: 'Picks Are Locked', exact: true } as const;

// Signs in at the real time, pins the idle guard at `latest`, then opens the picks view with the clock at `at`.
async function picksAt(page: Page, at: number, latest = at): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#login-email')).toBeHidden({ timeout: 30_000 });
  await pinSession(page, latest);
  await page.clock.setFixedTime(at);
  await page.goto('/race?view=picks');
}

test.describe('pick locks', () => {
  test('J1: after the lock a member sees the event locked and cannot submit', { tag: '@member' }, async ({ memberPage: page, requires }) => {
    test.setTimeout(120_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    const { first, events, after } = await firstLock();
    await picksAt(page, after);
    // After the first lock the view opens on the next open race, so the locked one is chosen by hand.
    await selectEvent(page, events, first);
    await expect(page.getByRole('heading', LOCKED)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/^(This event has been locked\. Picks can no longer be submitted\.|Your submitted picks for this event are final and cannot be edited\.)$/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Lock In Picks|Lock In Partial Lineup|Edit Picks)$/ })).toHaveCount(0);
    await expect(emptySlots(page)).toHaveCount(0);
  });

  test('J2: the lock passing mid-edit locks the form without a reload', { tag: '@member' }, async ({ memberPage: page, requires }) => {
    test.setTimeout(120_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    const { first, before, after } = await firstLock();
    expect(before, 'the first lock is still more than half a day ahead').toBeGreaterThan(Date.now());
    await picksAt(page, before, after);
    await expect(page.getByRole('button', { name: first.name, exact: true })).toBeVisible({ timeout: 30_000 });
    // The toast fires only while editing; a saved lineup is reopened with Edit Picks.
    await openPickForm(page);
    await page.evaluate(() => { (window as unknown as { e2eSamePage: boolean }).e2eSamePage = true; });
    await page.clock.setFixedTime(after);
    await expect(page.getByText("Time's up! Picks for this event are now locked.", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', LOCKED)).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { e2eSamePage?: boolean }).e2eSamePage), 'no reload').toBe(true);
  });

  test('J3: the admin can still edit the locked event', async ({ adminPage: page, requires }) => {
    test.setTimeout(120_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'admin-is-admin');
    const { first, events, after } = await firstLock();
    await picksAt(page, after);
    await selectEvent(page, events, first);
    // An admin's saved picks open on the confirmation screen, where Edit Picks stays enabled. The test never confirms.
    await openPickForm(page);
    await expect(page.getByRole('heading', LOCKED)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Event Locked', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Team|Driver|Select Driver)$|^Clear / }).first()).toBeEnabled();
  });
});
```

- [ ] **Step 2: Run them**

Run: `npm run e2e:journeys -- journeys/pick-locks.spec.ts`
Expected: 6 passed (3 tests × desktop and mobile).

If J1 fails at `selectEvent` because the trigger is not found, print the header's button names with `await page.getByRole('button').allTextContents()`. Check whether `sched.name` differs from what `EventSelector` shows, and fix `lockOf`'s name rule and its unit test together. Do not widen the regex to match any button.

- [ ] **Step 3: Probe J1 and J3, then revert**

In `components/PicksForm.tsx`, change `const isFormDisabled = isEffectiveLocked && !user.isAdmin;` to `const isFormDisabled = false;`.
Run: `npm run e2e:journeys -- journeys/pick-locks.spec.ts -g J1`
Expected: FAIL at the "Picks Are Locked" heading.

Change it to `const isFormDisabled = isEffectiveLocked;`.
Run: `npm run e2e:journeys -- journeys/pick-locks.spec.ts -g J3`
Expected: FAIL. Either the locked heading has count 1 or the slot button is disabled.

Run: `git checkout -- components/PicksForm.tsx`

- [ ] **Step 4: Probe J2, then revert**

In `components/PicksForm.tsx`, inside `handleTimerExpire`, delete the line `showToast("Time's up! Picks for this event are now locked.", 'error');`.
Run: `npm run e2e:journeys -- journeys/pick-locks.spec.ts -g J2`
Expected: FAIL at the "Time's up!" text.

Run: `git checkout -- components/PicksForm.tsx`, then `git status --short`. Expected: only the new spec is listed.

- [ ] **Step 5: README row**

In `e2e/README.md`, add this row to the groups table after the `journeys/picks` row:

```markdown
| `journeys/pick-locks` | J1–J3 with the clock half a day either side of the first lock: a member sees the race locked, the lock passing mid-edit locks the form, the admin can still edit |
```

- [ ] **Step 6: Commit**

```bash
git add e2e/journeys/pick-locks.spec.ts e2e/README.md
```
```bash
git commit -m "test(e2e): J1-J3 pick locks by time for member and admin

Refs: [E2E-08]"
```

---

### Task 3: J4–J5, saves that do not reach the server

**Files:**
- Create: `e2e/journeys/pick-saves.spec.ts`
- Modify: `e2e/README.md`

**Interfaces:**
- Consumes: `openPickForm`, `fillEmptySlots`, `openReview`, `lineupNames` (Task 1); the `blocked` fixture.

- [ ] **Step 1: Write the tests**

```ts
import { test, expect } from '../fixtures.ts';
import { fillEmptySlots, lineupNames, openPickForm, openReview } from '../lib/picks-ui.ts';

const SAVED = { level: 2, name: 'Picks Locked In' } as const;

// Both tests are read-only: the request guard aborts the app's write, so neither can save.
test.describe('pick saves', () => {
  test('J4: confirming while offline says so and keeps the draft', { tag: '@member' }, async ({ memberPage: page, requires }) => {
    test.setTimeout(90_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    await page.goto('/race?view=picks');
    await openPickForm(page);
    await fillEmptySlots(page);
    const draft = await lineupNames(page);
    const review = await openReview(page);
    // Back online right after the check: after about 10 s offline the Firestore SDK logs that it cannot reach the backend.
    await page.context().setOffline(true);
    await review.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
    await expect(review.getByText('Your picks are not locked in.', { exact: true })).toBeVisible();
    await expect(review.getByText("You're offline. Reconnect and try again.", { exact: true })).toBeVisible();
    await page.context().setOffline(false);
    await expect(review.getByRole('button', { name: 'Try Again', exact: true })).toBeEnabled();
    await expect(page.getByRole('heading', SAVED)).toHaveCount(0);
    expect(await lineupNames(page), 'the draft is kept').toEqual(draft);
  });

  test('J5: a save the server never confirms says so and cannot be sent twice', { tag: '@member' }, async ({ memberPage: page, requires, blocked }) => {
    test.setTimeout(90_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    await page.goto('/race?view=picks');
    await openPickForm(page);
    await fillEmptySlots(page);
    const review = await openReview(page);
    await review.getByRole('button', { name: 'Lock In Picks', exact: true }).click();
    const busy = review.getByRole('button', { name: /^Locking In/ });
    await expect(busy).toBeDisabled();
    // SLOW_SAVE_MS is 8 s (PicksForm.tsx).
    await expect(review.getByText('Still waiting for the server to confirm. Keep this screen open.', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(busy).toBeDisabled();
    await expect(page.getByRole('heading', SAVED)).toHaveCount(0);
    expect(blocked.some((b) => b.startsWith('WRITE ') && b.includes('/google.firestore.v1.Firestore/Write/')), 'the save was sent and aborted').toBe(true);
  });
});
```

- [ ] **Step 2: Run them**

Run: `npm run e2e:journeys -- journeys/pick-saves.spec.ts`
Expected: 4 passed.

If J4 fails on `page errors or console.error` with a Firestore "Could not reach Cloud Firestore backend" line, the page stayed offline too long. Only the click and two assertions sit between `setOffline(true)` and `setOffline(false)`, so check the trace for which of them was slow. Do not add an `expectError` for the line: it depends on timing, and an allowance that goes unused fails the test.

- [ ] **Step 3: Probe J4, then revert**

In `components/PicksForm.tsx`, delete this block in `confirmSubmit`:

```ts
    if (!navigator.onLine) {
        setSubmitState('error');
        setSubmitError("You're offline. Reconnect and try again.");
        return;
    }
```

Run: `npm run e2e:journeys -- journeys/pick-saves.spec.ts -g J4 --project=desktop`
Expected: FAIL at "Your picks are not locked in." (`-g` narrows the run; `--project` alone does not, see the README.)

Run: `git checkout -- components/PicksForm.tsx`

- [ ] **Step 4: Probe J5 twice, then revert**

In `components/PicksForm.tsx`, change `const SLOW_SAVE_MS = 8000;` to `const SLOW_SAVE_MS = 600000;`.
Run: `npm run e2e:journeys -- journeys/pick-saves.spec.ts -g J5`
Expected: FAIL at "Still waiting for the server to confirm."
Run: `git checkout -- components/PicksForm.tsx`

In `components/picks/LineupReview.tsx`, change `disabled={validationIssues.length > 0 || isSaving}` to `disabled={validationIssues.length > 0}`.
Run: `npm run e2e:journeys -- journeys/pick-saves.spec.ts -g J5`
Expected: FAIL at the first `toBeDisabled`.
Run: `git checkout -- components/picks/LineupReview.tsx`, then `git status --short`. Expected: only the new spec.

- [ ] **Step 5: README row**

Add after the `journeys/pick-locks` row:

```markdown
| `journeys/pick-saves` | J4 confirm while offline (message, draft kept); J5 a save the guard aborts ("Still waiting", Confirm stays disabled). Read-only |
```

- [ ] **Step 6: Commit**

```bash
git add e2e/journeys/pick-saves.spec.ts e2e/README.md
```
```bash
git commit -m "test(e2e): J4-J5 offline and unconfirmed pick saves

Refs: [E2E-08]"
```

---

### Task 4: J6, a saved lineup survives a reload and a second session

**Files:**
- Modify: `e2e/fixtures.ts` (the `Fixtures` type and the fixture list, beside `memberPage`)
- Create: `e2e/journeys/pick-persistence.spec.ts`
- Modify: `e2e/README.md`

**Interfaces:**
- Produces: fixture `secondMemberPage: Page`, an independent signed-in member context, guarded and watched like `memberPage`.
- Consumes: `firstLock`, `openPickForm`, `fillEmptySlots`, `lineupNames`, `lockIn`, `submittedPicks`, the `restoring` fixture.

- [ ] **Step 1: Add the fixture**

In the `Fixtures` type, after `memberPage: Page;`, add `secondMemberPage: Page;`. After the `memberPage` fixture, add:

```ts
  // A second, independent member session (its own context), for what another device would see.
  secondMemberPage: async ({ browser, viewport, isMobile, hasTouch, baseURL, watch }, use) => {
    const page = await openPage({ browser, viewport, isMobile, hasTouch, baseURL, watch }, 'member');
    await use(page);
    await page.context().close();
  },
```

- [ ] **Step 2: Write the test**

```ts
import { test, expect } from '../fixtures.ts';
import { MEMBER_EMAIL } from '../lib/identities.ts';
import { uidOf } from '../lib/staging-admin.ts';
import { fillEmptySlots, lineupNames, lockIn, openPickForm } from '../lib/picks-ui.ts';
import { submittedPicks } from '../lib/picks-store.ts';
import { firstLock } from '../lib/season-clock.ts';

const SUBMITTED = { level: 2, name: 'Picks Submitted', exact: true } as const;

test.describe('pick persistence', () => {
  test.use({ readOnly: false });

  test('J6: a submitted lineup survives a reload and shows the same in a second session', { tag: '@write' }, async ({ memberPage: page, secondMemberPage: second, requires, restoring }) => {
    test.skip(test.info().project.name !== 'desktop', 'one write per run: desktop only');
    test.setTimeout(180_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    const { first, before } = await firstLock();
    // The picks view opens on the first race only while it is still open.
    expect(before, 'the first lock is still more than half a day ahead').toBeGreaterThan(Date.now());
    const uid = await uidOf(MEMBER_EMAIL);
    await restoring([`userPicks/${uid}`]);

    await page.goto('/race?view=picks');
    await openPickForm(page);
    await fillEmptySlots(page);
    const lineup = await lineupNames(page);
    const startedAt = Date.now();
    await lockIn(page);
    await expect.poll(async () => {
      const at = (await submittedPicks(uid))[first.id]?.submittedAt;
      return typeof at === 'string' && Date.parse(at) >= startedAt - 60_000;
    }, { timeout: 20_000, message: `userPicks/${first.id} carries a fresh submittedAt` }).toBe(true);

    await page.reload();
    await expect(page.getByRole('heading', SUBMITTED)).toBeVisible({ timeout: 30_000 });
    await openPickForm(page);
    expect(await lineupNames(page), 'after a reload').toEqual(lineup);

    await second.goto('/race?view=picks');
    await expect(second.getByRole('heading', SUBMITTED)).toBeVisible({ timeout: 30_000 });
    await openPickForm(second);
    expect(await lineupNames(second), 'in a second session').toEqual(lineup);
  });
});
```

- [ ] **Step 3: Run it**

Run: `npm --prefix e2e run check-clean -- --save`
Run: `E2E_WRITES=1 npm run e2e:journeys -- journeys/pick-persistence.spec.ts`
Expected: 1 passed, 1 skipped.
Run: `npm --prefix e2e run check-clean -- --compare`
Expected: clean.

- [ ] **Step 4: Probe, then revert**

In `services/firestoreService.ts`, change `[eventId]: isOwnSubmission ? { ...lineup, submittedAt: serverTimestamp() } : lineup,` to `[eventId]: lineup,`. The app's typecheck may then flag `isOwnSubmission` as unused. That does not matter: Vite does not typecheck, and the edit is reverted.
Run: `E2E_WRITES=1 npm run e2e:journeys -- journeys/pick-persistence.spec.ts`
Expected: FAIL at "carries a fresh submittedAt". The restore still runs in teardown.
Run: `git checkout -- services/firestoreService.ts`, then `npm --prefix e2e run check-clean -- --compare`. Expected: clean.

- [ ] **Step 5: README rows**

In the groups table, after `journeys/pick-saves`:

```markdown
| `journeys/pick-persistence` (`@write`) | J6: a submitted lineup carries `submittedAt` and reads the same after a reload and in a second session |
```

In "Journeys that write", after the `picks.spec.ts` row:

```markdown
| `journeys/pick-persistence.spec.ts` | e2e-member's `userPicks` (one save) | `restoring` fixture |
```

- [ ] **Step 6: Commit**

```bash
git add e2e/fixtures.ts e2e/journeys/pick-persistence.spec.ts e2e/README.md
```
```bash
git commit -m "test(e2e): J6 saved picks persist across reload and a second session

Refs: [E2E-08]"
```

---

### Task 5: J7, a team with no selections left

**Files:**
- Modify: `e2e/lib/picks-store.ts`
- Create: `e2e/lib/picks-store.test.ts`, `e2e/journeys/pick-limits.spec.ts`
- Modify: `e2e/README.md`

**Interfaces:**
- Produces: `B_TEAM_LIMIT: number` (5); `activeBTeam(): Promise<{ id: string; name: string }>`; `spendBTeam(uid: string, teamId: string, keep: string): Promise<string[]>`, which returns the seeded event ids.
- Consumes: `patchDoc(path, data)` and `getDoc` from `lib/staging-admin.ts`; `firstLock`, `openPickForm`, `slotGroup`, `escapeRe`.

- [ ] **Step 1: Write the failing mirror test**

Create `e2e/lib/picks-store.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './paths.ts';
import { B_TEAM_LIMIT } from './picks-store.ts';

test('the Class B team budget mirrors constants.ts USAGE_LIMITS', () => {
  const src = readFileSync(join(REPO_ROOT, 'constants.ts'), 'utf8');
  assert.match(src, new RegExp(`\\[EntityClass\\.B\\]: \\{ teams: ${B_TEAM_LIMIT},`));
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm --prefix e2e run unit`
Expected: FAIL, `B_TEAM_LIMIT` is not exported (the assertion runs on `undefined`, or there is a SyntaxError on the import).

- [ ] **Step 3: Add the seed helpers to `e2e/lib/picks-store.ts`**

Change the import to `import { getDoc, patchDoc } from './staging-admin.ts';`, then append:

```ts
// Mirrors constants.ts USAGE_LIMITS[EntityClass.B].teams; lib/picks-store.test.ts fails if it drifts.
export const B_TEAM_LIMIT = 5;
// An empty lineup, shaped as PicksForm.tsx getInitialPicks builds it.
const EMPTY_LINEUP = { aTeams: [null, null], bTeam: null, aDrivers: [null, null, null], bDrivers: [null, null], fastestLap: null };

export async function activeBTeam(): Promise<{ id: string; name: string }> {
  const entities = await getDoc('app_state/entities');
  const teams = (entities?.constructors ?? []) as { id: string; name: string; class: string; isActive: boolean }[];
  const team = teams.find((c) => c.class === 'B' && c.isActive);
  if (!team) throw new Error('app_state/entities has no active Class B team');
  return { id: team.id, name: team.name };
}

// Spends a Class B team's whole budget on scored races other than `keep`. The caller snapshots
// userPicks/{uid} first (the restoring fixture), because this overwrites those races' entries.
export async function spendBTeam(uid: string, teamId: string, keep: string): Promise<string[]> {
  const season = await getDoc('season_config/current');
  const races = ((season?.scoredEventIds ?? []) as string[]).filter((id) => id !== keep).slice(0, B_TEAM_LIMIT);
  if (races.length < B_TEAM_LIMIT) throw new Error(`season_config/current.scoredEventIds has ${races.length} races besides ${keep}; ${B_TEAM_LIMIT} are needed`);
  await patchDoc(`userPicks/${uid}`, Object.fromEntries(races.map((id) => [id, { ...EMPTY_LINEUP, bTeam: teamId }])));
  return races;
}
```

- [ ] **Step 4: Run the unit tests**

Run: `npm --prefix e2e run unit`
Expected: PASS.

- [ ] **Step 5: Write the journey**

```ts
import { test, expect } from '../fixtures.ts';
import { MEMBER_EMAIL } from '../lib/identities.ts';
import { getDoc, uidOf } from '../lib/staging-admin.ts';
import { escapeRe, openPickForm, slotGroup } from '../lib/picks-ui.ts';
import { activeBTeam, spendBTeam } from '../lib/picks-store.ts';
import { firstLock } from '../lib/season-clock.ts';

test.describe('pick limits', () => {
  test.use({ readOnly: false });

  test('J7: a team with no selections left cannot be picked, and the sheet says why', { tag: '@write' }, async ({ memberPage: page, requires, restoring }) => {
    test.skip(test.info().project.name !== 'desktop', 'one write per run: desktop only');
    test.setTimeout(150_000);
    await requires('maintenance-off', 'calendar-present', 'season-active', 'member-is-not-admin');
    const { first, before } = await firstLock();
    expect(before, 'the first lock is still more than half a day ahead').toBeGreaterThan(Date.now());
    const uid = await uidOf(MEMBER_EMAIL);
    await restoring([`userPicks/${uid}`]);
    const team = await activeBTeam();
    await spendBTeam(uid, team.id, first.id);
    const stored = async () => JSON.stringify((await getDoc(`userPicks/${uid}`))?.[first.id] ?? null);
    const target = await stored();

    await page.goto('/race?view=picks');
    await openPickForm(page);
    const group = slotGroup(page, 'Class B Team');
    // A saved lineup fills the slot; clearing it is a local edit, and leaves the team as no slot's current pick.
    const clear = group.locator('button[aria-label^="Clear "]');
    if (await clear.count()) await clear.click();
    await group.getByRole('button', { name: 'Team', exact: true }).click();
    const sheet = page.getByRole('dialog');
    const option = sheet.getByRole('button').filter({ hasText: new RegExp(`^${escapeRe(team.name)}`) });
    await expect(option).toBeDisabled();
    await expect(option).toContainText('Limit reached');
    await option.click({ force: true }); // a disabled button takes no click
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(group.locator('button[aria-label^="Clear "]'), 'the slot stays empty').toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Lock In (Picks|Partial Lineup)$/ })).toBeDisabled();
    expect(await stored(), 'nothing was saved for the open race').toBe(target);
  });
});
```

- [ ] **Step 6: Run it**

Run: `npm --prefix e2e run check-clean -- --save`
Run: `E2E_WRITES=1 npm run e2e:journeys -- journeys/pick-limits.spec.ts`
Expected: 1 passed, 1 skipped.
Run: `npm --prefix e2e run check-clean -- --compare`
Expected: clean (the restore removed the five seeded entries).

- [ ] **Step 7: Probe, then revert**

In `hooks/useFantasyData.ts`, change the body of `hasRemaining` from `return getUsage(id, type, entityClass) < getLimit(entityClass, type);` to `return true;`.
Run: `E2E_WRITES=1 npm run e2e:journeys -- journeys/pick-limits.spec.ts`
Expected: FAIL at `toBeDisabled` on the option.
Run: `git checkout -- hooks/useFantasyData.ts`, then `npm --prefix e2e run check-clean -- --compare`. Expected: clean.

- [ ] **Step 8: README rows**

Groups table:

```markdown
| `journeys/pick-limits` (`@write`) | J7: a Class B team whose 5 selections are spent elsewhere is disabled with "Limit reached" and cannot fill the slot |
```

"Journeys that write":

```markdown
| `journeys/pick-limits.spec.ts` | e2e-member's `userPicks`: five seeded race entries spending one Class B team (REST, not the UI) | `restoring` fixture |
```

- [ ] **Step 9: Commit**

```bash
git add e2e/lib/picks-store.ts e2e/lib/picks-store.test.ts e2e/journeys/pick-limits.spec.ts e2e/README.md
```
```bash
git commit -m "test(e2e): J7 a spent team cannot be picked

Refs: [E2E-08]"
```

---

### Task 6: J15, sign-up refusals, behind a rate-limit opt-in

**Files:**
- Modify: `e2e/lib/run-mode.ts`, `e2e/lib/run-mode.test.ts`, `e2e/playwright.config.ts:43-46`
- Create: `e2e/journeys/signup-refusals.spec.ts`
- Modify: `e2e/README.md` (Running, groups table, writes table, "Sign-up journey")

**Interfaces:**
- Produces: `rateLimitedEnabled(env?): boolean`; `journeyGrepInvert(env?): RegExp | undefined`.
- Consumes: `mintInvite`, `readSignupCode` (`lib/codes.ts`), `deleteRunAccount` (`lib/teardown.ts`), `newRunId`, `runEmail`, `inviteCodeFor` (`lib/identities.ts`), `patchDoc`, `lookupUserByEmail`.

- [ ] **Step 1: Write the failing unit tests**

Append to `e2e/lib/run-mode.test.ts` (add `journeyGrepInvert` to its import from `./run-mode.ts`):

```ts
test('a default run leaves out @write and @rate-limited', () => {
  const re = journeyGrepInvert({})!;
  assert.ok(re.test('picks @write'));
  assert.ok(re.test('refusals @rate-limited'));
  assert.ok(!re.test('pick locks @member'));
});

test('E2E_WRITES=1 lets @write in but still leaves out @rate-limited', () => {
  const re = journeyGrepInvert({ E2E_WRITES: '1' })!;
  assert.ok(!re.test('picks @write'));
  assert.ok(re.test('refusals @write @rate-limited'));
});

test('both opt-ins leave nothing out', () => {
  assert.equal(journeyGrepInvert({ E2E_WRITES: '1', E2E_RATE_LIMITED: '1' }), undefined);
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm --prefix e2e run unit`
Expected: FAIL, `journeyGrepInvert` is not exported.

- [ ] **Step 3: Implement it in `e2e/lib/run-mode.ts`**

After `spikesEnabled`, add:

```ts
export const rateLimitedEnabled = (env: Env = process.env): boolean => env.E2E_RATE_LIMITED === '1';

// What a journeys run leaves out. @write changes staging (E2E_WRITES=1). @rate-limited spends a per-IP
// budget that a repeat run inside 10 minutes would exhaust (E2E_RATE_LIMITED=1).
export function journeyGrepInvert(env: Env = process.env): RegExp | undefined {
  const out = [...(writesEnabled(env) ? [] : ['@write']), ...(rateLimitedEnabled(env) ? [] : ['@rate-limited'])];
  return out.length ? new RegExp(out.join('|')) : undefined;
}
```

In `e2e/playwright.config.ts`, change the import to `import { journeyGrepInvert, spikesEnabled } from './lib/run-mode.ts';`. Replace the comment and `journeys` helper with:

```ts
// Tests tagged @write change staging, and @rate-limited ones spend a per-IP budget; see lib/run-mode.ts.
const journeys = (name: string, use: PlaywrightTestConfig['use']) => ({
  name, testMatch: /journeys\/.*\.spec\.ts/, grepInvert: journeyGrepInvert(), dependencies: ['setup'], use,
});
```

If `writesEnabled` is no longer used in the config, the import change above already drops it.

- [ ] **Step 4: Run the unit tests and the typecheck**

Run: `npm --prefix e2e run unit`, then `npm --prefix e2e run typecheck`
Expected: PASS, then exit 0.

- [ ] **Step 5: Write the journey**

```ts
import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures.ts';
import { stagingBadge } from '../lib/app.ts';
import { inviteCodeFor, newRunId, runEmail } from '../lib/identities.ts';
import { mintInvite, readSignupCode } from '../lib/codes.ts';
import { deleteRunAccount } from '../lib/teardown.ts';
import { lookupUserByEmail, patchDoc } from '../lib/staging-admin.ts';

// Per IP per 10 minutes, the three cases spend 3 of the 5 validate_invitation calls; the wrong-code case
// also spends 1 of the 3 send_auth_code calls. Hence @rate-limited (E2E_RATE_LIMITED=1).
const TAGS = { tag: ['@write', '@rate-limited'] };
const LOAD_404 = /^console\.error: Failed to load resource: the server responded with a status of 404 \(\)$/;
const LOAD_400 = /^console\.error: Failed to load resource: the server responded with a status of 400 \(\)$/;
const LOGGED = /^console\.error: Invitation validation failed:/;

async function enterInvite(page: Page, code: string): Promise<void> {
  await page.goto('/');
  await expect(stagingBadge(page)).toBeVisible();
  await page.getByRole('button', { name: "Don't have an account? Sign Up" }).click();
  await page.getByPlaceholder('LOL-XXXX-XXXX').fill(code);
  await page.getByRole('button', { name: 'Validate Code' }).click();
}

test.describe('sign-up refusals', () => {
  test.use({ readOnly: false });
  const usedRun = newRunId();
  const wrongCodeRun = newRunId();
  // deleteRunAccount removes each run's E2E- invite, email_verifications and rate_limits docs, and any account.
  test.afterAll(async () => { for (const id of [usedRun, wrongCodeRun]) await deleteRunAccount(runEmail(id)); });

  test('J15: an unknown invite is refused', TAGS, async ({ anonPage: page, requires, expectError }) => {
    test.skip(test.info().project.name !== 'desktop', 'spends staging rate limit; desktop only');
    test.setTimeout(60_000);
    await requires('maintenance-off', 'calendar-present');
    await enterInvite(page, inviteCodeFor(newRunId())); // a code that was never minted
    await expect(page.getByText('Invalid code', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#signup-email')).toBeHidden();
    expectError(LOGGED);
    expectError(LOAD_404);
  });

  test('J15: a used invite is refused', TAGS, async ({ anonPage: page, requires, expectError }) => {
    test.skip(test.info().project.name !== 'desktop', 'spends staging rate limit; desktop only');
    test.setTimeout(60_000);
    await requires('maintenance-off', 'calendar-present');
    const code = await mintInvite(usedRun);
    await patchDoc(`invitation_codes/${code}`, { status: 'used' });
    await enterInvite(page, code);
    await expect(page.getByText('Code used', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#signup-email')).toBeHidden();
    expectError(LOGGED);
    expectError(LOAD_400);
  });

  test('J15: a wrong email code is refused and no account is made', TAGS, async ({ anonPage: page, requires }) => {
    test.skip(test.info().project.name !== 'desktop', 'spends staging rate limit; desktop only');
    test.setTimeout(120_000);
    await requires('maintenance-off', 'calendar-present');
    const email = runEmail(wrongCodeRun);
    await enterInvite(page, await mintInvite(wrongCodeRun));
    await page.locator('#signup-email').fill(email);
    const startedAt = Date.now();
    await page.getByRole('button', { name: 'Send Verification Code' }).click();
    await expect(page.locator('#code')).toBeVisible({ timeout: 30_000 });
    const real = await readSignupCode(email, startedAt);
    await page.locator('#code').fill(real === '000000' ? '111111' : '000000');
    await page.getByRole('button', { name: 'Verify Code' }).click();
    await expect(page.getByText('Invalid code', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#code')).toBeVisible();
    await expect(page.getByPlaceholder('John')).toBeHidden();
    expect(await lookupUserByEmail(email), 'no account was created').toBeNull();
  });
});
```

- [ ] **Step 6: Check that a default write run leaves it out**

Run: `E2E_WRITES=1 npm --prefix e2e exec playwright test -- --list journeys/signup-refusals.spec.ts --project=desktop`
Expected: "Total: 0 tests", or no J15 lines. This spends nothing.

- [ ] **Step 7: Run it once**

This spends 3 invitation validations and 1 code send. Check that no sign-up run happened in the last 10 minutes.

Run: `E2E_WRITES=1 E2E_RATE_LIMITED=1 npm run e2e:journeys -- journeys/signup-refusals.spec.ts`
Expected: 3 passed, 3 skipped.

If a refusal test fails only on "expectError patterns that never matched" for `LOAD_404` or `LOAD_400`, the callable's error status is not the one assumed. Read the actual line from the failure output. Replace the pattern with that exact line, anchored with `^` and `$`, and re-run after 10 minutes. Do not delete the allowance: the strict check is what proves the page logged nothing else.

Run: `npm run e2e:teardown` (sweeps any `+run-*` leftovers older than 1 hour), then `npm --prefix e2e run check-clean -- --compare` against a `--save` taken before Step 7. Expected: clean.

- [ ] **Step 8: Probe, then revert (wait 10 minutes after Step 7 first)**

In `components/AuthScreen.tsx`, change `setError(err.message || "Invalid or used invitation code.");` to `setError(null);`. In `handleVerifyCode`, change `setError(data.message || "Invalid code. Please try again.");` to `setSignupStep('details');`.
Run: `E2E_WRITES=1 E2E_RATE_LIMITED=1 npm run e2e:journeys -- journeys/signup-refusals.spec.ts`
Expected: 3 failed. The two invite cases fail at their message. The wrong-code case fails at "Invalid code" or at `getByPlaceholder('John')` being hidden.
Run: `git checkout -- components/AuthScreen.tsx`, then `npm run e2e:teardown`.

- [ ] **Step 9: README**

In "Running", after the sign-up lines:

```bash
E2E_WRITES=1 E2E_RATE_LIMITED=1 npm run e2e:journeys -- journeys/signup-refusals.spec.ts   # J15; spends 3 invite validations and 1 code send
```

Groups table:

```markdown
| `journeys/signup-refusals` (`@write`, `@rate-limited`) | J15: an unknown invite, a used invite and a wrong email code are each refused with a message, and no account is made |
```

"Journeys that write":

```markdown
| `journeys/signup-refusals.spec.ts` | two throwaway `E2E-` invites (one marked used) and one `email_verifications` doc; no account | `deleteRunAccount` in `afterAll` |
```

Replace the body of "Sign-up journey" with:

```markdown
Desktop only, and only with E2E_WRITES=1. Staging limits each IP, per 10 minutes, to 3 code sends
and 5 invite validations. The sign-up journey spends 1 of each per run, so at most 3 sign-up runs
fit in any 10 minutes. The refusals journey (J15) spends 1 send and 3 validations, so it also needs
`E2E_RATE_LIMITED=1` and is never part of a default write run. Run it on its own, at least 10
minutes after any other sign-up run. Teardown deletes each run's invite and `email_verifications`
doc even when no Auth user was created.
```

- [ ] **Step 10: Commit**

```bash
git add e2e/lib/run-mode.ts e2e/lib/run-mode.test.ts e2e/playwright.config.ts e2e/journeys/signup-refusals.spec.ts e2e/README.md
```
```bash
git commit -m "test(e2e): J15 sign-up refusals behind a rate-limit opt-in

Refs: [E2E-08]"
```

---

### Task 7: A6, capture surfaces reached by clicks

**Files:**
- Create: `e2e/lib/capture-steps.ts`
- Modify: `e2e/surfaces.ts`, `e2e/lib/capture.ts` (`settle`), `e2e/lib/surfaces.test.ts`, `e2e/README.md` ("Capture and compare")

**Interfaces:**
- Produces: `Surface.steps?: (page: Page) => Promise<void>`; `openOptionSheet`, `openLineupReview`, `openAccountMenu`, `openEditProfile`, each `(page: Page) => Promise<void>`.
- Consumes: `openPickForm`, `emptySlots`, `fillEmptySlots`, `openReview` (Task 1).

- [ ] **Step 1: Write the failing unit tests**

In `e2e/lib/surfaces.test.ts`, change the first test to expect 29 surfaces:

```ts
test('there are 29 surfaces with unique kebab-case ids and app-relative paths', () => {
  assert.equal(SURFACES.length, 29);
```

Then append:

```ts
test('a surface reached by clicks waits for what its clicks open', () => {
  const clicked = SURFACES.filter((s) => s.steps);
  assert.deepEqual(clicked.map((s) => s.id).sort(), ['profile-account-menu', 'profile-edit', 'race-picks-review', 'race-picks-sheet']);
  for (const s of clicked) assert.ok(s.ready, `${s.id} has steps but no ready`);
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm --prefix e2e run unit`
Expected: FAIL, 25 is not 29.

- [ ] **Step 3: Create `e2e/lib/capture-steps.ts`**

```ts
import type { Page } from '@playwright/test';
import { emptySlots, fillEmptySlots, openPickForm, openReview } from './picks-ui.ts';

// Click steps for capture surfaces. Each opens something and stops: nothing is confirmed or saved,
// and capture's request guard aborts any write the app tries anyway.

export async function openOptionSheet(page: Page): Promise<void> {
  await openPickForm(page);
  // A full saved lineup has no empty slot; clearing one is a local edit.
  if ((await emptySlots(page).count()) === 0) await page.locator('button[aria-label^="Clear "]').first().click();
  await emptySlots(page).first().click();
}

export async function openLineupReview(page: Page): Promise<void> {
  await openPickForm(page);
  await fillEmptySlots(page);
  await openReview(page);
}

export async function openAccountMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Manage Account', exact: true }).click();
}

export async function openEditProfile(page: Page): Promise<void> {
  await openAccountMenu(page);
  await page.getByRole('button', { name: 'Edit Details', exact: true }).click();
}
```

- [ ] **Step 4: Add `steps` to the manifest**

In `e2e/surfaces.ts`, add the import `import { openAccountMenu, openEditProfile, openLineupReview, openOptionSheet } from './lib/capture-steps.ts';`. In the `Surface` type, after `ready?`, add:

```ts
  steps?: (page: Page) => Promise<void>;  // clicks after sign-in, before ready; must never confirm or save
```

After the `race-results` entry, add:

```ts
  { id: 'race-picks-sheet', path: '/race?view=picks', role: 'member', entries: [RACE], steps: openOptionSheet, ready: (p) => p.getByRole('dialog') },
  { id: 'race-picks-review', path: '/race?view=picks', role: 'member', entries: [RACE], steps: openLineupReview, ready: (p) => p.getByRole('dialog').filter({ hasText: 'Review Lineup' }) },
```

After the `profile` entry, add:

```ts
  { id: 'profile-account-menu', path: '/profile', role: 'member', entries: ['components/ProfilePage.tsx'], steps: openAccountMenu, ready: (p) => p.getByRole('button', { name: 'Edit Details', exact: true }) },
  { id: 'profile-edit', path: '/profile', role: 'member', entries: ['components/ProfilePage.tsx'], steps: openEditProfile, ready: (p) => p.getByText('Display Name (Max 20)', { exact: true }) },
```

In `e2e/lib/capture.ts`, change `settle`'s parameter type to `Pick<Surface, 'role' | 'ready' | 'steps'>`. Insert `if (surface.steps) await surface.steps(page);` directly before `if (surface.ready) ...`.

- [ ] **Step 5: Run the unit tests and the typecheck**

Run: `npm --prefix e2e run unit`, then `npm --prefix e2e run typecheck`
Expected: PASS, then exit 0.

If `unit` fails with an error raised while importing `@playwright/test` (it now loads through `surfaces.ts` → `capture-steps.ts` → `picks-ui.ts`), make the four `steps` lazy in `surfaces.ts`, for example `steps: async (p) => (await import('./lib/capture-steps.ts')).openOptionSheet(p)`, and drop the static import.

- [ ] **Step 6: A/A capture of the four surfaces**

Run: `npm run e2e:compare -- --base HEAD --surfaces race-picks-sheet,race-picks-review,profile-account-menu,profile-edit --all`
Expected: 0 failed, 0 changed across the 16 rows (4 surfaces × 2 themes × desktop and mobile). Open `e2e-results/<run>/index.html` and look at one desktop and one mobile shot of each: the sheet, the review, the menu and the form must be visible. An unstable or changed row means a step is not deterministic. Fix the step and do not mask it.

- [ ] **Step 7: Probe, then revert**

Make `openAccountMenu`'s body empty (comment out its one line).
Run: `npm run e2e:compare -- --base HEAD --surfaces profile-account-menu --all`
Expected: hard failures on `profile-account-menu`, timing out on "Edit Details".
Restore the line, then run `npm --prefix e2e run unit` and `git diff --stat -- e2e/lib/capture-steps.ts`. Expected: PASS, and no diff beyond this task's new file.

- [ ] **Step 8: README**

In "Capture and compare", replace the first sentence ("Capture is read-only: it aborts every write the app makes, never clicks, and fails on …") with:

```markdown
Capture is read-only: it aborts every write the app makes, and fails on a console error, a page
that scrolls sideways, a missing STAGING badge or a guard trip. Four surfaces are reached by clicks
(`steps` in `surfaces.ts`, from `lib/capture-steps.ts`): the option sheet, the lineup review, the
account menu and the edit-profile form. A step opens something and stops; it never confirms or saves.
```

In the "Matrix" bullet, change "25 surfaces" to "29 surfaces" and "100 rows" to "116 rows".

- [ ] **Step 9: Commit**

```bash
git add e2e/lib/capture-steps.ts e2e/surfaces.ts e2e/lib/capture.ts e2e/lib/surfaces.test.ts e2e/README.md
```
```bash
git commit -m "feat(e2e): A6 capture surfaces reached by clicks

Refs: [E2E-08]"
```

---

### Task 8: A7, journeys against a production build

**Files:**
- Modify: `e2e/playwright.config.ts` (the `webServer` entry and the constants above `export default`)
- Create: `e2e/harness/server-mode.spec.ts`
- Modify: `e2e/README.md` ("Running")

**Interfaces:**
- Consumes: `RESULTS_DIR` (`lib/paths.ts`, already imported by the config), `stagingBadge`.

- [ ] **Step 1: Write the proof**

```ts
import { test, expect } from '../fixtures.ts';
import { stagingBadge } from '../lib/app.ts';

// The dev server injects its client script into index.html; a production build never does.
test('a local run is served by the server E2E_BUILD names', async ({ anonPage: page, baseURL }) => {
  test.skip(new URL(baseURL!).hostname === 'f1.staging.carolinaminted.net', 'a hosted run has no local server to choose');
  const built = process.env.E2E_BUILD === '1';
  await page.goto('/');
  await expect(stagingBadge(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('script[src="/@vite/client"]'), built ? 'a production build' : 'the dev server').toHaveCount(built ? 0 : 1);
});
```

- [ ] **Step 2: Run it both ways to see the build case fail**

Run: `npm --prefix e2e run harness -- harness/server-mode.spec.ts`
Expected: 1 passed (dev server).

Run: `E2E_BUILD=1 npm --prefix e2e run harness -- harness/server-mode.spec.ts`
Expected: FAIL. The config still starts the dev server, so the count is 1.

- [ ] **Step 3: Add the build server to the config**

Above `export default defineConfig`, add:

```ts
// E2E_BUILD=1 serves a --mode staging production build (vite build, then vite preview) instead of the dev server.
const built = process.env.E2E_BUILD === '1';
const BUILD_DIR = join(RESULTS_DIR, 'build');
const devServer = `npm --prefix .. run dev -- --mode staging --host 127.0.0.1 --port ${port} --strictPort`;
const builtServer = `npm --prefix .. run build -- --mode staging --outDir ${BUILD_DIR} --emptyOutDir`
  + ` && npm --prefix .. run preview -- --mode staging --outDir ${BUILD_DIR} --host 127.0.0.1 --port ${port} --strictPort`;
```

Replace the `webServer` value with:

```ts
  webServer: local && !managed
    ? { command: built ? builtServer : devServer, url: baseURL, reuseExistingServer: false, timeout: built ? 240_000 : 90_000 }
    : undefined,
```

Keep the `reuseExistingServer` comment above it.

- [ ] **Step 4: Run the proof both ways, then a full read-only run on the build**

Run: `npm --prefix e2e run harness -- harness/server-mode.spec.ts`
Expected: 1 passed.
Run: `E2E_BUILD=1 npm --prefix e2e run harness -- harness/server-mode.spec.ts`
Expected: 1 passed.
Run: `E2E_BUILD=1 npm run e2e:journeys`
Expected: 0 failed. Record the passed and skipped counts for Task 10.
Run: `git status --short`. Expected: `e2e-results/build` does not appear, because `e2e-results/` is ignored. If it does appear, add `e2e-results/` to `.gitignore` in this commit.

- [ ] **Step 5: README**

In "Running", after the first `npm run e2e:journeys` line:

```bash
E2E_BUILD=1 npm run e2e:journeys                   # same, against a --mode staging production build (vite build, then vite preview)
```

- [ ] **Step 6: Commit**

```bash
git add e2e/playwright.config.ts e2e/harness/server-mode.spec.ts e2e/README.md
```
```bash
git commit -m "feat(e2e): A7 run journeys against a staging production build

Refs: [E2E-08]"
```

---

### Task 9: A8, read-only member journeys on WebKit, warning only

**Files:**
- Modify: `e2e/playwright.config.ts` (a `WEBKIT_MOBILE` constant and one project), `e2e/package.json` (one script)
- Modify (tag only): `e2e/journeys/auth-signin.spec.ts:5`, `e2e/journeys/dues.spec.ts:7`, `e2e/journeys/redirects.spec.ts:22`, `e2e/journeys/session.spec.ts:32,51`
- Modify: `e2e/README.md`

**Interfaces:**
- Consumes: the `@member` tags already on J1, J2, J4 and J5 (Tasks 2 and 3).

- [ ] **Step 1: Tag the existing read-only member journeys**

Add `{ tag: '@member' }` as the second argument of each of these tests, without changing their titles or bodies:

- `auth-signin.spec.ts`: `'member lands signed in, with no Admin entry'`
- `dues.spec.ts`: `'unpaid member sees what they owe and the payment memo, from League and from Profile'`
- `redirects.spec.ts`: `` `${from} lands on ${to}` ``
- `session.spec.ts`: `'after 10 idle minutes the member is asked, and Continue Session keeps them in'` and `'after 15 idle minutes the member is signed out with a notice'`

For example: `test('member lands signed in, with no Admin entry', { tag: '@member' }, async ({ memberPage, requires }) => {`.

- [ ] **Step 2: Add the project and the script**

In `e2e/playwright.config.ts`, after `const MOBILE = ...`, add:

```ts
const WEBKIT_MOBILE: PlaywrightTestConfig['use'] = { browserName: 'webkit', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
```

In `projects`, after `journeys('mobile', MOBILE),`, add:

```ts
    // Read-only member journeys on WebKit. Run only by journeys:webkit, whose failures are warnings until
    // [PROD-09] (Home and Standings stuck loading in Safari Private mode) is understood.
    { name: 'webkit-mobile', testMatch: /journeys\/.*\.spec\.ts/, grep: /@member/, grepInvert: /@write/, dependencies: ['setup'], use: WEBKIT_MOBILE },
```

In `e2e/package.json` `scripts`, after `journeys`, add:

```json
    "journeys:webkit": "playwright test --project=webkit-mobile || echo 'journeys:webkit: failures above are warnings until [PROD-09] is understood'",
```

- [ ] **Step 3: List, then run**

Run: `ls ~/Library/Caches/ms-playwright | grep -i webkit`
Expected: a `webkit-<n>` folder. If none, run `npm --prefix e2e exec playwright install webkit` (a download into the Playwright cache, no repo change).

Run: `npm --prefix e2e exec playwright test -- --list --project=webkit-mobile`
Expected: J1, J2, J4, J5 and the five tagged tests (the redirects test once per retired URL), plus the `setup` project. Nothing tagged `@write`, nothing using `adminPage`.

Run: `npm --prefix e2e run journeys:webkit`
Expected: exit 0 whatever the result. Record which tests passed and failed and each failure's first assertion message for Task 10. A failure on Home or Standings stuck loading is the [PROD-09] symptom; record it and do not fix it here.

Run: `npm run e2e:journeys -- --list | tail -1` before and after this task's edits. Expected: the same total. The default run is unchanged.

- [ ] **Step 4: README**

In "Running", after the `E2E_BUILD=1` line:

```bash
npm --prefix e2e run journeys:webkit               # @member journeys on WebKit mobile; always exits 0 (warnings until [PROD-09])
```

After the groups table, add:

```markdown
Tests tagged `@member` are read-only and use only a member or no session: they are what
`journeys:webkit` runs. Tag a new test `@member` only if it writes nothing and opens no admin page.
```

- [ ] **Step 5: Commit**

```bash
git add e2e/playwright.config.ts e2e/package.json e2e/journeys/auth-signin.spec.ts e2e/journeys/dues.spec.ts e2e/journeys/redirects.spec.ts e2e/journeys/session.spec.ts e2e/README.md
```
```bash
git commit -m "feat(e2e): A8 member journeys on WebKit mobile, warning only

Refs: [E2E-08]"
```

---

### Task 10: Batch 2 green three times, then recorded

**Files:**
- Modify: `e2e/README.md` (final read-through only)
- Outside the repo: `/Users/jhh/Codebase/jhh-ai/worklog/playwright-adoption.md` (new section "E2E-08 batch 2"); the [E2E-08] tracker row (Evidence, Commits) through the Notion connector.

- [ ] **Step 1: Whole-branch checks**

Run each, in order:

```bash
npm --prefix e2e run unit
npm --prefix e2e run typecheck
npm run lint
npm test
npm --prefix e2e run harness
```

Expected: all pass. `npm run lint` and `npm test` are the app's own checks and prove that no app file changed.

Run: `git diff --stat origin/staging...HEAD -- . ':!e2e'`
Expected: the same non-`e2e/` files as at the end of plan 3 (`.dockerignore`, `.gitignore`, `package.json`, `tsconfig.json`, `scripts/release-gates.sh`, `CLAUDE.md`), plus `.gitignore` only if Task 8 had to touch it.

- [ ] **Step 2: Three write runs in a row**

```bash
npm --prefix e2e run check-clean -- --save
```

Then run this three times back to back, with no edits in between:

```bash
E2E_WRITES=1 npm run e2e:journeys
```

Expected each time: 0 failed. J1–J5 pass on desktop and mobile; J6 and J7 pass on desktop. Record each run's passed and skipped counts and its duration. The three runs spend the full `send_auth_code` budget (the sign-up journey); a fourth run needs a 10-minute wait.

```bash
npm --prefix e2e run check-clean -- --compare
```

Expected: clean.

- [ ] **Step 3: J15 once more, 10 minutes after Step 2**

```bash
E2E_WRITES=1 E2E_RATE_LIMITED=1 npm run e2e:journeys -- journeys/signup-refusals.spec.ts
npm run e2e:teardown
```

Expected: 3 passed, 3 skipped. Teardown removes nothing that was not already removed.

- [ ] **Step 4: README read-through**

Read `e2e/README.md` from top to bottom. Every spec in `journeys/` must have a groups row, every write spec a writes row, and every command a line in "Running". Fix gaps in one commit:

```bash
git add e2e/README.md
```
```bash
git commit -m "docs(e2e): README covers every batch 2 group and command

Refs: [E2E-08]"
```

Skip the commit if nothing changed.

- [ ] **Step 5: Record**

Append a section "E2E-08 batch 2" to `/Users/jhh/Codebase/jhh-ai/worklog/playwright-adoption.md`. Use the shape of its "Plan 3" section: a task, commits and outcome table, then findings. It must hold the three run counts, the J15 run, each probe and the assertion it failed at, the A6 A/A result, the A7 build run counts and the A8 WebKit pass and fail list.

Update the [E2E-08] tracker row. Append batch 2's commit range and subjects to Commits, and the counts above to Evidence. Status stays `In Progress`: J10, J11 and J16, the `pickValidation` unit tests and the J1–J3 recheck after `fix/dst-lock-times` merges all wait until after Dec 13.

- [ ] **Step 6: Ask before pushing**

Show `git log --oneline origin/feat/e2e-harness..HEAD` and ask the user whether to push `feat/e2e-harness`. Do not push without a yes.
