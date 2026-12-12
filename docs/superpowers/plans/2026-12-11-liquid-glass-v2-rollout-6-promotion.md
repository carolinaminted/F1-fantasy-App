# Liquid Glass v2 Rollout, Batch 6 (Promotion) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make v2 the only glass. The v2 values become the global glass and theme values, every `[data-glass-v2]` rule and the `glassV2` gate are deleted, and the shell (header, desktop rail, tab bar, the three announcement banners, the session warning, the sign-in cover, the boot skeleton) takes the v2 look and rules. `[GLASS-24]`'s list of carry-overs lands with it, `DESIGN.md`'s Material section is rewritten, and the branch gets its final review, the user's review of the whole app, and the release route.

**Architecture:** `styles/glass.css`'s four combination blocks take the merged values: v2's where the trial set one, v1's dense and raised tints, lift, scrim and lens values where it did not. The pinned-dark blocks repeat the merged dark ones. The light theme's darker inks and the dark `--color-tone-danger` move into `styles/theme.css`, so they are the themes' own. `utils/glassContrast.test.ts` is rewritten so the v2 model is the only one: it reads the global blocks, takes its inks from `theme.css`, and now models the top sheen. That forces one value change: dark Clear's `--g-sheen` goes to 0. Then `PageShell` loses `glassV2` and its context, `Tile` loses the lens gate, `Banner` and `Skeleton` lose their v1 paths, and the shell's hand-rolled fills go, which empties the sweep allowlist. Verification: the probe script samples every glass element, the shell included, plus the bands under the header and above the tab bar. One member run and one admin run shoot the whole app (with a wide viewport for the desktop rail), and the preview shows the shell pieces staging cannot (toasts, the boot skeleton, the sign-in cover, the session warning, the red-flag screen).

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4 (`@utility`), `node --test` with `--experimental-transform-types`, Chrome for Testing from the Playwright cache, `playwright-core` from the E2E worktree.

**Spec:** `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md`. Read section 5 (Promotion) and "Carried from the Home trial" first, then sections 1–3. `docs/superpowers/specs/2026-12-10-open-glass-mode-design.md` covers Open. `docs/superpowers/plans/2026-12-11-liquid-glass-v2-rollout-5-admin.md` set the pattern this plan follows. Batch 5's record, `.superpowers/sdd/2026-12-11-liquid-glass-v2-rollout-5-admin/progress.md` (gitignored), holds the rulings and deferred minors cited here. Tracker item `[GLASS-24]` carries two comments: the bottom-nav readings from batches 2–3, and batch 5's list of what promotion owns. `DESIGN.md` `### v2 rollout` is the rulebook until Task 7 replaces it.

## Global Constraints

- Work on branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`, from `9487b22` plus this plan's own commit. Never commit on `staging` or `prod`. Do not merge, push to `staging`, or deploy; Task 9 does that only after the user's sign-off and per-action approval.
- Every commit message ends with `Refs: [GLASS-24]` (Task 2 also names `[GLASS-17]`), then a blank line, then `Co-Authored-By: <model name> <noreply@anthropic.com>` naming the model that writes the commit. The heredocs below hold the placeholder line `Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>`: replace it with that model's name before committing. A hook refuses a commit without `Refs:`.
- `git add` names exact paths, never `-A` or `.`. Never commit `dev-preview.html` or `dev-preview.tsx` (the user's running preview owns them). Typecheck with `.superpowers/glass-v2/lint.sh`, which runs `npm run lint` when no `dev-preview.*` is present and excludes it otherwise. If the user's preview holds port 5199, do not stop it; `run-preview.sh` backs up and restores the root `dev-preview.*` files around its own run.
- Run the app only with `--mode staging`, on port 5198; the preview runs on 5199. Never touch production. `signed-in.mjs` and `signed-out.mjs` abort every production request and every write, whichever account signs in; reads pass.
- Sign-ins happen only in Task 8. Each account (the E2E member, the E2E admin) signs in at most twice in this batch, at least 15 minutes apart. They are different accounts, and Firebase throttles each on its own. On `TOO_MANY_ATTEMPTS_TRY_LATER`, stop and report. `signed-out.mjs` never signs in. Last uses: the member at 15:33Z and the admin at 18:43Z, both on 2026-12-11.
- The test gate is the `# fail 0` line, never the pipeline's exit status. `node scripts/check-glass-chunk.mjs` reads `dist/`, so it runs after `npm run build -- --mode staging`.
- The Bash tool's shell is zsh. It does not split an unquoted `$VAR` into words, and an unquoted `*` in an argument is a glob that fails when nothing matches. The commands below name files one by one and quote patterns.
- `utils/glassContrast.test.ts` parses `styles/glass.css` and `styles/theme.css` as text. In `glass.css`, keep every colour a literal `rgba(r, g, b, a)` or `#RRGGBB`, and keep each selector exactly as the test spells it. Every Clear-scoped selector lists its Open twin directly before it. The pinned-dark blocks repeat the dark blocks declaration by declaration, with no comment inside either block. In `theme.css`, keep the ink values literal hexes.
- A glass utility never sets `position` and never uses `::before` or `::after`. `g-surface` and `g-wash` are plain classes, never utilities.
- Never put a `bg-*`, `ring-*`, border-colour or shadow class on a glass element: the material's shorthands are emitted later and win. Accents on glass go inline (`style`).
- A structural surface (a tile, a card, a sub-panel that holds no controls) carries `g-surface`. A control, a lifted row or card, a modal, a sheet, an alert, a hairline box and the shell's chrome never do.
- Nothing glass sits three deep, except a floating menu's lifted row (`DESIGN.md`).
- Hover never fills a row, a menu item or a control. A glass control brightens through `glass-interactive`; a row that is no glass element takes `ROW_HOVER` (Task 5); a menu item's ink brightens.
- Nothing imports `components/liquid-glass/engine`, `glass-lens` or `glass-layer` directly; `node scripts/check-glass-chunk.mjs` must print ok. No admin page mounts or loads the engine.
- Read text reaches 4.5:1 over every orb's peak in all six combinations (dark/light × Clear/Frosted/Open). Tune in this order: lower `saturate()`, then the ink, then the tint; a highlight that alone fails comes down. No new colour values. The one value this plan changes is dark Clear's `--g-sheen`, to 0 (decision 5).
- Comments explain a non-obvious why, never what. Create no new `.md` files except this plan.

## Decisions this plan makes

Each is reported to the user at the Task 8 review.

