# e2e — Lights Out League browser tests (staging only)

Never runs against production. Guards run at config load, so a production base URL or a
production project in the environment fails before Vite or a browser starts. Allowed hosts are
`127.0.0.1`, `localhost` and `f1.staging.carolinaminted.net`. Any request naming
`formula-fantasy-1`, `lights-out-league-prod`, `lights-out-league-web` or a production project
number, or the host `f1.carolinaminted.net`, is aborted and fails the test. Browser calls to
`identitytoolkit.googleapis.com` and `securetoken.googleapis.com` carry no project string, so they
are aborted unless their `key` is the staging web API key from `.env.staging` (keys are redacted in
reports). Config load also refuses a `.env.staging.local`, `.env.local` or `.env` that sets any
`VITE_` key, and any `VITE_*` variable in the shell, because either would override `.env.staging`
while the STAGING badge still rendered. Runs are read-only by default: Firestore writes and callables are aborted. A spec that writes
needs `test.use({ readOnly: false })`, the `@write` tag and `E2E_WRITES=1`. `page.request`,
`context.request` and `route.fetch` are closed because request routing cannot see them.

## One-time setup

```bash
npm --prefix e2e ci && npx --prefix e2e playwright install chromium
npm run e2e:check-live          # staging admin access + bot inbox, read-only
npm run e2e:provision           # dry run; then: npm run e2e:provision -- --apply
```

`.env.e2e` (gitignored, mode 600) holds `E2E_MAIL_USER`, `E2E_MAIL_APP_PASSWORD`, then
`E2E_ADMIN_*` / `E2E_MEMBER_*` written by provisioning. It may sit at the repo root. In a
worktree it is found in the main checkout via git-common-dir. `E2E_ENV_FILE` overrides both.
Google access impersonates `e2e-harness@formula-fantasy-staging` as `carolinaminted@gmail.com`.

## Running

```bash
npm run e2e:unit                                   # pure unit tests, no network
npm run e2e:journeys                               # read-only journeys, local Vite (--mode staging) on :3100
E2E_BUILD=1 npm run e2e:journeys                   # same, against a --mode staging production build (vite build, then vite preview)
E2E_BASE_URL=https://f1.staging.carolinaminted.net npm run e2e:journeys
npm --prefix e2e run harness                       # proofs that guards, error checks, gates and restoring work
npm --prefix e2e run typecheck                     # tsc --noEmit over e2e/
npm --prefix e2e run check-clean -- --save         # baseline of what a write run must leave unchanged (before a series of runs)
npm --prefix e2e run check-clean -- --compare      # after the runs: must print `clean`
npm --prefix e2e run spikes -- spikes/<file>       # open questions; may be slow or fail
E2E_WRITES=1 npm run e2e:journeys -- journeys/signup.spec.ts   # writes to staging, sends mail
E2E_WRITES=1 E2E_REAL_MAIL=1 npm run e2e:journeys -- journeys/signup.spec.ts
E2E_WRITES=1 E2E_RATE_LIMITED=1 npm run e2e:journeys -- journeys/signup-refusals.spec.ts   # J15; spends 3 invite validations and 1 code send
npm run e2e:teardown                               # sweep throwaway accounts older than 1 hour
npm run e2e:teardown -- --email=<run address>      # delete one run's account, invite and docs now
npm --prefix e2e run journeys:webkit               # @member journeys on WebKit mobile; setup failures exit 1, webkit-mobile test failures exit 0 (warning only until [PROD-09])
```

| Group | Covers |
| --- | --- |
| `journeys/auth-signin` | member and admin land signed in; unknown account is refused |
| `journeys/admin-access` | every admin URL: the screen for the admin, Home for a member |
| `journeys/redirects` | each retired URL lands on its replacement |
| `journeys/signed-out` | signed out, every URL shows only sign-in |
| `journeys/signup` (`@write`) | invite, email code, registration (`E2E_REAL_MAIL=1` reads the code from the bot inbox) |
| `journeys/signup-refusals` (`@write`, `@rate-limited`) | J15: an unknown invite, a used invite and a wrong email code are each refused with a message, and no account is made |
| `journeys/picks` (`@write`) | member makes picks, sees them on Profile and Home, edits them |
| `journeys/pick-locks` | J1–J3 with the clock half a day either side of the first lock: a member sees the race locked, the lock passing mid-edit locks the form, the admin can still edit |
| `journeys/pick-saves` | J4 confirm while offline (message, draft kept); J5 a save the guard aborts ("Still waiting", Confirm stays disabled). Read-only |
| `journeys/pick-persistence` (`@write`) | J6: a submitted lineup carries `submittedAt` and reads the same after a reload and in a second session |
| `journeys/pick-limits` (`@write`) | J7: a Class B team whose 5 selections are spent elsewhere is disabled with "Limit reached" and cannot fill the slot |
| `journeys/profile` (`@write`) | member edits their display name |
| `journeys/dues` | unpaid member sees what they owe (read-only); admin toggles e2e-member's dues (`@write`) |
| `journeys/invitations` (`@write`) | admin creates an invite code and deletes it |
| `journeys/admin-tour` | admin opens each tool from its dashboard tile and returns |
| `journeys/session` | sign out stays signed out; idle warning and idle sign-out under a fixed clock |
| `journeys/password-reset` (`@write`, needs `E2E_REAL_MAIL=1`) | reset link by real mail on a throwaway account, new password works |

