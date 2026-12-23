# Lights Out League

Mobile-first fantasy F1 league app, ~40 members. React 19 + TypeScript + Vite 6, Firebase
(Auth + Firestore + Gen 2 Functions on Node 22), frontend on Google Cloud Run.

---

## ⚠️ Cloud projects — the migration is DONE (2026-09-17)

**The cutover happened on 2026-09-17.** `f1.carolinaminted.net` now serves
`lights-out-league-web` in `lights-out-league-prod`. The legacy frontend no longer holds the
domain. Do not read anything below as "pending".

| Project | Number | Role | Status |
|---|---|---|---|
| `lights-out-league-prod` | 45017321387 | Cloud Run web + Node 22 portal callables | **LIVE — serves members at `f1.carolinaminted.net`** |
| `formula-fantasy-1` | 193463400309 | Production Auth + Firestore + the 2 scoring triggers (plus 5 idle functions) | **LIVE — the data plane, triggers on Node 22 since 2026-10-15** |
| `gen-lang-client-0034225567` | 1020839022884 | Legacy frontend, no longer mapped | Idle. Console display name is `formula-fantasy-one` |
| `formula-fantasy-staging` | 342911349882 | Isolated validation data plane | Staging only |

**Production is still approval-gated, for a different reason now.** The boundary is no longer
"a migration is mid-flight" — it is simply that these are live member-facing systems. Do not
mutate `formula-fantasy-1` or `lights-out-league-prod` — Firestore writes, Functions deploys,
domain or DNS changes, IAM edits, traffic shifts — without explicit per-action approval.

**Current production and its rollback handles (as of the 2026-12-09 release, `5234ba9`):**

- Web: `lights-out-league-web-00021-cit` (commit `5234ba9`, promoted 2026-12-09T03:33Z) serves
  members. Rollback is `lights-out-league-web-00019-qik` (commit `f2f4d44`), still warm.
- Portal: on `5234ba9` since 2026-12-09T03:24Z. All 10 callables: the 5 originals on `-00007`, the
  5 season callables on `-00004`. The pre-deploy revisions (`-00006` and `-00003`) and the
  `update-traffic` lines to restore them are in `.backups/portal-revisions-2026-12-09T03-16-09Z.txt`.
- Data plane: on `5234ba9` since 2026-12-09T03:26Z. Rollback is
  `./deploy-data-plane.sh --rollback-to 1c32b0a`, run from `prod`. It deploys an earlier prod commit
  that already carries a `data-plane-deployed` note.
- Rules: still on `1c32b0a`; the 2026-12-09 release changed no rules, and its dry-run confirmed
  production serves the committed file exactly.
  `.backups/firestore-rules-formula-fantasy-1-2026-11-12T23-22-41Z.rules` is the ruleset production
  served before the season rules. `deploy-prod-rules.sh` prints the restore commands.
- Data: the Season Control backup `gs://formula-fantasy-1-season-backups/season-2026/2026-12-09T21:10:22.334Z`
  (full database, 669 docs, taken after the 2026-12-09 release and the Archive re-run that backfilled
  the P22 award, final standings; restore with `gcloud firestore import`). In the same folder,
  `2026-12-09T01:57:43.332Z` (664 docs) is the last export from before that release, so it lacks
  `app_state/pick_trends` and the P22 fields, and `manual-2026-12-02T00-18-49Z` (524 docs) is the
  last export from before Abu Dhabi.

⚠️ **`gen-lang-client-0034225567` vs `formula-fantasy-1` is a trap that has bitten twice.** The
console shows the *display name* `formula-fantasy-one` for the legacy project, but `--project`
needs the *ID* `gen-lang-client-0034225567`. Querying `--project formula-fantasy-1` returns
`Listed 0 items`, which reads as "nothing there." Two different projects.

⚠️ **The legacy project is only visible to `carolinaminted@gmail.com`.** `jhh@carolinaminted.net`
gets `PERMISSION_DENIED` there, and gmail is in turn excluded from `lights-out-league-prod` by
Domain Restricted Sharing. Any operation spanning both needs two `--account` values.