1. **One set of values.** The four combination blocks in `glass.css` hold what a converted page rendered: v2's value wherever the trial set one, and otherwise the v1 value the trial inherited. That means the dense and raised tints, the lift (except light, where v2 set 0.30), the scrim and the lens values. The pinned-dark blocks repeat the merged dark blocks. Nothing a converted page shows changes except decision 5.
2. **The inks belong to the themes.** The light block of `theme.css` takes the trial's light inks (muted `#424247`, the four category inks, the four tones, the three medals), and `--color-tone-danger` becomes `#F4BFBB` in dark (the `@theme static` block and the pinned-dark block) and `#8B150D` in light (rollout spec, section 5). `DESIGN.md`'s Themes, Scoring Categories, Semantic Tones and Medals tables follow.
3. **The light field is the strong one everywhere.** `:root[data-theme="light"]` takes 0.50/0.42/0.38/0.28/0.50. The Open fields are unchanged, and no longer tie with the light field on specificity, so the cascade-guard test goes. The orb fade transition goes with its `:has()` rule, so a theme switch snaps the field on every page, as it already did everywhere but Home.
4. **The dead v1 layers stay as transparent variables.** `--g-rim`, `--g-rim2`, `--g-edge`, `--g-pill-edge` and `--g-spec` are 0 in every block. Dropping them would rewrite every utility's recipe and the inline shadows in nine files (`tokens.ts` four times, `SlotCard`, `SchedulePage`, `RedFlagScreen` and three tests) for no visible change. The test holds them at 0.
5. **The model adds the sheen, and dark Clear's goes to 0.** The rollout spec carried `--g-sheen` as unmodelled (a hovered tile's corner measured 4.41:1). Modelled at full strength over the highlight, dark Clear's 0.03 puts muted ink at 4.41:1 over the red orb on a tile, 4.48:1 nested and 4.31:1 on a nested warning alert. At 0.02 three cases still fail, and at 0.01 one does (4.497:1). At 0 every case passes. Dark Frosted (0.03) and both light blocks (0.10) pass as they are. This is the one value change; a 3% white wash at a tile's top edge is hard to see on dark.
6. **The chrome is a nested parent.** The dark Clear `saturate(100%)` rule gains `.glass-chrome` as a parent, so the rail's Theme and Glass switches (`glass-pill`), its account menu (`glass-raised`) and the race menu's filter pills, which sit on chrome, get the nested filter the model measures.
7. **`--g-glow` is global**, so `Tile glow` renders everywhere: the champion hero, Season Control's next step and the dev gallery's sample, as on Home. This closes `[GLASS-17]` at release. `GLOW_SHADOW` keeps its `var(--g-lift)` fallback; the test now also pins the `:root` declaration.
8. **The gate is deleted, with the `:has()` lens guard.** `PageShell` loses `glassV2`, `data-glass-v2` and the context. `useGlassV2`, `lensMode`, `supportsHas` and `utils/lensGate.test.ts` go, and `Tile` bends whenever it has `lens`. The guard existed because `body:has([data-glass-v2])` gave the engine its page. That rule is now plain `body, #root { min-height: 100dvh }`, so iOS 15.0–15.3 get the lens as everyone else does (the tab bar's lens already ran there). Page roots keep `PageShell bare` with their classes, and `ResultsForm`'s two portals lose their wrapper, which existed only to carry the scope. Admin still keeps the engine off (`GlassEngineProvider`).
9. **`Banner` is always glass.** Every tone is `glass-raised` with its hue tinted beneath and as the bottom edge; a neutral banner is plain `glass-raised`. The icon plate loses its fill and keeps a hairline ring, and the dismiss button brightens its ink on hover instead of filling. This reaches the shell's maintenance, results and announcement strips. `Skeleton` is always `glass-dense`, and `AppSkeleton`'s bars become `glass-pill`.
10. **The shell follows the page rules.**
    - The rail's items brighten their ink on hover. The account button's chevron brightens, and the dead `group-hover:text-primary-red` on its name goes.
    - The account menu's items brighten their icons, its divider is a hairline, and Log Out takes the danger ink with an opacity hover. The header's Log Out hover takes the danger ink too.
    - The profile-stalled dialog's Retry takes `text-on-primary`: it was `text-pure-white`, near-black on red in light. Retry and Sign out take the solid and `SECONDARY_PILL` shapes, as do the session warning's two buttons.
    - The admin maintenance banner's action becomes `bg-on-primary`. `bg-pure-white` is near-black in light, and its red label measured about 3.3:1 there; on white it is about 5.9:1.
11. **Hover cues** (`[GLASS-24]` item 2). A clickable row that is no glass element takes `ROW_HOVER`, a hairline outline (`hover:outline hover:-outline-offset-1 hover:outline-pure-white/20`) that never fills. That covers the history row headers, the usage rows, `DataTable`'s clickable rows (members, drivers and teams, codes), the rule-set menu's plain rows and the database's rows. Your own row's inline red outline wins over it. The League page's two link pills take `glass-interactive`.
12. **Disabled glass controls take no pointer.** `glass-interactive` gains `&:disabled { pointer-events: none; }`, which fixes the eight hand-written disabled-capable pills the final review listed. `SECONDARY_PILL` and the confirm dialog's info button drop their own `disabled:pointer-events-none`. A disabled glass button therefore shows the default cursor, not `not-allowed` or `wait`.
13. **Focus.** A pill that holds a bare input (the penalty percent, Scoring's Fastest Lap field and its points grids) takes `PILL_FOCUS_WITHIN`, so keyboard focus outlines the whole pill, and the bare input drops its own outline. `SegmentSelect` and the usage rows lose their dead `focus:` classes. The race menu's filters take `aria-pressed`.
14. **Small carry-overs.**
    - The history row's tile loses `overflow-hidden`, which clipped the alert's shadow band and the row header's focus outline. The header is `rounded-3xl` so its outline follows the tile.
    - The Team Inspection title gets `px-12`, clear of its close button at 390px.
    - `SelectorCard`'s unused `isDropdown` path is deleted.
    - The schedule editor's Save takes the solid shape beside its `SECONDARY_PILL` Cancel.
    - `TimeInput` gives its label the ink classes and its field the edge classes, so the Sprint label is yellow again.
    - The two `hover:bg-red-600` actions the final review named (the dues modal's Save amount on the admin home, and the schedule importer's Review and replace) take `hover:opacity-90`.
    - `ChampionHero`'s 3% checkered overlay is deleted: inside a lens tile it spanned only the content box (rollout spec, "Carried from the Home trial"), and the lens draws over it in Clear.
15. **Not changed:**
    - `slack` on lens tiles: with `live` it still pads the canvas (`glass-layer.tsx`, `padTop`), and no measurement says it is wrong.
    - How the light lens reads against an unselected pill: the shots and the user's review judge it.
    - The solid green actions with white ink (Dues Save 3.22:1 at rest, 2.22:1 on hover; Scoring Activate and the lock button on hover): they predate the glass work and get their own tracker item (Task 8 Step 13).
    - The dev gallery: it renders v2 once v1 is gone, with no edit.
16. **Harness.** The probes drop the `[data-glass-v2]` scope and the 32px band skips. They sample the chrome, plus three points 8px under the header and three 8px above the tab bar, named `band-header` and `band-nav`, whatever lies there. A tile whose four corners are all covered (the schedule editor) falls back to its sides. A page entry can ask for a 1440×900 viewport (`"wide": true`), for the desktop rail. The preview gains `?toasts`, `?appskeleton`, `?cover=1|3`, `?session` and `?redflag`.
17. **Sign-ins:** one member run covers the 25 member pages and the rail; one admin run covers the 23 admin page states and the admin rail. A second run of either happens only if Task 8 needs it.

## Answers from the plan review (2026-12-11)

The user took the default on all five:

1. **Rows get a hairline outline on hover** (`ROW_HOVER`, decision 11).
2. **Dark Clear's sheen goes to 0** (decision 5), and the sheen stays in the model.
3. **The `:has()` lens guard is dropped** (decision 8).
4. **The final whole-branch review runs on Opus** (Task 8 Step 10).
5. **One batch:** Tasks 1–8 run as one batch with one close and one review; Task 9 only after "batch 6 is signed off".

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `.superpowers/glass-v2/*` (gitignored) | `probe-points.mjs`, `signed-in.mjs`, `preview.tsx`; `b6-preview.json`, `b6-member.json`, `b6-admin.json`, `b6-auth.json`; shots under `b6/` | 1, 8 |
| `styles/glass.css`, `styles/theme.css`, `utils/glassContrast.test.ts` | One set of values; inks in the themes; the model | 2 (and 5: one utility rule) |
| `components/ui/PageShell.tsx`, `components/ui/Tile.tsx`, `components/ui/lens.ts`, `utils/lensGate.test.ts` (deleted), 16 page files, `components/ResultsForm.tsx` | The gate goes | 3 |
| `components/ui/Banner.tsx`, `components/LoadingSkeleton.tsx` | No v1 path | 3 |
| `App.tsx`, `components/SessionWarningModal.tsx`, `components/AdminMaintenanceBanner.tsx`, `components/LoginTransition.tsx` | The shell | 4 |
| `components/ui/tokens.ts`, `components/admin/ConfirmModal.tsx`, `components/profile/{HistoryList,UsageSection,PenaltyManager}.tsx`, `components/ui/{DataTable,EventSelector}.tsx`, `components/{ScoringSettingsPage,DatabaseManagerPage}.tsx`, `components/league/LeagueLinks.tsx` | Hover, focus and disabled cues | 5 |
| `components/LeaderboardPage.tsx`, `components/ui/SegmentedControl.tsx`, `components/PicksForm.tsx`, `components/ManageSchedulePage.tsx`, `components/AdminPage.tsx`, `components/ChampionHero.tsx` | The carried small fixes | 6 |
| `utils/glassSweep.test.ts` | The allowlist empties: 13 → 6 → 0 | 3, 4 |
| `DESIGN.md` | Material rewritten; the colour tables | 7 |

Counts: the suite is at 263 passing. Task 2 replaces the contrast file (its tests go from 103 to 84) → 244. Task 3 deletes `lensGate.test.ts` (5 tests) → 239, and it stays there. The allowlist holds 13: Task 3 removes `Banner.tsx`'s five and `LoadingSkeleton.tsx`'s two → 6; Task 4 removes `App.tsx`'s five and `SessionWarningModal.tsx`'s one → 0.

Every old string below was checked against `9487b22` while this plan was written. Each occurs exactly as many times as its step says (once unless a step says otherwise). Tasks 2–7 applied in order to a copy of `9487b22` typecheck, pass 239 tests with the allowlist empty, build for staging and pass `check-glass-chunk`. The built CSS carries `.glass-interactive:disabled{pointer-events:none}`, `hover\:outline:hover`, `hover\:-outline-offset-1:hover` and `focus-within\:outline-2:focus-within`.

---

### Task 1: Verification tools and the preview's before shots

Tracker: `[GLASS-24]`. Gitignored files only: no commits.

**Files:**
- Modify (gitignored): `.superpowers/glass-v2/probe-points.mjs`, `.superpowers/glass-v2/signed-in.mjs`, `.superpowers/glass-v2/preview.tsx`
- Create (gitignored): `.superpowers/glass-v2/b6-preview.json`, `b6-member.json`, `b6-admin.json`, `b6-auth.json`; shots under `.superpowers/glass-v2/b6/before/`

**Interfaces:**
- Produces: `probePoints()` returning `[name, "x,y x,y …"][]` with the new `chrome-N`, `band-header` and `band-nav` names; `signed-in.mjs` honouring `"wide": true`; the preview views `?toasts`, `?appskeleton`, `?cover=1|3`, `?session`, `?redflag`; four case files Task 8 runs.

- [ ] **Step 1: Probes that include the shell**

In `.superpowers/glass-v2/probe-points.mjs`, replace everything from the first line through the closing `};` of `probePoints` (the line before `// markScroller:`) with:

```js
// probePoints: pass to page.evaluate. Sample points in screenshot pixels (deviceScaleFactor 2) on every glass element,
// the shell's included: since batch 6 nothing is v1. Tiles, lens tiles, chrome, modals and sheets: 20px inside each
// corner, clear of the rounded rim (batch 0 ruling); when no corner survives (a tall modal whose corners sit under the
// header and the tab bar), 20px inside each side at mid-height. Lifted rows and cards, and nested glass that is not a
// surface (option cards, alerts): 4px inside the left edge at mid-height. An unselected tab of a switch or the tab bar:
// 6px inside each end at mid-height, kept only where the tab itself is hit, so a point never reads the label, the icon
// or the selected tab's lens. In Open a g-surface has no material, so its points read the field itself. A point another
// element covers (a modal's scrim, the header, the tab bar) is dropped, and the cap of eight counts only elements that
// kept a point. The bands where the shell's shadows fall, 8px under the header and 8px above the tab bar, are sampled
// at three points across whatever lies there, because text scrolls through them ([GLASS-24], batches 2-3). A toast is
// pinned dark over its own fill, which the light muted ink would misjudge, so it is never sampled.
export const probePoints = () => {
  const out = [];
  const add = (name, el, kind) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.width < 40) return false;
    const mid = (r.top + r.bottom) / 2;
    const hits = (pts) => pts.filter(([x, y]) => {
      if (y < 0 || y > innerHeight) return false;
      const hit = document.elementFromPoint(x, y);
      return kind === 'tab' ? hit === el : el.contains(hit);
    });
    let seen = kind === 'row' ? hits([[r.left + 4, mid]])
      : kind === 'tab' ? hits([[r.left + 6, mid], [r.right - 6, mid]])
      : hits([[r.left + 20, r.top + 20], [r.right - 20, r.top + 20], [r.left + 20, r.bottom - 20], [r.right - 20, r.bottom - 20]]);
    if (!seen.length && kind === 'tile') seen = hits([[r.left + 20, mid], [r.right - 20, mid]]);
    if (!seen.length) return false;
    out.push([name, seen.map(([x, y]) => `${Math.round(x * 2)},${Math.round(y * 2)}`).join(' ')]);
    return true;
  };
  const take = (selector, prefix, kind) => {
    let n = 0;
    for (const el of document.querySelectorAll(selector)) if (n < 8 && add(`${prefix}-${n}`, el, kind)) n++;
  };
  take('.g-surface[data-glass-host]', 'lens', 'tile');
  take('.glass-dense:not(.g-surface)', 'lifted', 'row');
  take('.glass:not(.g-surface)', 'nested', 'row');
  take('.g-surface:not([data-glass-host])', 'surface', 'tile');
  take('.glass-raised:not([data-toast])', 'raised', 'tile');
  take('.glass-chrome', 'chrome', 'tile');
  take('[role="tablist"] [role="tab"][aria-selected="false"]', 'tab', 'tab');
  const band = (name, y) => {
    if (y <= 0 || y >= innerHeight) return;
    out.push([name, [40, innerWidth / 2, innerWidth - 40].map((x) => `${Math.round(x * 2)},${Math.round(y * 2)}`).join(' ')]);
  };
  // Desktop hides both (height 0), and then there is no band.
  const header = document.querySelector('header')?.getBoundingClientRect();
  if (header && header.height > 0) band('band-header', header.bottom + 8);
  const nav = document.querySelector('nav[aria-label="Main"]')?.getBoundingClientRect();
  if (nav && nav.height > 0) band('band-nav', nav.top - 8);
  return out;
};
```

- [ ] **Step 2: A wide viewport for the rail**

In `.superpowers/glass-v2/signed-in.mjs`, replace

```js
// pages.json: [{ "name": "battle", "path": "/standings?view=executive", "click"?: "<button name regex>" | [...], "scroll"?: <px>, "perf"?: true }]
```

with

```js
// pages.json: [{ "name": "battle", "path": "/standings?view=executive", "click"?: "<button name regex>" | [...], "scroll"?: <px>, "perf"?: true, "wide"?: true }]
// "wide" shoots at 1440x900, where the desktop rail shows (batch 6); every other page at 390x844.
```

Then replace

```js
const load = async (p, theme, glass) => {
  await page.evaluate(([t, g]) => { localStorage.setItem('lol_theme', t); localStorage.setItem('lol_glass', g); }, [theme, glass]);
```

with

```js
const load = async (p, theme, glass) => {
  await page.setViewportSize(p.wide ? { width: 1440, height: 900 } : { width: 390, height: 844 });
  await page.evaluate(([t, g]) => { localStorage.setItem('lol_theme', t); localStorage.setItem('lol_glass', g); }, [theme, glass]);
```

- [ ] **Step 3: The shell's pieces in the preview**

In `.superpowers/glass-v2/preview.tsx`, replace

```tsx
import { ListSkeleton } from './components/LoadingSkeleton.tsx';
```

with

```tsx
import { ListSkeleton, AppSkeleton } from './components/LoadingSkeleton.tsx';
import { ToastContainer } from './components/Toast.tsx';
import { LoginTransition } from './components/LoginTransition.tsx';
import SessionWarningModal from './components/SessionWarningModal.tsx';
import RedFlagScreen from './components/RedFlagScreen.tsx';
```

Then replace

```tsx
// ?nested: the nested-glass spike in place of Home.  ?banners: the five Banner tones and a ListSkeleton.
```

with

```tsx
// ?nested: the nested-glass spike in place of Home.  ?banners: the five Banner tones and a ListSkeleton.
// Batch 6, the shell's pieces staging cannot show on demand: ?toasts (the three tones), ?appskeleton (the boot skeleton),
// ?cover=1|2|3 (the sign-in cover), ?session (the idle warning), ?redflag (the pinned-dark red-flag screen).
```

Then replace

```tsx
const page = RACE ? race : PICKS ? picks : PROFILE ? profile : RESULTS ? resultsForm : LEAGUE ? league : q.has('champion') ? champion : q.has('nested') ? nested : q.has('banners') ? banners : home;
```

with

```tsx
const TOASTS = [
  { id: 't1', type: 'success' as const, message: 'Picks saved for the Australian Grand Prix.' },
  { id: 't2', type: 'error' as const, message: 'Could not save your picks. Try again.' },
  { id: 't3', type: 'info' as const, message: 'Results are in for the Australian Grand Prix.' },
];
const shell = q.has('toasts') ? <ToastContainer toasts={TOASTS} removeToast={() => {}} />
  : q.has('appskeleton') ? <AppSkeleton />
  : q.get('cover') ? <LoginTransition variant={Number(q.get('cover')) as 1 | 2 | 3} />
  : q.has('session') ? <SessionWarningModal isOpen expiryTime={Date.now() + 83_000} onContinue={() => {}} onLogout={() => {}} />
  : q.has('redflag') ? <RedFlagScreen message="Scoring is paused while the stewards review Turn 4." />
  : null;
const page = shell ?? (RACE ? race : PICKS ? picks : PROFILE ? profile : RESULTS ? resultsForm : LEAGUE ? league : q.has('champion') ? champion : q.has('nested') ? nested : q.has('banners') ? banners : home);
```

`?v2` keeps working after Task 3: `PageShell` then ignores the `glassV2` the preview spreads into it, so the same URLs serve before and after.

- [ ] **Step 4: The case files**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
node -e '
const fs = require("fs");
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const preview = [
  { name: "home", query: "home" }, { name: "banners", query: "banners" }, { name: "nested", query: "nested" },
  { name: "toasts", query: "toasts" }, { name: "boot", query: "appskeleton" }, { name: "cover-1", query: "cover=1" },
  { name: "cover-3", query: "cover=3" }, { name: "session", query: "session" }, { name: "redflag", query: "redflag" },
  ...read("b5-preview.json"), ...read("b5-member.json"),
];
fs.writeFileSync("b6-preview.json", JSON.stringify(preview, null, 1) + "\n");
const by = new Map();
for (const f of ["b1-pages.json", "b2-pages.json", "b3-pages.json", "b4-pages.json"]) for (const p of read(f)) by.set(p.name, { ...p, perf: undefined });
for (const n of ["home", "picks", "battle"]) by.get(n).perf = true;
by.set("home-wide", { name: "home-wide", path: "/", wide: true });
by.set("rail-menu", { name: "rail-menu", path: "/", wide: true, click: "css:aside button" });
fs.writeFileSync("b6-member.json", JSON.stringify([...by.values()], null, 1) + "\n");
fs.writeFileSync("b6-admin.json", JSON.stringify([...read("b5-admin.json"), { name: "admin-wide", path: "/admin", wide: true }], null, 1) + "\n");
fs.copyFileSync("b4-auth.json", "b6-auth.json");
console.log(preview.length, by.size, read("b6-admin.json").length, read("b6-auth.json").length);'
```

Expected: `26 27 24 9`. In `b6-member.json` a later batch's entry replaces an earlier one of the same name (`picks`, `weekend`, `event`, `hall`, `inspect`), and only `home`, `picks` and `battle` carry `perf`: promotion changes no page's lens tiles, so three pages are the frame-rate sanity check.

- [ ] **Step 5: The preview's before shots**

Run these before Task 2 touches any code, so the shots hold the v1 shell pieces and the v2 pages as they are at `9487b22`.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
git log --oneline -1
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs $S/b6/before $S/b6-preview.json
$S/si-contrast.sh $S/b6/before > $S/b6/before-contrast.txt; echo "before exit $?"; awk '$3 < 4.5' $S/b6/before-contrast.txt | head -40
```

Expected: `git log` shows this plan's commit on top of `9487b22`; `{"ok":true,"shots":156,"failed":[]}`. The contrast exit may be 1. Record which `chrome-*` and `band-*` points fall under 4.5:1: those are the v1 shell's readings that Task 8 compares against. Any other line whose worst is under about 2:1 is a point on text or a glyph. Look at it in the PNG and note it. `FAILED`, `NO-PNG`, `NO-PROBES-FILE`, `NO-PROBES` or `ERROR` is a failure of the shot: find out why before going on. Then open `b6/before/toasts-light-clear.png`, `boot-dark-clear.png`, `cover-1-dark-clear.png`, `session-light-clear.png` and `redflag-light-clear.png` (Read tool): each must show its piece, not a blank page. A blank one means its import or query is wrong: fix it and reshoot that case.

---

### Task 2: One set of glass values

Tracker: `[GLASS-24]`, `[GLASS-17]`.

**Files:**
- Modify: `styles/glass.css` (everything above `@property --g-crystal`), `styles/theme.css`
- Test: `utils/glassContrast.test.ts` (rewritten)

**Interfaces:**
- Consumes: `parseRgba`, `over`, `applyFilter`, `contrast`, `Rgb` from `utils/contrast.ts`; `LENS_TINT`; `GLOW_SHADOW`, `BANNER_TINT`, `BANNER_TINT_ALPHA`, `ALERT_TINT_ALPHA` from `components/ui/tokens.ts`. All unchanged.
- Produces: the selectors `:root[data-theme="light"] {` (the field), the four combination blocks, the two pinned-dark blocks, `:root {` with `--g-glow`, and the dark nested rule with `.glass-chrome` among its parents. No `[data-glass-v2]` anywhere in `glass.css`.

- [ ] **Step 1: Write the new model**

Replace the whole of `utils/glassContrast.test.ts` with:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRgba, over, applyFilter, contrast, type Rgb } from './contrast.ts';
import { LENS_TINT } from '../components/ui/lens.ts';
import { GLOW_SHADOW, BANNER_TINT, BANNER_TINT_ALPHA, ALERT_TINT_ALPHA } from '../components/ui/tokens.ts';

/**
 * Worst case for legibility: text on a material over the bare canvas or over any orb's peak. The
 * backdrop goes through the material's whole filter chain (saturate() and brightness(); blur is
 * ignored because it only lowers a peak), then the tint, then the white highlight at rest or
 * hovered, then the top sheen. The inks are theme.css's tokens. Lens tiles are verified by
 * screenshot: once the WebGL layer is ready it replaces the CSS tint and filter, so this model does
 * not cover them; the one thing it can pin is LENS_TINT, below.
 */
const css = readFileSync(new URL('../styles/glass.css', import.meta.url), 'utf8');
const themeCss = readFileSync(new URL('../styles/theme.css', import.meta.url), 'utf8');

const block = (selector: string): string => {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `missing block ${selector}`);
  return css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
};
const prop = (body: string, name: string): string => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(body);
  assert.ok(m, `missing ${name}`);
  return m[1].trim();
};
const themeBlock = (opener: string): string => {
  const start = themeCss.indexOf(opener);
  assert.notEqual(start, -1, `missing theme.css block ${opener}`);
  return themeCss.slice(start, themeCss.indexOf('}', start));
};
const hexRgb = (h: string): Rgb => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as Rgb;

type Theme = 'dark' | 'light';
type Glass = 'clear' | 'frosted';
const THEMES = ['dark', 'light'] as const;
const GLASSES = ['clear', 'frosted'] as const;

// The dark tokens are split across theme.css's two @theme blocks; the light ones are one block.
const INK_BLOCKS = { dark: '@theme {', darkStatic: '@theme static {', light: ':root[data-theme="light"] {', pinned: '\n[data-theme="dark"] {' };
const darkToken = (name: string): string =>
  new RegExp(`${name}:\\s*([^;]+);`).exec(themeBlock(INK_BLOCKS.dark))?.[1].trim() ?? prop(themeBlock(INK_BLOCKS.darkStatic), name);
const CANVAS: Record<Theme, Rgb> = { dark: hexRgb(darkToken('--color-carbon-black')), light: hexRgb(prop(themeBlock(INK_BLOCKS.light), '--color-carbon-black')) };
const CATEGORY_INKS = ['gp', 'quali', 'sprint', 'fl'].map(c => `--color-category-${c}-ink`);
// Light carries a darker shade of every coloured ink; dark tone and medal inks are oklch, so the
// Open model pins them by name (OPEN_DARK_EXTRA).
const LIGHT_INKS = [
  '--color-highlight-silver', ...CATEGORY_INKS,
  '--color-tone-success', '--color-tone-warning', '--color-tone-info', '--color-tone-danger',
  '--color-medal-gold', '--color-medal-silver', '--color-medal-bronze',
];
/** Every read ink a material must hold: body, muted, and the coloured inks that are literal hexes. */
const INKS: Record<Theme, [string, Rgb][]> = {
  dark: [['body', hexRgb(darkToken('--color-pure-white'))], ['muted', hexRgb(darkToken('--color-highlight-silver'))],
    ...CATEGORY_INKS.map((t): [string, Rgb] => [t, hexRgb(darkToken(t))]),
    ['--color-tone-danger', hexRgb(darkToken('--color-tone-danger'))]],
  light: [['body', hexRgb(prop(themeBlock(INK_BLOCKS.light), '--color-pure-white'))],
    ...LIGHT_INKS.map((t): [string, Rgb] => [t, hexRgb(prop(themeBlock(INK_BLOCKS.light), t))])],
};
const muted = (theme: Theme): Rgb => INKS[theme].find(([n]) => n === (theme === 'dark' ? 'muted' : '--color-highlight-silver'))![1];
const toneInk = (theme: Theme, tone: string): Rgb => theme === 'light' || tone === 'danger'
  ? INKS[theme].find(([n]) => n === `--color-tone-${tone}`)![1]
  : OPEN_DARK_EXTRA.find(([n]) => n.startsWith(`tone-${tone} `))![1];

// Every orb, not only the red one: in dark Clear the blue orb under a hovered tile's highlight was
// once the worst case for silver.
const RED: Rgb = [218, 41, 28];
const ORB_RGB: Record<Theme, Record<string, Rgb>> = {
  dark:  { red: RED, blue: [59, 130, 246], purple: [168, 85, 247], yellow: [234, 179, 8] },
  light: { red: RED, blue: [37, 99, 235],  purple: [147, 51, 234], yellow: [161, 98, 7] },
};
const fieldBackdrops = (theme: Theme, field: string): [string, Rgb][] =>
  [['canvas', CANVAS[theme]], ...Object.entries(ORB_RGB[theme]).map(
    ([name, rgb]): [string, Rgb] => [`${name} orb`, over([...rgb, Number(prop(field, `--lf-orb-${name}`))], CANVAS[theme])])];
const backdrops = (theme: Theme) => fieldBackdrops(theme, block(`:root[data-theme="${theme}"] {`));

const glassBlock = (theme: Theme, glass: Glass) => block(`:root[data-theme="${theme}"][data-glass="${glass}"]`);
const g = (theme: Theme, glass: Glass, name: string) => prop(glassBlock(theme, glass), name);
/** A fill with what can lie over it: nothing, the highlight at rest or hovered, each with and without the top sheen. */
const lit = (theme: Theme, glass: Glass, fill: Rgb): Rgb[] =>
  [fill, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(g(theme, glass, hi)), fill))]
    .flatMap(s => [s, over(parseRgba(g(theme, glass, '--g-sheen')), s)]);
type Layer = '--g-tint' | '--g-tint-dense' | '--g-tint-raised';
const LAYERS: Layer[] = ['--g-tint', '--g-tint-dense', '--g-tint-raised'];
/** Every surface text can sit on: a material's tint over each filtered backdrop, lit. */
const surfaces = (theme: Theme, glass: Glass, layer: Layer = '--g-tint'): [string, Rgb][] =>
  backdrops(theme).flatMap(([where, field]) =>
    lit(theme, glass, over(parseRgba(g(theme, glass, layer)), applyFilter(field, g(theme, glass, '--g-blur'))))
      .map((s): [string, Rgb] => [where, s]));
const holds = (ink: Rgb, list: [string, Rgb][], what: string) => {
  for (const [where, s] of list) {
    const ratio = contrast(ink, s);
    assert.ok(ratio >= 4.5, `${what} over the ${where} is ${ratio.toFixed(2)}:1`);
  }
};

