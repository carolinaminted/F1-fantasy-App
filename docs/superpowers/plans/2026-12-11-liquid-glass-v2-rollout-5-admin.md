# Liquid Glass v2 Rollout, Batch 5 (Admin) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert every admin page to the v2 material and to Open: the tile menu and the nine tools of `ADMIN_TOOLS` (Race results with `ResultsForm` and its two portals, Members with the admin member view and its `ProfilePage` and `PenaltyManager`, Scoring, Drivers & Teams, Schedule, Invite codes, Database, Announcements, Season Control), and the shared pieces they use (`DataTable`, `EventSelector`, the confirm dialog, the unsaved-changes banner, `Toggle`, `SelectorCard`). Alerts get the nested tone tint the earlier batches deferred, with a contrast model; batch 4's final review's small carry-overs go in first. The admin engine stays off.

**Architecture:** Each admin page wraps itself in `PageShell glassV2 bare` with the classes its root `div` had, so the scope sits on the page as on every member page; `ResultsForm`'s two portals each get a `PageShell glassV2 bare` of their own, because a portal leaves the page's subtree. `GlassEngineProvider` stays off on `/admin`, so the lens mode admin's `StatTile`s take inside the scope draws the Crystal look and nothing bends; no admin page gets a frame-rate check. Alerts take `alertTone` (`components/ui/tokens.ts`): the tone's hue as the edge and as a tint beneath the material, `glass` at 0.12 when nested and `glass-raised` at the Banner's 0.24 on the page, held to 4.5:1 by a new contrast test. Inside a tile or a modal, a group of controls is a hairline box rather than glass, so no glass sits three deep. Hand-rolled fills become glass pills, lifted rows, documented chip tints, hairlines or nothing; dead focus classes go so the global outline shows. Verification: `si-contrast.sh` fails a run that says `ok:false`; `signed-in.mjs` signs in as the E2E admin under `SI_ROLE=admin` and clicks tabs, rows and cards; preview mocks render the real `ResultsForm` and the admin's view of a `ProfilePage` over fixed data.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4 (`@utility`), `node --test` with `--experimental-transform-types`, Chrome for Testing from the Playwright cache, `playwright-core` from the E2E worktree.

**Spec:** `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md` (sections 1–4, the "Admin (about 33)" and "Shared" inventory lines, section 1's `ResultsForm` portal, section 2's tone panels, section 3's "Admin keeps the engine off", the out-of-scope list) and `docs/superpowers/specs/2026-12-10-open-glass-mode-design.md` (sections 2 and 5). Read both first. `docs/superpowers/plans/2026-12-11-liquid-glass-v2-rollout-4-profile-league-auth.md` set the pattern this plan follows; `DESIGN.md` `### v2 rollout` is the current rulebook. Batch 4's record (`.superpowers/sdd/2026-12-11-liquid-glass-v2-rollout-4-profile-league-auth/progress.md`, rulings R1–R17, and `final-review.md`) sets the precedents used here: alerts are nested glass that never pulse; hover never fills a row or a menu item; inks follow the theme; a clickable `glass-pill` pairs with `glass-interactive`. The inventory's line numbers (`PicksForm.tsx:751`, `DatabaseManagerPage.tsx:554, 617`, `DataTable.tsx:75-76`, `EventSelector.tsx:151`) predate later commits; every step below quotes the current text at `da76fe0`. Tracker item `[GLASS-23]` carries batch 4's comment (`PenaltyManager`, the admin member view, the nested tint).

## Global Constraints

- Work on branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`, from `da76fe0`. Never commit on `staging` or `prod`. Do not merge, push to `staging`, or deploy.
- Every commit message ends with `Refs: [GLASS-23]`, then a blank line, then `Co-Authored-By: <model name> <noreply@anthropic.com>` naming the model that writes the commit. The heredocs below hold the placeholder line `Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>`: replace it with that model's name before committing. A hook refuses a commit without `Refs:`.
- `git add` names exact paths, never `-A` or `.`. Never commit `dev-preview.html` or `dev-preview.tsx` (the user's running preview owns them). Typecheck with `.superpowers/glass-v2/lint.sh`, which runs `npm run lint` when no `dev-preview.*` is present and excludes it otherwise. If the user's preview holds port 5199, do not stop it; `run-preview.sh` backs up and restores the root `dev-preview.*` files around its own run.
- Run the app only with `--mode staging`, on port 5198; the preview runs on 5199. Never touch production. `signed-in.mjs` and `signed-out.mjs` abort every production request and every write, whichever account signs in; reads pass.
- Sign in at most twice in this batch (Task 8), at least 15 minutes apart, both as the E2E admin (`SI_ROLE=admin`). The member account is not used (decision 16). Firebase throttles repeated password sign-ins per account; on `TOO_MANY_ATTEMPTS_TRY_LATER`, stop and report. `signed-out.mjs` never signs in.
- The test gate is the `# fail 0` line, never the pipeline's exit status (batch 4 R4). `node scripts/check-glass-chunk.mjs` reads `dist/`, so it runs after `npm run build -- --mode staging` (batch 4 R3).
- The Bash tool's shell is zsh, which does not split an unquoted `$VAR` into words: the commands below name files one by one.
- `utils/glassContrast.test.ts` parses `styles/glass.css` as text. This batch does not edit `styles/glass.css`. If a later fix must, keep every colour a literal `rgba(r, g, b, a)` or `#RRGGBB`, keep each scoped selector exactly as the test spells it, keep every Clear-scoped selector paired with its Open twin, and keep the v2 blocks after every v1 block.
- A glass utility never sets `position` and never uses `::before` or `::after`. `g-surface` and `g-wash` are plain classes, never utilities.
- Never put a `bg-*`, `ring-*`, border-colour or shadow class on a glass element: the material's shorthands are emitted later and win. Accents on glass go inline (`style`); a class with `!` (the P22 confirmation's `border-yellow-500!`) is the one form that wins, and none is added. A tone tint on an element that is not glass (a chip, a lock button, a hairline box) is a class, as `TONE_THEME`'s are.
- A structural surface (a tile, a card, a sub-panel that holds no controls) carries `g-surface`. A control (button, input, select, chip, pill, menu), a lifted row or card, a modal, a sheet, an alert and a hairline box never does.
- Nothing glass sits three deep: inside a tile or a modal, a group of controls is a hairline box (`rounded-2xl border border-pure-white/10`), so its controls are the second level the contrast model covers (decision 5). Floating menus (the race menu, the rule-set menu) keep the glass they have.
- Do not add `glass-interactive` to a see-through card by hand: the hover sheen (`--g-sheen`) is outside the contrast model. The tiles that already take it from `Tile onClick` keep it (decision 10).
- Nothing imports `components/liquid-glass/engine`, `glass-lens` or `glass-layer` directly; `node scripts/check-glass-chunk.mjs` must print ok. No admin page mounts or loads the engine.
- Read text reaches 4.5:1 over every orb's peak in all six combinations (dark/light × Clear/Frosted/Open). Tune in this order: lower `saturate()`, then the ink, then the tint. No new colour values: the alert tint is the existing `BANNER_TINT` hues at existing alphas (decision 3).
- After this batch only the shell and the dev gallery render without `data-glass-v2`. Prove the preview's v1 views unchanged with `v1-same.sh` (batch 4's rule: a `DIFFERENT` counts only if it repeats).
- Comments explain a non-obvious why, never what. Create no new `.md` files except this plan.

## Decisions this plan makes

Each is reported to the user at the Task 8 review.