Tests tagged `@member` are read-only and use only a member or no session: they are what
`journeys:webkit` runs. Tag a new test `@member` only if it writes nothing, opens no admin page and
spends no rate-limited budget.

`journeys:webkit` runs setup first, so a setup failure (a bad login, a stale session that cannot be
refreshed) exits 1. Failures in the `webkit-mobile` run itself exit 0 with a warning until [PROD-09]
is understood. That includes an expired gcloud login and a missing WebKit browser, so read the output
above the warning rather than trusting the exit code.

A journey calls `requires(...)` first and fails naming any staging precondition that is not met
(`lib/preconditions.ts`). Those checks read staging through `gcloud` impersonation of the harness
service account, so an expired `gcloud` login fails every journey: log in again, then rerun.

Artifacts land in `e2e-results/` (gitignored). Traces and reports there contain test passwords and
session tokens: do not share them.

### Journeys that write

| Spec | What it writes | Restored by |
|---|---|---|
| `journeys/picks.spec.ts` | e2e-member's `userPicks` | `restoring` fixture: lossless snapshot (`lib/snapshot.ts`), put back in teardown |
| `journeys/pick-persistence.spec.ts` | e2e-member's `userPicks` (one save) | `restoring` fixture |
| `journeys/pick-limits.spec.ts` | e2e-member's `userPicks`: five seeded race entries spending one Class B team (REST, not the UI) | `restoring` fixture |
| `journeys/profile.spec.ts` | e2e-member's `users` and `public_users` display name | `restoring` fixture |
| `journeys/dues.spec.ts` (admin test) | e2e-member's `users.duesPaidStatus`, through the admin UI | the UI sets it back, then the `restoring` fixture |
| `journeys/invitations.spec.ts` | one `invitation_codes` doc created by e2e-admin | deleted through the UI, then any leftover in `afterEach` |
| `journeys/signup.spec.ts` | a throwaway `+run-*` account | `deleteRunAccount` |
| `journeys/signup-refusals.spec.ts` | two throwaway `E2E-` invites (one marked used) and one `email_verifications` doc; no account | `deleteRunAccount` in `afterAll` |
| `journeys/password-reset.spec.ts` | a throwaway `+run-*` account's password (needs `E2E_REAL_MAIL=1`) | `deleteRunAccount` |

A test calls `restoring([...paths])` before its first write. Teardown puts every snapshotted document
back and re-reads it, and it runs after a timeout or a failed assertion too, which a `finally` in the
test body does not survive. A document still differing after the restore fails the test, naming the
path only.

Every write test is desktop only and needs `E2E_WRITES=1`. Before a series of runs, save a baseline with
`npm --prefix e2e run check-clean -- --save`; afterwards `npm --prefix e2e run check-clean -- --compare`
must report `clean`. Code sends and password resets each allow 3 calls per 10 minutes (see Sign-up
journey), so three full write runs in a row reach the send limit exactly.

The check covers e2e-member's `users`, `public_users` and `userPicks` docs, invite codes created by
e2e-admin or minted by the harness, and `+run-*` Auth accounts. It cannot list a run's
`email_verifications` or `rate_limits` docs (keyed by an email it does not know); `deleteRunAccount`
removes those. The baseline lives in `e2e-results/clean-baseline.json` and holds member data.

## Auth setup and throttling

The `setup` project signs in the admin and member once and saves sessions to `e2e/.auth/`
(gitignored). It reuses a saved session younger than 30 minutes after checking it is still
signed in. `E2E_FRESH_SIGNIN=1` forces a fresh sign-in.

Firebase throttles sign-ins per account (`TOO_MANY_ATTEMPTS_TRY_LATER`), and the app shows that
as "Invalid email or password". Keep repeated runs of the sign-in specs to a minimum. The
wrong-password test uses `NO_ACCOUNT_EMAIL`, a run-format address with no account. Never point
it at a real account.

## Console and request allowances

A test fails on any uncaught page error, console error or FORBIDDEN request unless it declares
the expectation. This covers every context, including the built-in page.

- `expectError(re)` is strict: it fails if the pattern never matched.
- `expectBlocked(re)` does the same for FORBIDDEN requests.

One known app issue is allowed. On a non-admin page, a write to `app_state/race_results`
self-seeds and is denied, which throws "Missing or insufficient permissions."
(`App.tsx:552-559`). The allowance applies per page, only when that page sent the write. The
test is annotated `known-app-issue`. The allowance is optional: it never fails a test, it only
annotates when it fires. Remove it once the app is fixed (`e2e/lib/known-issues.ts`).

## Sign-up journey