for (const theme of THEMES) {
  for (const glass of GLASSES) {
    for (const layer of LAYERS) {
      test(`${theme} · ${glass} · ${layer}: every read ink reaches 4.5:1, highlight and sheen included`, () => {
        for (const [name, ink] of INKS[theme]) holds(ink, surfaces(theme, glass, layer), name);
      });
    }
  }
}

// The rim is drawn on the edge (--g-border, --g-rim-inset). The border-box layer still in every
// utility's recipe lies under the whole translucent fill, so anything it paints washes the tile.
const UNDER_THE_FILL = ['--g-rim', '--g-rim2', '--g-edge', '--g-pill-edge', '--g-spec'];
for (const theme of THEMES) {
  for (const glass of GLASSES) {
    test(`${theme} · ${glass}: nothing lies under the fill, and the rim is on the edge`, () => {
      for (const name of UNDER_THE_FILL) {
        assert.equal(parseRgba(g(theme, glass, name))[3], 0, `${name} must be fully transparent`);
      }
      assert.ok(g(theme, glass, '--g-rim-inset'), 'the rim is --g-rim-inset');
      assert.ok(parseRgba(g(theme, glass, '--g-border'))[3] > 0, 'the hairline is --g-border');
    });
  }
}

// Toasts are pinned dark in both themes, so their fill is fixed per tone rather than read from
// the theme blocks. White ink must hold over either canvas, under the CSS fill or the WebGL tint.
for (const tone of ['success', 'error', 'info'] as const) {
  const body = block(`[data-toast="${tone}"]`);
  for (const theme of THEMES) {
    test(`toast ${tone} over ${theme}: white text reaches 4.5:1 over the red orb`, () => {
      const orb = Number(prop(block(`:root[data-theme="${theme}"] {`), '--lf-orb-red'));
      for (const backdrop of [CANVAS[theme], over([...RED, orb], CANVAS[theme])]) {
        const ratio = contrast([255, 255, 255], over(parseRgba(prop(body, '--g-fill')), backdrop));
        assert.ok(ratio >= 4.5, `${ratio.toFixed(2)}:1`);
      }
    });
  }
}