1. **Every admin page takes the scope at its own root.** The tile menu (`AdminPage`) and the nine tools wrap themselves in `PageShell glassV2 bare` with the classes their root `div` had; Members does it on both of its roots (the list and the member view). App's admin routing is shell and is not touched: a wrapper there would also break the locked tools' `h-full` chain. `ResultsForm`'s two portals each take a `PageShell glassV2 bare` of their own (rollout spec, section 1).
2. **Admin keeps the engine off.** `GlassEngineProvider` is false on admin and `GlassLayerSlot` returns nothing under `/admin`, so the six `StatTile`s (the admin home's and the codes page's) and the member view's `ProfilePage` lens tiles show the Crystal look and nothing bends. No admin page gets the frame-rate check, and `b5-admin.json` marks none for it.
3. **The nested tone tint.** An alert carries its tone's `BANNER_TINT` hue as its edge (0.5, as today) and as a tint beneath the material, through `alertTone(tone, onPage)`: nested in a tile, a modal or a sheet it is `glass` at `ALERT_TINT_ALPHA` 0.12, the alpha `pickOption` tints a team with; on the page it is `glass-raised` at `BANNER_TINT_ALPHA` 0.24, as a `Banner` is. A `Banner` keeps 0.24 wherever it sits. No new colour value. The new test (16 cases, 247 → 263) holds body, muted and the tone's own ink over all three in dark and light, Clear and Frosted; Open's field is no stronger than the v2 field, so Open is covered as the other models are. Measured while writing this plan: the nested alert's worst is 4.51:1 (light Clear, the info and danger tone inks); 0.16 fails at 4.40; a nested `Banner`'s worst is 7.12; the on-page alert's is 6.98. The five alerts batches 3 and 4 left with only an edge (the lineup review's three callouts, the history's Score Adjustment, sign-up's Access Blocked) take it, and so does the Race cancelled panel, which stays a surface with its schedule edge (batch 2 decision 8) and gains the tint beneath.
4. **What is an alert on the admin pages:** Delete the results (Race results), Permanent actions (the member view; on the page, so `glass-raised`), "Being held for" (a code's modal), the two live announcements, and the database editor's syntax error. Not alerts: the Penalty Tribunal (`PenaltyManager`), which holds two fields and two buttons and so is a hairline box with the danger tone as its hairline (decision 5), and Cancel this race, a hairline box beside the delete alert, so the reversible action and the permanent one stay toned apart.
5. **No glass sits three deep.** Inside a tile or a modal, a group of controls is a hairline box, not glass: `ResultsForm`'s session section, accordion bodies and six slot groups; Cancel this race; the member view's two account groups and five pick groups; the schedule editor's two time groups (the race's keeps a red hairline); the Penalty Tribunal. Their pills, selects and slot cards are then the second level, which the nested model covers. The database editor's body is nested glass (rollout spec, section 2), so its copy button becomes a plain icon button.
6. **The race menu changes on member pages too.** `EventSelector` is the race menu in the Race modal's header and the Picks header, both already v2. Its rows become one glass list (`listRowClass`: the chosen race lifted, the rest plain rows with hairlines), its filter selects with `glass-lens`, and its trigger shows the global focus outline. Task 8 shoots both member menus in the preview.
7. **Hover never fills.** `DataTable` rows (members, drivers and teams, codes), the rule-set menu's rows and the database's rows lose their hover fills and gain no other cue (the pointer stays). The race menu's place line brightens on hover. `DESIGN.md` names the rows with no cue, beside batch 4's history and usage rows and League pills; Scoring's points grids lose their hover wash.
8. **Focus shows.** Every glass field and select on the admin pages, the penalty fields, the profile edit form's fields, the race menu's trigger and the three sign-in password eye toggles drop `focus:outline-none` and the focus border and ring classes the material overrode, as `ba8f99e` did for the sign-in fields, so the global `:focus-visible` outline shows. About 35 lines.
9. **`SelectorCard` is the pick sheet's option card.** A team colour is a tint beneath the glass and its edge, and the slot's driver is lifted (`pickOption`). In the driver picker that is the current choice; in the results groups every filled slot is lifted, as each holds its slot's driver.
10. **Clickable see-through tiles stay.** The admin home's tool tiles and the schedule's race cards keep `Tile onClick`, which adds `glass-interactive`, as the Gap Ladder's rows have since batch 1. The sheen stays outside the contrast model; `[GLASS-24]` carries it.
11. **Season Control's next step glows.** Inside a v2 scope `Tile glow` renders its ring (`--g-glow`), so the next lifecycle step gets Home's red ring now rather than at promotion (rollout spec, section 5). Its Run buttons take `text-on-primary`: `text-pure-white` turned near-black on red in light (about 3.3:1).
12. **Thirteen entries wait for promotion.** `ui/Banner.tsx`'s five (its v1 path serves the shell's announcement banners; the preview's `v1-banners` shots pin it), `LoadingSkeleton.tsx`'s two (`Skeleton`'s v1 branch is the `glassV2` gate promotion deletes; `Bar` is `AppSkeleton`'s, which is shell), `App.tsx`'s five and `SessionWarningModal.tsx`'s one (shell). The allowlist goes 55 → 13; batch 5 removes all 42 admin and shared entries.
13. **One secondary pill.** `SECONDARY_PILL` in `tokens.ts` replaces the three copies batch 4 left (League's back button, the Hall's buttons, the Hall tile's Open) and adds `glass-interactive` to them; it also takes the two v1 outlines batch 4's final review found (Home's Hall of Fame button, the profile edit form's Cancel) and admin's Cancel and Close buttons. On the signed-off member pages that is a visible change only for those last two.
14. **Inks follow the theme on admin.** Read text in red, green, amber or indigo takes the tone inks; Fastest Lap's purple and the Sprint yellow take the category inks; icons and glyphs keep `primary-red`. The two amber actions (the confirm dialog's warning button, the P22 confirmation's Proceed) pin themselves dark, so `text-carbon-black`, the canvas token, stays near-black on amber: it was near-white on amber in light (about 2.1:1), and the P22 action's white was about 2.9:1 in both themes. Muted text at reduced opacity (`/40`, `/50`, `/70`, `opacity-80`) goes to the plain muted ink, the floor for read text.
15. **Badges are chips.** The database's status badges, the Racing/Retired toggle, Scoring's Active badges and the results form's Cancelled/Locked badges take `TONE_THEME`'s documented chip tints or `Chip`; the lock button takes the same tints.
16. **Sign-ins: the admin only.** One admin run covers the 23 admin page states; a second only if Steps 5–6 need it. The member pages Tasks 2–3 change are shot in the preview, the sign-in screen signed out, so the member account is not used.
17. **Staging cannot show some states.** Its 2027 calendar is unscored and its members' history is unknown, so preview mocks render the real `ResultsForm` (entered results, a sprint weekend, a cancelled race, the driver picker, the P22 confirmation) and the admin's view of a `ProfilePage` (the Penalty Tribunal under a penalised race).
18. **Harness:** `si-contrast.sh` fails a run that says `ok:false`; `signed-in.mjs` takes `SI_ROLE=admin` and click lists with `tab:` and `css:`; `preview-shots.mjs` takes `css:`.
19. **The dev gallery stays v1.** `/dev/ui` is admin-only but is no page anyone works in (`routes.ts` keeps it out of the `Page` union); it shows the shared pieces' changes in v1 until promotion deletes v1.

## Answers from the plan review (2026-12-11)

The user answered at the plan review, before Task 1:

1. **One batch.** Tasks 1–8 run as one batch with one close and one review.
2. **The nested alert tint is 0.12** (`ALERT_TINT_ALPHA`), as decision 3 says.
3. **Hairline boxes are accepted** (decision 5), a recorded departure from the rollout spec's section 2 rule that sub-panels inside a tile use `glass`.
4. **Both member-page changes are accepted:** the race menu as one glass list (decision 6), and `SECONDARY_PILL` on the signed-off pages (decision 13).
5. **Season Control's glow stays** (decision 11).

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `.superpowers/glass-v2/*` (gitignored) | `si-contrast.sh`, `signed-in.mjs`, `preview-shots.mjs`, `preview.tsx` (fixed and extended); `b5-preview.json`, `b5-member.json`, `b5-auth.json`, `b5-admin.json`; shots under `b5/` | 1, 8 |
| `components/ui/tokens.ts`, `utils/glassContrast.test.ts` | `alertTone`, `ALERT_TINT_ALPHA`, `SECONDARY_PILL`; the alert model | 2 |
| `components/picks/LineupReview.tsx`, `components/profile/HistoryList.tsx`, `components/AuthScreen.tsx`, `components/SchedulePage.tsx` | The five alerts and the cancelled panel take the tint; the history pills, the eye toggles | 2 |
| `components/LeagueHubPage.tsx`, `components/league/HallOfFame.tsx`, `components/league/HallOfFameTile.tsx`, `components/ChampionHero.tsx`, `components/profile/EditProfileForm.tsx` | The secondary pill; the edit form's focus | 2 |
| `components/ui/EventSelector.tsx`, `components/ui/DataTable.tsx`, `components/admin/{ConfirmModal,useUnsavedChanges,Toggle}.tsx` | The shared pieces | 3 |
| `components/ResultsManagerPage.tsx`, `components/ResultsForm.tsx`, `components/PicksForm.tsx` | Race results, the portals, `SelectorCard` | 4 |
| `components/ManageUsersPage.tsx`, `components/AdminUserProfileView.tsx`, `components/profile/PenaltyManager.tsx`, `components/ProfilePage.tsx` | Members | 5 |
| `components/AdminPage.tsx`, `components/admin/SeasonControlPage.tsx`, `components/{ScoringSettingsPage,ManageEntitiesPage,ManageSchedulePage,AdminInvitationPage}.tsx` | The admin home and four tools | 6 |
| `components/DatabaseManagerPage.tsx`, `components/AdminAnnouncementsPage.tsx` | The last two tools | 7 |
| `utils/glassSweep.test.ts` | 42 entries out (55 → 55 → 50 → 36 → 34 → 24 → 13) | 3–7 |
| `DESIGN.md` | The v2 rollout note, Themes, `DataTable` | 8 |

Allowlist arithmetic: 55 entries now, 67 lines matched. Task 2 removes none → 55. Task 3 removes five (`ui/EventSelector.tsx` one, `ui/DataTable.tsx` two, `admin/ConfirmModal.tsx` one, `admin/useUnsavedChanges.tsx` one) → 50. Task 4 removes fourteen (`ResultsForm.tsx` eleven, `ResultsManagerPage.tsx` two, `PicksForm.tsx` one) → 36. Task 5 removes two (`AdminUserProfileView.tsx`) → 34. Task 6 removes ten (`ScoringSettingsPage.tsx` three, `ManageEntitiesPage.tsx` two, `ManageSchedulePage.tsx` four, `AdminInvitationPage.tsx` one) → 24. Task 7 removes eleven (`DatabaseManagerPage.tsx` nine, `AdminAnnouncementsPage.tsx` two) → 13 (decision 12). The test count goes 247 → 263 in Task 2 (the alert model's 16 cases) and stays there; the sweep's own tests enforce every entry removed.

Every old string below was checked against `da76fe0` while this plan was written: each occurs exactly as many times as its step says (once unless a step says otherwise), and Tasks 2–7 applied in order to a copy of `da76fe0` typecheck, pass 263 tests with the allowlist at 13, build for staging and pass `check-glass-chunk`.

---

### Task 1: Verification tools

Tracker: `[GLASS-23]`. Nothing in this task is committed: every file lives under `.superpowers/glass-v2/`, which is gitignored.

**Files:**
- Modify (gitignored): `.superpowers/glass-v2/si-contrast.sh`, `.superpowers/glass-v2/signed-in.mjs`, `.superpowers/glass-v2/preview-shots.mjs`, `.superpowers/glass-v2/preview.tsx`
- Create (gitignored): `.superpowers/glass-v2/b5-preview.json`, `.superpowers/glass-v2/b5-member.json`, `.superpowers/glass-v2/b5-auth.json`, `.superpowers/glass-v2/b5-admin.json`

**Interfaces:**
- Consumes: `run-preview.sh <command…>`, `preview-shots.mjs <outdir> <cases.json>` (with `PREVIEW_V2=1` the preview's root is `PageShell glassV2`), `signed-out.mjs <outdir> <cases.json>`, `signed-in.mjs <outdir> <pages.json>`, `lint.sh`, `v1-same.sh <outdir>` (batch 4's rule stands: its flap was real, so a `DIFFERENT` counts only if the same line differs on a rerun).
- Produces: `si-contrast.sh` that also fails a run whose `result.json` says `"ok": false` (batch 4 Task 1 minor: an aborted run's partial set could pass); `signed-in.mjs` that signs in as the E2E admin under `SI_ROLE=admin` and takes a list of clicks, where `tab:<regex>` clicks a tab and `css:<selector>` the first element it matches; `preview-shots.mjs` with the same `css:` prefix; the preview's `?results=gp|sprint|cancelled` and `?profile=admin`.

- [ ] **Step 1: `si-contrast.sh` fails a run that says `ok:false`**

In `.superpowers/glass-v2/si-contrast.sh`, replace

```bash
# "<shot> <probe> <worst>"; exit 1 if any worst is under 4.5:1, if the run recorded a failure (its failed list), if a
```

with

```bash
# "<shot> <probe> <worst>"; exit 1 if any worst is under 4.5:1, if the run recorded a failure (its failed list) or
# says "ok": false (an abort leaves a partial set that would otherwise pass; batch 4 Task 1 review), if a
```

replace

```bash
  for (const f of r.failed ?? []) console.log(`F\t${f.name ?? f}\t${String(f.reason ?? "").replace(/\s+/g, " ")}`);
```

with

```bash
  for (const f of r.failed ?? []) console.log(`F\t${f.name ?? f}\t${String(f.reason ?? "").replace(/\s+/g, " ")}`);
  if (r.ok === false) console.log(`R\t${String(r.reason ?? "see its failed list").replace(/\s+/g, " ")}`);
```

and replace

```bash
    F) echo "$a FAILED 0 $b"; rc=1 ;;
```

with

```bash
    F) echo "$a FAILED 0 $b"; rc=1 ;;
    R) echo "- FAILED 0 the run says ok:false: $a"; rc=1 ;;
```

The node script sits inside single quotes, so the new line must hold none; it holds none as written.

- [ ] **Step 2: `signed-in.mjs` signs in as the admin on request and takes a list of clicks**

`.env.e2e` (the repo root's, gitignored, which `signed-in.mjs` already reads) holds both accounts: `E2E_MEMBER_EMAIL`/`E2E_MEMBER_PASSWORD` and `E2E_ADMIN_EMAIL`/`E2E_ADMIN_PASSWORD`, as the E2E harness's `lib/env.ts` loads them. Never print their values. In `.superpowers/glass-v2/signed-in.mjs`, replace

```js
// pages.json: [{ "name": "battle", "path": "/standings?view=executive", "click"?: "<button name regex>", "scroll"?: <px>, "perf"?: true }]
```

with

```js
// pages.json: [{ "name": "battle", "path": "/standings?view=executive", "click"?: "<button name regex>" | [...], "scroll"?: <px>, "perf"?: true }]
// A click is a button's name as a regex; "tab:<regex>" clicks a tab and "css:<selector>" the first element the selector
// matches (a table row or a card is no button); an array clicks in order. SI_ROLE=admin signs in as the E2E admin
// instead of the member: admin pages need one. The two are different accounts, and Firebase throttles each on its own.
```

replace

```js
const missing = ['E2E_MEMBER_EMAIL', 'E2E_MEMBER_PASSWORD'].filter((k) => !env[k]);
if (missing.length) { result.reason = `${ENV_FILE} lacks ${missing.join(', ')}`; finish(2); }
const redact = (s) => s.split(env.E2E_MEMBER_EMAIL).join('<email>').split(env.E2E_MEMBER_PASSWORD).join('<password>');
```

with

```js
const ROLE = { admin: 'E2E_ADMIN', member: 'E2E_MEMBER' }[process.env.SI_ROLE ?? 'member'];
if (!ROLE) { result.reason = `SI_ROLE must be admin or member, not ${process.env.SI_ROLE}`; finish(2); }
result.role = ROLE;
const [EMAIL, PASSWORD] = [env[`${ROLE}_EMAIL`], env[`${ROLE}_PASSWORD`]];
const missing = [`${ROLE}_EMAIL`, `${ROLE}_PASSWORD`].filter((k) => !env[k]);
if (missing.length) { result.reason = `${ENV_FILE} lacks ${missing.join(', ')}`; finish(2); }
const redact = (s) => s.split(EMAIL).join('<email>').split(PASSWORD).join('<password>');
```

replace

```js
  await page.locator('#login-email').fill(env.E2E_MEMBER_EMAIL);
  await page.locator('#login-password').fill(env.E2E_MEMBER_PASSWORD);
```

with

```js
  await page.locator('#login-email').fill(EMAIL);
  await page.locator('#login-password').fill(PASSWORD);
```

replace

```js
  if (p.click) {
    await page.getByRole('button', { name: new RegExp(p.click) }).first().click();
    await page.waitForTimeout(4000); // the modal's picks load, the drawer settles
  }
```

with

```js
  for (const c of [].concat(p.click ?? [])) {
    const target = c.startsWith('css:') ? page.locator(c.slice(4))
      : c.startsWith('tab:') ? page.getByRole('tab', { name: new RegExp(c.slice(4)) })
      : page.getByRole('button', { name: new RegExp(c) });
    await target.first().click();
    await page.waitForTimeout(4000); // the modal's picks load, the drawer settles
  }
```

and replace

```js
  console.log(JSON.stringify({ ok: result.ok, shots: result.shots.length, perf: result.perf, blocked: result.blocked.length, failed: result.failed, reason: result.reason }));
```

with

```js
  console.log(JSON.stringify({ ok: result.ok, role: result.role, shots: result.shots.length, perf: result.perf, blocked: result.blocked.length, failed: result.failed, reason: result.reason }));
```

Leave the request rule (`FORBIDDEN`, `isWrite`) exactly as it is: it already aborts every production request and every write (Firestore writes, any Cloud Functions or Cloud Run call, Identity Toolkit account changes) whatever the role, while reads, including Firestore's query POSTs, pass. Admin pages write a lot; under this rule a click that would save is aborted, and the page configs below never click one.

- [ ] **Step 3: `preview-shots.mjs` clicks a card or a row**

In `.superpowers/glass-v2/preview-shots.mjs`, replace

```js
// cases.json: [{ "name": "p-full", "query": "race=weekend", "click"?: ["^Full Season$", "dialog:^Lock In Picks$"], "scroll"?: <px> }]
```

with

```js
// cases.json: [{ "name": "p-full", "query": "race=weekend", "click"?: ["^Full Season$", "dialog:^Lock In Picks$"], "scroll"?: <px> }]
// "css:<selector>" (after an optional "dialog:") clicks the first element the selector matches: a card or a row is no button.
```

and replace

```js
          await scope.getByRole('button', { name: new RegExp(name.replace(/^dialog:/, '')) }).first().click();
```

with

```js
          const bare = name.replace(/^dialog:/, '');
          const target = bare.startsWith('css:') ? scope.locator(bare.slice(4)) : scope.getByRole('button', { name: new RegExp(bare) });
          await target.first().click();
```

- [ ] **Step 4: The preview mocks: the results form and the admin's view of a profile**

In `.superpowers/glass-v2/preview.tsx`, replace the header line

```tsx
// ?profile=own: your own Profile (the real ProfilePage) over fixed data (batch 4).
```

with

```tsx
// ?profile=own: your own Profile (the real ProfilePage) over fixed data (batch 4).
// ?profile=admin: the same Profile as the admin member view renders it, with the penalty controls (batch 5).
// ?results=gp|sprint|cancelled: the admin results form (the real ResultsForm) over fixed data (batch 5).
```

In the `ProfileMock`, replace

```tsx
          allDrivers={drivers} allConstructors={constructors} setActivePage={() => {}} events={events}
```

with

```tsx
          allDrivers={drivers} allConstructors={constructors} events={events}
          {...(PROFILE === 'admin' ? { onUpdatePenalty: async () => {} } : { setActivePage: () => {} })}
```

Without `setActivePage` the page is not your own (`showsOwnStanding` is false), so it takes no scope of its own and sits in the preview root's, as the member view sits in the member list's; `onUpdatePenalty` makes each history row render `PenaltyManager`.

Then replace the line

```tsx
const page = RACE ? race : PICKS ? picks : PROFILE ? profile : LEAGUE ? league : q.has('champion') ? champion : q.has('nested') ? nested : q.has('banners') ? banners : home;
```

with

```tsx
// ?results=gp|sprint|cancelled: the admin results form inside the panel ResultsManagerPage gives it, over fixed data, for
// what staging's unscored 2027 calendar cannot show: entered results, a sprint weekend's two sessions, a cancelled race.
// Its two portals (the driver picker, the P22 confirmation) open from it. Saving never writes: onSave resolves at once,
// and P22 is left empty, so Save opens the confirmation. Loaded lazily, as ?race is, so other views never fetch it.
const RESULTS = q.get('results');
const ResultsMock = React.lazy(async () => {
  const [{ default: ResultsForm }, { ToastProvider }, { EntityClass }] = await Promise.all([
    import('./components/ResultsForm.tsx'), import('./contexts/ToastContext.tsx'), import('./types.ts')]);
  const at = (days: number, hours = 0) => new Date(Date.now() + days * 86_400_000 + hours * 3_600_000).toISOString();
  const TEAMS = [['scarlet', 'Scarlet', '#DC2626'], ['azure', 'Azure', '#2563EB'], ['papaya', 'Papaya', '#F97316'],
    ['emerald', 'Emerald', '#059669'], ['silver', 'Silver', '#9CA3AF'], ['violet', 'Violet', '#7C3AED']] as const;
  const constructors = TEAMS.map(([id, name, color]) => ({ id, name, color, class: EntityClass.A, isActive: true }));
  const drivers = TEAMS.flatMap(([id, name]) => [1, 2].map((n) =>
    ({ id: `${id}${n}`, name: `${name} Driver ${n}`, constructorId: id, class: EntityClass.A, isActive: true })));
  const order = drivers.map((d) => d.id);
  const sprint = RESULTS === 'sprint';
  const event = { id: 'r3', round: 3, name: 'Australia GP', country: 'Australia', location: 'Melbourne',
    circuit: 'Albert Park Circuit', hasSprint: sprint, lockAtUtc: at(-6, -24), softDeadlineUtc: at(-6, -24), raceAtUtc: at(-6) };
  const results = { grandPrixFinish: order.slice(0, 10), gpQualifying: order.slice(2, 5), fastestLap: 'azure1', p22Driver: null,
    ...(sprint ? { sprintFinish: order.slice(1, 9), sprintQualifying: order.slice(3, 6) } : {}) };
  return { default: () => (
    <ToastProvider>
      <div className="glass g-surface rounded-3xl p-4 md:p-6 flex flex-col mb-4">
        <ResultsForm event={event as never} currentResults={results} onSave={async () => true} allDrivers={drivers}
          allConstructors={constructors} isLocked={false} onToggleLock={() => {}} isCancelled={RESULTS === 'cancelled'} />
      </div>
    </ToastProvider>
  ) };
});
const resultsForm = <React.Suspense fallback={null}><ResultsMock /></React.Suspense>;

const page = RACE ? race : PICKS ? picks : PROFILE ? profile : RESULTS ? resultsForm : LEAGUE ? league : q.has('champion') ? champion : q.has('nested') ? nested : q.has('banners') ? banners : home;
```

The panel's classes are the ones Task 4 gives `ResultsManagerPage`'s; before Task 4 they draw the same glass panel, so the before and after shots differ only by the form. If a string is not found in any of Steps 1–4, read the file and make the equivalent change; report the difference.

- [ ] **Step 5: The case lists**

`.superpowers/glass-v2/b5-preview.json` (the admin mocks; shot before in v1, as admin is now, and after under `PREVIEW_V2=1`):

```json
[
  { "name": "p-results", "query": "results=gp" },
  { "name": "p-results-low", "query": "results=gp", "scroll": 900 },
  { "name": "p-sprint", "query": "results=sprint" },
  { "name": "p-cancelled-form", "query": "results=cancelled" },
  { "name": "p-driver", "query": "results=gp", "click": ["css:.h-14 > div"] },
  { "name": "p-p22", "query": "results=gp", "click": ["^Save Results$"] },
  { "name": "p-tribunal", "query": "profile=admin", "click": ["^R3: Australia GP"], "scroll": 800 }
]
```

`css:.h-14 > div` is the first slot card, Fastest Lap's, which opens the driver picker. The Save button has no text; its name is its title, "Save Results".

`.superpowers/glass-v2/b5-member.json` (the member pages Tasks 2 and 3 change; already v2, so shot under `PREVIEW_V2=1` before and after):

```json
[
  { "name": "m-picks-menu", "query": "picks=open", "click": ["^Miami GP$"] },
  { "name": "m-race-menu", "query": "race=modal", "click": ["^Australia GP$"] },
  { "name": "m-review-error", "query": "picks=submitted&fail", "click": ["^Edit Picks$", "^Lock In Picks$", "dialog:^Lock In Picks$"] },
  { "name": "m-partial-review", "query": "picks=partial", "click": ["^Edit Picks$", "^Lock In Partial Lineup$"] },
  { "name": "m-history", "query": "profile=own", "click": ["^R3: Australia GP"], "scroll": 500 },
  { "name": "m-cancelled", "query": "race=cancelled" },
  { "name": "m-edit", "query": "profile=own", "click": ["^Manage Account", "^Edit Details"] },
  { "name": "m-league", "query": "league=page" },
  { "name": "m-hall", "query": "league=page", "click": ["^Open$"] },
  { "name": "m-champion", "query": "champion" }
]
```

The first two open the race menu: in the Picks header (the selected race is R6, Miami) and in the Race modal (R3, Australia). `m-hall` opens the Hall of Fame, whose reads fail signed out, so it shows the load error with its Retry pill beside the back pill.

`.superpowers/glass-v2/b5-auth.json`:

```json
[
  { "name": "auth-login" },
  { "name": "auth-blocked", "click": ["Sign Up$"], "code": "LOL12345678", "reply": "blocked" }
]
```

`.superpowers/glass-v2/b5-admin.json` (the signed-in admin run, Task 8):

```json
[
  { "name": "admin", "path": "/admin" },
  { "name": "dues", "path": "/admin", "click": "^Dues amount" },
  { "name": "recalc", "path": "/admin", "click": "^Recalculate scores" },
  { "name": "results-menu", "path": "/admin?tool=results", "click": "^Choose a race" },
  { "name": "results-form", "path": "/admin?tool=results", "click": ["^Choose a race", "^R\\d+: "] },
  { "name": "results-low", "path": "/admin?tool=results", "click": ["^Choose a race", "^R\\d+: "], "scroll": 1500 },
  { "name": "members", "path": "/admin?tool=manage-users" },
  { "name": "member", "path": "/admin?tool=manage-users", "click": "css:tbody tr" },
  { "name": "member-low", "path": "/admin?tool=manage-users", "click": "css:tbody tr", "scroll": 2500 },
  { "name": "scoring", "path": "/admin?tool=scoring" },
  { "name": "scoring-low", "path": "/admin?tool=scoring", "scroll": 1500 },
  { "name": "entities", "path": "/admin?tool=entities" },
  { "name": "entity", "path": "/admin?tool=entities", "click": "css:tbody tr" },
  { "name": "schedule", "path": "/admin?tool=schedule" },
  { "name": "schedule-edit", "path": "/admin?tool=schedule", "click": "css:.g-surface.glass-interactive" },
  { "name": "schedule-import", "path": "/admin?tool=schedule", "click": "^Import full schedule" },
  { "name": "invitations", "path": "/admin?tool=invitations" },
  { "name": "invitation", "path": "/admin?tool=invitations", "click": "css:tbody tr" },
  { "name": "database", "path": "/admin?tool=database" },
  { "name": "database-doc", "path": "/admin?tool=database", "click": "css:div.group.cursor-pointer" },
  { "name": "announcements", "path": "/admin?tool=announcements" },
  { "name": "announce-general", "path": "/admin?tool=announcements", "click": "tab:^Message everyone" },
  { "name": "season", "path": "/admin?tool=season" }
]
```

Every click opens something and saves nothing: a dialog (Dues amount, Recalculate scores, Import full schedule), the race menu and a race, a member, a driver, a race card, a code, a document, a tab. `css:tbody tr` is a table's first row; `css:.g-surface.glass-interactive` is the first race card (the back and import pills carry no `g-surface`); `css:div.group.cursor-pointer` is the first document row (Task 7 gives the rows exactly these classes; the column headers carry `cursor-pointer` without `group`). No entry carries `perf`: admin has no lens (decision 2).

- [ ] **Step 6: Syntax checks, and prove each failure**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
node --check $S/signed-in.mjs && node --check $S/preview-shots.mjs && bash -n $S/si-contrast.sh \
  && node -e "for (const f of ['b5-preview','b5-member','b5-auth','b5-admin']) JSON.parse(require('fs').readFileSync('$S/'+f+'.json','utf8'))" && echo tools-ok
T=$(mktemp -d)
cp $S/b4/si/profile-dark-clear.png $S/b4/si/profile-dark-clear.probes "$T/"
printf '{ "ok": false, "reason": "Error: boom", "shots": ["%s/profile-dark-clear.png"], "failed": [] }\n' "$T" > "$T/result.json"
$S/si-contrast.sh "$T" > "$T/out.txt"; echo "ok-false exit $?"; grep FAILED "$T/out.txt"
printf 'E2E_MEMBER_EMAIL=x\nE2E_MEMBER_PASSWORD=y\n' > "$T/env"; echo '[]' > "$T/p.json"
SI_ROLE=admin E2E_ENV_FILE="$T/env" node $S/signed-in.mjs "$T/a" "$T/p.json"; echo "admin exit $?"
SI_ROLE=boss E2E_ENV_FILE="$T/env" node $S/signed-in.mjs "$T/b" "$T/p.json"; echo "bogus exit $?"
node -e "const t = require('fs').readFileSync('.env.e2e', 'utf8'); console.log(['E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD'].map((k) => k + (new RegExp('^' + k + '=.+', 'm').test(t) ? ' set' : ' MISSING')).join(', '))"
rm -rf "$T"
```

Expected, in order: `tools-ok`; `ok-false exit 1`, then `- FAILED 0 the run says ok:false: Error: boom` (the shot itself samples as before); a JSON line with `"role":"E2E_ADMIN"` and `"reason":"<tmp>/env lacks E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD"`, then `admin exit 2`; a JSON line with `"reason":"SI_ROLE must be admin or member, not boss"`, then `bogus exit 2`; `E2E_ADMIN_EMAIL set, E2E_ADMIN_PASSWORD set`. None of these signs in: both runs stop before the browser starts. If either admin key is `MISSING`, stop and report: the admin run cannot happen without it.

- [ ] **Step 7: The before sets, which also prove the mocks, the `css:` clicks and the signed-out run**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
$S/run-preview.sh node $S/preview-shots.mjs $S/b5/before $S/b5-preview.json
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs $S/b5/member-before $S/b5-member.json
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-out.mjs $S/b5/auth-before $S/b5-auth.json; kill $APP
```

Expected: `{"ok":true,"shots":42,"failed":[]}`, `{"ok":true,"shots":60,"failed":[]}`, then `{"ok":true,"shots":12,"answered":6,…,"failed":[]}`. In `$S/b5/auth-before/result.json`, `blocked` holds only `WRITE …` entries (Firestore Listen POSTs, batch 4's noise); a `FORBIDDEN` entry means the local app reached for production: stop and report. A failed entry naming a click means a name or a selector changed: read the case's PNG, fix the case, rerun that run. Open these (Read tool):

| Shot | Must show |
|---|---|
| `b5/before/p-results-dark-clear` | "Australia GP", "Round 3", the lock and save buttons, the Grand Prix session with Fastest Lap, P22 and Qualifying slots filled in team colours |
| `b5/before/p-sprint-dark-clear` | Two accordion headers, Grand Prix Session open |
| `b5/before/p-driver-dark-clear` | The driver picker over a dimmed page: "Select Fastest Lap", Clear Selection, a grid of twelve driver cards, Azure Driver 1 marked |
| `b5/before/p-p22-dark-clear` | "Missing P22 Driver" with its amber edge, the yellow icon plate, "Yes, Proceed Anyway" and Cancel |
| `b5/before/p-tribunal-dark-clear` | R3 expanded with the Score Adjustment and below it "Penalty Tribunal", the deduction field, the reason field, Apply Penalty and Clear |
| `b5/member-before/m-picks-menu-dark-clear` | The race menu open under the Picks header: the filter chips, Miami GP's row filled grey |
| `b5/member-before/m-review-error-dark-clear` | The lineup review with the red-edged "Your picks are not locked in." callout |
| `b5/auth-before/auth-blocked-dark-clear` | The red-edged "Access Blocked" alert with its countdown |

If a preview shot is blank or shows Home, the mock failed: read `$S/vite.log`, fix `preview.tsx`, rerun. If `p-tribunal` shows the Score Adjustment but not the tribunal, raise its `scroll` until it does. The `b5/before` shots are v1, so do not run `si-contrast.sh` on them.

- [ ] **Step 8: Confirm the baseline**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
.superpowers/glass-v2/v1-same.sh b5/t1; git status --short
```

Expected: the typecheck passes, `# pass 247`, `# fail 0`, `55`, eight `identical` lines (a `DIFFERENT` counts only if the same line differs again on a rerun, `b5/t1b`; then stop and report), and `git status` showing only `?? dev-preview.html` and `?? dev-preview.tsx` (or nothing).

---

### Task 2: The alert tint model, one secondary pill, and batch 4's carry-overs

Tracker: `[GLASS-23]`.

**Files:**
- Modify: `components/ui/tokens.ts` (`ALERT_TINT_ALPHA`, `alertTone`, `SECONDARY_PILL`), `utils/glassContrast.test.ts` (the alert model)
- Modify: `components/picks/LineupReview.tsx`, `components/profile/HistoryList.tsx`, `components/AuthScreen.tsx`, `components/SchedulePage.tsx` (the five alerts and the cancelled panel take the tint)
- Modify: `components/LeagueHubPage.tsx`, `components/league/HallOfFame.tsx`, `components/league/HallOfFameTile.tsx`, `components/ChampionHero.tsx`, `components/profile/EditProfileForm.tsx` (the secondary pill; the edit form's focus)

**Interfaces:**
- Consumes: `BANNER_TINT`, `BANNER_TINT_ALPHA`, `withAlpha`, `Tone` (`components/ui/tokens.ts`); in the test, `v2`, `v2Block`, `v2Backdrops`, `nestedBlur`, `OPEN_DARK_EXTRA`, `THEMES`, `hexRgb`, `prop`, `over`, `applyFilter`, `parseRgba`, `contrast`.
- Produces: `alertTone(tone, onPage = false): CSSProperties` and `ALERT_TINT_ALPHA` (0.12), and `SECONDARY_PILL` (a class string), all exported from `components/ui/tokens.ts`. Tasks 4–7 use all three.

Every page this task touches is already v2 (League, Home, Profile, Picks, Race, the sign-in screen), so `v1-same.sh` is unaffected. The allowlist stays at 55.

- [ ] **Step 1: The test first: alerts hold their inks over the tint**

In `utils/glassContrast.test.ts`:

Replace

```ts
import { GLOW_SHADOW, BANNER_TINT, BANNER_TINT_ALPHA } from '../components/ui/tokens.ts';
```

with

```ts
import { GLOW_SHADOW, BANNER_TINT, BANNER_TINT_ALPHA, ALERT_TINT_ALPHA } from '../components/ui/tokens.ts';
```

Append to the end of the file:

```ts

// Alerts (rollout batch 5, alertTone in tokens.ts): the tone's hue as the edge and as a tint beneath the material.
// Nested in a tile, a modal or a sheet an alert is glass at ALERT_TINT_ALPHA over its parent's surface; on the page it
// is glass-raised at BANNER_TINT_ALPHA, as a Banner is, and a Banner keeps that tint inside a tile or a modal. Alert
// text is body, muted or the tone's own ink. Dark tone inks other than danger are the steps OPEN_DARK_EXTRA pins.
const alertInks = (theme: Theme, glass: Glass, tone: string): [string, Rgb][] => theme === 'dark'
  ? [['body', THEMES.dark.inks.body], ['muted', THEMES.dark.inks.muted],
     [`tone-${tone}`, tone === 'danger' ? hexRgb(prop(v2Block('dark', glass), '--color-tone-danger'))
       : OPEN_DARK_EXTRA.find(([name]) => name.startsWith(`tone-${tone} `))![1]]]
  : [['body', THEMES.light.inks.body], ['muted', hexRgb(prop(v2Block('light', glass), '--color-highlight-silver'))],
     [`tone-${tone}`, hexRgb(prop(v2Block('light', glass), `--color-tone-${tone}`))]];
for (const [tone, hue] of Object.entries(BANNER_TINT)) {
  for (const theme of ['dark', 'light'] as const) {
    for (const glass of ['clear', 'frosted'] as const) {
      test(`v2 ${theme} · ${glass}: a ${tone} alert holds body, muted and its tone ink, nested and on the page`, () => {
        const inks = alertInks(theme, glass, tone);
        const holds = (surface: Rgb, where: string) => {
          for (const s of [surface, over(parseRgba(v2(theme, glass, '--g-hi')), surface)]) {
            for (const [name, ink] of inks) {
              const ratio = contrast(ink, s);
              assert.ok(ratio >= 4.5, `${name} ink on ${where} is ${ratio.toFixed(2)}:1`);
            }
          }
        };
        for (const [where, field] of v2Backdrops(theme)) {
          for (const parent of ['--g-tint', '--g-tint-raised'] as const) {
            const under = applyFilter(over(parseRgba(v2(theme, glass, parent)), applyFilter(field, v2(theme, glass, '--g-blur'))),
              nestedBlur(theme, glass));
            holds(over(parseRgba(v2(theme, glass, '--g-tint')), over([...hexRgb(hue), ALERT_TINT_ALPHA], under)),
              `an alert nested in ${parent} over the ${where}`);
            holds(over(parseRgba(v2(theme, glass, '--g-tint-raised')), over([...hexRgb(hue), BANNER_TINT_ALPHA], under)),
              `a Banner nested in ${parent} over the ${where}`);
          }
          const onPage = over([...hexRgb(hue), BANNER_TINT_ALPHA], applyFilter(field, v2(theme, glass, '--g-blur')));
          holds(over(parseRgba(v2(theme, glass, '--g-tint-raised')), onPage), `an alert on the page over the ${where}`);
        }
      });
    }
  }
}
```

Run it before the token exists:

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
npm test 2>&1 | grep -E "^# (pass|fail)"
```

Expected: the run fails (`ALERT_TINT_ALPHA` is not exported yet, so the 16 new tests read `undefined` and fail, or the file fails to load). Either is the red step.

- [ ] **Step 2: The tokens**

Append to the end of `components/ui/tokens.ts`:

```ts

/**
 * An alert: a callout that must stand out (a save error, a penalty, a danger zone). Not a surface, so Open keeps it.
 * The tone's hue is its edge and a tint beneath the material, inline because a class loses to the material's
 * shorthands. Nested in a tile, a modal or a sheet an alert is `glass` at ALERT_TINT_ALPHA, the alpha pickOption tints a
 * team with; on the page it is `glass-raised` at BANNER_TINT_ALPHA, as a Banner is. glassContrast.test.ts holds body,
 * muted and the tone's ink over both (the nested tint is the largest step that holds: 0.16 fails light Clear).
 */
export const ALERT_TINT_ALPHA = 0.12;
export const alertTone = (tone: Exclude<Tone, 'neutral'>, onPage = false): CSSProperties => ({
  borderColor: withAlpha(BANNER_TINT[tone], 0.5),
  backgroundColor: withAlpha(BANNER_TINT[tone], onPage ? BANNER_TINT_ALPHA : ALERT_TINT_ALPHA),
});

/** A secondary action beside a solid one: a glass pill in the muted ink, which brightens on hover. */
export const SECONDARY_PILL =
  'rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill glass-interactive text-highlight-silver hover:text-pure-white';
```

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
npm test 2>&1 | grep -E "^# (pass|fail)"
```

Expected: `# pass 263`, `# fail 0` (247 + 16). If a light Clear case fails, the model and this plan disagree: stop and report the failing line; do not change the alpha (it is a colour value, and decision 3 names it).

- [ ] **Step 3: The five alerts and the cancelled panel take the tint**

In `components/picks/LineupReview.tsx`:

Replace

```tsx
import { BANNER_TINT } from '../ui/tokens.ts';
```

with

```tsx
import { alertTone } from '../ui/tokens.ts';
```

Then replace

```tsx
      {/* The three callouts are alerts, not surfaces, so Open keeps them. A tone tint nested in glass is modelled
          in batch 5; until then the edge carries the tone. */}
```

with

```tsx
      {/* The three callouts are alerts, not surfaces, so Open keeps them: the tone is their edge and a tint beneath. */}
```

Then replace all 2 occurrences of

```tsx
style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}
```

with

```tsx
style={alertTone('danger')}
```

Then replace

```tsx
style={{ borderColor: withAlpha(BANNER_TINT.warning, 0.5) }}
```

with

```tsx
style={alertTone('warning')}
```

`withAlpha` stays imported there: the review's team tints use it.

In `components/profile/HistoryList.tsx`, replace

```tsx
import { Tile, SectionHeader, Chip, EmptyState, CATEGORY_THEME, NUMERIC, withAlpha, type Category } from '../ui/index.ts';
import { BANNER_TINT } from '../ui/tokens.ts';
```

with

```tsx
import { Tile, SectionHeader, Chip, EmptyState, CATEGORY_THEME, NUMERIC, type Category } from '../ui/index.ts';
import { alertTone } from '../ui/tokens.ts';
```

Then replace

```tsx
                        // An alert, as the lineup review's: the tone is its edge, not a tint (batch 5 models a nested tint).
                        <div className="mt-4 glass rounded-2xl p-3 text-center" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
```

with

```tsx
                        // An alert, as the lineup review's: the tone is its edge and a tint beneath the glass.
                        <div className="mt-4 glass rounded-2xl p-3 text-center" style={alertTone('danger')}>
```

In `components/AuthScreen.tsx`, replace

```tsx
import { GlassButton, PageShell, withAlpha } from './ui/index.ts';
import { BANNER_TINT } from './ui/tokens.ts';
```

with

```tsx
import { GlassButton, PageShell } from './ui/index.ts';
import { alertTone } from './ui/tokens.ts';
```

Then replace

```tsx
                          <div className="glass rounded-2xl p-4 text-center" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
```

with

```tsx
                          <div className="glass rounded-2xl p-4 text-center" style={alertTone('danger')}>
```

The Race cancelled panel stays a surface (batch 2 decision 8: Open hides it), keeps its schedule edge, and gains the nested tint beneath it. In `components/SchedulePage.tsx`:

Replace

```tsx
import { alphaOf, CATEGORY_THEME, eventEdge, eventState, EVENT_HUE } from './ui/tokens.ts';
```

with

```tsx
import { alertTone, alphaOf, CATEGORY_THEME, eventEdge, eventState, EVENT_HUE } from './ui/tokens.ts';
```

Then replace

```tsx
            <div className="flex flex-col items-center justify-center py-12 text-center p-6 glass g-surface rounded-2xl" style={eventEdge('cancelled').style}>
```

with

```tsx
            <div className="flex flex-col items-center justify-center py-12 text-center p-6 glass g-surface rounded-2xl"
              style={{ ...eventEdge('cancelled').style, backgroundColor: alertTone('danger').backgroundColor }}>
```

- [ ] **Step 4: One secondary pill**

In `components/LeagueHubPage.tsx`, replace

```tsx
import { PageHeader, PageShell } from './ui/index.ts';
```

with

```tsx
import { PageHeader, PageShell } from './ui/index.ts';
import { SECONDARY_PILL } from './ui/tokens.ts';
```

Then replace

```tsx
      className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill text-highlight-silver hover:text-pure-white">
```

with

```tsx
      className={`inline-flex items-center gap-2 ${SECONDARY_PILL}`}>
```

In `components/league/HallOfFame.tsx`, replace

```tsx
import { Tile, EmptyState, SectionHeader } from '../ui/index.ts';
```

with

```tsx
import { Tile, EmptyState, SectionHeader } from '../ui/index.ts';
import { SECONDARY_PILL } from '../ui/tokens.ts';
```

Then replace

```tsx
const SECONDARY_BUTTON =
  'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill text-highlight-silver hover:text-pure-white';
```

with

```tsx
const SECONDARY_BUTTON = `inline-flex items-center gap-2 ${SECONDARY_PILL}`;
```

In `components/league/HallOfFameTile.tsx`, replace

```tsx
import { Tile } from '../ui/index.ts';
```

with

```tsx
import { Tile } from '../ui/index.ts';
import { SECONDARY_PILL } from '../ui/tokens.ts';
```

Then replace

```tsx
          className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill text-highlight-silver hover:text-pure-white shrink-0">
```

with

```tsx
          className={`${SECONDARY_PILL} shrink-0`}>
```

Home's Hall of Fame button and the edit form's Cancel were the two v1 outlines batch 4's final review found beside their converted twins (its Minor 3):

In `components/ChampionHero.tsx`, replace

```tsx
import { Tile, EmptyState } from './ui/index.ts';
```

with

```tsx
import { Tile, EmptyState } from './ui/index.ts';
import { SECONDARY_PILL } from './ui/tokens.ts';
```

Then replace

```tsx
              className="rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider border border-pure-white/15 text-highlight-silver">
```

with

```tsx
              className={SECONDARY_PILL}>
```

In `components/profile/EditProfileForm.tsx`, replace

```tsx
import type { User } from '../../types.ts';
```

with

```tsx
import type { User } from '../../types.ts';
import { SECONDARY_PILL } from '../ui/tokens.ts';
```

Then replace

```tsx
          className="rounded border border-pure-white/15 px-4 py-2 text-sm font-bold text-highlight-silver transition-colors hover:border-highlight-silver hover:text-pure-white"
```

with

```tsx
          className={SECONDARY_PILL}
```

- [ ] **Step 5: Focus outlines and the history pills**

The edit form's inputs drop the classes `ba8f99e` dropped from the sign-in inputs: `focus:border-primary-red` loses to the material's border, and `focus:outline-none` hides the global outline, so a focused field showed nothing. In `components/profile/EditProfileForm.tsx`:

Replace

```tsx
  'w-full glass-pill rounded-xl p-2 text-pure-white focus:border-primary-red focus:outline-none';
```

with

```tsx
  'w-full glass-pill rounded-xl p-2 text-pure-white';
```

The three password eye toggles in `components/AuthScreen.tsx` are the same line three times; replace every one (`grep -c` prints 3 before and 0 after):

Replace all 3 occurrences of

```tsx
className="absolute inset-y-0 right-0 flex items-center px-3 text-highlight-silver hover:text-pure-white rounded-r-md focus:outline-none"
```

with

```tsx
className="absolute inset-y-0 right-0 flex items-center px-3 text-highlight-silver hover:text-pure-white rounded-r-md"
```

A clickable `glass-pill` pairs with `glass-interactive` (pointer and press scale; batch 4 final review):

In `components/profile/HistoryList.tsx`, replace

```tsx
    className="flex w-28 flex-col items-center justify-center rounded-xl glass-pill p-2"
```

with

```tsx
    className="flex w-28 flex-col items-center justify-center rounded-xl glass-pill glass-interactive p-2"
```

- [ ] **Step 6: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -rn "BANNER_TINT.danger, 0.5\|BANNER_TINT.warning, 0.5" components; grep -c "focus:outline-none" components/AuthScreen.tsx components/profile/EditProfileForm.tsx
```

Expected: the typecheck passes, `# pass 263`, `# fail 0`, `55`; `built in …`, `check-glass-chunk: ok`; the first grep prints nothing; then `components/AuthScreen.tsx:0` and `components/profile/EditProfileForm.tsx:0`.

- [ ] **Step 7: Commit**

```bash
git add components/ui/tokens.ts utils/glassContrast.test.ts components/picks/LineupReview.tsx components/profile/HistoryList.tsx components/AuthScreen.tsx components/SchedulePage.tsx components/LeagueHubPage.tsx components/league/HallOfFame.tsx components/league/HallOfFameTile.tsx components/ChampionHero.tsx components/profile/EditProfileForm.tsx
git commit -F - <<'EOF'
feat(ui): alerts take a modelled tone tint; one secondary pill; focus outlines on the profile form

Refs: [GLASS-23]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 3: Shared pieces: `EventSelector`, `DataTable`, the confirm dialog, the unsaved-changes banner, `Toggle`

Tracker: `[GLASS-23]`.

**Files:**
- Modify: `components/ui/EventSelector.tsx`, `components/ui/DataTable.tsx`, `components/admin/ConfirmModal.tsx`, `components/admin/useUnsavedChanges.tsx`, `components/admin/Toggle.tsx`
- Modify: `utils/glassSweep.test.ts` (five entries out)

**Interfaces:**
- Consumes: `listRowClass`, `YOU_OUTLINE`, `SECONDARY_PILL` (`components/ui/tokens.ts`).
- Produces: the race menu as one glass list (the chosen race lifted, the rest plain rows with hairlines); a `DataTable` with no row fill; a confirm dialog whose buttons and accents follow the theme.

`EventSelector` is also the race menu in the Race modal's header and in the Picks header, two pages already v2: this task changes them too, and Task 8 shoots both (decision 6). `DataTable`, the dialog, the banner and `Toggle` render only on admin pages and in the dev gallery, so until Tasks 4–7 give those pages their scope they show these changes in v1.

- [ ] **Step 1: The race menu: one glass list, a lens for the filter, no dead focus classes**

In `components/ui/EventSelector.tsx`:

Replace

```tsx
import { Chip } from './Chip.tsx';
```

with

```tsx
import { Chip } from './Chip.tsx';
import { listRowClass } from './tokens.ts';
```

Then replace

```tsx
    const selectedEvent = events.find(e => e.id === selectedEventId);
```

with

```tsx
    const selectedEvent = events.find(e => e.id === selectedEventId);
    // One glass list (DESIGN.md, v2 rollout): the chosen race is lifted, the rest are plain rows with hairlines.
    const rows = filteredEvents.map(e => ({ lit: e.id === selectedEventId }));
```

The trigger's focus classes set a ring and a border that the material's shorthands override, and `focus:outline-none` hid the global outline, so a focused trigger showed nothing:

In `components/ui/EventSelector.tsx`, replace

```tsx
                    : 'focus:outline-none focus:ring-1 focus:ring-primary-red focus:border-transparent'
```

with

```tsx
                    : ''
```

A filter is a segmented choice, which selects with `glass-lens` (DESIGN.md, v2 rollout):

In `components/ui/EventSelector.tsx`, replace

```tsx
                                    ? 'bg-primary-red text-on-primary border-primary-red'
```

with

```tsx
                                    ? 'glass-lens border-transparent text-pure-white'
```

Then replace

```tsx
                    <div className="overflow-y-auto custom-scrollbar">
```

with

```tsx
                    <div className="overflow-y-auto custom-scrollbar p-1">
```

Then replace

```tsx
                            filteredEvents.map(event => (
```

with

```tsx
                            filteredEvents.map((event, i) => (
```

Then replace

```tsx
                                    className={`w-full text-left px-3 py-2 border-b border-pure-white/5 last:border-0 hover:bg-pure-white/5 transition-colors flex items-center justify-between gap-2 group ${selectedEventId === event.id ? 'bg-pure-white/10' : ''}`}
```

with

```tsx
                                    className={`w-full text-left px-3 py-2 ${listRowClass(rows, i)} flex items-center justify-between gap-2 group`}
```

Hover no longer fills the row; the place line brightens instead (decision 7):

In `components/ui/EventSelector.tsx`, replace

```tsx
                                        <div className="text-[10px] text-highlight-silver truncate">{event.location}</div>
```

with

```tsx
                                        <div className="text-[10px] text-highlight-silver group-hover:text-pure-white truncate">{event.location}</div>
```

- [ ] **Step 2: `DataTable`: no row fill, your row outlined**

A `<tr>` cannot be its own glass element (no radius, no backdrop of its own), so a table row is never lifted. In `components/ui/DataTable.tsx`:

Replace

```tsx
import { NUMERIC } from './tokens.ts';
```

with

```tsx
import { NUMERIC, YOU_OUTLINE } from './tokens.ts';
```

Then replace

```tsx
              onClick={onRowClick ? () => onRowClick(row, i) : undefined}
              className={[
                'border-b border-pure-white/5 transition-colors',
                onRowClick ? 'cursor-pointer hover:bg-pure-white/5' : '',
                isHighlighted?.(row, i) ? 'bg-pure-white/[0.07] ring-1 ring-inset ring-pure-white/25' : '',
              ].filter(Boolean).join(' ')}
```

with

```tsx
              onClick={onRowClick ? () => onRowClick(row, i) : undefined}
              // A row is no glass element, so it is never lifted: hover leaves it unfilled, and the reader's own row
              // takes the red outline a standings list gives yours.
              style={isHighlighted?.(row, i) ? { outline: `1px solid ${YOU_OUTLINE}`, outlineOffset: -1 } : undefined}
              className={[
                'border-b border-pure-white/10',
                onRowClick ? 'cursor-pointer' : '',
              ].filter(Boolean).join(' ')}
```

`isHighlighted` has one caller, the dev gallery; the member, entity and code tables pass none.

- [ ] **Step 3: The confirm dialog**

In `components/admin/ConfirmModal.tsx`:

Replace

```tsx
import { Modal, NUMERIC } from '../ui/index.ts';
```

with

```tsx
import { Modal, NUMERIC } from '../ui/index.ts';
import { SECONDARY_PILL } from '../ui/tokens.ts';
```

Then replace

```tsx
  danger:  { button: 'bg-primary-red hover:bg-red-600 text-on-primary', accent: 'text-primary-red' },
  warning: { button: 'bg-amber-500 hover:bg-amber-400 text-carbon-black', accent: 'text-amber-400' },
  info:    { button: 'bg-pure-white/15 hover:bg-pure-white/25 text-pure-white', accent: 'text-highlight-silver' },
```

with

```tsx
  danger:  { button: 'bg-primary-red hover:bg-red-600 text-on-primary', accent: 'text-tone-danger' },
  // carbon-black is the canvas token, near-white in light; the button pins itself dark (below) to keep its dark ink.
  warning: { button: 'bg-amber-500 hover:bg-amber-400 text-carbon-black', accent: 'text-tone-warning' },
  info:    { button: 'glass-pill glass-interactive text-pure-white', accent: 'text-highlight-silver' },
```

Then replace

```tsx
            className="rounded-lg border border-pure-white/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-highlight-silver transition-colors hover:text-pure-white disabled:opacity-40"
```

with

```tsx
            className={`${SECONDARY_PILL} disabled:opacity-40`}
```

Then replace

```tsx
            onClick={() => { if (canConfirm) onConfirm(); }}
            disabled={!canConfirm}
```

with

```tsx
            onClick={() => { if (canConfirm) onConfirm(); }}
            disabled={!canConfirm}
            data-theme={tone === 'warning' ? 'dark' : undefined}
```

Then replace

```tsx
            className="mt-1.5 w-full glass-pill rounded-xl px-3 py-2 text-sm text-pure-white focus:border-primary-red focus:outline-none"
```

with

```tsx
            className="mt-1.5 w-full glass-pill rounded-xl px-3 py-2 text-sm text-pure-white"
```

- [ ] **Step 4: The unsaved-changes banner and `Toggle`**

In `components/admin/useUnsavedChanges.tsx`, replace

```tsx
            className="rounded-lg border border-pure-white/20 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-pure-white transition-colors hover:bg-pure-white/10 disabled:opacity-40"
```

with

```tsx
            className="rounded-lg glass-pill glass-interactive px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-pure-white disabled:opacity-40"
```

In `components/admin/Toggle.tsx`, replace

```tsx
          <span className="mt-1 block text-xs italic text-amber-400">{disabledReason}</span>
```

with

```tsx
          <span className="mt-1 block text-xs italic text-tone-warning">{disabledReason}</span>
```

- [ ] **Step 5: Drop the five fixed entries**

In `utils/glassSweep.test.ts`, delete these 5 lines:

```ts
  ["components/admin/ConfirmModal.tsx","info:    { button: 'bg-pure-white/15 hover:bg-pure-white/25 text-pure-white', accent: 'text-highligh"],
  ["components/admin/useUnsavedChanges.tsx","className=\"rounded-lg border border-pure-white/20 px-3 py-1.5 text-[11px] font-bold uppercase tracki"],
  ["components/ui/DataTable.tsx","onRowClick ? 'cursor-pointer hover:bg-pure-white/5' : '',"],
  ["components/ui/DataTable.tsx","isHighlighted?.(row, i) ? 'bg-pure-white/[0.07] ring-1 ring-inset ring-pure-white/25' : '',"],
  ["components/ui/EventSelector.tsx","className={`w-full text-left px-3 py-2 border-b border-pure-white/5 last:border-0 hover:bg-pure-whit"],
```

- [ ] **Step 6: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -nE 'text-amber-|text-primary-red|focus:outline-none' components/ui/EventSelector.tsx components/admin/ConfirmModal.tsx components/admin/Toggle.tsx
```

Expected: the typecheck passes, `# pass 263`, `# fail 0`, `50`; `built in …`, `check-glass-chunk: ok`; the grep prints nothing.

- [ ] **Step 7: Commit**

```bash
git add components/ui/EventSelector.tsx components/ui/DataTable.tsx components/admin/ConfirmModal.tsx components/admin/useUnsavedChanges.tsx components/admin/Toggle.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): the race menu is one glass list; DataTable rows lose their fill; the confirm dialog follows the theme

Refs: [GLASS-23]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 4: Race results: the page, `ResultsForm` and its portals, `SelectorCard`

Tracker: `[GLASS-23]`.

**Files:**
- Modify: `components/ResultsManagerPage.tsx`, `components/ResultsForm.tsx`, `components/PicksForm.tsx` (`SelectorCard` only)
- Modify: `utils/glassSweep.test.ts` (fourteen entries out)

**Interfaces:**
- Consumes: `PageShell`, `Chip` (`components/ui/index.ts`); `alertTone`, `pickOption` (`components/ui/tokens.ts`).
- Produces: `/admin?tool=results` in v2, and the two `ResultsForm` portals each under their own `PageShell glassV2 bare`, so the driver picker and the P22 confirmation sit in the scope although they render under `<body>`. `SelectorCard` has one caller, `ResultsForm`; the member pick sheet uses its own `OptionSheet` cards.

- [ ] **Step 1: The page's scope, its panels and the two race actions**

In `components/ResultsManagerPage.tsx`:

Replace

```tsx
    EventSelector, Tile, Modal, Chip, EmptyState, NUMERIC,
} from './ui/index.ts';
import { AdminToolShell, ConfirmModal } from './admin/index.ts';
```

with

```tsx
    EventSelector, Tile, Modal, Chip, EmptyState, PageShell, NUMERIC,
} from './ui/index.ts';
import { alertTone } from './ui/tokens.ts';
import { AdminToolShell, ConfirmModal } from './admin/index.ts';
```

Then replace

```tsx
        <div className="flex flex-col w-full max-w-7xl mx-auto text-pure-white min-h-full">
```

with

```tsx
        <PageShell glassV2 bare className="flex flex-col w-full max-w-7xl mx-auto text-pure-white min-h-full">
```

Then replace

```tsx
                confirmLabel="Bring it back"
            />
        </div>
    );
};
```

with

```tsx
                confirmLabel="Bring it back"
            />
        </PageShell>
    );
};
```

The control bar and the form's panel are the page's tiles, so Open hides them:

In `components/ResultsManagerPage.tsx`, replace

```tsx
                <div className="relative z-30 glass rounded-3xl p-3 md:p-4 mb-4 md:mb-6
```

with

```tsx
                <div className="relative z-30 glass g-surface rounded-3xl p-3 md:p-4 mb-4 md:mb-6
```

Then replace

```tsx
                        <div className="glass rounded-3xl p-4 md:p-6 flex flex-col mb-4">
```

with

```tsx
                        <div className="glass g-surface rounded-3xl p-4 md:p-6 flex flex-col mb-4">
```

Cancelling a race is a group of controls inside the panel: a hairline box, so its glass button is not a third layer of glass (decision 5). Deleting the results is an alert: nested glass with the danger tint.

In `components/ResultsManagerPage.tsx`, replace

```tsx
                                <div className="flex flex-1 flex-col justify-between gap-3 rounded-xl border border-pure-white/10 bg-pure-white/5 p-4">
```

with

```tsx
                                <div className="flex flex-1 flex-col justify-between gap-3 rounded-2xl border border-pure-white/10 p-4">
```

Then replace

```tsx
                                            className="flex items-center justify-center gap-2 rounded-lg border border-pure-white/15 bg-pure-white/5 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-pure-white transition-colors hover:bg-pure-white/10 disabled:opacity-50"
```

with

```tsx
                                            className="flex items-center justify-center gap-2 rounded-lg glass-pill glass-interactive px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-pure-white disabled:opacity-50"
```

Then replace

```tsx
                                <div className="flex flex-1 flex-col justify-between gap-3 rounded-xl border border-primary-red/30 bg-primary-red/[0.06] p-4">
                                    <div>
                                        <h4 className="text-sm font-bold text-primary-red">Delete the results</h4>
```

with

```tsx
                                <div className="flex flex-1 flex-col justify-between gap-3 glass rounded-2xl p-4" style={alertTone('danger')}>
                                    <div>
                                        <h4 className="text-sm font-bold text-tone-danger">Delete the results</h4>
```

Then replace

```tsx
                                        className="flex items-center justify-center gap-2 rounded-lg border border-primary-red/40 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-primary-red transition-colors hover:bg-primary-red hover:text-on-primary"
```

with

```tsx
                                        className="flex items-center justify-center gap-2 rounded-lg border border-primary-red/40 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-tone-danger transition-colors hover:bg-primary-red hover:text-on-primary"
```

The change history's action label and the cancel reason's field:

In `components/ResultsManagerPage.tsx`, replace

```tsx
                                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-primary-red">
```

with

```tsx
                                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-tone-danger">
```

Then replace

```tsx
                    className="mt-1.5 w-full glass-pill rounded-xl px-3 py-2 text-sm text-pure-white focus:border-primary-red focus:outline-none"
```

with

```tsx
                    className="mt-1.5 w-full glass-pill rounded-xl px-3 py-2 text-sm text-pure-white"
```

- [ ] **Step 2: `ResultsForm`: the portals carry the scope**

In `components/ResultsForm.tsx`:

Replace

```tsx
import { XCircleIcon } from './icons/XCircleIcon.tsx';
```

with

```tsx
import { XCircleIcon } from './icons/XCircleIcon.tsx';
import { Chip, PageShell } from './ui/index.ts';
```

Then replace

```tsx
            {/* Portalled: the results panel around this form is glass, and its backdrop-filter
                would otherwise make these fixed overlays cover only that panel. */}
            {modalContent && createPortal(
```

with

```tsx
            {/* Portalled: the results panel around this form is glass, and its backdrop-filter
                would otherwise make these fixed overlays cover only that panel. A portal leaves the
                page's subtree, so each one carries the admin page's v2 scope on its own root. */}
            {modalContent && createPortal(
                <PageShell glassV2 bare>
```

Then replace

```tsx
                        {modalContent}
                    </div>
                </div>,
                document.body
```

with

```tsx
                        {modalContent}
                    </div>
                </div>
                </PageShell>,
                document.body
```

Then replace

```tsx
            {showP22Confirm && createPortal(
```

with

```tsx
            {showP22Confirm && createPortal(
                <PageShell glassV2 bare>
```

Then replace

```tsx
                </div>,
                document.body
            )}
        </div>
    );
};
```

with

```tsx
                </div>
                </PageShell>,
                document.body
            )}
        </div>
    );
};
```

A bare `PageShell` with no `className` is a classless block `div`; its children are `position: fixed` and nothing on it sets a transform or a filter, so the overlays still cover the viewport.

- [ ] **Step 3: `ResultsForm`: the groups, the accordion, the lock, the badges**

The form's sections and groups hold the slot cards, which are glass: they become hairline boxes, so a card is never a third layer of glass (decision 5).

In `components/ResultsForm.tsx`, replace all 6 occurrences of

```tsx
<div className="bg-pure-white/5 rounded-lg p-3 md:p-4">
```

with

```tsx
<div className="rounded-2xl border border-pure-white/10 p-3 md:p-4">
```

Then replace

```tsx
                        <section className="bg-pure-white/5 rounded-xl p-4 md:p-6 border border-pure-white/5 flex flex-col mb-6">
```

with

```tsx
                        <section className="rounded-2xl p-4 md:p-6 border border-pure-white/10 flex flex-col mb-6">
```

Then replace all 2 occurrences of

```tsx
<div className="bg-pure-white/5 border-x border-b border-pure-white/5 p-4 md:p-6 rounded-b-xl mb-6">
```

with

```tsx
<div className="border-x border-b border-pure-white/10 p-4 md:p-6 rounded-b-xl mb-6">
```

The accordion header is a control, so it is a glass pill; the open one says so with its ink, its red icon and its turned chevron, not a fill:

In `components/ResultsForm.tsx`, replace

```tsx
            className={`w-full flex items-center justify-between p-4 rounded-t-xl transition-colors border border-pure-white/5 ${
```

with

```tsx
            className={`w-full flex items-center justify-between p-4 rounded-t-xl glass-pill glass-interactive ${
```

Then replace

```tsx
? 'bg-pure-white/10 text-pure-white border-b-transparent'
```

with

```tsx
? 'text-pure-white'
```

Then replace

```tsx
: 'bg-pure-white/5 text-highlight-silver hover:bg-pure-white/10'
```

with

```tsx
: 'text-highlight-silver hover:text-pure-white'
```

The lock button keeps its tone, now the documented tone tints (`TONE_THEME`'s `/40` edge and `/10` fill) with the theme's inks; it is not glass, so its classes render:

In `components/ResultsForm.tsx`, replace

```tsx
? 'bg-red-900/20 border-primary-red text-primary-red hover:bg-primary-red hover:text-white'
```

with

```tsx
? 'border-primary-red/40 bg-primary-red/10 text-tone-danger hover:bg-primary-red hover:text-on-primary'
```

Then replace

```tsx
: 'bg-green-900/20 border-green-500 text-green-500 hover:bg-green-500 hover:text-white'
```

with

```tsx
: 'border-green-500/40 bg-green-500/10 text-tone-success hover:bg-green-500 hover:text-on-primary'
```

Then replace

```tsx
                                <span className="bg-red-500/20 text-red-500 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border border-red-500/20">
                                    Cancelled
                                </span>
```

with

```tsx
                                <Chip label="Cancelled" tone="danger" size="xs" />
```

Then replace

```tsx
                                <span className="bg-primary-red/20 text-primary-red px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border border-primary-red/20">
                                    Locked
                                </span>
```

with

```tsx
                                <Chip label="Locked" tone="danger" size="xs" />
```

- [ ] **Step 4: `ResultsForm`: the driver picker and the P22 confirmation**

In `components/ResultsForm.tsx`, replace

```tsx
                    className="w-full mb-4 p-3 rounded-lg border border-dashed border-accent-gray bg-pure-white/5 hover:bg-pure-white/10 hover:border-highlight-silver cursor-pointer flex items-center justify-center text-highlight-silver font-bold uppercase tracking-wider text-xs transition-all group"
```

with

```tsx
                    className="w-full mb-4 p-3 rounded-xl glass-pill glass-interactive flex items-center justify-center text-highlight-silver font-bold uppercase tracking-wider text-xs group"
```

The grab handle is a mark, as `Sheet`'s became in batch 4:

In `components/ResultsForm.tsx`, replace

```tsx
                            <div className="w-12 h-1.5 bg-pure-white/20 rounded-full"></div>
```

with

```tsx
                            <div className="w-12 h-1.5 bg-highlight-silver/50 rounded-full"></div>
```

The P22 confirmation keeps its amber edge (the `!` beats the material's border). Its icon plate takes the warning tone's tint, as the Race cancelled panel's badge does; white on yellow-600 is about 2.9:1, so its action takes the canvas ink pinned dark, about 6.7:1 in either theme:

In `components/ResultsForm.tsx`, replace

```tsx
                        <div className="w-16 h-16 bg-yellow-900/30 rounded-full flex items-center justify-center mx-auto mb-6 border border-yellow-500/50">
                            <XCircleIcon className="w-8 h-8 text-yellow-500" />
```

with

```tsx
                        <div className="w-16 h-16 bg-amber-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-amber-500/40">
                            <XCircleIcon className="w-8 h-8 text-tone-warning" />
```

Then replace

```tsx
                                onClick={proceedWithSave}
                                className="w-full bg-yellow-600 hover:bg-yellow-500 text-on-primary font-bold py-3 px-6 rounded-lg transition-all shadow-lg shadow-yellow-600/20 uppercase tracking-widest text-xs"
```

with

```tsx
                                onClick={proceedWithSave}
                                data-theme="dark"
                                className="w-full bg-yellow-600 hover:bg-yellow-500 text-carbon-black font-bold py-3 px-6 rounded-lg transition-all shadow-lg shadow-yellow-600/20 uppercase tracking-widest text-xs"
```

Then replace

```tsx
                                className="w-full bg-transparent hover:bg-pure-white/5 text-highlight-silver font-bold py-3 px-6 rounded-lg transition-colors border border-transparent hover:border-pure-white/10 uppercase text-xs"
```

with

```tsx
                                className="w-full glass-pill glass-interactive text-highlight-silver hover:text-pure-white font-bold py-3 px-6 rounded-lg uppercase text-xs"
```

- [ ] **Step 5: `SelectorCard`: a glass slot with the team's tint, the chosen driver lifted**

`SelectorCard` becomes the pick sheet's option card (`pickOption`): a team colour is a tint beneath the material and its edge, and the slot's driver is lifted. In `components/PicksForm.tsx`:

Replace

```tsx
import { CATEGORY_THEME, teamColor } from './ui/tokens.ts';
```

with

```tsx
import { CATEGORY_THEME, pickOption, teamColor } from './ui/tokens.ts';
```

Then replace

```tsx
    const hexToRgba = (hex: string, alpha: number) => {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };

    const showColor = (isSelected || forceColor) && color;

    const cardStyle: React.CSSProperties = showColor && !disabled ? {
        borderColor: color,
        backgroundColor: hexToRgba(color, isSelected ? 0.25 : 0.1),
        boxShadow: isSelected ? `0 10px 15px -3px ${hexToRgba(color, 0.2)}` : undefined
    } : {};
```

with

```tsx
    const showColor = (isSelected || forceColor) && color;
    // As the pick sheet's option cards: the team colour is a tint beneath the material and its edge, and the chosen
    // driver is lifted. Inline, because a class loses to the material's shorthands.
    const { lit, style: cardStyle } = pickOption(showColor && !disabled ? color : undefined, isSelected && !disabled);
```

Then replace

```tsx
                p-1.5 rounded-lg border-2 flex flex-col justify-center items-center h-full text-center
                transition-all duration-200 min-h-[3.5rem]
                ${disabled ? 'opacity-40 cursor-not-allowed pointer-events-none grayscale' : 'cursor-pointer'}
                ${isSelected && !color && !disabled ? 'bg-primary-red/20 border-primary-red shadow-lg shadow-primary-red/20' : ''}
                ${!showColor && !isSelected && !disabled ? 'border-pure-white/10 bg-pure-white/5 hover:border-highlight-silver' : ''}
```

with

```tsx
                p-1.5 rounded-xl ${lit ? 'glass-dense' : 'glass-pill'} flex flex-col justify-center items-center h-full text-center
                min-h-[3.5rem]
                ${disabled ? 'opacity-40 cursor-not-allowed pointer-events-none grayscale' : 'glass-interactive'}
```

Then replace

```tsx
'text-pure-white' : 'text-primary-red') : 'text-highlight-silver'
```

with

```tsx
'text-pure-white' : 'text-tone-danger') : 'text-highlight-silver'
```

`style={cardStyle}` on the card's `<div>` stays as it is. `pickOption` reads only `#RRGGBB` hex; the colours here come from the constructor data and `CONSTRUCTORS`, both hex. A filled results slot is lifted as the slot's current driver, as in the picker (decision 9).

- [ ] **Step 6: Drop the fourteen fixed entries**

In `utils/glassSweep.test.ts`, delete these 14 lines:

```ts
  ["components/PicksForm.tsx","${!showColor && !isSelected && !disabled ? 'border-pure-white/10 bg-pure-white/5 hover:border-highli"],
  ["components/ResultsForm.tsx","className=\"w-full mb-4 p-3 rounded-lg border border-dashed border-accent-gray bg-pure-white/5 hover:"],
  ["components/ResultsForm.tsx","<div className=\"bg-pure-white/5 rounded-lg p-3 md:p-4\">"],
  ["components/ResultsForm.tsx","? 'bg-pure-white/10 text-pure-white border-b-transparent'"],
  ["components/ResultsForm.tsx",": 'bg-pure-white/5 text-highlight-silver hover:bg-pure-white/10'"],
  ["components/ResultsForm.tsx","? 'bg-red-900/20 border-primary-red text-primary-red hover:bg-primary-red hover:text-white'"],
  ["components/ResultsForm.tsx",": 'bg-green-900/20 border-green-500 text-green-500 hover:bg-green-500 hover:text-white'"],
  ["components/ResultsForm.tsx","<section className=\"bg-pure-white/5 rounded-xl p-4 md:p-6 border border-pure-white/5 flex flex-col m"],
  ["components/ResultsForm.tsx","<div className=\"bg-pure-white/5 border-x border-b border-pure-white/5 p-4 md:p-6 rounded-b-xl mb-6\">"],
  ["components/ResultsForm.tsx","<div className=\"w-12 h-1.5 bg-pure-white/20 rounded-full\"></div>"],
  ["components/ResultsForm.tsx","<div className=\"w-16 h-16 bg-yellow-900/30 rounded-full flex items-center justify-center mx-auto mb-"],
  ["components/ResultsForm.tsx","className=\"w-full bg-transparent hover:bg-pure-white/5 text-highlight-silver font-bold py-3 px-6 rou"],
  ["components/ResultsManagerPage.tsx","<div className=\"flex flex-1 flex-col justify-between gap-3 rounded-xl border border-pure-white/10 bg"],
  ["components/ResultsManagerPage.tsx","className=\"flex items-center justify-center gap-2 rounded-lg border border-pure-white/15 bg-pure-whi"],
```

- [ ] **Step 7: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -nE '(^|[^-:])text-(red|green|yellow|amber)-[0-9]|text-primary-red|hexToRgba|focus:outline-none' components/ResultsManagerPage.tsx components/ResultsForm.tsx
grep -c "createPortal(" components/ResultsForm.tsx; grep -c "<PageShell glassV2 bare>" components/ResultsForm.tsx
```

Expected: the typecheck passes, `# pass 263`, `# fail 0`, `36`; `built in …`, `check-glass-chunk: ok`; the first grep prints only the two icon lines (`Icon className={… 'text-primary-red' …}` in the accordion header and `<CheckeredFlagIcon … text-primary-red" />`); then `2` and `2`.

- [ ] **Step 8: Commit**

```bash
git add components/ResultsManagerPage.tsx components/ResultsForm.tsx components/PicksForm.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): race results on glass v2; the results form's portals carry the scope

Refs: [GLASS-23]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 5: Members: the list, the admin member view, `PenaltyManager`

Tracker: `[GLASS-23]`.

**Files:**
- Modify: `components/ManageUsersPage.tsx`, `components/AdminUserProfileView.tsx`, `components/profile/PenaltyManager.tsx`, `components/ProfilePage.tsx` (a comment)
- Modify: `utils/glassSweep.test.ts` (two entries out)

**Interfaces:**
- Consumes: `PageShell` (`components/ui/index.ts`); `alertTone`, `SECONDARY_PILL` (`components/ui/tokens.ts`).
- Produces: `/admin?tool=manage-users` in v2, the member view included. `ProfilePage` there passes no `glassV2` (`showsOwnStanding` is false without `setActivePage`), so it inherits this page's scope, as it inherits Standings' in the inspection modal: batch 4 decision 2's classes now render as v2. Its lens tiles find no engine on admin and keep the Crystal look (decision 2).

- [ ] **Step 1: The scope, on both of the page's roots**

In `components/ManageUsersPage.tsx`:

Replace

```tsx
    PageHeader, DataTable, SegmentedControl, Chip, NUMERIC,
```

with

```tsx
    PageHeader, PageShell, DataTable, SegmentedControl, Chip, NUMERIC,
```

Then replace

```tsx
        return (
            <div className="max-w-7xl mx-auto text-pure-white h-full flex flex-col">
                <PageHeader
```

with

```tsx
        return (
            <PageShell glassV2 bare className="max-w-7xl mx-auto text-pure-white h-full flex flex-col">
                <PageHeader
```

Then replace

```tsx
                        cancelledEventIds={cancelledEventIds}
                    />
                </div>
            </div>
        );
    }
```

with

```tsx
                        cancelledEventIds={cancelledEventIds}
                    />
                </div>
            </PageShell>
        );
    }
```

Then replace

```tsx
    return (
        <div className="max-w-7xl mx-auto text-pure-white h-full flex flex-col">
            <AdminToolShell
```

with

```tsx
    return (
        <PageShell glassV2 bare className="max-w-7xl mx-auto text-pure-white h-full flex flex-col">
            <AdminToolShell
```

Then replace

```tsx
        </div>
    );
};

export default ManageUsersPage;
```

with

```tsx
        </PageShell>
    );
};

export default ManageUsersPage;
```

Then replace

```tsx
                            className="w-full glass-pill rounded-xl px-3.5 py-2.5 text-sm text-pure-white placeholder-highlight-silver/50 transition-colors focus:border-primary-red focus:outline-none"
```

with

```tsx
                            className="w-full glass-pill rounded-xl px-3.5 py-2.5 text-sm text-pure-white placeholder-highlight-silver/50"
```

In `components/ProfilePage.tsx`, the comment that said the admin view stays v1 until this batch:

Replace

```tsx
    // Your own profile is glass v2. In the Standings inspection modal this sits in Standings' scope already; in the
    // admin member view it stays v1 until the admin batch, and a PageShell without glassV2 adds no scope.
```

with

```tsx
    // Your own profile is glass v2. Elsewhere it sits in its host's scope: Standings' in the inspection modal, the member
    // list's in the admin member view, where the engine is off and its lens tiles keep the Crystal look.
```

- [ ] **Step 2: The member view: account, picks, the note and the danger zone**

In `components/AdminUserProfileView.tsx`:

Replace

```tsx
import { Tile, SectionHeader, Banner, Chip, EventSelector } from './ui/index.ts';
```

with

```tsx
import { Tile, SectionHeader, Banner, Chip, EventSelector } from './ui/index.ts';
import { alertTone } from './ui/tokens.ts';
```

The two account groups and the five pick groups hold glass controls (the switch, the selects), so they are hairline boxes (decision 5):

In `components/AdminUserProfileView.tsx`, replace all 2 occurrences of

```tsx
<div className="rounded-xl border border-pure-white/10 bg-pure-white/5 p-4">
```

with

```tsx
<div className="rounded-2xl border border-pure-white/10 p-4">
```

Then replace all 5 occurrences of

```tsx
<div className="p-4 bg-pure-white/5 rounded-xl border border-pure-white/5 space-y-3">
```

with

```tsx
<div className="rounded-2xl border border-pure-white/10 p-4 space-y-3">
```

The Make picks panel is a tile:

In `components/AdminUserProfileView.tsx`, replace

```tsx
            <div className="glass rounded-3xl p-6 mb-6 space-y-6">
```

with

```tsx
            <div className="glass g-surface rounded-3xl p-6 mb-6 space-y-6">
```

The class headings take the theme's inks (Class A the danger ink, Class B the success ink, Fastest Lap its category ink):

In `components/AdminUserProfileView.tsx`, replace

```tsx
text-primary-red">Class A Teams (Select 2)</h4>
```

with

```tsx
text-tone-danger">Class A Teams (Select 2)</h4>
```

Then replace

```tsx
text-green-500">Class B Team (Select 1)</h4>
```

with

```tsx
text-tone-success">Class B Team (Select 1)</h4>
```

Then replace

```tsx
text-purple-400">Fastest Lap Driver</h4>
```

with

```tsx
text-category-fl-ink">Fastest Lap Driver</h4>
```

Then replace

```tsx
text-primary-red">Class A Drivers (Select 3)</h4>
```

with

```tsx
text-tone-danger">Class A Drivers (Select 3)</h4>
```

Then replace

```tsx
text-green-500">Class B Drivers (Select 2)</h4>
```

with

```tsx
text-tone-success">Class B Drivers (Select 2)</h4>
```

The six selects drop the dead focus classes (`grep -c` prints 6 before, 0 after):

In `components/AdminUserProfileView.tsx`, replace all 6 occurrences of

```tsx
className="glass-pill rounded-xl px-3 py-1.5 text-pure-white text-xs focus:border-primary-red focus:outline-none w-full"
```

with

```tsx
className="glass-pill rounded-xl px-3 py-1.5 text-pure-white text-xs w-full"
```

The "Viewing as" note's ring and border classes lose to `glass-raised`'s shorthands and never rendered:

In `components/AdminUserProfileView.tsx`, replace

```tsx
                className="mb-6 rounded-xl border-b-0 ring-1 ring-pure-white/10"
```

with

```tsx
                className="mb-6 rounded-2xl"
```

The danger zone sits on the page, not in a tile, so it is the on-page alert: `glass-raised` with the Banner's tint (decision 3):

In `components/AdminUserProfileView.tsx`, replace

```tsx
            <div className="mt-8 overflow-hidden rounded-xl border border-primary-red/30 bg-primary-red/[0.06]">
                <div className="flex items-center gap-2 border-b border-primary-red/20 px-5 py-3">
                    <TrashIcon className="w-5 h-5 text-primary-red" />
                    <h3 className="text-sm font-black uppercase tracking-wider text-primary-red">
```

with

```tsx
            <div className="mt-8 overflow-hidden rounded-2xl glass-raised" style={alertTone('danger', true)}>
                <div className="flex items-center gap-2 border-b border-primary-red/20 px-5 py-3">
                    <TrashIcon className="w-5 h-5 text-primary-red" />
                    <h3 className="text-sm font-black uppercase tracking-wider text-tone-danger">
```

Then replace

```tsx
                        className="whitespace-nowrap rounded-lg border border-primary-red/40 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-primary-red transition-colors hover:bg-primary-red hover:text-on-primary"
```

with

```tsx
                        className="whitespace-nowrap rounded-lg border border-primary-red/40 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-tone-danger transition-colors hover:bg-primary-red hover:text-on-primary"
```

- [ ] **Step 3: `PenaltyManager`: a group of controls with the danger hairline**

The tribunal holds two inputs and two buttons, so it is a hairline box with the danger tone as its hairline, not an alert (decision 5). Apply stays the solid red action; Clear is the secondary pill. In `components/profile/PenaltyManager.tsx`:

Replace

```tsx
import { NUMERIC } from '../ui/index.ts';
```

with

```tsx
import { NUMERIC } from '../ui/index.ts';
import { SECONDARY_PILL } from '../ui/tokens.ts';
```

Then replace

```tsx
    <div className="mt-4 rounded-lg border border-primary-red/30 bg-primary-red/[0.08] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-primary-red">
```

with

```tsx
    <div className="mt-4 rounded-2xl border border-primary-red/30 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-tone-danger">
```

Then replace

```tsx
          <div className="flex items-center gap-1 glass-pill rounded-xl px-2 py-1 transition-colors focus-within:border-primary-red">
```

with

```tsx
          <div className="flex items-center gap-1 glass-pill rounded-xl px-2 py-1">
```

Then replace

```tsx
              className={`w-10 bg-transparent text-right text-sm text-pure-white focus:outline-none ${NUMERIC}`}
```

with

```tsx
              className={`w-10 bg-transparent text-right text-sm text-pure-white ${NUMERIC}`}
```

Then replace

```tsx
            className="w-full glass-pill rounded-xl px-2.5 py-1.5 text-sm text-pure-white focus:border-primary-red focus:outline-none"
```

with

```tsx
            className="w-full glass-pill rounded-xl px-2.5 py-1.5 text-sm text-pure-white"
```

Then replace

```tsx
            className="flex-1 rounded bg-primary-red px-4 py-2 text-xs font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
```

with

```tsx
            className="flex-1 rounded-lg bg-primary-red px-4 py-2 text-xs font-bold uppercase tracking-wider text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
```

Then replace

```tsx
            className="rounded bg-green-600 px-4 py-2 text-xs font-bold text-on-primary transition-colors hover:bg-green-500 disabled:opacity-50"
```

with

```tsx
            className={`${SECONDARY_PILL} disabled:opacity-50`}
```

- [ ] **Step 4: Drop the two fixed entries**

In `utils/glassSweep.test.ts`, delete these 2 lines:

```ts
  ["components/AdminUserProfileView.tsx","<div className=\"rounded-xl border border-pure-white/10 bg-pure-white/5 p-4\">"],
  ["components/AdminUserProfileView.tsx","<div className=\"p-4 bg-pure-white/5 rounded-xl border border-pure-white/5 space-y-3\">"],
```

- [ ] **Step 5: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -nE '(^|[^-:])text-(red|green|purple|amber)-[0-9]|text-primary-red|focus:outline-none|focus:border-' components/ManageUsersPage.tsx components/AdminUserProfileView.tsx components/profile/PenaltyManager.tsx
```

Expected: the typecheck passes, `# pass 263`, `# fail 0`, `34`; `built in …`, `check-glass-chunk: ok`; the grep prints only icon lines: the sort arrow in `ManageUsersPage.tsx` (`'text-primary-red' : 'opacity-0'`) and `<TrashIcon className="w-5 h-5 text-primary-red" />`.

- [ ] **Step 6: Commit**

```bash
git add components/ManageUsersPage.tsx components/AdminUserProfileView.tsx components/profile/PenaltyManager.tsx components/ProfilePage.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): members on glass v2; the admin member view takes the page's scope, the penalty panel its hairline

Refs: [GLASS-23]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 6: The admin home and the tool pages: Season Control, Scoring, Drivers & Teams, Schedule, Invite Codes

Tracker: `[GLASS-23]`.

**Files:**
- Modify: `components/AdminPage.tsx`, `components/admin/SeasonControlPage.tsx`, `components/ScoringSettingsPage.tsx`, `components/ManageEntitiesPage.tsx`, `components/ManageSchedulePage.tsx`, `components/AdminInvitationPage.tsx`
- Modify: `utils/glassSweep.test.ts` (ten entries out)

**Interfaces:**
- Consumes: `PageShell`, `TONE_THEME`, `Chip` (`components/ui/index.ts`); `alertTone`, `SECONDARY_PILL` (`components/ui/tokens.ts`).
- Produces: `/admin` and the tools `season`, `scoring`, `entities`, `schedule` and `invitations` in v2. The admin home's three status tiles and the codes page's three are `StatTile`s, so inside the scope they take the lens mode; admin never loads the engine, so they keep the Crystal look (decision 2). Season Control's next step is a `Tile glow`, which renders its ring inside a v2 scope (`--g-glow`), as Home's champion tile does (decision 11).

- [ ] **Step 1: The admin home**

In `components/AdminPage.tsx`:

Replace

```tsx
    PageHeader, Tile, StatTile, SectionHeader, Modal, Chip, Countdown, NUMERIC,
} from './ui/index.ts';
```

with

```tsx
    PageHeader, PageShell, Tile, StatTile, SectionHeader, Modal, Chip, Countdown, NUMERIC,
} from './ui/index.ts';
import { SECONDARY_PILL } from './ui/tokens.ts';
```

Then replace

```tsx
        <div className="w-full max-w-5xl mx-auto px-2 md:px-0 pb-20 md:pb-12">