**Both production Functions deployments run Node 22 since 2026-10-15.** The 5-function portal in
`lights-out-league-prod` and the 2 scoring triggers in `formula-fantasy-1` were both deployed from
`6319050` with the guarded scripts (`deploy-portal.sh`, `deploy-data-plane.sh`). The other 5
functions still registered in `formula-fantasy-1` were left on nodejs20 and are in no serving path.
Three scripts refuse to run without a human at a terminal: `promote-production.sh` needs a TTY, and
`deploy-portal.sh` / `deploy-data-plane.sh` read the project ID from `/dev/tty`. An agent runs the
dry-runs and the post-deploy checks; the user runs the deploys. Full record:
`../worklog/october-2026-release.md`.

The portal is **not a Firebase project**: Firebase is not enabled on `lights-out-league-prod`, and its
functions were created with `gcloud functions deploy`, so `firebase deploy` cannot target it.
`deploy-portal.sh` uses gcloud from a `git archive` of `functions/`, never the working directory.
Public access rests on Cloud Run's `invoker-iam-disabled` (Domain Restricted Sharing forbids
`allUsers`) — never pass `--allow-unauthenticated` or `--no-allow-unauthenticated` there.

Full record: `../worklog/2026-calendar-cutover.md`. Note that
`../lol-docs/PROD_MIGRATION_SUMMARY.md` is a 2026-08-24 snapshot and now predates both the
prod-Firebase repoint and this cutover — this file is more current.

## Environment modes — read before running the app

There is no `.env.development` and no `.env`. `firebaseConfig.ts` calls `requireEnv()` and
**throws** when a `VITE_FIREBASE_*` var is missing, so a bare `npm run dev` (Vite's default
`development` mode) fails to boot with `Missing required Firebase environment variable`.

Always pass a mode:

| Mode | File | Firebase project |
|---|---|---|
| `staging` | `.env.staging` | `formula-fantasy-staging` — safe |
| `prod-staging` | `.env.prod-staging` | **`formula-fantasy-1` — live member data.** Legacy badged build; its deploy scripts were deleted 2026-09-29 |
| `production` | `.env.production` | `formula-fantasy-1` — **live member data; sign-ins, picks and profile edits are real writes** |

Both `staging` and `prod-staging` set `VITE_PORTAL_FUNCTIONS_BASE_URL`, so `getCallable()` takes the
`httpsCallableFromURL` branch in both — staging exercises the same code path production does.
`VITE_API_BASE_URL` is set in **neither**; the REST API is out of both serving paths.

⚠️ `prod-staging` is no longer staging-safe. It was repointed at production Firebase on 2026-08-25
and validated against real data. Only `--mode staging` is safe for casual local work.

No Firebase emulator is wired up. Default to `--mode staging` for local work.

> Note: `../lol-docs/documentation/running-lights-out-league-locally.md` predates this change and
> still says the config is hardcoded to production in `firebaseConfig.ts`. It isn't — that file
> is env-driven now.

## Commands

```bash
npm run dev -- --mode staging     # local dev against staging (see above; bare `npm run dev` throws)
npm run lint                      # tsc --noEmit — this IS the typecheck; there is no ESLint
npm run build -- --mode staging   # vite build for a given mode
./deploy-staging.sh --dry-run     # lint + build, touches no cloud resources
./deploy-staging.sh               # deploys Functions + Firestore rules/indexes + frontend to STAGING

./scripts/release-gates.sh show   # where this commit stands in the pipeline
node scripts/release-work-items.mjs  # work items in the latest release, and which have reached members
./scripts/release-gates.sh sign local     # record that you tested it locally
./scripts/release-gates.sh sign staging   # record that you tested it on staging (checks first)
./deploy-production.sh --dry-run  # PRODUCTION: gates + locked targets, touches nothing
./deploy-production.sh --expect-string <s>  # PRODUCTION: build `prod` → zero-traffic candidate on lights-out-league-web
./scripts/release-gates.sh sign candidate # record that you smoke-tested the candidate URL
./promote-production.sh           # PRODUCTION, approval-gated: shift member traffic to the candidate

./deploy-data-plane.sh --dry-run  # PRODUCTION: the 2 triggers to formula-fantasy-1; read-only checks only
./deploy-data-plane.sh            # PRODUCTION, approval-gated: runs from `prod`; `--rollback-to <sha>` redeploys an earlier prod commit
./deploy-portal.sh --dry-run      # PRODUCTION: the 5 callables to lights-out-league-prod; read-only, incl. live drift check
./deploy-portal.sh                # PRODUCTION, approval-gated: runs from `prod`, or a detached earlier prod commit to roll back

./deploy-prod-rules.sh --dry-run  # PRODUCTION: firestore.rules + indexes to formula-fantasy-1; read-only, shows the live diff
./deploy-prod-rules.sh            # PRODUCTION, approval-gated: runs from `prod`; refuses rules staging is not already serving
```