Desktop only, and only with E2E_WRITES=1. Staging limits each IP, per 10 minutes, to 3 code sends
and 5 invite validations. The sign-up journey spends 1 of each per run, so at most 3 sign-up runs
fit in any 10 minutes. The refusals journey (J15) spends 1 send and 3 validations, so it also needs
`E2E_RATE_LIMITED=1` and is never part of a default write run. Run it on its own, at least 10
minutes after any other sign-up run. Teardown deletes each run's invite and `email_verifications`
doc even when no Auth user was created.

## Clock

`page.clock.setFixedTime` works with the Firestore listeners (see `spikes/frozen-clock.spec.ts`).
Before moving the clock far ahead, store the latest fake time in `localStorage` under both
`SESSION_PIN_KEY` and `SESSION_STORAGE_KEY`, or the app's idle guard signs the session out (see
`spikes/lock-clock.spec.ts`).

## Capture and compare

Capture is read-only: it aborts every write the app makes, and fails on a console error, a page
that scrolls sideways, a missing STAGING badge or a guard trip. Four surfaces are reached by clicks
(`steps` in `surfaces.ts`, from `lib/capture-steps.ts`): the option sheet, the lineup review, the
account menu and the edit-profile form. A step opens something and stops; it never confirms or saves.
Visual differences never fail a run.

"Scrolls sideways" covers the app shell's main scroller, not only the document: the shell is
fixed and overflow-hidden, so in-app overflow never reaches the document. Elements marked
`overflow-x-auto` or `overflow-auto` are meant to scroll sideways and are skipped. A surface with
a known app overflow declares `overflowAllowancePx` in `surfaces.ts`, with the reason. Today that
is only `standings-insights`, at 7px: the PageHeader title does not wrap on a 390px screen.

```bash
git fetch origin                                              # compare uses refs as they are locally
npm run e2e:compare                                           # staging vs this checkout, affected surfaces only
npm run e2e:compare -- --plan                                 # print the selection and stop
npm run e2e:compare -- --base origin/prod --head staging      # what members will see change
npm run e2e:compare -- --base staging --head https://f1.staging.carolinaminted.net   # confirm a deploy
npm run e2e:compare -- --surfaces home,league --all --full    # explicit surfaces; --full adds WebKit (warn-only)
npm run e2e:capture -- --label after-conclude                 # one side, labeled, no diffs
npm run e2e:compare -- --prune-bases                          # remove the base worktrees
```

- **Sides.** `worktree` (the default head) is this checkout, uncommitted changes included. A git
  ref becomes a detached worktree at `/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-base-<sha12>`,
  reused per commit (`npm ci` runs once). A URL side must be `https://f1.staging.carolinaminted.net`.
  Head is served on 3100 and base on 3101, always with `--mode staging`, and only on a free port.
- **Same moment.** One frozen timestamp (`page.clock.setFixedTime`) is shared by both sides, and
  the base and head shots of each surface are taken back to back. `Math.random` is seeded.
- **Matrix.** 31 surfaces (`surfaces.ts`) × dark and light × Chromium desktop (1440×1000) and
  mobile (390×844), so 124 rows. `--full` adds WebKit mobile, whose failures are warnings.
  The Hall of Fame is two of them, `league-hall` and `league-hall-season`; the second opens the
  one season archived on staging.
- **Selection.** A changed file selects the surfaces whose entry component imports it, directly or
  through other files. `App.tsx`, `routes.ts`, `styles/**`, `components/ui/**`, `contexts/**`,
  `services/**` and root build files select everything, and so does any changed file no surface
  reaches. Server code, rules, docs, tests and `e2e/**` are ignored (`lib/select.ts`).
- **Re-capture.** Chromium sometimes renders upright Exo 2 text 1 to 3 percent heavier for a
  while, so a same-code run can show a few hundred pixels on text edges (cause not found; see
  `worklog/playwright-adoption.md`). So each changed row is captured again on both sides, that row
  only, into `recapture-<n>/`, up to `--recaptures` times (default 2, 0 turns it off). It is
  reported changed only if it differs every time. One that matches once is unchanged, marked
  "matched on re-capture" with its first diff kept. A re-capture that fails is a warning, and the
  row stays changed.
- **Reading a run.** `e2e-results/<run>/index.html` lists hard failures first, then changed
  surfaces most-changed first (base, head, diff, and the aria-snapshot patch), with unchanged ones
  collapsed. `report.json` holds the same data for an agent. Runs exit 1 only on hard failures.
- **Sessions.** The setup project reuses saved sessions and moves them between the two origins, so
  a compare normally signs in zero times.
- **Timing.** A full `--all` A/A run takes about 3 minutes (164–196 s over three runs on
  2026-11-26).

## In the release process

`./scripts/release-gates.sh show` prints one `[~] e2e:` line: the latest compare run in this checkout's
`e2e-results/` whose head was the commit with no uncommitted changes. It is information only. It never
blocks, and an agent never signs a gate on its strength.

---

Plans: e2e/PLAN.md, e2e/PLAN-2.md, e2e/PLAN-3.md, e2e/PLAN-E2E-08.md, e2e/PLAN-E2E-08-B2.md. Specs: the [E2E-00] and [E2E-08] tracker pages.