```

with

```tsx
        <PageShell glassV2 bare className="w-full max-w-5xl mx-auto px-2 md:px-0 pb-20 md:pb-12">
```

Then replace

```tsx
                tone="warning"
            />
        </div>
    );
};
```

with

```tsx
                tone="warning"
            />
        </PageShell>
    );
};
```

The Recalculate pill's hover border lost to the material and never rendered; its label is read text, so it takes the danger ink:

In `components/AdminPage.tsx`, replace

```tsx
text-primary-red transition-colors hover:border-primary-red/50 disabled:cursor-wait disabled:opacity-60
```

with

```tsx
text-tone-danger transition-colors disabled:cursor-wait disabled:opacity-60
```

Then replace

```tsx
font-bold text-pure-white focus:border-primary-red focus:outline-none ${NUMERIC}
```

with

```tsx
font-bold text-pure-white ${NUMERIC}
```

Then replace

```tsx
                            className="rounded-lg border border-pure-white/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-highlight-silver transition-colors hover:text-pure-white disabled:opacity-40"
```

with

```tsx
                            className={`${SECONDARY_PILL} disabled:opacity-40`}
```

The tool tiles keep their `onClick`, so `Tile` adds `glass-interactive` to a see-through card, as the Gap Ladder's rows have since batch 1 (decision 10).

- [ ] **Step 2: Season Control**

In `components/admin/SeasonControlPage.tsx`:

Replace

```tsx
import { Tile, Chip } from '../ui/index.ts';
```

with

```tsx
import { Tile, Chip, PageShell } from '../ui/index.ts';
```

Then replace

```tsx
    <div className="w-full max-w-3xl mx-auto px-2 md:px-0 pb-20 md:pb-12">