`deploy-staging.sh` self-guards: it asserts the `.firebaserc` staging alias, hardcodes its
targets (`formula-fantasy-staging`, Cloud Run `lights-out-league-staging`, `us-west1`), refuses
any argument that would redirect it, and explicitly fails if a `formula-fantasy-1` target
appears. Do not add override flags to it. It also *warns* (never blocks) when run from a branch
other than `staging` or with a dirty working tree — see Branches.

The Firestore step deploys `firestore.rules` and `firestore.indexes.json` together via
`--only firestore`, and **never passes `--force`**. Under `--non-interactive`, firebase-tools only
*warns* about indexes that exist in the project but not in the file; `--force` is what turns that
warning into a deletion. A rules deploy replaces the whole ruleset, so the script diffs the live
ruleset first and warns if a console edit is about to be reverted, then re-fetches afterward and
fails if the project is not actually serving the committed file.

## Branches

Two durable branches, adopted 2026-08-26. **Do not create another dated branch.**

| Branch | Role |
|---|---|
| `staging` | Integration branch, and what staging deploys from. Feature branches cut from it and merge back into it. |
| `prod` | Release branch, cut from a `staging` commit already deployed and validated in staging. Prod-staging and production images build from here. |
| `main`, `develop`, `live-*`, `prod-migration`, `lol-codex` | Historical. Retained for the migration record, never advanced. GitHub's default branch has been `staging` since 2026-12-09, not `main`. |

Work flows `feature` → `staging` → `prod`, never the reverse. A release is a `staging` → `prod`
merge of a commit that has already run in staging — so `prod` never contains code no environment
has served.

### Both durable branches are merge-only — enforced

`prod` and `staging` are never edited or committed on directly. All work starts on a feature
branch cut from `staging`:

```bash
git checkout -b feat/... staging          # make the change here
git checkout staging && git merge feat/... # land it
git checkout prod && git merge --ff-only staging && git push origin prod   # release
```

Three independent layers enforce this:

| Layer | File | Covers |
|---|---|---|
| Claude Code `PreToolUse` hook | `.claude/hooks/guard-protected-branch.sh`, registered in `.claude/settings.json` | Agent sessions in this repo — refuses Edit/Write and mutating git commands on a protected branch |
| Git hooks | `.githooks/pre-commit`, `.githooks/pre-push` | Every commit and push from this clone, including your own terminal |
| GitHub ruleset on `prod` + `staging` | server-side | Force-push and deletion, from any clone |

**One-time per clone:** `git config core.hooksPath .githooks` — git does not install hooks on
clone, and nothing else runs this for you.

Merges are unaffected by all of it: fast-forward merges fire no hook, merge commits fire
`pre-merge-commit` (deliberately not installed), and the commit concluding a conflicted or
`--squash` merge is allowed via `MERGE_HEAD` / `SQUASH_MSG`. `pre-push` additionally rejects a
`prod` push carrying a non-merge commit that is not reachable from `origin/staging` — so push
`staging` before releasing.

### Release gates

A commit reaches `prod` only after clearing gates recorded as git notes on
`refs/notes/release-gates` (`./scripts/release-gates.sh show <ref>`):

| Gate | Kind | Meaning |
|---|---|---|
| `local-verified` | attested | a human ran it locally and looked at it |
| `staging-verified` | attested **+ checked** | recorded only if staging is *actually serving* that commit |
| `candidate-verified` | attested | a human smoke-tested the zero-traffic production candidate |
| `promoted` | recorded | traffic was shifted, all four post-promotion gates passed |

`staging-verified` is the interesting one: signing it runs an objective check first. The staging
service's 100%-traffic revision → its image digest → that digest's `staging-<sha>` tag → resolved
back through `git rev-parse`. You cannot sign a commit staging is not running.