// A pinned-dark subtree (RedFlagScreen, EasterEgg) under the light theme repeats the dark blocks;
// if a copy drifts, its glass stops matching what the dark cases above measured.
const decls = (body: string) => body.split(';').map(d => d.trim()).filter(Boolean);
const declared = (body: string) =>
  body.replace(/\/\*[\s\S]*?\*\//g, '').split(';').map(d => d.slice(0, d.indexOf(':')).trim()).filter(Boolean);
for (const glass of GLASSES) {
  const pinned = `:root[data-theme="light"][data-glass="${glass}"] [data-theme="dark"]:not([data-toast]) {`;
  test(`pinned-dark subtree under light · ${glass} repeats the dark block exactly`, () => {
    assert.deepEqual(decls(block(pinned)), decls(glassBlock('dark', glass)));
  });
  // Every custom property the light block sets reaches a pinned-dark subtree unless a pinned block
  // declares it again. --color-* is theme.css's pinned block's.
  test(`light · ${glass}: a pinned-dark subtree redeclares every property the light block sets`, () => {
    const covered = new Set([...declared(block(pinned)), ...declared(themeBlock(INK_BLOCKS.pinned).slice(INK_BLOCKS.pinned.length))]);
    const leaks = declared(glassBlock('light', glass)).filter(name => !covered.has(name));
    assert.deepEqual(leaks, [], `inherited by a pinned-dark subtree: ${leaks.join(', ')}`);
  });
}
test('a pinned-dark subtree repeats the dark read inks', () => {
  for (const name of ['--color-highlight-silver', ...CATEGORY_INKS, '--color-tone-danger']) {
    assert.equal(prop(themeBlock(INK_BLOCKS.pinned), name), darkToken(name), name);
  }
});
test('declared() reads property names past a comment', () => {
  assert.deepEqual(declared('\n  /* why; with: punctuation */ --g-a: 1;\n  --g-b: rgba(0, 0, 0, 0);\n'), ['--g-a', '--g-b']);
});

// The light screen measured medal gold #653E04 on a lens tile at 4.54:1 at a 0.36 tint and 4.47:1 at 0.35.
test('lens tiles keep the light tint the screen measured at 4.5:1', () => {
  assert.ok(LENS_TINT >= 0.36, `LENS_TINT is ${LENS_TINT}`);
});

// Tile's glow restates @utility glass's box-shadow inline, with --g-glow where the lift would be.
test('Tile glow shadow is the glass utility box-shadow with --g-glow in front of --g-lift', () => {
  const tail = 'var(--g-glow, var(--g-lift))';
  assert.ok(GLOW_SHADOW.endsWith(tail), 'the glow replaces only the last layer');
  assert.equal(GLOW_SHADOW.replace(tail, 'var(--g-lift)'), prop(block('@utility glass {'), 'box-shadow'));
  assert.match(css, /^:root \{\n {2}--g-glow: /m, '--g-glow is declared on :root, so every glow tile renders it');
});

// The rim and hairline reach a material only through these two reads.
for (const [utility, border] of Object.entries({
  glass: 'var(--g-border',
  'glass-dense': 'var(--g-border',
  'glass-raised': 'var(--g-border',
  'glass-chrome': 'var(--g-border',
  'glass-pill': 'var(--g-pill-border',
})) {
  test(`@utility ${utility} reads the hairline and rim`, () => {
    const body = block(`@utility ${utility} {`);
    assert.ok(prop(body, 'border').startsWith(`1px solid ${border}`), `border is ${prop(body, 'border')}`);
    assert.ok(prop(body, 'box-shadow').startsWith('var(--g-rim-inset, 0 0 #0000)'), `box-shadow is ${prop(body, 'box-shadow')}`);
  });
}

// Nested glass: a material inside a material samples its parent's painted surface (the backdrop
// root), not the page, so the inner filter chain runs on the parent surface. Inner: a sub-panel
// (glass), a lifted row (glass-dense), a tooltip (glass-raised), a pill or a chrome control.
const NESTED = (glass: 'clear' | 'open') =>
  `:root[data-theme="dark"][data-glass="${glass}"] :is(.glass, .glass-dense, .glass-raised, .glass-chrome) :is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome) {`;
const nestedBlur = (theme: Theme, glass: Glass) =>
  theme === 'dark' && glass === 'clear' ? prop(block(NESTED('clear')), '--g-blur') : g(theme, glass, '--g-blur');
// The parent is any of the three tints at the same filter: glass-chrome and glass-pill take --g-tint.
const nestedSurfaces = (theme: Theme, glass: Glass, inner: Layer): [string, Rgb][] =>
  surfaces(theme, glass).flatMap(([where, parent]) =>
    lit(theme, glass, over(parseRgba(g(theme, glass, inner)), applyFilter(parent, nestedBlur(theme, glass))))
      .map((s): [string, Rgb] => [`${where}, inside a tile`, s]));
for (const theme of THEMES) {
  for (const glass of GLASSES) {
    test(`${theme} · ${glass}: nested glass holds every read ink`, () => {
      for (const inner of LAYERS) {
        for (const [name, ink] of INKS[theme]) holds(ink, nestedSurfaces(theme, glass, inner), `${name} on ${inner}`);
      }
    });
  }
}
for (const glass of GLASSES) {
  // Dark pills share the tile hairline. Only light gives pills their own darker edge, because a pill
  // there sits on a card of the same white.
  test(`dark · ${glass}: the pill hairline is the tile hairline`, () => {
    assert.equal(g('dark', glass, '--g-pill-border'), g('dark', glass, '--g-border'));
  });
}
test('the dark nested rule, Clear and its Open twin, takes the chrome as a parent and covers every inner material', () => {
  // The Open twin heads the selector list, so a comma follows it where Clear has the brace.
  assert.ok(css.includes(NESTED('open').replace(/ \{$/, ',')), 'the dark Open nested rule was renamed or narrowed');
  assert.ok(css.includes(NESTED('clear')), 'the dark Clear nested rule was renamed or narrowed');
});

// Banner tones: glass-raised with the tone's hue as a tint beneath the material, the way Tile
// paints a team accent. Title and message must hold over every orb.
for (const [tone, hue] of Object.entries(BANNER_TINT)) {
  for (const theme of THEMES) {
    for (const glass of GLASSES) {
      test(`${theme} · ${glass}: ${tone} banner text reaches 4.5:1`, () => {
        for (const [where, field] of backdrops(theme)) {
          const toned = over([...hexRgb(hue), BANNER_TINT_ALPHA], applyFilter(field, g(theme, glass, '--g-blur')));
          const list = lit(theme, glass, over(parseRgba(g(theme, glass, '--g-tint-raised')), toned)).map((s): [string, Rgb] => [where, s]);
          holds(INKS[theme][0][1], list, 'body ink');
          holds(muted(theme), list, 'muted ink');
        }
      });
    }
  }
}

// Alerts (alertTone in tokens.ts): the tone's hue as the edge and as a tint beneath the material.
// Nested in a tile, a modal or a sheet an alert is glass at ALERT_TINT_ALPHA over its parent's surface; on the page it
// is glass-raised at BANNER_TINT_ALPHA, as a Banner is, and a Banner keeps that tint inside a tile or a modal. Alert
// text is body, muted or the tone's own ink.
for (const [tone, hue] of Object.entries(BANNER_TINT)) {
  for (const theme of THEMES) {
    for (const glass of GLASSES) {
      test(`${theme} · ${glass}: a ${tone} alert holds body, muted and its tone ink, nested and on the page`, () => {
        const inks: [string, Rgb][] = [['body', INKS[theme][0][1]], ['muted', muted(theme)], [`tone-${tone}`, toneInk(theme, tone)]];
        const check = (fill: Rgb, where: string) => {
          for (const [name, ink] of inks) holds(ink, lit(theme, glass, fill).map((s): [string, Rgb] => [where, s]), `${name} ink`);
        };
        for (const [where, field] of backdrops(theme)) {
          for (const parent of ['--g-tint', '--g-tint-raised'] as const) {
            const under = applyFilter(over(parseRgba(g(theme, glass, parent)), applyFilter(field, g(theme, glass, '--g-blur'))),
              nestedBlur(theme, glass));
            check(over(parseRgba(g(theme, glass, '--g-tint')), over([...hexRgb(hue), ALERT_TINT_ALPHA], under)),
              `an alert nested in ${parent} over the ${where}`);
            check(over(parseRgba(g(theme, glass, '--g-tint-raised')), over([...hexRgb(hue), BANNER_TINT_ALPHA], under)),
              `a Banner nested in ${parent} over the ${where}`);
          }
          const onPage = over([...hexRgb(hue), BANNER_TINT_ALPHA], applyFilter(field, g(theme, glass, '--g-blur')));
          check(over(parseRgba(g(theme, glass, '--g-tint-raised')), onPage), `an alert on the page over the ${where}`);
        }
      });
    }
  }
}

// ── Open (spec: docs/superpowers/specs/2026-12-10-open-glass-mode-design.md) ──
// The glass that remains in Open takes the Clear values: every Clear-scoped selector lists its Open
// twin directly before it, so no colour is duplicated and the Clear selector reads as it always did.
test('every Clear-scoped selector has its Open twin in the same list', () => {
  // Up to the block's brace: the nested-glass selector has commas of its own inside :is().
  const clear = [...css.matchAll(/:root\[data-theme="(dark|light)"\]\[data-glass="clear"\][^{]*?(?=\s*\{)/g)].map(m => m[0]);
  assert.ok(clear.length >= 4, `found ${clear.length} Clear selectors`);
  for (const sel of clear) {
    const twin = sel.replace('[data-glass="clear"]', '[data-glass="open"]');
    assert.ok(css.includes(`${twin},\n${sel}`) || css.includes(`${twin}, ${sel}`), `missing Open twin before ${sel}`);
  }
});

// Inks read directly on the field in Open, so the field itself is held to 4.5:1 at every orb's peak.
// Dark tone and medal inks are oklch in theme.css; these are the exact Tailwind steps they name.
const OPEN_DARK_EXTRA: [string, Rgb][] = [
  ['tone-success (green-400)', hexRgb('#4ADE80')], ['tone-warning (amber-400)', hexRgb('#FBBF24')],
  ['tone-info (indigo-300)', hexRgb('#A5B4FC')], ['medal-gold (yellow-400)', hexRgb('#FACC15')],
  ['medal-silver (gray-300)', hexRgb('#D1D5DB')], ['medal-bronze (orange-400)', hexRgb('#FB923C')],
];
const openBackdrops = (theme: Theme) => fieldBackdrops(theme, block(`:root[data-theme="${theme}"][data-glass="open"] {`));
const openInks = (theme: Theme): [string, Rgb][] => theme === 'dark' ? [...INKS.dark, ...OPEN_DARK_EXTRA] : INKS.light;
for (const theme of THEMES) {
  test(`open ${theme}: every ink reaches 4.5:1 directly on the softened field`, () => {
    for (const [where, field] of openBackdrops(theme)) {
      for (const [name, ink] of openInks(theme)) {
        const ratio = contrast(ink, field);
        assert.ok(ratio >= 4.5, `${name} on the ${where} is ${ratio.toFixed(2)}:1`);
      }
    }
  });
  test(`open ${theme}: the remaining glass (Clear values) holds every ink over the softened field`, () => {
    for (const [where, field] of openBackdrops(theme)) {
      // A lifted row inside a stripped tile gets the nested saturate(100%), but a lifted card on the page
      // itself (the P22 wall, the Gap Ladder) keeps 150%, the darker case, so the model keeps 150%.
      const fill = over(parseRgba(g(theme, 'clear', '--g-tint-dense')), applyFilter(field, g(theme, 'clear', '--g-blur')));
      for (const [name, ink] of openInks(theme)) {
        holds(ink, lit(theme, 'clear', fill).map((s): [string, Rgb] => [where, s]), `${name} on a lifted row`);
      }
    }
  });
  // The "01" in the LightField is a 2px stroke that text crosses once the tiles are gone.
  test(`open ${theme}: every ink reaches 4.5:1 where text crosses the watermark stroke`, () => {
    const stroke = parseRgba(prop(block(`:root[data-theme="${theme}"][data-glass="open"] .light-watermark {`), '-webkit-text-stroke-color'));
    for (const [where, field] of openBackdrops(theme)) {
      for (const [name, ink] of openInks(theme)) {
        const ratio = contrast(ink, over(stroke, field));
        assert.ok(ratio >= 4.5, `${name} on the watermark stroke over the ${where} is ${ratio.toFixed(2)}:1`);
      }
    }
  });
}

test('open: a structural surface is stripped, keeping only an accent edge', () => {
  const body = block(':root[data-glass="open"] .g-surface {');
  for (const decl of ['background: none !important', 'box-shadow: none !important', 'backdrop-filter: none !important',
    'border-top-color: transparent !important', 'border-right-color: transparent !important', 'border-bottom-color: transparent !important']) {
    assert.ok(body.includes(decl), `missing ${decl}`);
  }
  assert.ok(block(':root[data-glass="open"] .g-surface:not(.border-l-4) {').includes('border-left-color: transparent !important'));
});

// The banner, nested and alert models measure glass over the theme's field only. Open reuses them
// because its field is nowhere stronger.
test('open: the softened field is no stronger than the theme field, orb by orb', () => {
  for (const theme of THEMES) {
    const open = block(`:root[data-theme="${theme}"][data-glass="open"] {`);
    const field = block(`:root[data-theme="${theme}"] {`);
    for (const v of ['--lf-orb-red', '--lf-orb-blue', '--lf-orb-purple', '--lf-orb-yellow', '--lf-dot']) {
      assert.ok(Number(prop(open, v)) <= Number(prop(field, v)), `${theme} ${v}: Open ${prop(open, v)} over ${prop(field, v)}`);
    }
  }
});

// OPEN_DARK_EXTRA hard-codes these dark inks because theme.css writes them in oklch. Pin each to the
// Tailwind step theme.css says it is, so a change there fails here instead of slipping past the model.
test('the dark inks the Open model hard-codes are still the steps theme.css names', () => {
  for (const [token, step] of [['tone-success', 'green-400'], ['tone-warning', 'amber-400'], ['tone-info', 'indigo-300'],
    ['medal-gold', 'yellow-400'], ['medal-silver', 'gray-300'], ['medal-bronze', 'orange-400']]) {
    assert.match(themeCss, new RegExp(`--color-${token}:[^\\n]*exactly ${step}\\b`), `--color-${token} no longer names ${step}`);
  }
});
```

- [ ] **Step 2: Run it and watch it fail**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
node --experimental-transform-types --no-warnings --test utils/glassContrast.test.ts 2>&1 | grep -E '^# (pass|fail)'
```

Expected: `not ok 1 - utils/glassContrast.test.ts`, `# pass 0`, `# fail 1`. The file fails as it loads: the model reads every light ink from `theme.css` at load, and the light block has no `--color-tone-danger` yet.

- [ ] **Step 3: The values**

In `styles/glass.css`, replace everything from the first line down to, but not including, the line

```css
/* Registered so it does not inherit: a lens tile's inner glow must not reach a nested `glass`
```

with:

```css
/*
 * Liquid glass. Specs: docs/superpowers/specs/2026-12-09-liquid-glass-design.md and, for the values
 * below, docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md.
 *
 * Six combinations (three glass styles × two themes), data-theme × data-glass, each a block of
 * variables. Components never read the combination: they use a utility. The rim is drawn on the
 * edge (--g-border, --g-rim-inset), so no material needs ::before/::after or a position. That
 * matters: a utility that set `position` would fight `absolute`/`fixed` classes on Tailwind's emit
 * order. The border-box layer and the top specular line are still in each utility's recipe, but
 * --g-rim, --g-rim2, --g-edge, --g-pill-edge and --g-spec are transparent in every combination.
 *
 * utils/glassContrast.test.ts parses this file. Keep each value a literal rgba()/#hex, and keep
 * the combination selectors exactly as written.
 */

:root, :root[data-theme="dark"] {
  --lf-orb-red: 0.55; --lf-orb-blue: 0.42; --lf-orb-purple: 0.38; --lf-orb-yellow: 0.14; --lf-dot: 0.55;
}
:root[data-theme="light"] {
  --lf-orb-red: 0.50; --lf-orb-blue: 0.42; --lf-orb-purple: 0.38; --lf-orb-yellow: 0.28; --lf-dot: 0.50;
}
/* Open: text sits on the field itself, so the field is softened until every ink holds 4.5:1 at
   each orb's peak (glassContrast.test.ts). */
:root[data-theme="dark"][data-glass="open"] {
  --lf-orb-red: 0.45; --lf-orb-blue: 0.36; --lf-orb-purple: 0.32; --lf-orb-yellow: 0.12; --lf-dot: 0.45;
}
:root[data-theme="light"][data-glass="open"] {
  --lf-orb-red: 0.34; --lf-orb-blue: 0.34; --lf-orb-purple: 0.32; --lf-orb-yellow: 0.24; --lf-dot: 0.34;
}
/* Open: no tile covers the field's "01", so text crosses its 2px stroke. At the field's own alpha
   of 0.45 the ink on it fell below 4.5:1 (glassContrast.test.ts models every ink over every orb
   peak). Each alpha is the largest, to two decimals, that keeps the worst ink at 4.6:1 or better. */
:root[data-theme="dark"][data-glass="open"] .light-watermark { -webkit-text-stroke-color: rgba(218, 41, 28, 0.17); }
:root[data-theme="light"][data-glass="open"] .light-watermark { -webkit-text-stroke-color: rgba(218, 41, 28, 0.09); }
/* Open: a structural surface (g-surface: every Tile, and the sub-panels that hold no controls)
   disappears. !important because Tile paints accents and the glow inline. An accentEdge tile keeps
   its left edge: the category or team it marks is information. */
:root[data-glass="open"] .g-surface {
  background: none !important;
  border-top-color: transparent !important;
  border-right-color: transparent !important;
  border-bottom-color: transparent !important;
  box-shadow: none !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}
:root[data-glass="open"] .g-surface:not(.border-l-4) {
  border-left-color: transparent !important;
}
/* A decorative wash painted inside a surface (an event card's status tint) goes with it: in Open nothing is
   drawn where a tile was. */
:root[data-glass="open"] .g-surface .g-wash { display: none; }
/* The app shell is all position: fixed, so body and #root are 0px tall and the lens engine's page
   picture (drawn from document.body, and it skips an empty box such as #root) comes out blank: black tiles. */
body, #root { min-height: 100dvh; }

/* Dark Clear has no top sheen: modelled at a tile's top edge, 0.03 put muted ink at 4.41:1 over the
   red orb (glassContrast.test.ts). The pinned-dark copy below repeats it. */
:root, :root[data-theme="dark"][data-glass="open"], :root[data-theme="dark"][data-glass="clear"] {
  --g-blur: blur(5px) saturate(150%);
  --g-tint: rgba(12, 12, 14, 0.14);
  --g-tint-dense: rgba(12, 12, 14, 0.58);
  --g-tint-raised: rgba(22, 22, 26, 0.72);
  --g-hi: rgba(255, 255, 255, 0.03);
  --g-hi2: rgba(255, 255, 255, 0.02);
  --g-hi-hover: rgba(255, 255, 255, 0.06);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-sheen: rgba(255, 255, 255, 0);
  --g-border: rgba(255, 255, 255, 0.14);
  --g-pill-border: rgba(255, 255, 255, 0.14);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.55), inset -1px -1px 0 rgba(255, 255, 255, 0.18);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.14), inset 0 14px 22px -16px rgba(255, 255, 255, 0.16);
  --g-lift: 0 14px 34px -12px rgba(0, 0, 0, 0.6);
  --g-scrim: rgba(5, 5, 6, 0.55);
  --lens-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.06));
  --lens-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 0 -3px 8px rgba(255, 255, 255, 0.18), inset 0 0 0 1px rgba(255, 255, 255, 0.2), 0 6px 16px rgba(0, 0, 0, 0.35);
}
:root[data-theme="dark"][data-glass="frosted"] {
  --g-blur: blur(40px) saturate(140%);
  --g-tint: rgba(30, 30, 34, 0.84);
  --g-tint-dense: rgba(26, 26, 30, 0.9);
  --g-tint-raised: rgba(32, 32, 36, 0.92);
  --g-hi: rgba(255, 255, 255, 0.04);
  --g-hi2: rgba(255, 255, 255, 0.02);
  --g-hi-hover: rgba(255, 255, 255, 0.08);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-sheen: rgba(255, 255, 255, 0.03);
  --g-border: rgba(255, 255, 255, 0.10);
  --g-pill-border: rgba(255, 255, 255, 0.10);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.25), inset -1px -1px 0 rgba(255, 255, 255, 0.06);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.14), inset 0 14px 22px -16px rgba(255, 255, 255, 0.16);
  --g-lift: 0 14px 34px -12px rgba(0, 0, 0, 0.55);
  --g-scrim: rgba(5, 5, 6, 0.7);
  --lens-bg: rgba(255, 255, 255, 0.12);
  --lens-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
:root[data-theme="light"][data-glass="open"],
:root[data-theme="light"][data-glass="clear"] {
  --g-blur: blur(6px) saturate(200%) brightness(1.06);
  --g-tint: rgba(255, 255, 255, 0.18);
  --g-tint-dense: rgba(255, 255, 255, 0.62);
  --g-tint-raised: rgba(255, 255, 255, 0.74);
  --g-hi: rgba(255, 255, 255, 0.06);
  --g-hi2: rgba(255, 255, 255, 0.03);
  --g-hi-hover: rgba(255, 255, 255, 0.12);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-sheen: rgba(255, 255, 255, 0.10);
  --g-border: rgba(10, 10, 20, 0.08);
  /* A pill usually sits on a card of the same white; the tile's faint hairline would vanish there. */
  --g-pill-border: rgba(10, 10, 10, 0.22);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.95), inset -1px -1px 0 rgba(255, 255, 255, 0.55);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.45), inset 0 14px 22px -16px rgba(255, 255, 255, 0.50);
  --g-lift: 0 14px 34px -14px rgba(20, 20, 30, 0.30);
  --g-scrim: rgba(240, 240, 238, 0.5);
  --lens-bg: linear-gradient(180deg, #FFFFFF, rgba(255, 255, 255, 0.8));
  --lens-shadow: 0 4px 14px rgba(0, 0, 0, 0.14), inset 0 1px 0 #FFFFFF, inset 0 0 0 1px rgba(0, 0, 0, 0.04);
}
:root[data-theme="light"][data-glass="frosted"] {
  --g-blur: blur(30px) saturate(180%);
  --g-tint: rgba(255, 255, 255, 0.62);
  --g-tint-dense: rgba(255, 255, 255, 0.9);
  --g-tint-raised: rgba(255, 255, 255, 0.92);
  --g-hi: rgba(255, 255, 255, 0.06);
  --g-hi2: rgba(255, 255, 255, 0.03);
  --g-hi-hover: rgba(255, 255, 255, 0.12);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-sheen: rgba(255, 255, 255, 0.10);
  --g-border: rgba(10, 10, 20, 0.08);
  --g-pill-border: rgba(10, 10, 10, 0.22);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.95), inset -1px -1px 0 rgba(255, 255, 255, 0.55);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.45), inset 0 14px 22px -16px rgba(255, 255, 255, 0.50);
  --g-lift: 0 14px 34px -14px rgba(20, 20, 30, 0.30);
  --g-scrim: rgba(240, 240, 238, 0.7);
  --lens-bg: #FFFFFF;
  --lens-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
}

/* A subtree pinned dark (RedFlagScreen, EasterEgg: data-theme="dark" on their root) still sits
   under :root[data-theme="light"], so the blocks above would give it white glass under white ink.
   These repeat the dark values for it. Toast keeps its own fills (below) over the theme's glass.
   glassContrast.test.ts holds each one equal to its dark block. */
:root[data-theme="light"][data-glass="open"] [data-theme="dark"]:not([data-toast]),
:root[data-theme="light"][data-glass="clear"] [data-theme="dark"]:not([data-toast]) {
  --g-blur: blur(5px) saturate(150%);
  --g-tint: rgba(12, 12, 14, 0.14);
  --g-tint-dense: rgba(12, 12, 14, 0.58);
  --g-tint-raised: rgba(22, 22, 26, 0.72);
  --g-hi: rgba(255, 255, 255, 0.03);
  --g-hi2: rgba(255, 255, 255, 0.02);
  --g-hi-hover: rgba(255, 255, 255, 0.06);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-sheen: rgba(255, 255, 255, 0);
  --g-border: rgba(255, 255, 255, 0.14);
  --g-pill-border: rgba(255, 255, 255, 0.14);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.55), inset -1px -1px 0 rgba(255, 255, 255, 0.18);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.14), inset 0 14px 22px -16px rgba(255, 255, 255, 0.16);
  --g-lift: 0 14px 34px -12px rgba(0, 0, 0, 0.6);
  --g-scrim: rgba(5, 5, 6, 0.55);
  --lens-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.06));
  --lens-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 0 -3px 8px rgba(255, 255, 255, 0.18), inset 0 0 0 1px rgba(255, 255, 255, 0.2), 0 6px 16px rgba(0, 0, 0, 0.35);
}
:root[data-theme="light"][data-glass="frosted"] [data-theme="dark"]:not([data-toast]) {
  --g-blur: blur(40px) saturate(140%);
  --g-tint: rgba(30, 30, 34, 0.84);
  --g-tint-dense: rgba(26, 26, 30, 0.9);
  --g-tint-raised: rgba(32, 32, 36, 0.92);
  --g-hi: rgba(255, 255, 255, 0.04);
  --g-hi2: rgba(255, 255, 255, 0.02);
  --g-hi-hover: rgba(255, 255, 255, 0.08);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-sheen: rgba(255, 255, 255, 0.03);
  --g-border: rgba(255, 255, 255, 0.10);
  --g-pill-border: rgba(255, 255, 255, 0.10);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.25), inset -1px -1px 0 rgba(255, 255, 255, 0.06);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.14), inset 0 14px 22px -16px rgba(255, 255, 255, 0.16);
  --g-lift: 0 14px 34px -12px rgba(0, 0, 0, 0.55);
  --g-scrim: rgba(5, 5, 6, 0.7);
  --lens-bg: rgba(255, 255, 255, 0.12);
  --lens-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}

/* Only Tile's glow reads this: a red ring and a soft red bloom where the lift would be. */
:root {
  --g-glow: 0 0 0 1px rgba(218, 41, 28, 0.4), 0 0 44px -6px rgba(218, 41, 28, 0.6);
}

/* A material inside a material (a sub-panel, a lifted row, a tooltip, a pill or a chrome control)
   samples its parent's surface, which the parent's saturate() has already pushed once. A second 150%
   puts muted text on a sub-panel over the red orb at 3.8:1. Only dark Clear needs it;
   glassContrast.test.ts models every combination. The chrome is a parent too: the rail's switches and
   the race menu's filter pills sit on it. */
:root[data-theme="dark"][data-glass="open"] :is(.glass, .glass-dense, .glass-raised, .glass-chrome) :is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome),
:root[data-theme="dark"][data-glass="clear"] :is(.glass, .glass-dense, .glass-raised, .glass-chrome) :is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome) {
  --g-blur: blur(5px) saturate(100%);
}

```

The new text ends with one blank line, so the `/* Registered so it does not inherit` comment follows it as before. Everything from that comment down (`@property --g-crystal`, the utilities, the light field, the toasts) is unchanged.

- [ ] **Step 4: The inks**

In `styles/theme.css`, replace

```css
  --color-tone-danger:  var(--color-primary-red);  /* follows the red; the v2 glass scope overrides it */
```

with

```css
  /* Read text in red. The brand red itself is 3.8:1 on dark glass over the red orb; this is the
     gp ink's shade, the same hue lifted until it holds. */
  --color-tone-danger:  #F4BFBB;
```

Then replace

```css
  --color-highlight-silver: #56565A;  /* muted / micro-labels */
```

with

```css
  --color-highlight-silver: #424247;  /* muted / micro-labels */
```

Then replace

```css
  /* category-gp follows --color-primary-red automatically. */
  --color-category-gp-ink:      #C41E12;
  --color-category-quali-ink:   #2159D4;
  --color-category-sprint-ink:  #8D5606;
  --color-category-fl-ink:      #882FD8;
```

with

```css
  /* category-gp follows --color-primary-red automatically. The text inks sit darker than the
     category colours: Clear glass is see-through over a strong field, and each shade is the
     lightest of its hue that holds 4.5:1 there (glassContrast.test.ts). */
  --color-category-gp-ink:      #8B150D;
  --color-category-quali-ink:   #184099;
  --color-category-sprint-ink:  #643D04;
  --color-category-fl-ink:      #62229C;
```

Then replace

```css
  --color-tone-success: #15803D;  /* green-700 — 600 only reaches 3.1:1 */
  --color-tone-warning: #B45309;  /* amber-700 — 600 only reaches 3.0:1 */
  --color-tone-info:    #4F46E5;  /* indigo-600 */
```

with

```css
  /* Tones and medals: the same rule as the category inks. */
  --color-tone-success: #0D5126;
  --color-tone-warning: #733506;
  --color-tone-info:    #3A34A9;
  --color-tone-danger:  #8B150D;
```

Then replace

```css
  /* Lightest step of each hue that clears AA on this canvas. */
  --color-medal-gold:   #A16207;  /* yellow-700, 4.6:1 */
  --color-medal-silver: #4B5563;  /* gray-600 — 500 only reaches 4.51:1 */
  --color-medal-bronze: #C2410C;  /* orange-700 — 600 only reaches 3.3:1 */
```

with

```css
  --color-medal-gold:   #653E04;
  --color-medal-silver: #3E4752;
  --color-medal-bronze: #7E2A08;
```

Then, in the pinned-dark block at the end of the file, replace

```css
  --color-tone-danger:  var(--color-primary-red);
  --color-status-live:  #EF4444;
```

with

```css
  --color-tone-danger:  #F4BFBB;
  --color-status-live:  #EF4444;
```

(After the first replacement of this step, this is the only `var(--color-primary-red);` tone-danger line left.)

- [ ] **Step 5: Run the model, then the suite**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
node --experimental-transform-types --no-warnings --test utils/glassContrast.test.ts 2>&1 | grep -E '^# (tests|pass|fail)'
grep -c 'data-glass-v2' styles/glass.css
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)"
```

Expected: `# tests 84`, `# pass 84`, `# fail 0`; `0`; the typecheck passes; `# pass 244`, `# fail 0`. If a contrast case fails, do not loosen the test. Report the case and its figure: the values above were measured passing against `9487b22`, so a failure means a value was copied wrong.

- [ ] **Step 6: Commit**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git add styles/glass.css styles/theme.css utils/glassContrast.test.ts
git commit -F - <<'EOF'
style(ui): the v2 glass values become the only values; the model adds the sheen

The four combination blocks take what a converted page rendered, the light
theme takes the trial's inks and the strong field, and --g-glow is global,
so every glow tile renders its ring. The contrast model reads the global
blocks and theme.css and now includes the top sheen, which puts dark
Clear's sheen at 0. The chrome becomes a parent of the nested filter.

Refs: [GLASS-24], [GLASS-17]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 3: Delete the v2 gate

Tracker: `[GLASS-24]`.

**Files:**
- Modify: `components/ui/PageShell.tsx`, `components/ui/Tile.tsx`, `components/ui/lens.ts`, `components/ui/Banner.tsx`, `components/LoadingSkeleton.tsx`, `components/ResultsForm.tsx`, the 16 page files in Step 4, `utils/glassSweep.test.ts`
- Delete: `utils/lensGate.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `PageShell` with props `children`, `locked`, `bare`, `className`, `ref` (no `glassV2`); `lens.ts` exporting only `LENS_TINT` and `LENS_OPTICS`; `Tile` bending whenever `lens` is set. No export named `useGlassV2`, `lensMode`, `supportsHas` or `LensMode` remains.

- [ ] **Step 1: Shrink the allowlist first**

In `utils/glassSweep.test.ts`, delete these seven lines:

```ts
  ["components/LoadingSkeleton.tsx","v2 ? 'glass-dense' : 'bg-pure-white/5'"],
  ["components/LoadingSkeleton.tsx","<div className={`animate-pulse rounded-full bg-pure-white/10 ${className}`} />"],
  ["components/ui/Banner.tsx","info:    { bg: 'bg-indigo-900/90',     border: 'border-indigo-500',     accent: 'text-indigo-400',  "],
  ["components/ui/Banner.tsx","success: { bg: 'bg-green-900/90',      border: 'border-green-500',      accent: 'text-green-400',   "],
  ["components/ui/Banner.tsx","warning: { bg: 'bg-amber-900/90',      border: 'border-amber-500',      accent: 'text-amber-400',   "],
  ["components/ui/Banner.tsx","<div className=\"hidden sm:block p-2 rounded-full bg-pure-white/10 border border-pure-white/10\">"],
  ["components/ui/Banner.tsx","className=\"shrink-0 bg-transparent hover:bg-pure-white/10 text-pure-white rounded-full p-2 transitio"],
```

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
node --experimental-transform-types --no-warnings --test utils/glassSweep.test.ts 2>&1 | grep -E '^# (pass|fail)|^not ok'
```

Expected: `not ok … no hand-rolled fill outside the allowlist`, listing the seven lines.

- [ ] **Step 2: `PageShell`**

In `components/ui/PageShell.tsx`, replace

```tsx
import React, { createContext, useContext } from 'react';

// Read by the lens gate, Banner and Skeleton, so a converted page says it is v2 in one place.
const GlassV2Context = createContext(false);
export const useGlassV2 = (): boolean => useContext(GlassV2Context);
```

with

```tsx
import React from 'react';
```

Then replace

```tsx
  /** The page is converted to glass v2 (docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md). */
  glassV2?: boolean;
```

with nothing (delete the two lines). Then replace

```tsx
export const PageShell: React.FC<PageShellProps> = ({ children, locked, glassV2, bare, className = '', ref }) => (
  <div
    ref={ref}
    data-glass-v2={glassV2 ? '' : undefined}
```

with

```tsx
export const PageShell: React.FC<PageShellProps> = ({ children, locked, bare, className = '', ref }) => (
  <div
    ref={ref}
```

Then replace

```tsx
    {/* Only a v2 page provides the context, so a plain PageShell nested in one inherits it, as the CSS scope does. */}
    {glassV2 ? <GlassV2Context.Provider value>{children}</GlassV2Context.Provider> : children}
```

with

```tsx
    {children}
```

- [ ] **Step 3: The lens gate**

In `components/ui/lens.ts`, delete everything after `export const LENS_OPTICS = { dark: { tint: 0.18 } };`, that is:

```ts

export type LensMode = 'off' | 'crystal' | 'bend';

// Without :has() the body:has([data-glass-v2]) rule in glass.css cannot give the engine a page to draw
// and the layer paints black, so those browsers (iOS 15.0–15.3) keep the Crystal look.
export const lensMode = (lens: boolean | undefined, inV2: boolean, hasSelector: boolean): LensMode =>
  !lens || !inV2 ? 'off' : hasSelector ? 'bend' : 'crystal';

export const supportsHas = (css: { supports(condition: string): boolean } | undefined): boolean =>
  css?.supports('selector(:has(*))') ?? false;
```

The file then ends with the `LENS_OPTICS` line and a newline.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git rm utils/lensGate.test.ts
```

In `components/ui/Tile.tsx`, make these replacements:

| Replace | With |
|---|---|
| `import { useGlassV2 } from './PageShell.tsx';` and its newline | nothing |
| `import { LENS_TINT, LENS_OPTICS, lensMode, supportsHas } from './lens.ts';` | `import { LENS_TINT, LENS_OPTICS } from './lens.ts';` |
| `  /** Bend the backdrop through this tile (WebGL), over the Crystal look. Only inside a v2 page. */` | `  /** Bend the backdrop through this tile (WebGL), over the Crystal look. Admin loads no engine, so there it is the Crystal look alone. */` |
| `  const mode = lensMode(lens, useGlassV2(), HAS_SELECTOR);` and its newline | nothing |
| `      data-glass-host={mode === 'bend' ? '' : undefined}` | `      data-glass-host={lens ? '' : undefined}` |
| `        mode !== 'off' ? 'relative isolate glass-crystal' : '',` | `        lens ? 'relative isolate glass-crystal' : '',` |
| `      {mode === 'bend' && <TileLens />}` | `      {lens && <TileLens />}` |
| `      {mode !== 'off' ? <div className="relative z-20">{children}</div> : children}` | `      {lens ? <div className="relative z-20">{children}</div> : children}` |

and delete these three lines (the comment, the constant, the blank line after it):

```tsx
// Support cannot change while the page is open, so it is read once.
const HAS_SELECTOR = supportsHas(typeof CSS === 'undefined' ? undefined : CSS);

```

- [ ] **Step 4: Page roots and portals**

Remove the word `glassV2 ` from each of these lines, leaving the rest as it is:

| File | Line as it is now (starts with) | Becomes |
|---|---|---|
| `components/AdminAnnouncementsPage.tsx` | `<PageShell glassV2 bare className="max-w-4xl` | `<PageShell bare className="max-w-4xl` |
| `components/AdminInvitationPage.tsx` | `<PageShell glassV2 bare className="max-w-7xl` | `<PageShell bare className="max-w-7xl` |
| `components/AdminPage.tsx` | `<PageShell glassV2 bare className="w-full max-w-5xl` | `<PageShell bare className="w-full max-w-5xl` |
| `components/AuthScreen.tsx` | `<PageShell glassV2 bare className="max-w-md` | `<PageShell bare className="max-w-md` |
| `components/DatabaseManagerPage.tsx` | `<PageShell glassV2 bare className="flex flex-col h-full overflow-hidden` | `<PageShell bare className="flex flex-col h-full overflow-hidden` |
| `components/LeagueHubPage.tsx` | `<PageShell glassV2 bare className="flex flex-col md:h-full` | `<PageShell bare className="flex flex-col md:h-full` |
| `components/ManageEntitiesPage.tsx` | `<PageShell glassV2 bare className="max-w-6xl` | `<PageShell bare className="max-w-6xl` |
| `components/ManageSchedulePage.tsx` | `<PageShell glassV2 bare className="flex flex-col md:h-full` | `<PageShell bare className="flex flex-col md:h-full` |
| `components/RacePage.tsx` | `<PageShell glassV2 bare className="flex flex-col h-full w-full">` | `<PageShell bare className="flex flex-col h-full w-full">` |
| `components/ResultsManagerPage.tsx` | `<PageShell glassV2 bare className="flex flex-col w-full max-w-7xl` | `<PageShell bare className="flex flex-col w-full max-w-7xl` |
| `components/ScoringSettingsPage.tsx` | `<PageShell glassV2 bare className="w-full max-w-4xl` | `<PageShell bare className="w-full max-w-4xl` |
| `components/admin/SeasonControlPage.tsx` | `<PageShell glassV2 bare className="w-full max-w-3xl` | `<PageShell bare className="w-full max-w-3xl` |
| `components/ManageUsersPage.tsx` (two lines, both) | `<PageShell glassV2 bare className="max-w-7xl mx-auto text-pure-white h-full flex flex-col">` | `<PageShell bare className="max-w-7xl mx-auto text-pure-white h-full flex flex-col">` |
| `components/LeaderboardPage.tsx` | `<PageShell glassV2 bare className={PAGE_ROOT}><ListSkeleton` | `<PageShell bare className={PAGE_ROOT}><ListSkeleton` |
| `components/LeaderboardPage.tsx` | `<PageShell glassV2 bare ref={pageRef}` | `<PageShell bare ref={pageRef}` |
| `components/Dashboard.tsx` | `    <PageShell glassV2>` | `    <PageShell>` |
| `components/ProfilePage.tsx` | `<PageShell glassV2={showsOwnStanding} bare>` | `<PageShell bare>` |

`showsOwnStanding` stays in `ProfilePage.tsx`: four other lines use it.

In `components/ResultsForm.tsx`, replace

```tsx
import { Chip, PageShell } from './ui/index.ts';
```

with

```tsx
import { Chip } from './ui/index.ts';
```

Then replace

```tsx
            {/* Portalled: the results panel around this form is glass, and its backdrop-filter
                would otherwise make these fixed overlays cover only that panel. A portal leaves the
                page's subtree, so each one carries the admin page's v2 scope on its own root. */}
            {modalContent && createPortal(
                <PageShell glassV2 bare>
                <div 
```

with

```tsx
            {/* Portalled: the results panel around this form is glass, and its backdrop-filter
                would otherwise make these fixed overlays cover only that panel. */}
            {modalContent && createPortal(
                <div 
```

Then replace

```tsx
                </div>
                </PageShell>,
                document.body
            )}
            
            {/* P22 Confirmation Modal */}
            {showP22Confirm && createPortal(
                <PageShell glassV2 bare>
                <div 
```

with

```tsx
                </div>,
                document.body
            )}
            
            {/* P22 Confirmation Modal */}
            {showP22Confirm && createPortal(
                <div 
```

Then replace the one remaining

```tsx
                </div>
                </PageShell>,
                document.body
```

with

```tsx
                </div>,
                document.body
```

- [ ] **Step 5: `Banner` and `Skeleton` lose their v1 paths**

In `components/ui/Banner.tsx`, replace

```tsx
import { BANNER_TINT, BANNER_TINT_ALPHA, TONE_THEME, withAlpha, type Tone } from './tokens.ts';
import { useGlassV2 } from './PageShell.tsx';
```

with

```tsx
import { BANNER_TINT, BANNER_TINT_ALPHA, TONE_THEME, withAlpha, type Tone } from './tokens.ts';
```

Then replace

```tsx
/** Full-bleed strip pinned above page content. Unifies the three announcement banners. */
const BANNER_TONE: Record<Tone, { bg: string; border: string; accent: string; body: string }> = {
  info:    { bg: 'bg-indigo-900/90',     border: 'border-indigo-500',     accent: 'text-indigo-400',  body: 'text-indigo-200/80' },
  success: { bg: 'bg-green-900/90',      border: 'border-green-500',      accent: 'text-green-400',   body: 'text-green-200/80' },
  warning: { bg: 'bg-amber-900/90',      border: 'border-amber-500',      accent: 'text-amber-400',   body: 'text-amber-200/80' },
  danger:  { bg: 'bg-primary-red/20',    border: 'border-primary-red',    accent: 'text-primary-red', body: 'text-ghost-white/80' },
  neutral: { bg: 'glass-raised',         border: 'border-pure-white/20',  accent: 'text-highlight-silver', body: 'text-highlight-silver' },
};

export const Banner
```

with

```tsx
/** Full-bleed strip pinned above page content. Unifies the three announcement banners. */
export const Banner
```

Then replace

```tsx
  const t = BANNER_TONE[tone];
  // Inside a v2 page the hue is painted inline: a class would lose to glass-raised's background and
  // border shorthands on Tailwind's emit order.
  const hue = useGlassV2() && tone !== 'neutral' ? BANNER_TINT[tone] : undefined;
  const style: React.CSSProperties | undefined = hue
    ? { backgroundColor: withAlpha(hue, BANNER_TINT_ALPHA), borderBottomColor: hue, borderBottomWidth: 2 }
    : undefined;
  const surface = hue ? 'glass-raised' : `${t.bg} ${t.border} border-b-2`;
  const accent = hue ? TONE_THEME[tone].text : t.accent;
  const body = hue ? 'text-highlight-silver' : t.body;
  return (
    <div style={style} className={`${surface} text-pure-white
```

with

```tsx
  // The hue is painted inline: a class would lose to glass-raised's background and border shorthands
  // on Tailwind's emit order.
  const hue = tone === 'neutral' ? undefined : BANNER_TINT[tone];
  const style: React.CSSProperties | undefined = hue
    ? { backgroundColor: withAlpha(hue, BANNER_TINT_ALPHA), borderBottomColor: hue, borderBottomWidth: 2 }
    : undefined;
  return (
    <div style={style} className={`glass-raised text-pure-white
```

Then replace

```tsx
          <div className="hidden sm:block p-2 rounded-full bg-pure-white/10 border border-pure-white/10">
            <Icon className={`w-6 h-6 ${accent}`} />
```

with

```tsx
          <div className="hidden sm:block p-2 rounded-full border border-pure-white/10">
            <Icon className={`w-6 h-6 ${TONE_THEME[tone].text}`} />
```

Then replace

```tsx
          {message && <p className={`text-xs mt-1 italic ${body}`}>{message}</p>}
```

with

```tsx
          {message && <p className="text-xs mt-1 italic text-highlight-silver">{message}</p>}
```

Then replace

```tsx
            className="shrink-0 bg-transparent hover:bg-pure-white/10 text-pure-white rounded-full p-2 transition-colors ml-auto sm:ml-0"
```

with

```tsx
            className="shrink-0 text-highlight-silver hover:text-pure-white rounded-full p-2 transition-colors ml-auto sm:ml-0"
```

In `components/LoadingSkeleton.tsx`, replace

```tsx
import { useGlassV2 } from './ui/PageShell.tsx';
import { TILE_BASE } from './ui/tokens.ts';

// Inside a v2 page a placeholder is glass, so it answers Clear and Frosted like the tile it stands in for.
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => {
  const v2 = useGlassV2();
  return <div className={`animate-pulse ${v2 ? 'glass-dense' : 'bg-pure-white/5'} rounded ${className}`} />;
};

/** A pulsing bar inside a glass tile. Stronger than Skeleton: it sits on a tint, not the canvas. */
const Bar: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`animate-pulse rounded-full bg-pure-white/10 ${className}`} />
);
```

with

```tsx
import { TILE_BASE } from './ui/tokens.ts';

// A placeholder is glass, so it answers Clear and Frosted like the tile it stands in for.
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`animate-pulse glass-dense rounded ${className}`} />
);

/** A pulsing bar inside a glass tile or the shell: a pill, the second level the nested model covers. */
const Bar: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`animate-pulse rounded-full glass-pill ${className}`} />
);
```

- [ ] **Step 6: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git grep -n 'glassV2\|useGlassV2\|GlassV2Context\|data-glass-v2\|lensMode\|supportsHas' -- '*.ts' '*.tsx' '*.css'
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
```

Expected: the `git grep` prints nothing (exit 1); the typecheck passes; `# pass 239`, `# fail 0`; `6`.

- [ ] **Step 7: Commit**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git add components/ui/PageShell.tsx components/ui/Tile.tsx components/ui/lens.ts components/ui/Banner.tsx components/LoadingSkeleton.tsx components/ResultsForm.tsx components/AdminAnnouncementsPage.tsx components/AdminInvitationPage.tsx components/AdminPage.tsx components/AuthScreen.tsx components/DatabaseManagerPage.tsx components/LeagueHubPage.tsx components/ManageEntitiesPage.tsx components/ManageSchedulePage.tsx components/RacePage.tsx components/ResultsManagerPage.tsx components/ScoringSettingsPage.tsx components/admin/SeasonControlPage.tsx components/ManageUsersPage.tsx components/LeaderboardPage.tsx components/Dashboard.tsx components/ProfilePage.tsx utils/glassSweep.test.ts utils/lensGate.test.ts
git commit -F - <<'EOF'
refactor(ui): delete the glassV2 gate; Banner and Skeleton are always glass

PageShell drops glassV2, its attribute and its context; Tile bends whenever
it has lens, since the full-height rule no longer needs :has(); the
results form's portals lose the wrapper that only carried the scope.
Every Banner tone is glass-raised with its tint, and every placeholder is
glass.

Refs: [GLASS-24]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 4: The shell

Tracker: `[GLASS-24]`.

**Files:**
- Modify: `App.tsx`, `components/SessionWarningModal.tsx`, `components/AdminMaintenanceBanner.tsx`, `components/LoginTransition.tsx`, `utils/glassSweep.test.ts`

**Interfaces:**
- Consumes: `SECONDARY_PILL` from `components/ui/tokens.ts` (unchanged until Task 5, which only drops a redundant class from it).
- Produces: an empty `ALLOWLIST`.

- [ ] **Step 1: Empty the allowlist first**

In `utils/glassSweep.test.ts`, replace

```ts
// Shrinks batch by batch: converting a page deletes that page's entries. Keyed by the start of the
// trimmed line rather than a line number, which drifts with every edit above it.
const ALLOWLIST: [file: string, substring: string][] = [
```

and everything after it through the closing `];` of the array (the six entries left after Task 3: one `SessionWarningModal.tsx`, five `App.tsx`) with

```ts
// Empty since promotion: a fill that must stay is a documented exception in glassSweep.ts. A new entry here is a
// regression. Keyed by the start of the trimmed line rather than a line number, which drifts with every edit above it.
const ALLOWLIST: [file: string, substring: string][] = [];
```

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
node --experimental-transform-types --no-warnings --test utils/glassSweep.test.ts 2>&1 | grep -E '^# (pass|fail)|^not ok'
```

Expected: `not ok … no hand-rolled fill outside the allowlist`, listing six lines.

- [ ] **Step 2: `App.tsx`**

Replace

```tsx
import { ThemeToggle } from './components/ui/ThemeToggle.tsx';
```

with

```tsx
import { ThemeToggle } from './components/ui/ThemeToggle.tsx';
import { SECONDARY_PILL } from './components/ui/tokens.ts';
```

Then replace

```tsx
          : 'text-highlight-silver hover:bg-pure-white/5 hover:text-pure-white'
```

with

```tsx
          : 'text-highlight-silver hover:text-pure-white'
```

Then replace

```tsx
                    className={`flex items-center gap-3 w-full p-2 rounded-xl transition-all duration-200 border ${
                        isDropdownOpen 
                        ? 'glass-pill'
                        : 'hover:bg-pure-white/5 border-transparent'
                    }`}
```

with

```tsx
                    className={`group flex items-center gap-3 w-full p-2 rounded-xl transition-all duration-200 border ${
                        isDropdownOpen 
                        ? 'glass-pill'
                        : 'border-transparent'
                    }`}
```

(The two lines `isDropdownOpen ` and `? 'glass-pill'` end with the trailing space the file has now.) Then replace

```tsx
<span className="font-bold text-lg truncate leading-tight text-pure-white group-hover:text-primary-red transition-colors">
```

with

```tsx
<span className="font-bold text-lg truncate leading-tight text-pure-white">
```

Then replace

```tsx
<ChevronDownIcon className={`w-4 h-4 text-highlight-silver transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
```

with

```tsx
<ChevronDownIcon className={`w-4 h-4 text-highlight-silver group-hover:text-pure-white transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
```

Then replace

```tsx
                                onClick={() => { navigateToPage('profile'); setIsDropdownOpen(false); }}
                                className="w-full text-left px-4 py-3 text-sm font-semibold text-pure-white hover:bg-pure-white/10 rounded-lg flex items-center gap-3 transition-colors"
                            >
                                <ProfileIcon className="w-4 h-4 text-highlight-silver" />
```

with

```tsx
                                onClick={() => { navigateToPage('profile'); setIsDropdownOpen(false); }}
                                className="group w-full text-left px-4 py-3 text-sm font-semibold text-pure-white rounded-lg flex items-center gap-3"
                            >
                                <ProfileIcon className="w-4 h-4 text-highlight-silver group-hover:text-pure-white transition-colors" />
```

Then replace

```tsx
                                onClick={() => { navigateToPage('league-hub'); setIsDropdownOpen(false); }}
                                className="w-full text-left px-4 py-3 text-sm font-semibold text-pure-white hover:bg-pure-white/10 rounded-lg flex items-center gap-3 transition-colors"
                            >
                                <LeagueIcon className="w-4 h-4 text-highlight-silver" />
```

with

```tsx
                                onClick={() => { navigateToPage('league-hub'); setIsDropdownOpen(false); }}
                                className="group w-full text-left px-4 py-3 text-sm font-semibold text-pure-white rounded-lg flex items-center gap-3"
                            >
                                <LeagueIcon className="w-4 h-4 text-highlight-silver group-hover:text-pure-white transition-colors" />
```

Then replace

```tsx
<div className="h-px bg-pure-white/10 my-1 mx-2"></div>
```

with

```tsx
<div className="border-t border-pure-white/10 my-1 mx-2"></div>
```

Then replace

```tsx
className="w-full text-left px-4 py-3 text-sm font-bold text-primary-red hover:bg-primary-red/10 rounded-lg flex items-center gap-3 transition-colors"
```

with

```tsx
className="w-full text-left px-4 py-3 text-sm font-bold text-tone-danger hover:opacity-80 rounded-lg flex items-center gap-3 transition-opacity"
```

Then replace

```tsx
<button type="button" onClick={() => window.location.reload()} className="w-full bg-primary-red hover:opacity-90 text-pure-white font-bold py-3 px-4 rounded-lg shadow-lg shadow-primary-red/20">Retry</button>
              <button type="button" onClick={handleLogout} className="w-full border border-pure-white/10 hover:bg-pure-white/5 text-ghost-white font-bold py-3 px-4 rounded-lg">Sign out</button>
```

with

```tsx
<button type="button" onClick={() => window.location.reload()} className="w-full rounded-lg bg-primary-red px-4 py-2 text-xs font-bold uppercase tracking-wider text-on-primary transition-opacity hover:opacity-90">Retry</button>
              <button type="button" onClick={handleLogout} className={`${SECONDARY_PILL} w-full`}>Sign out</button>
```

Then replace

```tsx
<button onClick={handleLogout} className="text-sm font-medium text-highlight-silver hover:text-primary-red transition-colors">
```

with

```tsx
<button onClick={handleLogout} className="text-sm font-medium text-highlight-silver hover:text-tone-danger transition-colors">
```

- [ ] **Step 3: The session warning, the maintenance banner, the sign-in cover**

In `components/SessionWarningModal.tsx`, replace

```tsx
import { HistoryIcon } from './icons/HistoryIcon.tsx';
```

with

```tsx
import { HistoryIcon } from './icons/HistoryIcon.tsx';
import { SECONDARY_PILL } from './ui/tokens.ts';
```

Then replace

```tsx
                        className="w-full bg-primary-red hover:bg-red-600 text-on-primary font-bold py-3 px-6 rounded-lg transition-all transform hover:scale-105 shadow-lg shadow-primary-red/20"
```

with

```tsx
                        className="w-full rounded-lg bg-primary-red px-4 py-2 text-xs font-bold uppercase tracking-wider text-on-primary transition-opacity hover:opacity-90"
```

Then replace

```tsx
                        className="w-full bg-transparent hover:bg-pure-white/5 text-highlight-silver font-bold py-3 px-6 rounded-lg transition-colors border border-transparent hover:border-pure-white/10"
```

with

```tsx
                        className={`${SECONDARY_PILL} w-full`}
```

In `components/AdminMaintenanceBanner.tsx`, replace

```tsx
className="rounded-lg bg-pure-white px-4 py-1.5 text-[11px] font-black uppercase tracking-wider text-primary-red transition-opacity hover:opacity-90 disabled:opacity-50"
```

with

```tsx
className="rounded-lg bg-on-primary px-4 py-1.5 text-[11px] font-black uppercase tracking-wider text-primary-red transition-opacity hover:opacity-90 disabled:opacity-50"
```

In `components/LoginTransition.tsx`, replace

```tsx
style={{ boxShadow: `inset 0 1px 0 var(--g-spec), 0 0 90px color-mix(in srgb, ${color} 35%, transparent)` }}
```

with

```tsx
style={{ boxShadow: `var(--g-rim-inset), 0 0 90px color-mix(in srgb, ${color} 35%, transparent)` }}
```

The inline shadow replaces the pill's own. `--g-spec` is transparent now, so the icon plate would have lost its rim; `--g-rim-inset` is the rim every material draws.

- [ ] **Step 4: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)"
grep -c 'bg-pure-white/\|bg-white/\|hover:bg-red-600' App.tsx components/SessionWarningModal.tsx
```

Expected: the typecheck passes; `# pass 239`, `# fail 0`; both files `0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git add App.tsx components/SessionWarningModal.tsx components/AdminMaintenanceBanner.tsx components/LoginTransition.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
fix(ui): the shell takes the glass rules: no hover fills, the solid and secondary shapes

The rail's items and menu brighten their ink rather than fill, the menu's
divider is a hairline and Log Out reads in the danger ink. The stalled and
idle dialogs' buttons take the solid and SECONDARY_PILL shapes (Retry was
near-black on red in light), and the maintenance banner's action is white
in both themes. The sweep allowlist is empty.

Refs: [GLASS-24]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 5: Hover, focus and disabled cues

Tracker: `[GLASS-24]` (its comment's items 2, 3 and 5, and the final review's disabled-pill and focus-within minors).

**Files:**
- Modify: `styles/glass.css` (`@utility glass-interactive` only), `components/ui/tokens.ts`, `components/admin/ConfirmModal.tsx`, `components/profile/HistoryList.tsx`, `components/profile/UsageSection.tsx`, `components/ui/DataTable.tsx`, `components/ScoringSettingsPage.tsx`, `components/DatabaseManagerPage.tsx`, `components/league/LeagueLinks.tsx`, `components/profile/PenaltyManager.tsx`, `components/ui/EventSelector.tsx`, `components/ui/SegmentedControl.tsx`

**Interfaces:**
- Produces: `ROW_HOVER` and `PILL_FOCUS_WITHIN` (string constants) exported from `components/ui/tokens.ts`; `.glass-interactive:disabled { pointer-events: none }`.

No unit test covers class strings. The checks are the typecheck, the suite, the built CSS and Task 8's shots and the user's review on desktop.

- [ ] **Step 1: A disabled glass control takes no pointer**

In `styles/glass.css`, replace

```css
@utility glass-interactive {
  cursor: pointer;
  transition: transform 200ms, box-shadow 200ms;
  &:hover { --g-hi: var(--g-hi-hover); }
  &:active { transform: scale(0.99); }
}
```

with

```css
@utility glass-interactive {
  cursor: pointer;
  transition: transform 200ms, box-shadow 200ms;
  &:hover { --g-hi: var(--g-hi-hover); }
  &:active { transform: scale(0.99); }
  /* A disabled control neither brightens nor presses. */
  &:disabled { pointer-events: none; }
}
```

- [ ] **Step 2: The tokens**

In `components/ui/tokens.ts`, replace

```ts
/** A secondary action beside a solid one: a glass pill in the muted ink, which brightens on hover. */
export const SECONDARY_PILL =
  'rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill glass-interactive text-highlight-silver hover:text-pure-white disabled:pointer-events-none';
```

with

```ts
/** A secondary action beside a solid one: a glass pill in the muted ink, which brightens on hover. */
export const SECONDARY_PILL =
  'rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill glass-interactive text-highlight-silver hover:text-pure-white';

/**
 * The hover cue of a clickable row that is no glass element (a table row, a list row, a row header inside a tile):
 * a hairline outline, never a fill. Your own row's red outline is inline, so it wins over this.
 */
export const ROW_HOVER = 'hover:outline hover:-outline-offset-1 hover:outline-pure-white/20';

/** A pill that holds a bare input shows the input's keyboard focus round the whole pill. */
export const PILL_FOCUS_WITHIN = 'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary-red';
```

In `components/admin/ConfirmModal.tsx`, replace

```tsx
  info:    { button: 'glass-pill glass-interactive text-pure-white disabled:pointer-events-none', accent: 'text-highlight-silver' },
```

with

```tsx
  info:    { button: 'glass-pill glass-interactive text-pure-white', accent: 'text-highlight-silver' },
```

- [ ] **Step 3: Rows**

In `components/profile/HistoryList.tsx`, replace

```tsx
import { alertTone } from '../ui/tokens.ts';
```

with

```tsx
import { alertTone, ROW_HOVER } from '../ui/tokens.ts';
```

Then replace

```tsx
            <Tile key={event.id} padding="none" className="overflow-hidden">
              <button
                className="flex w-full items-center justify-between px-4 py-4 text-left"
```

with

```tsx
            <Tile key={event.id} padding="none">
              <button
                className={`flex w-full items-center justify-between rounded-3xl px-4 py-4 text-left ${ROW_HOVER}`}
```

(The missed-race tile above it, with no button, keeps its `overflow-hidden`.)

In `components/profile/UsageSection.tsx`, replace

```tsx
import { Tile, SectionHeader, Meter, NUMERIC } from '../ui/index.ts';
```

with

```tsx
import { Tile, SectionHeader, Meter, NUMERIC } from '../ui/index.ts';
import { ROW_HOVER } from '../ui/tokens.ts';
```

Then replace

```tsx
              className="group -mx-1.5 w-full rounded-lg p-1.5 text-left focus:outline-none focus:ring-1 focus:ring-pure-white/20"
```

with

```tsx
              className={`group -mx-1.5 w-full rounded-lg p-1.5 text-left ${ROW_HOVER}`}
```

In `components/ui/DataTable.tsx`, replace

```tsx
import { NUMERIC, YOU_OUTLINE } from './tokens.ts';
```

with

```tsx
import { NUMERIC, YOU_OUTLINE, ROW_HOVER } from './tokens.ts';
```

Then replace

```tsx
              // A row is no glass element, so it is never lifted: hover leaves it unfilled, and the reader's own row
              // takes the red outline a standings list gives yours.
```

with

```tsx
              // A row is no glass element, so it is never lifted: hover draws a hairline outline, and the reader's own
              // row takes the red outline a standings list gives yours.
```

Then replace

```tsx
                onRowClick ? 'cursor-pointer' : '',
```

with

```tsx
                onRowClick ? `cursor-pointer ${ROW_HOVER}` : '',
```

In `components/ScoringSettingsPage.tsx`, replace

```tsx
import { Tile, EmptyState, Chip, PageShell, CATEGORY_THEME } from './ui/index.ts';
```

with

```tsx
import { Tile, EmptyState, Chip, PageShell, CATEGORY_THEME } from './ui/index.ts';
import { ROW_HOVER, PILL_FOCUS_WITHIN } from './ui/tokens.ts';
```

Then replace

```tsx
className={`w-full text-left px-4 py-4 flex items-center justify-between ${selectedProfileId === p.id ? 'rounded-xl glass-dense' : 'border-b border-pure-white/10 last:border-none'}`}
```

with

```tsx
className={`w-full text-left px-4 py-4 flex items-center justify-between ${selectedProfileId === p.id ? 'rounded-xl glass-dense' : `border-b border-pure-white/10 last:border-none ${ROW_HOVER}`}`}
```

In `components/DatabaseManagerPage.tsx`, replace

```tsx
import { alertTone } from './ui/tokens.ts';
```

with

```tsx
import { alertTone, ROW_HOVER } from './ui/tokens.ts';
```

Then replace

```tsx
className="group relative flex flex-col md:grid md:grid-cols-12 md:gap-4 p-4 md:p-3 border-b border-pure-white/10 cursor-pointer animate-fade-in"
```

with

```tsx
className={`group relative flex flex-col md:grid md:grid-cols-12 md:gap-4 p-4 md:p-3 border-b border-pure-white/10 cursor-pointer animate-fade-in ${ROW_HOVER}`}
```

- [ ] **Step 4: Pills**

In `components/league/LeagueLinks.tsx`, replace

```tsx
className={`${ACTION_CLASS} glass-pill text-pure-white`}
```

with

```tsx
className={`${ACTION_CLASS} glass-pill glass-interactive text-pure-white`}
```

Then replace

```tsx
className={`${ACTION_CLASS} glass-pill text-pure-white ${NUMERIC} break-all normal-case tracking-normal`}
```

with

```tsx
className={`${ACTION_CLASS} glass-pill glass-interactive text-pure-white ${NUMERIC} break-all normal-case tracking-normal`}
```

- [ ] **Step 5: Focus**

In `components/profile/PenaltyManager.tsx`, replace

```tsx
import { SECONDARY_PILL } from '../ui/tokens.ts';
```

with

```tsx
import { SECONDARY_PILL, PILL_FOCUS_WITHIN } from '../ui/tokens.ts';
```

Then replace

```tsx
          <div className="flex items-center gap-1 glass-pill rounded-xl px-2 py-1">
```

with

```tsx
          <div className={`flex items-center gap-1 glass-pill rounded-xl px-2 py-1 ${PILL_FOCUS_WITHIN}`}>
```

Then replace

```tsx
              className={`w-10 bg-transparent text-right text-sm text-pure-white ${NUMERIC}`}
```

with

```tsx
              className={`w-10 bg-transparent text-right text-sm text-pure-white focus-visible:outline-none ${NUMERIC}`}
```

In `components/ScoringSettingsPage.tsx`, replace

```tsx
<div className="flex-1 flex items-center justify-between glass-pill p-3 rounded-xl group">
```

with

```tsx
<div className={`flex-1 flex items-center justify-between glass-pill p-3 rounded-xl ${PILL_FOCUS_WITHIN}`}>
```

(The `group` it drops styles nothing: no `group-*` class sits inside that pill.) Then replace

```tsx
<div key={idx} className="flex flex-col items-center glass-pill rounded-xl p-2">
```

with

```tsx
<div key={idx} className={`flex flex-col items-center glass-pill rounded-xl p-2 ${PILL_FOCUS_WITHIN}`}>
```

Then, in `ScoringInput`'s `<input>`, replace

```tsx
className={`${className} appearance-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none disabled:cursor-not-allowed`}
```

with

```tsx
className={`${className} appearance-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus-visible:outline-none disabled:cursor-not-allowed`}
```

`ScoringInput` appears only inside those two pills.

In `components/ui/SegmentedControl.tsx`, replace

```tsx
text-sm font-bold uppercase tracking-wider text-pure-white focus:border-primary-red focus:outline-none"
```

with

```tsx
text-sm font-bold uppercase tracking-wider text-pure-white"
```

In `components/ui/EventSelector.tsx`, replace

```tsx
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveFilter(filter.value); }}
```

with

```tsx
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveFilter(filter.value); }}
                                aria-pressed={activeFilter === filter.value}
```

- [ ] **Step 6: Run everything, and check the built CSS**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -o 'glass-interactive:disabled{[^}]*}' dist/assets/*.css
grep -c 'hover\\:-outline-offset-1:hover' dist/assets/*.css
grep -c 'focus-within\\:outline-2:focus-within' dist/assets/*.css
```

Expected: the typecheck passes; `# pass 239`, `# fail 0`; `built in …`; `check-glass-chunk: ok …`; `.glass-interactive:disabled{pointer-events:none}`; a count of at least 1 from each of the last two. If the shell expands `dist/assets/*.css` to more than one file, a count line appears per file; at least one must be 1 or more.

- [ ] **Step 7: Commit**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git add styles/glass.css components/ui/tokens.ts components/admin/ConfirmModal.tsx components/profile/HistoryList.tsx components/profile/UsageSection.tsx components/ui/DataTable.tsx components/ScoringSettingsPage.tsx components/DatabaseManagerPage.tsx components/league/LeagueLinks.tsx components/profile/PenaltyManager.tsx components/ui/EventSelector.tsx components/ui/SegmentedControl.tsx
git commit -F - <<'EOF'
fix(ui): hover, focus and disabled cues on rows, pills and glass controls

A clickable row that is no glass element draws a hairline outline on hover
(ROW_HOVER); the League link pills take glass-interactive. A disabled glass
control takes no pointer, so it neither brightens nor presses. A pill
holding a bare input outlines itself on keyboard focus, dead focus classes
go, the history row stops clipping its outline, and the race menu's
filters say which is pressed.

Refs: [GLASS-24]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 6: The carried small fixes

Tracker: `[GLASS-24]` (comment items 4 and 5, the final review's minors, the rollout spec's "Carried from the Home trial").

**Files:**
- Modify: `components/LeaderboardPage.tsx`, `components/PicksForm.tsx`, `components/ManageSchedulePage.tsx`, `components/AdminPage.tsx`, `components/ChampionHero.tsx`

**Interfaces:**
- Produces: `SelectorCardProps` without `isDropdown`, `options` and `onSelect`. No caller passes them (checked: every `<SelectorCard` in the repo passes none of the three).

- [ ] **Step 1: Team Inspection's title clears its close button**

In `components/LeaderboardPage.tsx`, replace

```tsx
                        <div className="flex items-center gap-3">
                            <div className="bg-primary-red/20 p-2 rounded-full
```

with

```tsx
                        <div className="flex items-center gap-3 px-12">
                            <div className="bg-primary-red/20 p-2 rounded-full
```

- [ ] **Step 2: `SelectorCard`'s dead path**

In `components/PicksForm.tsx`, replace

```tsx
    isDropdown?: boolean;
    options?: { id: string, name: string, class: EntityClass }[];
    onSelect?: (id: string | null) => void;
```

with nothing (delete the three lines). Then replace

```tsx
({ option, isSelected, onClick, isDropdown, options, onSelect, placeholder, usage,
```

with

```tsx
({ option, isSelected, onClick, placeholder, usage,
```

Then delete the whole `isDropdown` branch: from the line

```tsx
    if (isDropdown && options && onSelect) { // This path is not currently used but kept for potential future UI variants
```

through its closing `    }` and the blank line after it, so the line after `const { lit, style: cardStyle } = pickOption(…);` and its blank line is

```tsx
    return (
        <div 
            onClick={disabled ? undefined : onClick}
```

`EntityClass` stays imported: other code in the file uses it.

- [ ] **Step 3: The schedule editor and the two red hovers**

In `components/ManageSchedulePage.tsx`, replace

```tsx
<button onClick={handleSave} disabled={isSaving} className="px-8 py-2 bg-primary-red hover:bg-red-600 text-on-primary font-bold rounded-lg shadow-lg flex items-center gap-2 disabled:opacity-50">
```

with

```tsx
<button onClick={handleSave} disabled={isSaving} className="flex items-center gap-2 rounded-lg bg-primary-red px-4 py-2 text-xs font-bold uppercase tracking-wider text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50">
```

Then replace

```tsx
className="flex items-center gap-2 rounded-lg bg-primary-red px-4 py-2 text-xs font-black uppercase tracking-wider text-on-primary transition-colors hover:bg-red-600 disabled:opacity-40"
```

with

```tsx
className="flex items-center gap-2 rounded-lg bg-primary-red px-4 py-2 text-xs font-black uppercase tracking-wider text-on-primary transition-opacity hover:opacity-90 disabled:opacity-40"
```

Then replace

```tsx
const TimeInput: React.FC<{ label: string; value: string; onChange: (val: string) => void; highlightColor?: string }> = ({ label, value, onChange, highlightColor }) => (
    <div className="flex flex-col">
        <label className={`text-[10px] font-bold uppercase mb-1.5 ${highlightColor ? highlightColor.split(' ')[0] : 'text-highlight-silver'}`}>{label}</label>
```

with

```tsx
// highlightColor mixes an ink and, for the sprint, an edge: the label takes the ink, the field the edge.
const TimeInput: React.FC<{ label: string; value: string; onChange: (val: string) => void; highlightColor?: string }> = ({ label, value, onChange, highlightColor }) => (
    <div className="flex flex-col">
        <label className={`text-[10px] font-bold uppercase mb-1.5 ${highlightColor?.split(' ').filter(c => c.startsWith('text-')).join(' ') || 'text-highlight-silver'}`}>{label}</label>
```

Then replace

```tsx
className={`w-full glass-pill rounded-xl px-3 py-2 text-sm text-pure-white transition-all ${highlightColor?.includes('border') ? highlightColor : ''}`}
```

with

```tsx
className={`w-full glass-pill rounded-xl px-3 py-2 text-sm text-pure-white transition-all ${highlightColor?.split(' ').filter(c => c.startsWith('border-')).join(' ') ?? ''}`}
```

The race's label keeps `text-tone-danger` alone, as before (its `font-black` was never applied to the label). The Sprint label takes `text-category-sprint-ink`, and the Sprint field keeps `border-yellow-500/50!` and loses the ink that fought `text-pure-white`.

In `components/AdminPage.tsx`, replace

```tsx
className="rounded-lg bg-primary-red px-4 py-2 text-xs font-black uppercase tracking-wider text-on-primary transition-colors hover:bg-red-600 disabled:opacity-40"
```

with

```tsx
className="rounded-lg bg-primary-red px-4 py-2 text-xs font-black uppercase tracking-wider text-on-primary transition-opacity hover:opacity-90 disabled:opacity-40"
```

- [ ] **Step 4: The champion's checkered overlay**

In `components/ChampionHero.tsx`, delete the line

```tsx
      <div className="absolute inset-0 g-wash bg-checkered-flag opacity-[0.03] pointer-events-none" aria-hidden="true" />
```

- [ ] **Step 5: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
git grep -n 'isDropdown' -- '*.tsx'
```

Expected: the typecheck passes; `# pass 239`, `# fail 0`; `built in …`; `check-glass-chunk: ok …`; the `git grep` prints nothing.

- [ ] **Step 6: Commit**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git add components/LeaderboardPage.tsx components/PicksForm.tsx components/ManageSchedulePage.tsx components/AdminPage.tsx components/ChampionHero.tsx
git commit -F - <<'EOF'
fix(ui): the promotion's carried small fixes

Team Inspection's title clears its close button at 390px; SelectorCard's
unused dropdown path goes; the schedule editor's Save takes the solid
shape beside its Cancel, and its Sprint label takes the sprint ink again;
two red actions hover by opacity like the rest; the champion hero's
checkered overlay, which a lens tile clipped to its content box, goes.

Refs: [GLASS-24]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

---

### Task 7: `DESIGN.md`

Tracker: `[GLASS-24]`.

**Files:**
- Modify: `DESIGN.md`

- [ ] **Step 1: The colour tables**

Replace

```markdown
| `--color-highlight-silver` | muted / micro-labels | `#C0C0C0` | `#56565A` |
```

with

```markdown
| `--color-highlight-silver` | muted / micro-labels | `#C0C0C0` | `#424247` |
```

Then replace

```markdown
| Category | Ink, dark | Ink, light |
|---|---|---|
| Grand Prix | `#F4BFBB` | `#C41E12` |
| Qualifying | `#ACCAFB` | `#2159D4` |
| Sprint | `#EFC440` | `#8D5606` |
| Fastest Lap | `#DCBBFC` | `#882FD8` |

On dark, red, blue and purple come out as pale tints.
```

with

```markdown
| Category | Ink, dark | Ink, light |
|---|---|---|
| Grand Prix | `#F4BFBB` | `#8B150D` |
| Qualifying | `#ACCAFB` | `#184099` |
| Sprint | `#EFC440` | `#643D04` |
| Fastest Lap | `#DCBBFC` | `#62229C` |

On dark, red, blue and purple come out as pale tints. On light they come out deep: Clear glass is
see-through over a strong field, so each is the lightest shade of its hue that still holds there.
```

Then replace

```markdown
| `success` | `green-400` | `green-700` | Dues paid, picks submitted, session complete |
| `warning` | `amber-400` | `amber-700` | Sprint weekend, deadline approaching |
| `danger` | `primary-red` | flips with the token | Locked, error, penalty applied |
| `info` | `indigo-300` | `indigo-600` | Advisory notices |

The text colors go through `--color-tone-*` so they can drop steps on light: `green-400` and
`amber-400` were picked against near-black and reach about 1.5:1 on the light canvas. The `/40`
borders and `/10` fills stay as Tailwind steps — at those opacities they are tints and read on
either canvas.
```

with

```markdown
| `success` | `green-400` | `#0D5126` | Dues paid, picks submitted, session complete |
| `warning` | `amber-400` | `#733506` | Sprint weekend, deadline approaching |
| `danger` | `#F4BFBB` | `#8B150D` | Locked, error, penalty applied |
| `info` | `indigo-300` | `#3A34A9` | Advisory notices |

The text colors go through `--color-tone-*` so they can differ by theme: `green-400` and
`amber-400` were picked against near-black and reach about 1.5:1 on the light canvas, and each light
value is the lightest shade of its hue that holds 4.5:1 on Clear glass (`glassContrast.test.ts`).
Red read text is `text-tone-danger`, never `text-primary-red`: the brand red is for fills, edges and
icons, and as text it falls under 4.5:1 on dark glass over the red orb. The `/40` borders and `/10`
fills stay as Tailwind steps — at those opacities they are tints and read on either canvas.
```

Then replace

```markdown
| P1 | `--color-medal-gold` | `yellow-400` | `yellow-700` `#A16207` |
| P2 | `--color-medal-silver` | `gray-300` | `gray-600` `#4B5563` |
| P3 | `--color-medal-bronze` | `orange-400` | `orange-700` `#C2410C` |

The light values are the lightest step of each hue that clears AA on the light canvas; `gray-500`
reaches only 4.51:1, too close to the line for text.
```

with

```markdown
| P1 | `--color-medal-gold` | `yellow-400` | `#653E04` |
| P2 | `--color-medal-silver` | `gray-300` | `#3E4752` |
| P3 | `--color-medal-bronze` | `orange-400` | `#7E2A08` |

The light values are the lightest shade of each hue that holds 4.5:1 on Clear glass over the light
field (`glassContrast.test.ts`).
```

- [ ] **Step 2: Material**

Replace

```markdown
drawn from four blocks of variables in `glass.css`: blur, tints, rim, sheen, lift. **Components never
read the combination**; they use a utility, and the utility reads the variables. Open takes Clear's
block, over a softened light field, and inside a v2 page it removes every `g-surface` (see **v2 rollout**).
```

with

```markdown
drawn from four blocks of variables in `glass.css`: blur, tints, rim, sheen, lift. **Components never
read the combination**; they use a utility, and the utility reads the variables. Open takes Clear's
block, over a softened light field, and removes every `g-surface` (see **Open**).
```

Then replace everything from the line `### v2 trial (Home only)` down to, but not including, the line `### Utilities` with:

```markdown
### See-through Clear

Spec: `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md` (the Home trial's values,
spread to every page and then made the only ones).

- The rim is drawn on the edge (`--g-border`, `--g-rim-inset`), not on a layer under the fill, so
  Clear is see-through: a 14% tint in dark, 18% in light. `--g-rim`, `--g-rim2`, `--g-edge`,
  `--g-pill-edge` and `--g-spec` are still read by the utilities and some inline shadows, and are
  transparent in every combination.
- The light field is strong (the red orb at 0.50), and every coloured ink in light has a deep shade of
  its own hue so it reads on the thin glass (see **Scoring Categories**, **Semantic Tones**, **Medals**).
- `Tile glow` puts `--g-glow`, a red ring and bloom, where the lift would be: the next-race tile, the
  champion hero and Season Control's next step.
- `body` and `#root` take `min-height: 100dvh`: the shell is all fixed, so without it they are 0px
  tall and the lens engine has no page to draw.
- Dark Clear has no top sheen (`--g-sheen` is 0): at 0.03, modelled at a tile's top edge, it put muted
  ink at 4.41:1 over the red orb.

### Lens tiles

`StatTile` bends by default; any other `Tile` opts in with `lens`: Home's hero and Your Season tiles,
the Picks event header, the Race next-event card, the Standings summary, and the League and Profile
headers. Once the engine is ready it replaces the CSS tint with its own: `LENS_TINT` is 0.36 in light
and `LENS_OPTICS` pins dark at 0.18 (`components/ui/lens.ts`). Its host rule,
`[data-glass-host][data-glass-ready]` in `glass-layer.tsx`, also sets `border-color: transparent` and
`box-shadow: none` with `!important`. So on a lens tile in Clear the CSS hairline, the rim, the
`glass-crystal` inner glow and the red glow show only before the engine loads and in Frosted, as does
the CSS tint; the engine draws its own rim. Nothing bends in Frosted, in Open or under reduced
transparency, and admin never loads the engine, so its stat tiles keep the Crystal look. Drawers and
modals never bend. The frame-rate budget is per page (390x844, 4x CPU throttle, a 5-second touch
scroll, at most 3 frames over 50 ms): a page that fails it caps its stat tiles beside the measurement.

### Glass inside glass

A material inside a material samples its parent's surface, not the page. So in dark Clear a nested
material (a sub-panel, a lifted row, a tooltip, a pill or a chrome control, inside `glass`,
`glass-dense`, `glass-raised` or `glass-chrome`) drops to `saturate(100%)`, and
`glassContrast.test.ts` models every combination two levels deep. A sub-panel that holds no controls
is `glass`, one radius step smaller than its tile. A group of controls inside a tile or a modal (a
form's fields, a switch and its Save) is a hairline box (`rounded-2xl border border-pure-white/10`),
not glass, so no glass sits three deep. The exception is a floating menu (the race menu, the rule-set
menu, the rail's account menu): it keeps its glass, and its lifted (`glass-dense`) row sits a third
level deep; that row is checked by shots, not the model (batch 5 measured the race menu's lifted rows
at 9.83-9.99).

### Lists

- A list is one glass surface: plain rows have no fill and a `border-pure-white/10` hairline; a
  lifted row is its own `glass-dense` element, and the hairline above it is dropped. Never put a
  `bg-*` or `ring-*` class on a glass element: the material's shorthands are emitted later and win.
  Team colours go inline, as an edge or a tint beneath the material.
- **Standings lists** use `standingsRow` and `listRowClass` (`components/ui/tokens.ts`): P1–P3 are
  lifted with a gold, silver or bronze glow, your row with a red outline at any position. A ranked
  set of cards (the P22 wall, the Gap Ladder) uses `RankedTile` the same way; pass place 0 where a
  rank is no podium. On the schedule, `eventEdge` lifts the next race's card the same way; cancelled,
  completed and sprint cards carry their hue as an edge only. In the pick sheet, `pickOption` lifts
  the option already in the slot. Driver result lists keep team colours.
- **Hover never fills.** A clickable glass element takes `glass-interactive` (its highlight
  brightens, it presses to `scale(0.99)`, and when disabled it takes no pointer at all). A clickable
  row that is no glass element (a table row, a history or usage row, the rule-set menu's and the
  database's rows) takes `ROW_HOVER`, a hairline outline; your own row's red outline wins over it. A
  menu item's ink brightens. A segmented choice selects with `glass-lens`, whose text is always the
  body ink.
- A pill that holds a bare input (the penalty and points fields) takes `PILL_FOCUS_WITHIN`, so
  keyboard focus outlines the whole pill.

### Open

Clear · Frosted · Open: in Open every `g-surface` (each `Tile`, and each sub-panel that holds no
controls) loses its material and content sits on a softened field. Controls, lifted rows, modals,
alerts and the shell keep the Clear glass. A new structural surface takes `g-surface`; a control
never does. A decorative wash inside a surface (an event card's status tint, a locked or cancelled
screen's watermark) carries `g-wash`, which Open hides with the surface. The sign-in card is the
form's own panel, as a modal is, so Open keeps it.

### Alerts, banners and placeholders

- **Alerts** carry their tone as an edge and a tint beneath the material (`alertTone` in
  `components/ui/tokens.ts`). Nested in a tile, a modal or a sheet an alert is `glass` at
  `ALERT_TINT_ALPHA` (0.12); on the page it is `glass-raised` at the Banner's 0.24. An alert never
  pulses, and Open keeps it.
- **`Banner`** is `glass-raised` with its tone's hue as a tint beneath the material and as the bottom
  edge, wherever it sits: the shell's maintenance, results and announcement strips included. A
  neutral banner is plain `glass-raised`. `glassContrast.test.ts` holds body, muted and the tone's ink
  over every alert and banner, nested and on the page.
- **Placeholders:** `Skeleton` is `glass-dense`; `AppSkeleton`'s bars are `glass-pill`.
- `utils/glassSweep.test.ts` refuses hand-rolled fills (`bg-black/`, `bg-white/`, `bg-pure-white/`,
  `bg-elev-`, `bg-[#`, `bg-*-900/`). Its allowlist is empty; the solid-on-purpose screens and
  documented tints are permanent exceptions in `utils/glassSweep.ts`.

```

(The replacement ends with one blank line before `### Utilities`.)

- [ ] **Step 3: The field, contrast, depth, components, buttons**

Replace

```markdown
orbs and more dots. The dots matter: without crisp detail behind it, Clear and Frosted look the same.
Light theme lowers the orb opacities. The field does not track scroll or route.
```

with

```markdown
orbs and more dots. The dots matter: without crisp detail behind it, Clear and Frosted look the same.
Light theme's orbs sit close to dark's (the red at 0.50 against 0.55; its yellow is stronger), and Open
softens both. The field does not track scroll or route.
```

Then replace

```markdown
Body text on any material reaches **WCAG AA (4.5:1) in every combination, measured over the bare
canvas and over every orb's peak**, with the rim highlight at rest and hovered.
[`utils/glassContrast.test.ts`](utils/glassContrast.test.ts) parses `glass.css` and enforces it for
every theme × glass × material, the Toast tones, the pinned-dark blocks, and the category text inks
(see **Scoring Categories**). If a Clear tint fails, its minimum tint goes up; if only the hover
fails, the hover highlight comes down (dark Clear's is `0.16` for that reason). `highlight-silver`
stays the floor for read text.
```

with

```markdown
Read text on any material reaches **WCAG AA (4.5:1) in every combination, measured over the bare
canvas and over every orb's peak**, with the backdrop through the material's whole filter chain
(`saturate()` and `brightness()`), and the highlight at rest and hovered, with and without the top
sheen. [`utils/glassContrast.test.ts`](utils/glassContrast.test.ts) parses `glass.css` and
`theme.css` and enforces it for every theme × glass × material, one and two levels deep, every
alert and banner tone, the Toast tones, the pinned-dark blocks and Open's softened field. A failure
is tuned in this order: lower `saturate()`, then the ink, then the tint; a highlight that alone
fails comes down. `highlight-silver` stays the floor for read text. Lens tiles and a floating menu's
lifted row are outside the model and are checked by shots.
```

Then replace

```markdown
| Glow | `shadow-[0_0_30px_rgba(218,41,28,0.18)]`: rare, a single hero or winner tile |
```

with

```markdown
| Glow | `Tile glow` (`--g-glow`): a red ring and bloom, rare: the next-race tile, the champion hero, Season Control's next step |
```

Then replace

```markdown
(renders `border-l-4`), `glow`, `onClick` (adds `TILE_INTERACTIVE`).
```

with

```markdown
(renders `border-l-4`), `glow`, `onClick` (adds `TILE_INTERACTIVE`), `lens` (see **Lens tiles**).
```

Then replace

```markdown
A `<tr>` is no glass element, so a row is never lifted: a clickable row has no hover fill, and
`isHighlighted` outlines the reader's row in red.
```

with

```markdown
A `<tr>` is no glass element, so a row is never lifted: a clickable row takes `ROW_HOVER`, a
hairline outline, never a fill, and `isHighlighted` outlines the reader's row in red.
```

Then replace

```markdown
There is **no general `Button` primitive**. The primary CTA is `GlassButton`. A secondary button is
`glass-pill glass-interactive rounded-full px-4 py-2` in `text-highlight-silver hover:text-pure-white`,
with `disabled:opacity-40`. Older inline red buttons (`bg-primary-red text-on-primary rounded-lg`)
remain for in-page actions that are not the screen's main CTA. Follow one of these or extract a real
primitive — do not invent another variant.
```

with

```markdown
There is **no general `Button` primitive**. The primary CTA is `GlassButton`. A secondary button is
`SECONDARY_PILL` (`components/ui/tokens.ts`): a glass pill in the muted ink that brightens on hover.
An in-page solid action beside it is `rounded-lg bg-primary-red px-4 py-2 text-xs font-bold uppercase
tracking-wider text-on-primary transition-opacity hover:opacity-90`, the same shape. Older inline red
buttons in other shapes remain. Follow one of these or extract a real primitive — do not invent
another variant.
```

- [ ] **Step 4: Check and commit**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
grep -n 'glassV2\|data-glass-v2\|v2 page\|v2 rollout\|v2 trial\|until promotion\|still v1' DESIGN.md
git add DESIGN.md
git commit -F - <<'EOF'
docs(design): the Material section describes the one glass

The trial and rollout sections become the rules they established:
see-through Clear, lens tiles and their budgets, glass inside glass,
lists and their hover cue, Open, alerts and banners. The colour tables
take the light inks and the dark danger ink; the contrast note describes
the model as it now is.

Refs: [GLASS-24]

Co-Authored-By: <the model writing this commit> <noreply@anthropic.com>
EOF
```

Expected: the `grep` prints nothing before the commit.

---

### Task 8: Batch close: the whole app, the final review and the user's review

Tracker: `[GLASS-24]`.

**Files:**
- Create (gitignored): shots under `.superpowers/glass-v2/b6/after/`, `b6/auth/`, `b6/member/`, `b6/admin/` (and `b6/member2/`, `b6/admin2/` if a second run is needed)
- Modify: only what a fix wave forces.

**Interfaces:**
- Consumes: everything above; the Task 1 tools.
- Produces: the evidence, the final review, a stop for the user's review. No merge.

- [ ] **Step 1: The whole suite**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -c '^  \["' utils/glassSweep.test.ts
git grep -n 'data-glass-v2\|glassV2\|useGlassV2' -- '*.ts' '*.tsx' '*.css' 'index.html'
git status --short
```

Expected: the typecheck passes; `# pass 239`, `# fail 0`; `built in …`; `check-glass-chunk: ok …`; `0`; the `git grep` prints nothing; `git status` shows nothing but `dev-preview.*`.

- [ ] **Step 2: The preview and the sign-in screen, after**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs $S/b6/after $S/b6-preview.json
$S/si-contrast.sh $S/b6/after > $S/b6/after-contrast.txt; echo "after exit $?"; awk '$3 < 4.5' $S/b6/after-contrast.txt
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-out.mjs $S/b6/auth $S/b6-auth.json; kill $APP
$S/si-contrast.sh $S/b6/auth > $S/b6/auth-contrast.txt; echo "auth exit $?"; awk '$3 < 4.5' $S/b6/auth-contrast.txt
for f in $S/b6/after/*.png; do n=$(basename $f); printf '%s ' "$n"; python3 $S/pxdiff.py $S/b6/before/$n $f | head -1; done > $S/b6/after-vs-before.txt
grep -v ' same$' $S/b6/after-vs-before.txt | awk '{print $1}' | sed -E 's/-(dark|light)-(clear|frosted|open)\.png$//' | sort | uniq -c
```

Expected: `{"ok":true,"shots":156,"failed":[]}`; `{"ok":true,"shots":54,"answered":…}` (nine cases, six combinations), with `blocked` holding only `WRITE …` entries. For each contrast run, the exit is 0, or 1 with only these kinds of line:
- a line whose worst is under about 2:1: a point on text or a glyph; look at it in the PNG and note it;
- a `band-*` line: report it (Step 8 says how).

`FAILED`, `NO-PNG`, `NO-PROBES-FILE`, `NO-PROBES` or `ERROR` is a failure of the shot, not of the page: find out why before going on. A `FORBIDDEN` entry: stop at once and report.

The last command counts, per case, the shots that differ from `b6/before`. Every shot is expected to differ, because the preview's mock header and tab bar sit outside its `PageShell` and so were v1 in `b6/before`. `pxdiff.py` prints each difference's bounding box. Where a box reaches past the header (the top 80 CSS px, 160 screenshot px) and above the tab bar, the page content changed. These content changes are expected:
- the five shell views (`toasts`, `boot`, `cover-*`, `session`, `redflag`) and `banners`, in every combination;
- every case's `-dark-clear` and `-dark-open` shots (dark Clear's sheen is 0, and Open keeps Clear's values);
- `m-history-*` (the row header's rounded corners, the tile no longer clipping).

A light or Frosted shot of any other case whose box reaches into the content is a change this batch did not plan: find its cause before going on. The theme inks, the light field and every page's glass were already v2 under `?v2`.

- [ ] **Step 3: Look at the preview and the sign-in screen**

Open these (Read tool), each beside its `b6/before/` twin:

| Shot | Must show |
|---|---|
| `banners-*` (all six) | Five strips as glass: info, success, warning and danger tinted with their hue and a bottom edge in it; neutral plain glass; the icon plate a hairline ring with no fill; the placeholders glass |
| `toasts-dark-clear`, `-light-clear`, `-light-frosted` | The three toasts dark in both themes with their tone fills, as before. In light the rim is the light inset rim and the hairline is faint; nothing white washes the fill |
| `boot-dark-clear`, `-light-clear`, `-light-open` | The boot skeleton: header and tab bar capsules see-through in Clear, the bars as pills, the tiles glass; in Open the tiles gone and the capsules kept |
| `cover-1-dark-clear`, `-light-clear`, `cover-3-light-frosted` | The sign-in cover's card see-through in Clear, the icon plate with a rim and the category glow, the title in the body ink, the caption muted |
| `session-dark-clear`, `-light-clear` | The idle warning: Continue solid red with white text in both themes, Log Out Now a glass pill |
| `redflag-light-clear`, `-light-frosted` | The red-flag screen dark in light: its glass the dark values, nothing white |
| `home-*`, `nested-*` | The mock header and tab bar now see-through in Clear with the rim on their edge, no white wash from the corners as `b6/before` shows; in dark Clear the tops of tiles without the faint sheen; the page content otherwise as before |
| `m-history-dark-clear`, `-light-clear` | The history row as before; its tile no longer clips (the alert's shadow band shows in full in light) |
| `p-tribunal-light-clear` | The penalty percent pill as before at rest |
| `m-race-menu-light-clear` | The race menu's filters as before |

- [ ] **Step 4: The member run (member sign-in 1 of 2)**

Wait until 15 minutes have passed since anything last signed in as the E2E member.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-in.mjs $S/b6/member $S/b6-member.json; kill $APP
date -u +%FT%TZ > $S/b6/member/signed-in-at.txt
```

The run takes about 40 minutes (27 pages, six combinations each, three frame-rate checks). Expected: one JSON line with `"ok":true`, `"role":"E2E_MEMBER"`, `"shots":162`, `perf` holding three entries each with `"pass":true`, and `blocked` holding only `WRITE …` entries. If it ends otherwise, do not retry in a loop:
- exit 2 (`lacks E2E_MEMBER_EMAIL…`): report and stop.
- `reason` naming `TOO_MANY_ATTEMPTS_TRY_LATER`: report and stop; the user decides when to try again.
- any `FORBIDDEN` entry: stop at once and report it.
- a `failed` entry naming a click: a name or a selector changed. Look at that page's PNG, fix the entry in `b6-member.json`, and carry it into Step 9.
- a `failed` entry with `scroll: …`: look at that page's top shot to see whether it loaded, and carry the page into Step 9.
- a perf entry with `"pass":false`: compare with the page's batch figure (`b1/si`, `b3/si`, or the Home trial's). A page that passed then and fails now is this batch's to explain; report it with both figures.

- [ ] **Step 5: The admin run (admin sign-in 1 of 2)**

Wait until 15 minutes have passed since anything last signed in as the E2E admin.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
SI_ROLE=admin node $S/signed-in.mjs $S/b6/admin $S/b6-admin.json; kill $APP
date -u +%FT%TZ > $S/b6/admin/signed-in-at.txt
```

Expected: `"ok":true`, `"role":"E2E_ADMIN"`, `"shots":144`, `"perf":[]`, and `blocked` holding only `WRITE …` entries. The stop rules of Step 4 apply.

- [ ] **Step 6: Look at the whole app**

Open these shots. If one shows the sign-in screen, a spinner, the wrong role's Home or an access refusal, the run did not reach that page: record it and carry it into Step 9.

| Shot | Must show |
|---|---|
| Every member and admin shot, `-dark-clear` and `-light-clear` | The header and tab bar capsules see-through over the field, with the rim drawn on their edge (no white wash from the corners as v1 had); the selected tab's lens; the content below unchanged from its batch's shots (`b1/si` to `b5/si`) |
| `home-wide-*`, `admin-wide-*` (all six) | The rail see-through in Clear and Frosted, kept in Open; the Theme and Glass switches as pills with the selected option's lens; the nav items' muted ink; the selected item's lens and red icon |
| `rail-menu-dark-clear`, `-light-clear` | The account button as a pill while open; the menu glass, its items with no fill, a hairline divider, Log Out in the danger ink |
| `home-*` | The next-race tile's red ring (Home had it already); if the season is concluded on staging, the champion hero with its ring and without the checkered overlay |
| `season-*` (admin, all six) | Season Control's next step with its red ring, as batch 5 had |
| `hall-*`, `profile-*`, `league-*` | The history rows, League link pills and usage rows unchanged at rest |
| `members-*`, `entities-*`, `invitations-*` (admin) | The tables unchanged at rest |
| `schedule-edit-dark-clear`, `-light-clear` (admin) | The editor modal now has probe points (its sides); Save solid red in the solid shape beside the Cancel pill; the Sprint labels in the sprint ink if the race shown is a sprint |
| Any shot with a shell banner (maintenance, results or announcement, if staging has one live) | The strip as tinted glass; the maintenance action white with a red label in both themes |

Hover, focus and disabled cues do not show in still shots; the user judges them on desktop in Step 12.

- [ ] **Step 7: Contrast on the whole app**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
$S/si-contrast.sh $S/b6/member > $S/b6/member-contrast.txt; echo "member exit $?"; awk '$3 < 4.5' $S/b6/member-contrast.txt
$S/si-contrast.sh $S/b6/admin > $S/b6/admin-contrast.txt; echo "admin exit $?"; awk '$3 < 4.5' $S/b6/admin-contrast.txt
for f in $S/b6/after-contrast.txt $S/b6/member-contrast.txt $S/b6/admin-contrast.txt; do echo "== $f"; grep -E ' (chrome|band)-' $f | sort -k3 -n | head -8; done
```

- [ ] **Step 8: Judge the readings**

A real failure is a surface, field or control point under 4.5:1 for muted ink.
- If it is on a page's own content, look for the same kind of point in that page's batch run (`b1/si` to `b5/si`). If it was there before, it is not this batch's: report it at the review with both figures. If it is new, find which of Tasks 2–6 caused it; a cause in Task 2 means a value was copied wrong.
- A `chrome-*` point under 4.5:1 that is not on a glyph is the shell's material and this batch's own. Fix it in this batch in the global order (lower `saturate()`, then the ink, then the tint), keep `glassContrast.test.ts` passing, and re-check it in the second run.
- A `band-*` point is the field or page content under the shell's drop shadow, where text scrolls through. Report every band worst at the review, beside the batch 2–3 readings on `[GLASS-24]` (2.0–2.5:1 at the nav's left end under v1's rim wash; 3.96:1 and 4.47:1 in its shadow). The chrome's lift is the literal shadow in `@utility glass-chrome`, shared by every chrome element: do not change it here. The user decides at the review whether it changes.

If `lint.sh` with the preview present and `npm run lint` without it ever disagree, trust `npm run lint` and tell the user.

- [ ] **Step 9: The second runs, only if needed**

Run a second member run only if Steps 6–8 changed code that a member page shows, or left a member page unshot; the same for admin. Wait until 15 minutes have passed since that account's `signed-in-at.txt`. Write `.superpowers/glass-v2/b6-member-2.json` (or `b6-admin-2.json`) holding only the pages to reshoot, and run Step 4's (or Step 5's) commands with `$S/b6/member2 $S/b6-member-2.json` (or `$S/b6/admin2 $S/b6-admin-2.json`). The same stop rules apply. Repeat Steps 6–8 on the new folder.

- [ ] **Step 10: The final whole-branch review**

Dispatch one review subagent on Opus (the plan review's answer 4). Give it:
- the spec (`docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md`), `DESIGN.md`'s Material section and this plan's Decisions;
- the diff of the whole branch against `staging`: `git diff $(git merge-base origin/staging HEAD)..HEAD -- . ':!docs/superpowers'`;
- the instruction to review for correctness, for breaches of the Global Constraints and the `DESIGN.md` rules, and for anything v1 left behind, and to rank findings Critical, Important or Minor with a file and line for each.

Fix every Critical and Important finding in this batch, one commit per finding or per small group, each with `Refs: [GLASS-24]`. Re-run Step 1 after the fixes. Then dispatch a re-review of the fix commits alone, which must call each finding addressed. A fix that changes what a page shows goes into Step 9's second run. Minor findings go to the review's list for the user, not into code.

- [ ] **Step 11: Push the branch**

The memory rule allows pushing an approved feature branch without asking again; staging and production stay untouched.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
git push origin feat/liquid-glass-v2
```

- [ ] **Step 12: Human gate: the user reviews the whole app**

Stop. Give the user:
- the worst figures from `b6/after-contrast.txt`, `b6/auth-contrast.txt`, `b6/member-contrast.txt` and `b6/admin-contrast.txt` (and any point read on text), with each script's exit status; every `chrome-*` and `band-*` worst beside the before readings;
- the three perf results;
- both runs' `blocked` summaries (counts of `WRITE` entries, and that no `FORBIDDEN` appeared) and any page a run could not reach;
- the per-case count of shots that differ from `b6/before`;
- the shot paths for `banners`, `toasts`, `boot`, `cover-1`, `session`, `home`, `home-wide`, `rail-menu`, `admin-wide`, `schedule-edit` and `season`, in all six combinations;
- the "Decisions this plan makes" list and the plan review's answers;
- the final review's verdict, its fixes, and its Minor list;
- and these commands (the LAN address is printed, for the iPhone):

```bash
npm run dev -- --mode staging --host
```

```bash
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh bash -c 'echo "http://localhost:5199/dev-preview.html?toasts"; read -r'
```

The second serves the preview until Enter is pressed, for the shell states staging may not show (`?toasts`, `?appskeleton`, `?cover=1`, `?session`, `?redflag`, `&theme=light`, `&glass=open`).

Ask them to review the whole app, signed in as a member and as an admin, on desktop and iPhone, in all six combinations (Appearance: Clear · Frosted · Open, dark and light):
- the header, tab bar and rail on every page, and the rail's account menu;
- each member page and each admin tool;
- on desktop, the hover cues: a history row, a usage row, a member in Members, a rule set in Scoring's menu, a database row, the League link pills;
- keyboard focus on the penalty percent and Scoring's points;
- a disabled pill (Members' "Show more members" while it loads);
- the dev gallery at `/dev/ui`.

Ask for "batch 6 is signed off" or what to change. Ask too, as decisions only the user makes:
- the release order against the security release (HO-61, HO-67);
- whether the band readings need the chrome's shadow changed;
- which tracker series the solid-green item takes (Step 13).

Do not merge, push to `staging`, or deploy.

- [ ] **Step 13: Record the outcome**

Update tracker item `[GLASS-24]` (the **🏁 Lights Out League** tracker; its IDs are in `../CLAUDE.md`):
- Commits: the SHAs and subjects of Tasks 2–7 and any fix commits.
- Evidence: the test count (239); the allowlist at 0; the contrast worsts, chrome and band readings; the perf results; a summary of both runs' `blocked` lists; the final review's verdict; the user's verdict and anything they asked to change.

Leave Status `In Progress` and Released In `Unreleased`: nothing has reached staging. Add a comment to `[GLASS-17]`: fixed by Task 2's commit (`--g-glow` is global), closes when that commit reaches production. If the user named a series in Step 12, create one tracker item for the solid green actions with white ink: Dues Save 3.22:1 at rest and 2.22:1 on hover; Scoring's Activate and the results form's lock button fail on hover; the results banner's green action. All predate the glass work. If they did not, leave it for them.

---

### Task 9: The release route (only after "batch 6 is signed off")

Tracker: `[GLASS-18]` to `[GLASS-24]`.

- [ ] **Step 1: The change verifier**

Dispatch `lol-agents:change-verifier` on `feat/liquid-glass-v2`. Relay every failing check with its output and every `not_checked` item to the user in full. On `INCOMPLETE`, name the parts with no local check when asking the user to test locally.

- [ ] **Step 2: Ask before releasing**

Ask, as its own question: release `feat/liquid-glass-v2` to staging, merging it into `staging` and deploying staging, in the order the user chose against the security release? Nothing happens without a yes.

- [ ] **Step 3: Release**

On a yes, invoke the `lol-agents:release-staging` skill for `feat/liquid-glass-v2`. It owns the run from merge-ready branch to checked staging deploy and stops at every human gate. An agent never signs a release gate.

- [ ] **Step 4: Record**

Once staging serves the merge, set `[GLASS-18]` to `[GLASS-24]` Released In `staging`. Production goes out with a later release. After promotion to production, close them out with `node scripts/release-work-items.mjs --json`, as `CLAUDE.md` describes, along with `[GLASS-17]`.

---

## Not in this plan

- The solid green actions (decision 15): their own tracker item.
- `slack` on lens tiles, and the light lens's distinction from an unselected pill (decision 15).
- Batch 5's deferred minors that `[GLASS-24]`'s comment does not list: the delete-confirm Cancel and "Update the message" spelling `SECONDARY_PILL` by hand, the database rank badge repeating `TONE_THEME.warning`, the database rows' hairline above Load More on a phone, the database rows and `SelectorCard` not being keyboard-reachable, the JSON textarea's `outline-none`.
- Changing the chrome's drop shadow: the band readings go to the user first (Task 8 Step 8).