```

with

```tsx
    <PageShell glassV2 bare className="w-full max-w-3xl mx-auto px-2 md:px-0 pb-20 md:pb-12">
```

Then replace

```tsx
        busyLabel="Opening…"
      />
    </div>
  );
};
```

with

```tsx
        busyLabel="Opening…"
      />
    </PageShell>
  );
};
```

`text-pure-white` on the red Run button turns near-black in light (about 3.3:1, as `d33cfef` found on Home):

In `components/admin/SeasonControlPage.tsx`, replace

```tsx
bg-primary-red text-pure-white disabled:opacity-40
```

with

```tsx
bg-primary-red text-on-primary disabled:opacity-40
```

- [ ] **Step 3: Scoring**

In `components/ScoringSettingsPage.tsx`:

Replace

```tsx
import { Tile, EmptyState, Chip, CATEGORY_THEME } from './ui/index.ts';
```

with

```tsx
import { Tile, EmptyState, Chip, PageShell, CATEGORY_THEME } from './ui/index.ts';
```

Then replace

```tsx
        <div className="w-full max-w-4xl mx-auto text-pure-white pb-24">
```

with

```tsx
        <PageShell glassV2 bare className="w-full max-w-4xl mx-auto text-pure-white pb-24">
```

Then replace

```tsx
                busyLabel="Switching…"
            />
        </div>
    );
};
```

with

```tsx
                busyLabel="Switching…"
            />
        </PageShell>
    );
};
```

Then replace

```tsx
tracking-wider text-green-400 transition-colors hover:bg-green-600 hover:text-on-primary disabled:opacity-40
```

with

```tsx
tracking-wider text-tone-success transition-colors hover:bg-green-600 hover:text-on-primary disabled:opacity-40
```

The rule-set name and the Fastest Lap bonus panels are tiles (`grep -c` prints 2 before, 0 after):

In `components/ScoringSettingsPage.tsx`, replace all 2 occurrences of

```tsx
<div className="glass rounded-3xl p-6 flex flex-col h-full">
```

with

```tsx
<div className="glass g-surface rounded-3xl p-6 flex flex-col h-full">
```

Then replace

```tsx
                                            className="text-highlight-silver/50 hover:text-primary-red transition-colors -mt-1 -mr-1 p-2 rounded-full hover:bg-pure-white/5"