`pre-push` enforces the gates on the **tip** commit of a `prod` push. Only the tip, because
`deploy-staging.sh` deploys HEAD — no intermediate feature commit was ever served on its own.
The notes check always blocks; the staging-serving check blocks only on a *conclusive* negative
and warns-then-allows when it cannot reach an answer. Failing closed on an inconclusive check
would just train you to use the override.

**Three of the four gates are attestation, not verification.** There are no automated functional
tests in this repo; `npm run lint` is a typecheck. The tooling records who said what and when —
it cannot know whether you actually looked, and it says so.

Gates have been recorded since the 2026-09-17 cutover; all four exist on `8915806` and `f1baf3a`.
Every `prod` release still needs `./scripts/release-gates.sh sign local` and `sign staging` on its
tip commit before `pre-push` lets it through. The script fetches and pushes that notes ref itself
on each `sign`. An agent never signs a gate: signing says a human looked.

**Closing out work items after a production deploy.** `promote-production.sh` writes a
`promoted:` note; `deploy-data-plane.sh`, `deploy-portal.sh` and `deploy-prod-rules.sh` write
`data-plane-deployed:`, `portal-deployed:` and `rules-deployed:` notes (via `release-gates.sh record`) on the commit they shipped. On success all
three print `scripts/release-work-items.mjs`, which reads each commit's `Refs:` lines and changed
files and reports every item as `LIVE` or `WAITING` on a deploy. A `functions/` change counts as live
only once both Functions deploys include it. When the user asks to close out a release, the agent
runs it with `--json`, shows the LIVE and WAITING lists and waits for one confirmation. Then, for
each LIVE tracker item, it sets Status `Completed`, Released In `prod`, and appends the prod
revision and SHAs to Commits. WAITING items stay at `staging`. Epics (`*-00`) and `INV-###` items
are never closed this way, and an ID with no tracker row is reported, never created. Scripts hold no
Notion credentials; the agent writes through its Notion connector. The 2026-10-15 Functions deploys
were backfilled onto `6319050` on 2026-10-31.

`LOL_ALLOW_PROD_EDIT=1` overrides the git hooks for a genuine emergency hotfix. The Claude Code
hook has no override on purpose: the human can bypass, the agent cannot.

Known gap, stated honestly: `staging` has no `pre-push` content check — its sources are many
short-lived feature branches, so there is nothing single to compare against. `pre-commit` is the
real guard there, and a commit made with the override, or in a clone that never set
`core.hooksPath`, will still push.

The dated branches exist because every environment change used to invent a new one. That cost real
time: `live-staging-august-24-2026` and `live-prod-staging-august-25-2026` silently drifted 14
commits apart, and neither name said what either environment was running.

`cloudbuild.web.yaml` defaults to `lights-out-league-prod` Artifact Registry (`us-west1`) via the
`lol-build` service account. It takes `_REGISTRY_PATH` / `_BUILD_SA` substitutions so staging builds
reuse the same config against `formula-fantasy-staging`. `cloudbuild.api.yaml` builds the retired
REST API and is not in either serving path.

**Never put a credential in `functions/.env.<project>`.** `firebase deploy --only functions` injects
those files as *plaintext* function config, readable by any project viewer. Email credentials belong
in Secret Manager, bound to `sendAuthCode` and `sendPasswordResetLink` only. `deploy-staging.sh` no
longer binds them out of band — it once did, via `gcloud run services update --set-secrets`, which
turned out to be a trap (see below). It now reads each function's serving revision *after* the deploy
and fails if a credential is served as plaintext or a declared secret did not attach.

**Email secrets are declared in code, and must not be bound out of band.** `functions/email-secrets.js`
maps each project to its Secret Manager names and `functions/index.js` passes them as `secrets:` on
`sendAuthCode` / `sendPasswordResetLink`, so `firebase deploy` binds them itself. `formula-fantasy-1`
is deliberately unlisted — it still holds the credential as plaintext config, and falls back to
reading `EMAIL_USER` / `EMAIL_PASS` from the environment so an emergency deploy there is not blocked.

**The Functions runtime identity is declared in code too.** `functions/runtime-service-account.js`
maps each project to a dedicated least-privilege service account and `functions/index.js` applies it
via `setGlobalOptions({ serviceAccount })`, so every function runs as that identity instead of the
default Compute Engine SA. `deploy-staging.sh` resolves the expected account for the target project
and fails *before* the deploy if it is unset or the account does not exist in the project.