```

with

```tsx
                                            className="text-highlight-silver hover:text-primary-red transition-colors -mt-1 -mr-1 p-2 rounded-full"
```

Then replace

```tsx
placeholder-highlight-silver/40 focus:border-primary-red focus:outline-none"
```

with

```tsx
placeholder-highlight-silver/40"
```

Then replace

```tsx
                                            <FastestLapIcon className="w-7 h-7 text-purple-500" />
```

with

```tsx
                                            <FastestLapIcon className="w-7 h-7 text-category-fl-ink" />
```

Then replace

```tsx
glass-pill p-3 rounded-xl group focus-within:border-primary-red/50 transition-colors">
```

with

```tsx
glass-pill p-3 rounded-xl group">
```

Then replace

```tsx
                                                className="w-full bg-transparent text-2xl font-black text-pure-white focus:outline-none text-right pr-2"
```

with

```tsx
                                                className="w-full bg-transparent text-2xl font-black text-pure-white text-right pr-2"
```

The rule-set menu: its trigger is an interactive pill, its badges are `Chip`s, and its rows a glass list (the chosen set lifted, hover no longer a fill):

In `components/ScoringSettingsPage.tsx`, replace

```tsx
                className="w-full h-12 glass-pill rounded-xl px-4 flex items-center justify-between hover:border-primary-red transition-all focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
```

with

```tsx
                className="w-full h-12 glass-pill glass-interactive rounded-xl px-4 flex items-center justify-between disabled:opacity-50 disabled:cursor-not-allowed"
```

Then replace

```tsx
                        <span className="bg-green-600/20 text-green-500 text-[10px] font-black px-2 py-1 rounded border border-green-500/30 uppercase tracking-widest">Active</span>
```

with

```tsx
                        <Chip label="Active" tone="success" size="sm" />
```

Then replace

```tsx
                    <div className="max-h-60 overflow-y-auto custom-scrollbar">
```

with

```tsx
                    <div className="max-h-60 overflow-y-auto custom-scrollbar p-1">
```

Then replace

```tsx
                                className={`w-full text-left px-4 py-4 hover:bg-pure-white/5 flex items-center justify-between transition-colors border-b border-pure-white/5 last:border-none ${selectedProfileId === p.id ? 'bg-pure-white/5' : ''}`}
```

with

```tsx
                                className={`w-full text-left px-4 py-4 flex items-center justify-between ${selectedProfileId === p.id ? 'rounded-xl glass-dense' : 'border-b border-pure-white/10 last:border-none'}`}
```

Then replace

```tsx
                                    <span className="bg-green-600/20 text-green-400 text-[8px] font-black px-1.5 py-0.5 rounded uppercase border border-green-600/30">Active System</span>
```

with

```tsx
                                    <Chip label="Active System" tone="success" size="xs" />
```

The four points grids are tiles; their hover wash goes (hover never fills, decision 7), each cell is the pill its input sits in, and the labels read at the muted ink, the floor for read text:

In `components/ScoringSettingsPage.tsx`, replace

```tsx
    <div className={`glass rounded-3xl p-5 relative overflow-hidden group ${disabled ? 'opacity-50' : ''}`}>
        <div className="absolute inset-0 bg-gradient-to-br from-pure-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></div>
```

with

```tsx
    <div className={`glass g-surface rounded-3xl p-5 relative overflow-hidden ${disabled ? 'opacity-50' : ''}`}>
```

Then replace

```tsx
            <span className="text-[10px] text-highlight-silver/50 font-bold uppercase">{subtitle}</span>
```

with

```tsx
            <span className="text-[10px] text-highlight-silver font-bold uppercase">{subtitle}</span>
```

Then replace

```tsx
                <div key={idx} className="flex flex-col items-center bg-pure-white/5 rounded-lg p-2 border border-pure-white/5">
                    <span className="text-[8px] font-black text-highlight-silver/40 mb-1 uppercase">P{idx + 1}</span>
```

with

```tsx
                <div key={idx} className="flex flex-col items-center glass-pill rounded-xl p-2">
                    <span className="text-[8px] font-black text-highlight-silver mb-1 uppercase">P{idx + 1}</span>
```

Then replace

```tsx
                        className="w-full bg-transparent text-center font-black text-lg text-pure-white focus:outline-none"
```

with

```tsx
                        className="w-full bg-transparent text-center font-black text-lg text-pure-white"
```

- [ ] **Step 4: Drivers & Teams**

In `components/ManageEntitiesPage.tsx`:

Replace

```tsx
    DataTable, SegmentedControl, Modal, Chip, NUMERIC,
    type Column, type Segment,
} from './ui/index.ts';
```

with

```tsx
    DataTable, SegmentedControl, Modal, Chip, PageShell, TONE_THEME, NUMERIC,
    type Column, type Segment,
} from './ui/index.ts';
import { SECONDARY_PILL } from './ui/tokens.ts';
```

Then replace

```tsx
        <div className="max-w-6xl mx-auto text-pure-white flex flex-col h-full">
```

with

```tsx
        <PageShell glassV2 bare className="max-w-6xl mx-auto text-pure-white flex flex-col h-full">
```

Then replace

```tsx
            </Modal>
        </div>
    );
};
```

with

```tsx
            </Modal>
        </PageShell>
    );
};
```

The Racing/Retired toggle is a chip, so it takes the documented chip tints (`TONE_THEME`) rather than a fill of its own:

In `components/ManageEntitiesPage.tsx`, replace

```tsx
                            ? 'border-green-500/30 bg-green-500/15 text-green-400'
                            : 'border-pure-white/15 bg-pure-white/5 text-highlight-silver'
```

with

```tsx
                            ? `${TONE_THEME.success.border} ${TONE_THEME.success.bg} ${TONE_THEME.success.text}`
                            : `${TONE_THEME.neutral.border} ${TONE_THEME.neutral.bg} ${TONE_THEME.neutral.text}`
```

Then replace

```tsx
                            className="whitespace-nowrap rounded-lg border border-pure-white/15 bg-pure-white/5 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-pure-white transition-colors hover:bg-pure-white/10 disabled:opacity-50"
```

with

```tsx
                            className="whitespace-nowrap rounded-lg glass-pill glass-interactive px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-pure-white disabled:opacity-50"
```

Then replace

```tsx
                            className="rounded-lg border border-pure-white/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-highlight-silver transition-colors hover:text-pure-white"
```

with

```tsx
                            className={SECONDARY_PILL}
```

The modal's five fields drop the dead focus classes (`grep -c` prints 5 before, 0 after):

In `components/ManageEntitiesPage.tsx`, delete all 5 occurrences of this text, with the space before it:

```tsx
 focus:border-primary-red focus:outline-none
```

- [ ] **Step 5: Schedule**

In `components/ManageSchedulePage.tsx`:

Replace

```tsx
import { Tile, Modal, Chip, Banner, NUMERIC } from './ui/index.ts';
```

with

```tsx
import { Tile, Modal, Chip, Banner, PageShell, NUMERIC } from './ui/index.ts';
import { SECONDARY_PILL } from './ui/tokens.ts';
```

Then replace

```tsx
        <div className="flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto text-pure-white">
```

with

```tsx
        <PageShell glassV2 bare className="flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto text-pure-white">
```

Then replace

```tsx
                    onSave={handleSave}
                />
            )}
        </div>
    );
};
```

with

```tsx
                    onSave={handleSave}
                />
            )}
        </PageShell>
    );
};
```

The importer: its Cancel, its example button, its field. Its warning `Banner` sits inside the modal and keeps the Banner's tint, which the model now covers nested (Task 2):

In `components/ManageSchedulePage.tsx`, replace

```tsx
                            className="rounded-lg border border-pure-white/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-highlight-silver transition-colors hover:text-pure-white disabled:opacity-40"
```

with

```tsx
                            className={`${SECONDARY_PILL} disabled:opacity-40`}
```

Then replace

```tsx
                        className="shrink-0 rounded border border-pure-white/10 bg-pure-white/5 px-2 py-1 text-[11px] font-bold text-highlight-silver transition-colors hover:text-pure-white"
```

with

```tsx
                        className="shrink-0 rounded-full glass-pill glass-interactive px-3 py-1 text-[11px] font-bold text-highlight-silver hover:text-pure-white"
```

Then replace

```tsx
p-4 text-xs text-pure-white focus:border-primary-red focus:outline-none ${NUMERIC}
```

with

```tsx
p-4 text-xs text-pure-white ${NUMERIC}
```

The race editor (a hand-rolled modal inside the page, so in its scope):

In `components/ManageSchedulePage.tsx`, replace

```tsx
                            <span className="text-xs font-normal text-highlight-silver bg-pure-white/5 px-2 py-0.5 rounded">Round {event.round}</span>
```

with

```tsx
                            <span className="text-xs font-normal text-highlight-silver glass-pill px-2 py-0.5 rounded-full">Round {event.round}</span>
```

Then replace

```tsx
                    <button onClick={onClose} className="p-2 hover:bg-pure-white/10 rounded-full text-highlight-silver hover:text-pure-white transition-colors">
```

with

```tsx
                    <button onClick={onClose} aria-label="Close" className="p-2 rounded-full text-highlight-silver hover:text-pure-white transition-colors">
```

Then replace

```tsx
                                className="w-full glass-pill rounded-xl px-3 py-2 text-sm text-pure-white focus:outline-none focus:border-primary-red"
```

with

```tsx
                                className="w-full glass-pill rounded-xl px-3 py-2 text-sm text-pure-white"
```

Then replace

```tsx
${isSprint ? 'text-yellow-500' : 'text-highlight-silver'}
```

with

```tsx
${isSprint ? 'text-category-sprint-ink' : 'text-highlight-silver'}
```

The two time groups hold glass fields, so they are hairline boxes; the race's keeps its red hairline (decision 5):

In `components/ManageSchedulePage.tsx`, replace

```tsx
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 bg-pure-white/5 p-4 rounded-xl border border-pure-white/5">
```

with

```tsx
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 rounded-2xl border border-pure-white/10 p-4">
```

Then replace

```tsx
highlightColor="border-yellow-500/50! text-yellow-500"
```

with

```tsx
highlightColor="border-yellow-500/50! text-category-sprint-ink"
```

Then replace

```tsx
                        <div className="bg-primary-red/5 p-4 rounded-xl border border-primary-red/20 mt-4">
```

with

```tsx
                        <div className="rounded-2xl border border-primary-red/30 p-4 mt-4">
```

Then replace

```tsx
highlightColor="text-primary-red font-black"
```

with

```tsx
highlightColor="text-tone-danger font-black"
```

Then replace

```tsx
                    <button type="button" onClick={onClose} className="px-6 py-2 text-sm font-bold text-highlight-silver hover:text-pure-white border border-accent-gray rounded-lg">Cancel</button>
```

with

```tsx
                    <button type="button" onClick={onClose} className={SECONDARY_PILL}>Cancel</button>
```

Then replace

```tsx
 focus:outline-none focus:ring-1 focus:ring-primary-red transition-all
```

with

```tsx
 transition-all
```

The race cards keep their `onClick` (decision 10).

- [ ] **Step 6: Invite codes**

In `components/AdminInvitationPage.tsx`:

Replace

```tsx
    StatTile, DataTable, SegmentedControl, Chip, Modal, NUMERIC,
    type Column, type Segment,
} from './ui/index.ts';
```

with

```tsx
    StatTile, DataTable, SegmentedControl, Chip, Modal, PageShell, NUMERIC,
    type Column, type Segment,
} from './ui/index.ts';
import { alertTone, SECONDARY_PILL } from './ui/tokens.ts';
```

Then replace

```tsx
        <div className="max-w-7xl mx-auto text-pure-white h-full flex flex-col">
```

with

```tsx
        <PageShell glassV2 bare className="max-w-7xl mx-auto text-pure-white h-full flex flex-col">
```

Then replace

```tsx
                busy={isReserving}
            />
        </div>
    );
};
```

with

```tsx
                busy={isReserving}
            />
        </PageShell>
    );
};
```

Then replace all 2 occurrences of

```tsx
<span className="block truncate text-xs font-bold text-amber-400">
```

with

```tsx
<span className="block truncate text-xs font-bold text-tone-warning">
```

Then delete all 2 occurrences of this text, with the space before it:

```tsx
 focus:border-primary-red focus:outline-none
```

Then replace

```tsx
                        className="rounded-lg border border-pure-white/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-highlight-silver transition-colors hover:text-pure-white"
```

with

```tsx
                        className={SECONDARY_PILL}
```

"Being held for" is an alert inside the code's modal:

In `components/AdminInvitationPage.tsx`, replace

```tsx
                            <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-center">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
```

with

```tsx
                            <div className="mt-4 glass rounded-2xl p-3 text-center" style={alertTone('warning')}>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-tone-warning">
```

Then replace

```tsx
                                        className="flex-1 rounded-lg border border-pure-white/15 py-2 text-xs font-bold uppercase tracking-wider text-highlight-silver hover:text-pure-white"
```

with

```tsx
                                        className="flex-1 rounded-lg glass-pill glass-interactive py-2 text-xs font-bold uppercase tracking-wider text-highlight-silver hover:text-pure-white"
```

Then replace

```tsx
                                        className="w-full rounded-lg border border-pure-white/15 bg-pure-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-pure-white transition-colors hover:bg-pure-white/10"
```

with

```tsx
                                        className="w-full rounded-lg glass-pill glass-interactive px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-pure-white"