Two commands are traps, both learned the hard way:

- **`gcloud run services update --set-secrets`** writes the Cloud Run service behind the Cloud
  Functions v2 API's back and blanks the function's GCF record. After that, `firebase deploy --only
  functions` silently stops rebuilding that function. From 2026-08-26 to 2026-08-30 both email
  functions were in that state — five of seven functions rebuilt on every deploy and these two never
  did, while the deploy reported success.
- **`gcloud functions deploy`** re-uploads the *current directory* as the function's source. Run from
  the repo root on 2026-08-26 it shipped the whole repo (414 KB rather than ~45 KB); the root
  `package.json` has no `main`, so the Node buildpack looked for `function.js`, found nothing, and
  both email builds failed while the Firebase CLI still exited 0.

`deploy-staging.sh` fails on both fingerprints: a build failure inside the deploy's window, and any
function reporting `ACTIVE` with no `serviceConfig.revision`.

Because `defineSecret` pins the secret *version* current at deploy time, rotating a credential
requires a redeploy — adding a version alone changes nothing. `scripts/rotate-staging-email-secret.sh`
does that redeploy.

## Agents

One review agent and one release skill ship in the `lol-agents` plugin (`../lol-plugins`), so they
load on every branch and worktree. Neither signs a gate. The verifier does not edit files or deploy;
its report is evidence for the person who signs `local-verified`, and a PASS is never a gate.

| Agent or skill | Use when | It returns |
|---|---|---|
| `lol-agents:change-verifier` | Before any feature branch merges into `staging` | The checks the changed files require, each with its output, and `PASS`, `FAIL` or `INCOMPLETE` |
| `lol-agents:release-staging` (skill, `/release-staging <branch>`) | Releasing a merge-ready feature branch to staging, or resuming one that stopped part-way | A checked staging deploy and a handover of `ready`, `blocked` or `failed`, after stopping at every gate, push and deploy for the user |

- Relay every failing check with its output and every `not_checked` item to the user in full.
- `INCOMPLETE` means part of the change has no local check. Name those parts when asking the user to
  test locally.
- The map from changed paths to checks is `plugins/lol-agents/scripts/checks-for-diff.mjs`. A new
  top-level directory or test suite needs a rule there, or the verifier reports it as unmapped.
- A defect that reaches staging or production after a PASS becomes a new case in
  `plugins/lol-agents/evals/` before its fix merges.
- The conductor is staging only and never retries a deploy or runs a rollback the user did not
  pick. On `failed` it shows the rollback options; deploying the same tip again is the user's call.
- There is no design-review agent. One was tried and dropped by the 2026-11-26 baseline, because a
  plain session reviewed UI changes against `DESIGN.md` as well; it was removed in plugin 0.2.0.

## Layout

- `App.tsx` (~1000 lines) — page state machine and most app wiring.
- `routes.ts` — URL ↔ Page mapping. Six canonical surfaces plus aliases that resolve to the
  surface which absorbed them, and a separate redirect table for retired URLs.
- `components/` — 35 top-level `.tsx` files plus 83 more across `admin/`, `league/`, `picks/`,
  `profile/`, `showcase/`, `standings/`, `ui/`, and `icons/`. The largest top-level files are
  `SchedulePage`, `DatabaseManagerPage`, `LeaderboardPage`, `AuthScreen`, and `PicksForm`.
- `services/` — `firebase` (SDK init: `auth`, `db`, `functions`, from root `firebaseConfig.ts`),
  `firestoreService` (direct Firestore), `callableService` (Functions callables), `apiService`
  (**retired**: its REST API is deleted and `VITE_API_BASE_URL` is set nowhere, so every export
  takes its fallback), `scoringService`, `seasonConfig`, `validation`.
- `functions/` — Gen 2 Functions package, Node 22. `deploy-targets.js` is the list of record:
  the two triggers (`updateLeaderboardOnResults`, `updateLeaderboardOnCancellation`); ten
  `CALLABLES` — `manualLeaderboardSync`, `sendAuthCode`, `verifyAuthCode`, `validateInvitationCode`,
  `sendPasswordResetLink`, and since the pen-test work `registerMember`, `submitPicks`,
  `createInvitationCodes`, `setAdminRole`, `purgeMember` (see Security model); plus five
  admin-only season callables (`SEASON_CALLABLES` in `deploy-targets.js`): `concludeSeason`,
  `archiveSeason`, `backupLeague`, `startNewSeason`, `openSeason`. Their logic lives in
  `functions/season-ops/`. Staging and the portal host them (the portal since 2026-11-12).
  Their 540s/512MiB limits are declared once, in `LONG_RUNNING`, read by both `index.js` and
  `deploy-portal.sh`.