```

Then replace

```tsx
text-xs font-bold uppercase tracking-wider text-primary-red transition-colors hover:bg-primary-red hover:text-on-primary
```

with

```tsx
text-xs font-bold uppercase tracking-wider text-tone-danger transition-colors hover:bg-primary-red hover:text-on-primary
```

- [ ] **Step 7: Drop the ten fixed entries**

In `utils/glassSweep.test.ts`, delete these 10 lines:

```ts
  ["components/AdminInvitationPage.tsx","className=\"w-full rounded-lg border border-pure-white/15 bg-pure-white/5 px-4 py-2.5 text-xs font-bo"],
  ["components/ManageEntitiesPage.tsx",": 'border-pure-white/15 bg-pure-white/5 text-highlight-silver'"],
  ["components/ManageEntitiesPage.tsx","className=\"whitespace-nowrap rounded-lg border border-pure-white/15 bg-pure-white/5 px-4 py-2 text-["],
  ["components/ManageSchedulePage.tsx","className=\"shrink-0 rounded border border-pure-white/10 bg-pure-white/5 px-2 py-1 text-[11px] font-b"],
  ["components/ManageSchedulePage.tsx","<span className=\"text-xs font-normal text-highlight-silver bg-pure-white/5 px-2 py-0.5 rounded\">Roun"],
  ["components/ManageSchedulePage.tsx","<button onClick={onClose} className=\"p-2 hover:bg-pure-white/10 rounded-full text-highlight-silver h"],
  ["components/ManageSchedulePage.tsx","<div className=\"grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 bg-pure-white/5 p-4 rounded-xl borde"],
  ["components/ScoringSettingsPage.tsx","className=\"text-highlight-silver/50 hover:text-primary-red transition-colors -mt-1 -mr-1 p-2 rounded"],
  ["components/ScoringSettingsPage.tsx","className={`w-full text-left px-4 py-4 hover:bg-pure-white/5 flex items-center justify-between trans"],
  ["components/ScoringSettingsPage.tsx","<div key={idx} className=\"flex flex-col items-center bg-pure-white/5 rounded-lg p-2 border border-pu"],
```

- [ ] **Step 8: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -nE '(^|[^-:])text-(red|green|yellow|purple|amber)-[0-9]|focus:outline-none|focus:border-|focus:ring-|focus-within:border-' components/AdminPage.tsx components/admin/SeasonControlPage.tsx components/ScoringSettingsPage.tsx components/ManageEntitiesPage.tsx components/ManageSchedulePage.tsx components/AdminInvitationPage.tsx
grep -c "PageShell glassV2 bare" components/AdminPage.tsx components/admin/SeasonControlPage.tsx components/ScoringSettingsPage.tsx components/ManageEntitiesPage.tsx components/ManageSchedulePage.tsx components/AdminInvitationPage.tsx
```

Expected: the typecheck passes, `# pass 263`, `# fail 0`, `24`; `built in …`, `check-glass-chunk: ok`; the first grep prints nothing; then `1` for each of the six files.

- [ ] **Step 9: Commit**

```bash
git add components/AdminPage.tsx components/admin/SeasonControlPage.tsx components/ScoringSettingsPage.tsx components/ManageEntitiesPage.tsx components/ManageSchedulePage.tsx components/AdminInvitationPage.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): the admin home, Season Control, scoring, drivers, schedule and invite codes on glass v2

Refs: [GLASS-23]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 7: The database editor and announcements

Tracker: `[GLASS-23]`.

**Files:**
- Modify: `components/DatabaseManagerPage.tsx`, `components/AdminAnnouncementsPage.tsx`
- Modify: `utils/glassSweep.test.ts` (eleven entries out)

**Interfaces:**
- Consumes: `PageShell`, `TONE_THEME` (`components/ui/index.ts`); `alertTone` (`components/ui/tokens.ts`).
- Produces: `/admin?tool=database` and `/admin?tool=announcements` in v2. After this task every admin destination in `ADMIN_TOOLS`, and the tile menu, carries the scope.

- [ ] **Step 1: The database editor: scope, list and badges**

In `components/DatabaseManagerPage.tsx`:

Replace

```tsx
import { NUMERIC } from './ui/index.ts';
```

with

```tsx
import { NUMERIC, PageShell, TONE_THEME } from './ui/index.ts';
import { alertTone } from './ui/tokens.ts';
```

Then replace

```tsx
        <div className="flex flex-col h-full overflow-hidden text-pure-white w-full max-w-7xl mx-auto">
```

with

```tsx
        <PageShell glassV2 bare className="flex flex-col h-full overflow-hidden text-pure-white w-full max-w-7xl mx-auto">
```

Then replace

```tsx
            </ConfirmModal>
        </div>
    );
};
```

with

```tsx
            </ConfirmModal>
        </PageShell>
    );
};
```

The status badges become the documented chip tints, with the theme's inks (`text-emerald-400`, `text-amber-300` and `text-red-400` were dark-only steps); "exempt" and "admin" keep their brighter ink on the neutral tint:

In `components/DatabaseManagerPage.tsx`, replace

```tsx
        let colorClasses = "bg-pure-white/10 text-highlight-silver border-pure-white/20";

        if (['paid', 'active', 'yes', 'completed', 'enabled', 'normal', 'verified'].includes(lower)) {
            colorClasses = "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
        } else if (['exempt', 'admin'].includes(lower)) {
            colorClasses = "bg-pure-white/15 text-pure-white border-pure-white/40";
        } else if (['pending', 'reserved', 'flagged', 'maintenance'].includes(lower)) {
            colorClasses = "bg-amber-500/15 text-amber-300 border-amber-500/30";
        } else if (['unpaid', 'used', 'no', 'disabled', 'failed', 'locked'].includes(lower)) {
            colorClasses = "bg-red-500/15 text-red-400 border-red-500/30";
        } else if (header === 'Action') {
            colorClasses = "bg-primary-red/20 text-primary-red border-primary-red/30 font-black";
        }
```

with

```tsx
        const tone = (t: keyof typeof TONE_THEME) => `${TONE_THEME[t].bg} ${TONE_THEME[t].text} ${TONE_THEME[t].border}`;
        let colorClasses = tone('neutral');

        if (['paid', 'active', 'yes', 'completed', 'enabled', 'normal', 'verified'].includes(lower)) {
            colorClasses = tone('success');
        } else if (['exempt', 'admin'].includes(lower)) {
            colorClasses = `${TONE_THEME.neutral.bg} text-pure-white ${TONE_THEME.neutral.border}`;
        } else if (['pending', 'reserved', 'flagged', 'maintenance'].includes(lower)) {
            colorClasses = tone('warning');
        } else if (['unpaid', 'used', 'no', 'disabled', 'failed', 'locked'].includes(lower)) {
            colorClasses = tone('danger');
        } else if (header === 'Action') {
            colorClasses = `${tone('danger')} font-black`;
        }
```

Then replace

```tsx
            <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-500/10 text-amber-400 border border-amber-500/30 font-mono">
```

with

```tsx
            <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${TONE_THEME.warning.bg} ${TONE_THEME.warning.text} ${TONE_THEME.warning.border} font-mono`}>
```

Then replace

```tsx
            <span className="font-mono font-bold text-emerald-400">
```

with

```tsx
            <span className="font-mono font-bold text-tone-success">
```

Then replace

```tsx
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-pure-white/5 border border-pure-white/10 text-highlight-silver text-[11px]">
```

with

```tsx
            <span className={`font-mono font-bold px-2 py-0.5 rounded border ${TONE_THEME.neutral.bg} ${TONE_THEME.neutral.border} text-highlight-silver text-[11px]`}>
```

The document list is the page's tile (a glass list: plain rows with hairlines, the same on a phone, where each row was a filled card); the collection picker and refresh are controls:

In `components/DatabaseManagerPage.tsx`, replace

```tsx
                <div className="flex-1 glass-dense rounded-3xl overflow-hidden flex flex-col min-h-0">
```

with

```tsx
                <div className="flex-1 glass-dense g-surface rounded-3xl overflow-hidden flex flex-col min-h-0">
```

Then replace

```tsx
tracking-wider focus:outline-none focus:border-primary-red focus:ring-1 focus:ring-primary-red transition-colors text-xs md:text-sm
```

with

```tsx
tracking-wider text-xs md:text-sm
```

Then replace

```tsx
                                className="p-2 hover:bg-pure-white/10 rounded-full transition-colors text-highlight-silver hover:text-pure-white border border-transparent hover:border-pure-white/10"
```

with

```tsx
                                className="p-2 glass-pill glass-interactive rounded-full text-highlight-silver hover:text-pure-white"
```

Then replace

```tsx
                                <div className="p-2 md:p-0 space-y-2 md:space-y-0">
```

with

```tsx
                                <div className="px-2 md:px-0">
```

Then replace

```tsx
                                                className="group relative flex flex-col md:grid md:grid-cols-12 md:gap-4 p-4 md:p-3 rounded-lg md:rounded-none md:border-b border-pure-white/10 bg-pure-white/5 md:bg-transparent hover:bg-pure-white/5 transition-all cursor-pointer border border-pure-white/5 md:border-x-0 md:border-t-0 shadow-md md:shadow-none animate-fade-in"
```

with

```tsx
                                                className="group relative flex flex-col md:grid md:grid-cols-12 md:gap-4 p-4 md:p-3 border-b border-pure-white/10 cursor-pointer animate-fade-in"
```

- [ ] **Step 2: The database editor: the document modal**

The modal's close button is a glass control; the editor body is nested glass inside the modal (rollout spec, section 2), so its copy button becomes a plain icon button rather than a third layer of glass (decision 5); the JSON takes the success ink, which follows the theme:

In `components/DatabaseManagerPage.tsx`, replace

```tsx
                                className="bg-pure-white/10 hover:bg-pure-white/20 text-pure-white rounded-full p-2 transition-colors"
```

with

```tsx
                                aria-label="Close"
                                className="glass-pill glass-interactive text-pure-white rounded-full p-2"
```

Then replace

```tsx
                        <div className="flex-1 bg-elev-3 p-0 relative overflow-hidden flex flex-col">
```

with

```tsx
                        <div className="flex-1 glass p-0 relative overflow-hidden flex flex-col">
```

Then replace

```tsx
                                <button onClick={handleCopyToClipboard} className="p-2 glass-pill glass-interactive rounded-full text-highlight-silver hover:text-pure-white transition-colors" title="Copy JSON">
```

with

```tsx
                                <button onClick={handleCopyToClipboard} className="p-2 rounded-full text-highlight-silver hover:text-pure-white transition-colors" title="Copy JSON">
```

Then replace

```tsx
                                className="w-full h-full bg-transparent text-green-400 font-mono
```

with

```tsx
                                className="w-full h-full bg-transparent text-tone-success font-mono
```

The footer: the delete question in the danger ink, Cancel a pill, the syntax error an alert, Delete the danger outline the other admin pages use:

In `components/DatabaseManagerPage.tsx`, replace

```tsx
                                    <div className="flex-1 text-red-500 font-bold text-sm text-center md:text-left">
```

with

```tsx
                                    <div className="flex-1 text-tone-danger font-bold text-sm text-center md:text-left">
```

Then replace

```tsx
                                            className="flex-1 md:flex-none px-4 py-3 md:py-2 bg-transparent border border-highlight-silver text-highlight-silver font-bold rounded-lg text-xs uppercase hover:text-pure-white hover:border-pure-white transition-colors"
```

with

```tsx
                                            className="flex-1 md:flex-none px-4 py-3 md:py-2 glass-pill glass-interactive text-highlight-silver font-bold rounded-lg text-xs uppercase hover:text-pure-white"
```

Then replace

```tsx
                                            <p className="text-xs font-bold text-red-500 bg-red-900/20 px-3 py-2 rounded border border-red-500/30 text-center md:text-left">
```

with

```tsx
                                            <p className="glass rounded-2xl px-3 py-2 text-xs font-bold text-tone-danger text-center md:text-left" style={alertTone('danger')}>
```

Then replace

```tsx
                                            className="px-4 py-3 md:py-2 bg-red-900/20 hover:bg-red-900/40 text-red-500 font-bold rounded-lg border border-red-500/30 text-xs md:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50 flex-1 md:flex-none"
```

with

```tsx
                                            className="px-4 py-3 md:py-2 text-tone-danger font-bold rounded-lg border border-primary-red/40 hover:bg-primary-red hover:text-on-primary text-xs md:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50 flex-1 md:flex-none"
```

- [ ] **Step 3: Announcements**

In `components/AdminAnnouncementsPage.tsx`:

Replace

```tsx
import { Countdown, SegmentedControl, Chip, EventSelector, type Segment } from './ui/index.ts';
```

with

```tsx
import { Countdown, SegmentedControl, Chip, EventSelector, PageShell, type Segment } from './ui/index.ts';
import { alertTone } from './ui/tokens.ts';
```

Then replace

```tsx
        <div className="max-w-4xl mx-auto text-pure-white h-full flex flex-col">
```

with

```tsx
        <PageShell glassV2 bare className="max-w-4xl mx-auto text-pure-white h-full flex flex-col">
```

Then replace

```tsx
                busyLabel="Pausing…"
            />
        </div>
    );
};
```

with

```tsx
                busyLabel="Pausing…"
            />
        </PageShell>
    );
};
```

The three tabs share one panel, the page's tile:

In `components/AdminAnnouncementsPage.tsx`, replace

```tsx
                <div className="glass rounded-3xl">
```

with

```tsx
                <div className="glass g-surface rounded-3xl">
```

The headings and labels take the theme's tone inks (`text-indigo-300` is exactly the dark tone-info step, which has a light shade of its own):

In `components/AdminAnnouncementsPage.tsx`, replace

```tsx
${maintenance?.enabled ? 'text-primary-red' : 'text-pure-white'}
```

with

```tsx
${maintenance?.enabled ? 'text-tone-danger' : 'text-pure-white'}
```

Then replace

```tsx
${announcement?.active ? 'text-green-500' : 'text-pure-white'}
```

with

```tsx
${announcement?.active ? 'text-tone-success' : 'text-pure-white'}
```

Then replace

```tsx
${generalAnnouncement?.active ? 'text-indigo-300' : 'text-pure-white'}
```

with

```tsx
${generalAnnouncement?.active ? 'text-tone-info' : 'text-pure-white'}
```

Then replace

```tsx
<span className="text-xs font-bold text-green-400 uppercase tracking-widest">Active Event</span>
```

with

```tsx
<span className="text-xs font-bold text-tone-success uppercase tracking-widest">Active Event</span>
```

Then replace

```tsx
<span className="text-xs font-bold text-indigo-300 uppercase tracking-widest">Active Message</span>
```

with

```tsx
<span className="text-xs font-bold text-tone-info uppercase tracking-widest">Active Message</span>
```

Muted read text at reduced opacity falls below the floor (DESIGN.md, Accessibility). Each line appears twice, once per announcement tab:

In `components/AdminAnnouncementsPage.tsx`, replace all 2 occurrences of

```tsx
text-sm text-highlight-silver opacity-80 mt-1
```

with

```tsx
text-sm text-highlight-silver mt-1
```

Then replace all 2 occurrences of

```tsx
text-xs flex items-center gap-1.5 text-highlight-silver/70
```

with

```tsx
text-xs flex items-center gap-1.5 text-highlight-silver
```

The two live announcements are alerts inside the panel, with the success and the info tint:

In `components/AdminAnnouncementsPage.tsx`, replace

```tsx
                                <div className="bg-green-900/20 border border-green-500/30 rounded-xl p-6 mb-6 text-center md:text-left">
```

with

```tsx
                                <div className="glass rounded-2xl p-6 mb-6 text-center md:text-left" style={alertTone('success')}>
```

Then replace

```tsx
                                <div className="bg-indigo-500/10 border border-indigo-500/40 rounded-xl p-6 mb-6 text-center md:text-left">
```

with

```tsx
                                <div className="glass rounded-2xl p-6 mb-6 text-center md:text-left" style={alertTone('info')}>
```

Their two Clear buttons take the danger outline the other admin pages use:

In `components/AdminAnnouncementsPage.tsx`, replace all 2 occurrences of

```tsx
className="mt-6 w-full bg-red-600/20 hover:bg-red-600/40 text-red-400 border border-red-500/30 font-bold py-3 px-4 rounded-xl text-xs uppercase tracking-widest transition-colors"
```

with

```tsx
className="mt-6 w-full border border-primary-red/40 text-tone-danger hover:bg-primary-red hover:text-on-primary font-bold py-3 px-4 rounded-xl text-xs uppercase tracking-widest transition-colors"
```

Then replace

```tsx
                                            className="mt-2 rounded-lg border border-pure-white/15 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-pure-white transition-colors hover:bg-pure-white/10 disabled:opacity-40"
```

with

```tsx
                                            className="mt-2 rounded-lg glass-pill glass-interactive px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-pure-white disabled:opacity-40"
```

The three fields drop their focus classes:

In `components/AdminAnnouncementsPage.tsx`, replace

```tsx
p-4 text-sm text-pure-white focus:border-primary-red focus:outline-none"
```

with

```tsx
p-4 text-sm text-pure-white"
```

Then replace

```tsx
p-4 text-sm text-pure-white focus:border-green-500 outline-none"
```

with

```tsx
p-4 text-sm text-pure-white"
```

Then replace

```tsx
p-4 text-sm text-pure-white focus:border-primary-red outline-none min-h-[120px] resize-none"
```

with

```tsx
p-4 text-sm text-pure-white min-h-[120px] resize-none"
```

The live results icon keeps its pulse: it is a status light, not an alert, as the dues dot is.

- [ ] **Step 4: Drop the eleven fixed entries**

In `utils/glassSweep.test.ts`, delete these 11 lines:

```ts
  ["components/AdminAnnouncementsPage.tsx","className=\"mt-2 rounded-lg border border-pure-white/15 px-4 py-2 text-[11px] font-bold uppercase tra"],
  ["components/AdminAnnouncementsPage.tsx","<div className=\"bg-green-900/20 border border-green-500/30 rounded-xl p-6 mb-6 text-center md:text-l"],
  ["components/DatabaseManagerPage.tsx","let colorClasses = \"bg-pure-white/10 text-highlight-silver border-pure-white/20\";"],
  ["components/DatabaseManagerPage.tsx","colorClasses = \"bg-pure-white/15 text-pure-white border-pure-white/40\";"],
  ["components/DatabaseManagerPage.tsx","<span className=\"font-mono font-bold px-2 py-0.5 rounded bg-pure-white/5 border border-pure-white/10"],
  ["components/DatabaseManagerPage.tsx","className=\"p-2 hover:bg-pure-white/10 rounded-full transition-colors text-highlight-silver hover:tex"],
  ["components/DatabaseManagerPage.tsx","className=\"group relative flex flex-col md:grid md:grid-cols-12 md:gap-4 p-4 md:p-3 rounded-lg md:ro"],
  ["components/DatabaseManagerPage.tsx","className=\"bg-pure-white/10 hover:bg-pure-white/20 text-pure-white rounded-full p-2 transition-color"],
  ["components/DatabaseManagerPage.tsx","<div className=\"flex-1 bg-elev-3 p-0 relative overflow-hidden flex flex-col\">"],
  ["components/DatabaseManagerPage.tsx","<p className=\"text-xs font-bold text-red-500 bg-red-900/20 px-3 py-2 rounded border border-red-500/3"],
  ["components/DatabaseManagerPage.tsx","className=\"px-4 py-3 md:py-2 bg-red-900/20 hover:bg-red-900/40 text-red-500 font-bold rounded-lg bor"],
```