- `hooks/`, `contexts/` (`SeasonContext`, `ThemeContext`, `ToastContext`), `utils/`, `styles/`.
- Scripts: `deploy-staging.sh`, `deploy-production.sh`, `promote-production.sh`, `deploy-portal.sh`,
  `deploy-data-plane.sh`, `deploy-prod-rules.sh` at the root; `scripts/` holds `release-gates.sh`, `release-work-items.mjs`,
  `portal-rollback.sh`, `rotate-staging-email-secret.sh`, and `bundle-audit.sh`. The prod-staging pair was deleted 2026-09-29.

**The scoring engine is implemented twice** — `services/scoringService.ts` (client) and
`functions/scoring.js` (server, moved out of `functions/index.js` in the 2026-12-09 release)
implement the same math independently. A scoring rule change must land in both or the two will
disagree; `services/scoringParity.test.ts` holds them to identical results. See
`SCORING_AUDIT_LOGIC.md`.

**The season lives in Firestore, not in code.** `season_config/current` holds the active season id,
label, lifecycle status (`active` → `concluded` → `archived` → `setup` → `active`) and
`scoredEventIds`, the one list of events either engine scores. The calendar is
`app_state/season_calendar`. Both are seeded from `functions/scripts/data/season-<year>.json` by
`functions/scripts/seed-season.js`; there is no `EVENTS` or `CURRENT_SEASON` constant any more.
Finished seasons are copied to `season_archives/{seasonId}` (read-only to every client, admins
included), with `career_stats/{uid}` derived from them and each lifecycle step recorded in
`season_ops/{seasonId}`. Season Control (admin) drives the lifecycle through the callables above.

## Security model (staging; production with `[SEC-20]`)

The pen-test hardening (`[SEC-00]`) is on `staging` and not yet on `prod`. Production still runs the
older model until the post-test release.

- **Admin authority is the `admin` custom claim.** Rules' `isAdmin()` reads
  `request.auth.token.admin` and also requires the `users/{uid}.isAdmin` mirror, and so does
  `requireAdmin` in the callables, so a removed admin loses both at once (`[SEC-30]`, `[SEC-36]`).
  `requireAdmin` is async: a call site without `await` would let every caller in. The `setAdminRole`
  callable sets both, claim first, revokes the session's refresh tokens on a removal, and refuses
  to let an admin remove their own role. An account with the claim but not the mirror is not an
  admin to either. The one-time
  move from the field to the claim is `functions/scripts/bootstrap-admin-claims.js`: staging only,
  a dry run by default, and `--apply --grant <uid,...>` with the genuine admins named by hand, since
  the field it reads was forgeable.
- **The browser no longer writes these; a callable does.** `registerMember` creates the Auth user,
  `users` and `public_users` and consumes the invite in one transaction.
  `submitPicks` writes a member's own lineup after checking membership, the lock, class quotas and
  entities, and
  stamps `submittedAt` / `submittedBy`; admins edit another member's picks directly from Admin >
  Users, logged as `admin_pick_override`. `createInvitationCodes` generates codes with
  `crypto.randomInt`. `setAdminRole` as above. `purgeMember` deletes a member's Auth account, then
  their live records in one transaction, and refuses admins and the caller (`[M-3]`).
- **Reads need a member.** `isMember()` is signed in *and* `users/{uid}` exists; picks, standings,
  app state and archives require it. Only `app_state/maintenance` is world-readable.
- **App Check is on for every staging callable** (`[SEC-06]`), and for Firestore from about
  2027-01-05 (`lol-docs` console runbook, item 7b). Production has none until `[SEC-20]`:
  `functions/app-check.js` holds the setting per project. Local dev and scripts need a debug token.
- **Mail is limited three ways** (`[SEC-22]`): per IP, per address (`functions/mail-limits.js`), and
  200 a day for the project. An accepted password reset takes at least 4 seconds, so its timing does
  not show whether the address has an account.