- [ ] **Step 5: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -nE '(^|[^-:])text-(red|green|emerald|amber|indigo)-[0-9]|focus:outline-none|focus:border-|bg-elev-' components/DatabaseManagerPage.tsx components/AdminAnnouncementsPage.tsx
grep -o '"components/[^"]*"' utils/glassSweep.test.ts | sort | uniq -c
```

Expected: the typecheck passes, `# pass 263`, `# fail 0`, `13`; `built in …`, `check-glass-chunk: ok`; the first grep prints nothing; the count lists only `components/LoadingSkeleton.tsx` (2), `components/SessionWarningModal.tsx` (1) and `components/ui/Banner.tsx` (5), and `App.tsx`'s five entries are the rest of the 13 (decision 12).

- [ ] **Step 6: Commit**

```bash
git add components/DatabaseManagerPage.tsx components/AdminAnnouncementsPage.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): the database editor and announcements on glass v2; every admin page is converted

Refs: [GLASS-23]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 8: Batch close: the preview, the member pages, the admin run, the design note and the user's review

Tracker: `[GLASS-23]`.

**Files:**
- Create (gitignored): shots under `.superpowers/glass-v2/b5/after/`, `b5/member/`, `b5/auth/`, `b5/si/` (and `b5/si2/` if a second run is needed), `b5/close/`
- Modify: `DESIGN.md` (the `### v2 rollout` note, Themes, `DataTable`)

**Interfaces:**
- Consumes: everything above; the Task 1 tools.
- Produces: one docs commit, then a stop for the user's review. No merge.

- [ ] **Step 1: The whole suite**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs && grep -c '^  \["' utils/glassSweep.test.ts && git status --short
```

Expected: the typecheck passes, `# pass 263`, `# fail 0`, `built in …`, `check-glass-chunk: ok`, `13`, and `git status` showing nothing but `dev-preview.*`.

- [ ] **Step 2: The preview, the member pages and the sign-in screen, after**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs $S/b5/after $S/b5-preview.json
$S/si-contrast.sh $S/b5/after > $S/b5/after-contrast.txt; echo "after exit $?"; awk '$3 < 4.5' $S/b5/after-contrast.txt
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs $S/b5/member $S/b5-member.json
$S/si-contrast.sh $S/b5/member > $S/b5/member-contrast.txt; echo "member exit $?"; awk '$3 < 4.5' $S/b5/member-contrast.txt
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-out.mjs $S/b5/auth $S/b5-auth.json; kill $APP
$S/si-contrast.sh $S/b5/auth > $S/b5/auth-contrast.txt; echo "auth exit $?"; awk '$3 < 4.5' $S/b5/auth-contrast.txt
```

Expected: `{"ok":true,"shots":42,"failed":[]}`; then an exit of 0, or 1 with only lines whose worst is under about 2:1 (a point on text or a glyph: look at it in the PNG and note it); `{"ok":true,"shots":60,"failed":[]}` and the same rule; `{"ok":true,"shots":12,"answered":6,…}` with `blocked` holding only `WRITE …` entries, and the same rule. `FAILED`, `NO-PNG`, `NO-PROBES-FILE`, `NO-PROBES` or `ERROR` is a failure of the shot, not of the page: find out why before going on. A `FORBIDDEN` entry: stop at once and report.

- [ ] **Step 3: Look at the preview and the member pages**

Open these (Read tool), each beside its `b5/before/` or `b5/member-before/` twin:

| Shot | Must show |
|---|---|
| `p-results-*` (all six) | The results panel as glass in Clear and Frosted, gone in Open; the session and the groups as hairline boxes with no grey fill; the slot cards as glass pills with their team tint and edge, each filled slot lifted; "Cancelled"/"Locked" as chips where they apply; the lock button's tone tint |
| `p-sprint-dark-clear`, `-light-open` | Two accordion headers as glass pills, the open one in the bright ink with its red icon; the body a hairline box under it |
| `p-cancelled-form-dark-clear` | The "Cancelled" chip; the lock and save buttons as dimmed pills |
| `p-driver-dark-clear`, `-light-clear`, `-light-open` | The driver picker over the page (the portal is in scope, so its glass is v2): Clear Selection as a pill, the grab handle a muted mark on a phone, the twelve cards tinted, Azure Driver 1 lifted; in Open the picker kept |
| `p-p22-dark-clear`, `-light-clear` | The amber edge kept, the icon plate an amber tint, "Yes, Proceed Anyway" in near-black on yellow in both themes, Cancel a pill |
| `p-tribunal-dark-clear`, `-light-clear`, `-light-open` | The Score Adjustment alert now tinted red under its glass; the Penalty Tribunal a hairline box with a red hairline, its title in the danger ink, its fields as pills, Apply solid red, Clear a pill; in Open the alert kept and the tribunal's hairline on the field |
| `m-picks-menu-*`, `m-race-menu-*` (dark Clear, light Clear, light Open) | The race menu: the selected race's row lifted (`glass-dense`, rounded, inset from the menu's edge), the others plain rows with hairlines and no fill, the "All" filter as the lens |
| `m-review-error-*`, `m-partial-review-*` (dark Clear, light Clear) | The callouts tinted under their glass: red for "not locked in", amber for the empty slots; inks unchanged |
| `m-history-dark-clear`, `-light-clear` | The Score Adjustment tinted; the category buttons unchanged to the eye (`glass-interactive` changes only the pointer and the press) |
| `m-cancelled-dark-clear`, `-light-open` | The cancelled panel with a faint red tint under its glass and its edge; in Open the panel gone, as before |
| `m-edit-dark-clear`, `-light-clear` | The edit form's Cancel as a glass pill beside the solid Save |
| `m-league-*`, `m-hall-*` (dark Clear, light Clear) | The Hall of Fame tile's Open pill and the Hall's back and Retry pills unchanged to the eye |
| `m-champion-dark-clear`, `-light-clear` | "Hall of Fame" now a glass pill beside the solid red "View final standings" |

Compare every `m-*` shot with its `b5/member-before/` twin: nothing else may differ. A difference elsewhere is a change this batch did not plan: find its cause before going on.

- [ ] **Step 4: The admin run (sign-in 1 of 2)**

This signs in as the E2E admin, a different account from the member every earlier batch used; the member account is not used in this batch (decision 16). Firebase throttles each account on its own: if anything signed in as the admin in the last 15 minutes (an E2E run), wait until 15 minutes have passed.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
SI_ROLE=admin node $S/signed-in.mjs $S/b5/si $S/b5-admin.json; kill $APP
date -u +%FT%TZ > $S/b5/si/signed-in-at.txt
```

The run takes about 25 minutes (23 pages, six combinations each). Expected: one JSON line with `"ok":true`, `"role":"E2E_ADMIN"`, `"shots":138`, `"perf":[]`, and `blocked` holding only `WRITE …` entries (check `$S/b5/si/result.json`; App writes defaults on load when a document is missing, and an admin page may read through a callable, which the rule also aborts: a page that then shows an error is recorded, not retried). If it ends otherwise, do not retry in a loop:
- exit 2 (`lacks E2E_ADMIN_EMAIL…`): report and stop.
- `reason` naming `TOO_MANY_ATTEMPTS_TRY_LATER`: report and stop; the user decides when to try again.
- any `FORBIDDEN` entry: stop at once and report it. Something in the local app reached for production.
- a `failed` entry naming a click (`dues`, `recalc`, `results-menu`, `results-form`, `member`, `entity`, `schedule-edit`, `schedule-import`, `invitation`, `database-doc`, `announce-general`): a name or a selector changed, or the list was empty on staging. Look at that page's PNG, fix the entry in `b5-admin.json`, and carry it into Step 7.
- a `failed` entry with `scroll: …`: look at that page's top shot to see whether it loaded, and carry the page into Step 7.

- [ ] **Step 5: Look at the admin pages**

Open these shots. If one shows the sign-in screen, a spinner, the member Home or an access refusal, the run did not reach that page as an admin: record it and carry it into Step 7.

| Shot | Must show |
|---|---|
| `admin-*` (all six) | "ADMIN", the three status tiles in the Crystal look (no bend: admin loads no engine), the tool tiles as glass in Clear and Frosted and gone in Open, the Recalculate pill's label in the danger ink |
| `dues-dark-clear`, `-light-clear` | The dues modal: the amount field as a pill, Cancel a glass pill, Save solid red |
| `recalc-dark-clear`, `-light-clear` | The warning confirm dialog: "Recalculate" in near-black on amber in both themes, Cancel a pill |
| `results-menu-dark-clear`, `-light-clear` | The race menu over the control bar: filters with the lens, rows plain with hairlines |
| `results-form-*` (all six) | As `p-results`, on staging's race: the control bar and the results panel tiles, gone in Open with the form's hairlines and pills on the field |
| `results-low-dark-clear`, `-light-clear`, `-light-open` | "Cancel this race" a hairline box with its pill, "Delete the results" a red-tinted alert with its title and button in the danger ink; in Open the alert kept |
| `members-dark-clear`, `-light-clear` | The search pill, the filter, the member table with no row fill |
| `member-*` (all six), `member-low-dark-clear`, `-light-open` | The member view: the Account tile with two hairline boxes, the Make picks tile, the "Viewing as" banner, then the member's `ProfilePage` in v2 (its identity tile in the Crystal look); in Open the tiles gone and the banner kept |
| `scoring-dark-clear`, `-light-clear`, `scoring-low-dark-clear` | The rule-set menu as a pill with the Active chip, the two panels and the four points grids as glass, the cells as pills with their labels readable |
| `entities-dark-clear`, `-light-clear`, `entity-dark-clear` | The table with the Racing/Retired chips in their tints; the edit modal with pill fields and Cancel a pill |
| `schedule-*` (dark Clear, light Clear, light Open), `schedule-edit-dark-clear`, `-light-clear`, `schedule-import-dark-clear` | The race cards; the editor with the Round pill, the two time groups as hairline boxes (the race's red), Cancel a pill; the importer with its nested warning banner tinted amber, the example pill |
| `invitations-dark-clear`, `-light-clear`, `invitation-dark-clear` | The three status tiles in the Crystal look, the table; the code modal with its pills (and "Being held for" as an amber-tinted alert if the first code is held) |
| `database-dark-clear`, `-light-clear`, `-light-open`, `database-doc-dark-clear`, `-light-clear` | The document list as one glass tile with hairline rows and chip-tinted badges, gone in Open with the rows on the field; the editor modal with its glass body, the JSON in the success ink, Close a pill |
| `announcements-*` (dark Clear, light Clear, light Open), `announce-general-dark-clear` | The panel as glass, gone in Open; the headings in their tone inks; a live announcement, if staging has one, as a tinted alert |
| `season-*` (all six) | "SEASON CONTROL", the steps as tiles, the next step with its red ring in Clear and Frosted (decision 11), the Run buttons' labels white on red in light |

- [ ] **Step 6: Contrast on the admin pages**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
$S/si-contrast.sh $S/b5/si > $S/b5/si-contrast.txt; echo "si exit $?"; awk '$3 < 4.5' $S/b5/si-contrast.txt
```

Expected as in Step 2. A real failure is a surface, field or control point under 4.5:1 for muted ink. Look for the same kind of point on a converted member page, in `b1/si` to `b4/si`. If the failure is the shared material's (the same values on every v2 page), report it at the review with its figures and do not tune it here. If it is this batch's own (an ink, a tint or a placement this batch chose), fix it in this batch in the global order and re-check it in the second run.

If `lint.sh` with the preview present and `npm run lint` without it ever disagree, trust `npm run lint` and tell the user.

- [ ] **Step 7: The second run, only if needed (sign-in 2 of 2)**

Run it only if Steps 5–6 changed code or left a page unshot. Wait until 15 minutes have passed since `b5/si/signed-in-at.txt`. Write `.superpowers/glass-v2/b5-admin-2.json` holding only the pages to reshoot (entries as in `b5-admin.json`), and run Step 4's commands with `$S/b5/si2 $S/b5-admin-2.json`. The same stop rules apply. Repeat Steps 5–6 on `b5/si2`.

- [ ] **Step 8: v1 still the same**

```bash
.superpowers/glass-v2/v1-same.sh b5/close
```

Expected: eight `identical` lines. The preview's v1 views (Home and the five banners) render none of this batch's components on their v1 path; a `DIFFERENT` counts only if it repeats on a rerun (`b5/close2`).

- [ ] **Step 9: The design note**

In `DESIGN.md`, replace

```markdown
`glassV2` only as itself: `ProfilePage` is v2 as your own page, inherits the scope in the Standings
inspection modal, and stays v1 in the admin member view.
```

with

```markdown
`glassV2` only as itself: `ProfilePage` is v2 as your own page and inherits the scope in the Standings
inspection modal and in the admin member view. A portal leaves its page's subtree, so its root is a
`PageShell glassV2 bare` of its own (`ResultsForm`'s driver picker and P22 confirmation).
```

Then replace

```markdown
  switch and the Race modal alike. Hover never fills a row or a menu item: a menu item's ink brightens,
  and the history and usage rows and the League link pills have no hover cue yet.
```

with

```markdown
  switch, the Race modal and the race menu alike. Hover never fills a row or a menu item: a menu
  item's ink brightens, as does the race menu's place line; the history and usage rows, the League
  link pills, the admin tables' rows and the rule-set menu's and database's rows have no hover cue yet.
- **Alerts** carry their tone as an edge and a tint beneath the material (`alertTone` in
  `components/ui/tokens.ts`). Nested in a tile, a modal or a sheet an alert is `glass` at
  `ALERT_TINT_ALPHA` (0.12); on the page it is `glass-raised` at the Banner's 0.24.
  `glassContrast.test.ts` holds body, muted and the tone's ink over both, and over a `Banner` nested
  in a tile or a modal. A group of controls inside a tile or a modal (a form's fields, a switch and
  its Save) is a hairline box, not glass, so no glass sits three deep: the model covers two levels.
```

Then replace

```markdown
Converted: Home, Standings, Race, League, Profile and the sign-in screen. Admin and the shell are
still v1.
```

with

```markdown
Converted: every page, admin included. The shell (header, side menu, tab bar, toast and the three
announcement banners) is still v1 until promotion; admin never loads the engine, so its stat tiles
keep the Crystal look.
```

Then replace

```markdown
   get white glass under white ink. Toast keeps its own tone fills.
```

with

```markdown
   get white glass under white ink. Toast keeps its own tone fills. Two amber actions (the confirm
   dialog's warning button and the P22 confirmation) pin themselves dark the same way, so
   `text-carbon-black`, the canvas token, stays near-black on amber in light.
```

Then replace

```markdown
`px-3 py-2.5 text-sm text-ghost-white`. Pair with `PageShell locked` so the table scrolls, not the page.
```

with

```markdown
`px-3 py-2.5 text-sm text-ghost-white`. Pair with `PageShell locked` so the table scrolls, not the page.
A `<tr>` is no glass element, so a row is never lifted: a clickable row has no hover fill, and
`isHighlighted` outlines the reader's row in red.
```

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git add DESIGN.md
git commit -F - <<'EOF'
docs(design): admin converted; alerts take a modelled tint; no glass sits three deep

Refs: [GLASS-23]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

- [ ] **Step 10: Human gate: the user reviews admin and the changed member pages**

Stop. Give the user:
- the worst figures from `b5/after-contrast.txt`, `b5/member-contrast.txt`, `b5/auth-contrast.txt` and `b5/si-contrast.txt` (and any point read on text), with each script's exit status;
- both runs' `blocked` summaries (counts of `WRITE` entries, and that no `FORBIDDEN` appeared) and any page the admin run could not reach;
- the shot paths for `p-results`, `p-driver`, `p-tribunal`, `m-race-menu`, `m-review-error`, `admin`, `results-low`, `member`, `database` and `season`, in all six combinations;
- the "Decisions this plan makes" list above, and the open questions' answers as given at the plan review;
- and these commands (the LAN address is printed, for the iPhone):

```bash
npm run dev -- --mode staging --host
```

```bash
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh bash -c 'echo "http://localhost:5199/dev-preview.html?results=gp&v2"; read -r'
```

The second serves the mocks until Enter is pressed, for the states staging may not show (`?results=gp|sprint|cancelled`, `?profile=admin`, `&theme=light`, `&glass=open`).

Ask them to check, signed in as an admin, on desktop and iPhone in all six combinations (Appearance: Clear · Frosted · Open, dark and light): the admin home and each tool (Race results with a race chosen, the driver picker and the P22 confirmation; Members and one member's view down to Permanent actions; Scoring; Drivers & Teams; Schedule with a race open; Invite codes with a code open; Database with a document open; Announcements; Season Control); then, as a member, the race menu in the Race modal and the Picks header, a failed lineup save, a penalised race in the history, and Home's Hall of Fame button. Name the open hover gaps (decision 7) so they can judge them on desktop. Ask for "batch 5 is signed off" or what to change. Do not merge, push to `staging`, or start batch 6.

- [ ] **Step 11: Record the outcome**

Update tracker item `[GLASS-23]` (the **🏁 Lights Out League** tracker; its IDs are in `../CLAUDE.md`):
- Commits: the SHAs and subjects of Tasks 2–8.
- Evidence: the test count (263); the allowlist at 13; the contrast worsts for the preview, the member pages, the sign-in screen and the admin run; the `v1-same.sh` result; a summary of the admin run's `blocked` list; the user's verdict and anything they asked to change.

Leave Status `In Progress` and Released In `Unreleased`: nothing has reached staging. Add a comment to `[GLASS-24]` listing what batch 5 leaves for promotion:
- the allowlist's last 13 entries: `ui/Banner.tsx`'s five (its v1 path serves the shell's three announcement banners, and the preview's `v1-banners` shots pin it), `LoadingSkeleton.tsx`'s two (`Skeleton`'s v1 branch, which the promotion's removal of the `glassV2` gate deletes, and `AppSkeleton`'s `Bar`, which is shell), `App.tsx`'s five and `SessionWarningModal.tsx`'s one (shell);
- hover cues for the history and usage rows, the League link pills, the admin tables' rows and the rule-set menu's rows (decision 7);
- the history tile's `overflow-hidden`, which clips the alert's shadow band in light Open and the row header's focus outline;
- the Team Inspection title abutting its close button at 390px;
- `SegmentSelect`'s dead `focus:border-primary-red focus:outline-none` (`components/ui/SegmentedControl.tsx`, Standings Insights on a phone), and `SelectorCard`'s unused `isDropdown` path with the same classes;
- the dev gallery (`/dev/ui`) still v1 (decision 19);
- clickable see-through tiles (the admin tool tiles, the schedule's race cards, the Gap Ladder's rows): `--g-sheen` is still outside the contrast model (decision 10).

---

## Next plans

Each is written only after the previous batch is signed off.

- `[GLASS-24]` Batch 6: Promotion. The shell takes the v2 values, which removes the bottom nav's v1 rim wash and its shadow band; re-measure the nav and the bands under the header and above the nav with probes that include the shell. `LoginTransition`'s cover, `SessionWarningModal`, `Banner`'s v1 path and the `Skeleton` gate go with the shell, which empties the allowlist down to the permanent exceptions. Its comment from Task 8 Step 11 lists the rest. Then the final whole-branch review, the user's review of the whole app, and the release route (the change-verifier and `/release-staging`).