- **Staging identities** (`[SEC-11]`): the web service runs as `lol-web-runtime` with no roles, web
  images build as `lol-build`, and functions run as `lol-functions-runtime`. The default compute
  account only builds functions and must not get `roles/editor` back.
- **Security probe.** `scripts/security-probe.mjs` tries every write a member or an anonymous
  caller must not make and passes when each is refused. Staging only, with no override. Run it after
  any staging deploy that changes `firestore.rules` or `functions/`; credentials go in the
  gitignored `.env.probe.local`, `--list` shows the cases, and it exits 1 on any FAIL, ERROR or
  LEFTOVER write.
- **Tester pack:** `../lol-docs/documentation/pen-test-scope-and-rules-of-engagement.md`,
  `pen-test-data-model.md` and `pen-test-console-runbook.md`. Every console toggle, gcloud command
  and probe run is logged in `../worklog/pen-test-readiness.md`.

## Conventions

- **Commits:** conventional and scoped, matching the existing log — `feat(api):`,
  `chore(functions):`, `docs(design):`, `fix(ui):`.
- **Work-item trailer:** when a commit closes or advances a tracked item, end the message with
  `Refs: [M-8]` (several are fine: `Refs: [C-1], [C-2]`). IDs come from the Notion **🏁 Lights Out League** work-item tracker; its
  IDs and workspace are recorded only in `../CLAUDE.md`. `.githooks/commit-msg` hints when it is missing but **never blocks** — a
  commit with no work item is normal. Silence it with `LOL_SKIP_REFS_HINT=1`.

  This is worth the keystrokes: as of 2026-08-30 not one commit in the history carried an ID, so
  reconciling the tracker meant recovering each fixing commit by pickaxe —
  `git log -S'<code signature>' -- <path>`. That works but is slow and misses fixes that arrived
  incidentally. `[M-2]` was fixed inside an unrelated `getFormLocks` refactor and sat open in the
  tracker for three months as a result. When closing an item, record the SHA and subject on it,
  and derive its environment with `git branch --contains <sha>`.
- **Theming:** the app ships dark (default) and light, switched by `data-theme` on `<html>`.
  Tailwind v4 compiles token classes to `var()` references, so `styles/theme.css` flips the
  brand tokens under `:root[data-theme="light"]` and components need no changes. **The token
  names are roles, not colors** — `text-pure-white` renders near-black on light. Two rules
  follow: text on a saturated fill uses `text-on-primary` (the one ink that never flips), and a
  component that must stay dark in both themes puts `data-theme="dark"` on its root, as
  `RedFlagScreen`, `EasterEgg` and `Toast` do. An absent preference resolves to **dark**, never
  to the OS. See the Themes section of `DESIGN.md`.
- **Design:** `DESIGN.md` is the authority, and it is detailed — read it before any UI work.
  Near-black canvas `#0A0A0A`, Rosso Corsa `#DA291C` used sparingly, translucent tiles on dark
  (`bg-accent-gray/40` + hairline border + blur, never opaque cards), Exo 2, headings
  `font-black uppercase italic`, tabular numerals for any figure compared vertically. The four
  scoring category colors — GP red, Qualifying blue, Sprint yellow, Fastest Lap purple — are the
  system's most load-bearing convention. Never improvise them.
- **Env files:** `.env.production`, `.env.staging`, and `.env.prod-staging` are *intentionally
  versioned* and hold public Firebase web config only. Every other `.env*` is gitignored. Never
  put a secret in the versioned three.

## Where the docs are

Authoritative and current, in `../lol-docs/`:

- `PROD_MIGRATION_SUMMARY.md` — migration state, project inventory, the boundary. Start here, but
  note it is a 2026-08-24 snapshot: it predates the 2026-08-25 prod-Firebase repoint of
  prod-staging and the 2026-08-29 Functions runtime-SA work, both already reflected in this file.
- `PROD_MIGRATION_SESSION_HANDOFF_2026-08-24.md` — detailed handoff.
- `STAGING_ENVIRONMENT_SUMMARY.md` — staging inventory.
- `F1_STAGING_PROGRESS.md` — staging build-out progress log.
- `documentation/production-cutover-readiness-runbook.md` — the cutover procedure.
- `documentation/release-and-promotion-sop.md` — **current (2026-09-29)**: the `feature` → `staging` →
  `prod` → candidate → promote release procedure, plus the Functions stage.
- `documentation/running-lights-out-league-locally.md` — local dev (with the caveat noted under
  Environment modes above).
- `documentation/deploying-lights-out-league-from-macbook.md` — operator deploy walkthrough.
- `documentation/prod-staging-write-tests.md` — manual write-path tests, written pre-cutover; still
  apply to a production candidate URL.
- `documentation/carolinaminted-net-domain-sop.md` — domain/DNS.
- `regression/` — standings-diff regression harness (`verify.sh` against a captured baseline).
- `documentation/pen-test-scope-and-rules-of-engagement.md`, `pen-test-data-model.md`,
  `pen-test-console-runbook.md` — the gray-box pen test (`[SEC-00]`); see Security model above.

In-repo docs (`ADMIN_GUIDE.md`, `PLAYER_GUIDE.md`, `FUNCTION_GUIDE.md`, `SCORING_AUDIT_LOGIC.md`,
`DEPLOYMENT_GUIDE.md`) date to 2026-08-17 and predate both the staging build-out and the
migration — useful for domain logic, unreliable for infrastructure. `FIREBASE_SETUP.md` is an
empty stub. `lol-staging-environment-plan.md` and `docs/prod-cloudrun-baseline.yaml` cover the
staging design and the captured production baseline.

## Known open work

**Season rollover is in production since 2026-11-12** (`1c32b0a`; tracked as `[ROLL-xx]` in the
Lights Out League tracker). Production serves the season rules, `season_config/current` and
`app_state/season_calendar` are seeded for 2026, both Functions deployments read them, and the portal
hosts the five season callables. The 2026 season is closed: production is `archived`, with a backup
newer than the archive, so Start new season is the next lifecycle step. Records:
`../worklog/november-2026-release.md`, `../worklog/season-rollover.md`.

- **`[ROLL-20]` is live** (portal from `212454d`, 2026-12-01): `archiveSeason` archives the March
  2026 leftover `app_state/survival_config`, so Archive no longer refuses.
- **`[ROLL-06]` season close is done.** Conclude and Archive ran on 2026-12-06. A post-race penalty
  swapped Abu Dhabi P4 and P5 that evening, so Archive was re-run on 2026-12-09 (UTC) and Take backup
  followed: the first production run of the portal service account's cross-project export grant, and
  it succeeded.
- **A results edit after Archive leaves the archive stale.** The scoring trigger still re-scores the
  live standings, but `season_archives/{seasonId}` and `career_stats` only change when Archive is
  re-run, and a backup must follow it. Conclude cannot re-run, so `season_config/current.finalPodium`
  (the Home banner) keeps the points Conclude stored.
- **`[ROLL-07]` 2027 start, Jan–Feb.** Start new season, `seed-season.js --calendar-only`, the
  schedule paste, Open season. The `[ROLL-21]`, `[ROLL-22]` and `[ROLL-23]` fixes must ship before it.
- **`[ROLL-19]` Hall of Fame v2 is live** (web, portal and data plane from `5234ba9`, 2026-12-09),
  shipped ahead of `[ROLL-07]`. Archive was re-run on 2026 at 2026-12-09T21:09Z, the
  first run of the changed Archive code against a real Firestore, and Take backup followed.
  `season_archives/2026` now carries `p22Award` and all 41 `career_stats` documents carry `p22Awards`.
- **Pick trends are live** (`[H-3]`, `5234ba9`). The server writes `app_state/pick_trends` on every
  scoring run and the Popular view reads it. Recalculate scores created it in production on
  2026-12-09.
- **The code freeze (Nov 20 until `[ROLL-06]`) is over.** The parked post-season branches can merge
  into `staging` again.
- **Production no longer serves Survival rules.** The 2026-11-12 rules deploy removed the
  `survival_picks` and `survival_standings` rules, which existed only in the live ruleset. The data
  is untouched. Podium Survival (parked for 2027) must bring its own rules.
- **Firing the results trigger on purpose** (the post-deploy check in `deploy-data-plane.sh`): use
  Delete results on a race with no results. The results form refuses partial saves. Once a season is
  complete no such race exists, and Delete results on a scored race erases real results: skip the
  step. That was the case on 2026-12-09, so the triggers deployed from `5234ba9` had not fired when
  this was written.
