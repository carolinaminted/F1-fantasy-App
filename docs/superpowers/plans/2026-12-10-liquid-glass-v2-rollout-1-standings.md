# Liquid Glass v2 Rollout, Batch 1 (Standings) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the Standings page (all six views, the scoring-rules drawer, the Position Radar drawer and the Team Inspection modal) to the v2 material and to Open: glass lists with lifted podium and own rows, glass sub-panels marked `g-surface`, the three dead highlights moved onto their own glass layer, bending stat tiles within a measured budget, and the batch 1 carry-over from batch 0's final review.

**Architecture:** Standings takes `PageShell glassV2 bare` (a new `bare` prop: the page lays itself out, so `PageShell` applies only its `className`). Standings lists use the existing `standingsRow` plus a new `listRowClass` helper (the hairline-drop rule Home already does by hand). A ranked set of cards (the P22 wall, the Gap Ladder, the Battle Radar subject) uses a new `RankedTile`: lifted `glass-dense` for the podium and for you, a plain `Tile` otherwise. Sub-panels become nested `glass g-surface`, one radius step smaller. The nested-saturate rule widens to pills, chrome and raised panels inside a material. Verification runs on the real signed-in app, once per batch, through a rewritten `signed-in.mjs`.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4 (`@utility`), `node --test` with `--experimental-transform-types`, the vendored `components/liquid-glass/` engine behind `lazy.tsx`, Chrome for Testing from the Playwright cache, `playwright-core` from the E2E worktree.

**Spec:** `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md` (sections 2–4, batch 1 row) and `docs/superpowers/specs/2026-12-10-open-glass-mode-design.md` (section 5, batches 1–5). Read both first. The batch 0 plan, `docs/superpowers/plans/2026-12-10-liquid-glass-v2-rollout-0-foundation.md`, built the tools reused here. The carry-over comes from `.superpowers/glass-v2/b0-final-review.md` and `b0-deferred-and-rulings.txt`.

## Global Constraints

- Work on branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`. Never commit on `staging` or `prod`. Do not merge, push to `staging`, or deploy.
- Every commit message ends with `Refs: [GLASS-19]`, then a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. A hook refuses a commit without `Refs:`.
- `git add` names exact paths, never `-A` or `.`. Never commit `dev-preview.html` or `dev-preview.tsx` (the user's running preview owns them). Typecheck with `.superpowers/glass-v2/lint.sh` (Task 1), which runs `npm run lint` when no `dev-preview.*` is present and excludes it otherwise. If the user's preview holds port 5199, do not stop it; `run-preview.sh` serves its own temporary copies.
- Run the app only with `--mode staging`. Never touch production. `signed-in.mjs` aborts every production request and every write.
- Sign in at most twice in this batch (Task 7), at least 15 minutes apart: Firebase throttles repeated password sign-ins per account. On `TOO_MANY_ATTEMPTS_TRY_LATER`, stop and report.
- `utils/glassContrast.test.ts` parses `styles/glass.css` as text. Keep every colour a literal `rgba(r, g, b, a)` or `#RRGGBB`, keep each scoped selector exactly as the test spells it, keep every Clear-scoped selector paired with its Open twin in the same list, and keep the v2 blocks after every v1 block.
- A glass utility never sets `position` and never uses `::before` or `::after`. `g-surface` is a plain class, never a utility.
- Never put a `bg-*`, `ring-*`, border-colour or shadow class on a glass element: the material's shorthands are emitted later and win. Accents on glass go inline (`style`), as `Tile` and `standingsRow` do.
- A structural surface (a tile, a card, a sub-panel) carries `g-surface`. A control (button, input, chip, pill), a lifted row, a modal, a drawer and a tooltip never does.
- Nothing imports `components/liquid-glass/engine`, `glass-lens` or `glass-layer` directly; `node scripts/check-glass-chunk.mjs` must print ok.
- Read text reaches 4.5:1 over every orb's peak in all six combinations (dark/light × Clear/Frosted/Open). Tune in this order: lower `saturate()`, then the ink, then the tint. No new colour values: use existing tokens and the trial's values.
- Pages without `data-glass-v2` must not change, except where this plan names the exception (the Hall of Fame's `RaceChart`). Prove the v1 views with `v1-same.sh`; a `DIFFERENT` counts only if the same line differs on two reruns (batch 0 ruling, Task 3).
- Never byte-compare headless shots of lens tiles (WebGL's first frame varies). Judge lens tiles from real-browser shots, sampling 20px inside the rim.
- Comments explain a non-obvious why, never what. Create no new `.md` files except this plan.

## Decisions this plan makes

Each is reported to the user at the Task 7 review.

1. **No top lens tile on Standings.** The spec names a "Standings summary", but the page has none: the Standings view is a scrolling list panel, and bending a scrolling list is neither budgeted nor sensible. Each view's `StatTile`s bend (Battle Zone 4, Popular 4, Insights 4, Driver & Team Points 3, P22 3), within the per-view frame-rate budget.
2. **Drawers and modals never bend.** The Position Radar's two `StatTile`s and the six in the Team Inspection modal's `ProfilePage` get `lens={false}`. The budget and the checks are per page, and the engine draws the page, not the sheet above it.
3. **The Team Inspection modal is in scope; the `ProfilePage` inside it is batch 4.** Inside the modal its tiles are v2 and vanish in Open, but its own fills (`ProfilePage.tsx:328, 348`, `HistoryList`) stay until batch 4.
4. **`RaceChart` also renders in the League page's Hall of Fame** (batch 4). It changes there now: one list pattern, not two.
5. **The `RaceChart` "Inspect" tooltip becomes visible.** It was `group-hover/car:opacity-10`, which reads as a typo for `opacity-100`; it is now glass and shows on hover (desktop only).
6. **The nested-saturate rule widens** to `glass-pill`, `glass-chrome` and `glass-raised` inside a material (carry-over T3). On Home, pills inside a tile lose their second saturate boost in dark Clear and Open, so they look slightly less vivid.
7. **Hover on a standings row no longer fills.** The name still brightens and the car still grows on hover. The spec lifts the hovered row only in the admin `DataTable` and `EventSelector`.
8. **Lifted cards, not just rows.** On the P22 wall your card is lifted with the red outline and no medal glow: most P22 picks is no podium. In the Gap Ladder P1–P3 and you are lifted. The Battle Radar lifts the subject when it is you.
9. **Staging has no podium.** Every staging member has 0 points and rank 999, so the signed-in shots show only your red-outlined row, never a medal glow. The podium is seen in the batch 0 preview (`?v2&nested`) and on production data after release.

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `.superpowers/glass-v2/*` (gitignored) | `signed-in.mjs` (rewritten), `si-contrast.sh`, `lint.sh`, `b1-pages.json`, shots under `b1/` | 1, 7 |
| `styles/glass.css` | The nested rule's inner list | 2 |
| `utils/glassContrast.test.ts` | Nested raised and pill cases; Open hover, Open dominance, the dark ink pins; v1 over the Open field | 2 |
| `utils/glassSweep.ts`, `utils/glassSweep.test.ts` | `WIDE` reaches `bg-[rgba(` and friends; permanent lines; the allowlist shrinks 119 → 90 | 2, 3, 4, 5, 6 |
| `components/ui/PageShell.tsx` | `bare` and `ref` | 3 |
| `components/LeaderboardPage.tsx` | The page on `PageShell glassV2 bare`; the Standings panel; refresh chip; the Team Inspection header | 3 |
| `components/ProfilePage.tsx` | No lens in the public (modal) view | 3 |
| `components/ExecutiveDashboardView.tsx` | Unchanged; its CTA badge becomes a permanent line | 3 |
| `components/ui/tokens.ts`, `components/ui/index.ts`, `utils/standingsRow.test.ts` | `listRowClass` | 4 |
| `components/Dashboard.tsx` | Home's standings preview on `listRowClass` (no visual change) | 4 |
| `components/standings/RaceChart.tsx`, `InsightsView.tsx`, `ConstructorPodium.tsx` | Glass lists | 4 |
| `components/ui/RankedTile.tsx`, `components/ui/index.ts` | Lifted or plain card in a ranked set | 5 |
| `components/standings/P22View.tsx`, `TrendsView.tsx`, `components/showcase/CategoryBreakdown.tsx`, `components/PointsTransparency.tsx` | Cards and panels | 5 |
| `components/showcase/GapLadder.tsx`, `BattleRadar.tsx` | Battle Zone | 6 |
| `DESIGN.md` | The v2 rollout note | 7 |

---

### Task 1: Verification tools for real pages

Tracker: `[GLASS-19]`. Nothing in this task is committed: every file lives under `.superpowers/glass-v2/`, which is gitignored.

**Files:**
- Rewrite (gitignored): `.superpowers/glass-v2/signed-in.mjs`
- Create (gitignored): `.superpowers/glass-v2/si-contrast.sh`, `.superpowers/glass-v2/lint.sh`, `.superpowers/glass-v2/b1-pages.json`

**Interfaces:**
- Consumes: `sample.py` (`sample.py <png> <ink-hex> x,y …`, last line `worst N.NN:1`), the batch 0 `signed-in.mjs` request guards, `perf.mjs`'s frame-rate rule.
- Produces: `signed-in.mjs <outdir> <pages.json>` → `<outdir>/<name>-<theme>-<glass>.png` and `.probes` per shot, `<outdir>/result.json` `{ ok, at, base, shots[], perf[{ name, canvases, frames, over50, worstMs, pass }], blocked[], reason? }`; `si-contrast.sh <outdir>` → one `<shot> <probe> <worst>` line per probe, exit 1 if any is under 4.5; `lint.sh` → the typecheck.

Batch 0 found that the signed-in route works (`signed-in-route.json`: `"route": "signed-in"`). It shot four combinations of two pages. This batch needs six combinations, eleven page states (including a drawer and a modal opened by a click), probe points on the real pages, and the frame-rate rule run on signed-in pages, all from one sign-in.

- [ ] **Step 1: Rewrite `signed-in.mjs`**

`.superpowers/glass-v2/signed-in.mjs`:

```js
// signed-in.mjs <outdir> <pages.json>: sign in once to the local app (--mode staging) as the E2E member;
// shoot every page in the six combinations (dark/light × clear/frosted/open) with a .probes file beside
// each shot; then run the frame-rate rule (390x844, 4x CPU throttle, a 5 s touch scroll, at most 3 frames
// over 50 ms) in dark Clear on every page marked perf. Read-only and never production, by the E2E
// harness's request rules (e2e/lib/guards.ts). Credentials are read, never printed. One sign-in per run:
// Firebase throttles repeated password sign-ins per account.
// pages.json: [{ "name": "battle", "path": "/standings?view=executive", "click"?: "<button name regex>", "perf"?: true }]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(process.env.PW_FROM ?? '/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-harness/e2e/');
const { chromium } = require('playwright-core');
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const BASE = process.env.SI_BASE ?? 'http://127.0.0.1:5198';
const [OUT, PAGES] = process.argv.slice(2);
const pages = JSON.parse(readFileSync(PAGES, 'utf8'));
const ENV_FILE = process.env.E2E_ENV_FILE ?? '/Users/jhh/Codebase/jhh-ai/lights-out-league/.env.e2e';

mkdirSync(OUT, { recursive: true });
const result = { ok: false, at: new Date().toISOString(), base: BASE, shots: [], perf: [], blocked: [] };
const finish = (code) => {
  writeFileSync(`${OUT}/result.json`, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify({ ok: result.ok, shots: result.shots.length, perf: result.perf, blocked: result.blocked.length, reason: result.reason }));
  process.exit(code);
};

const env = {};
try {
  for (const line of readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const eq = line.indexOf('=');
    if (eq > 0 && !line.trimStart().startsWith('#')) env[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
} catch { /* a missing file is reported as missing keys */ }
const missing = ['E2E_MEMBER_EMAIL', 'E2E_MEMBER_PASSWORD'].filter((k) => !env[k]);
if (missing.length) { result.reason = `${ENV_FILE} lacks ${missing.join(', ')}`; finish(2); }
const redact = (s) => s.split(env.E2E_MEMBER_EMAIL).join('<email>').split(env.E2E_MEMBER_PASSWORD).join('<password>');

const FORBIDDEN = ['formula-fantasy-1', 'lights-out-league-prod', 'lights-out-league-web', '45017321387',
  '193463400309', 'gen-lang-client-0034225567', 'f1.carolinaminted.net'];
const READ_SUFFIX = /:(runQuery|batchGet|runAggregationQuery|listen|listCollectionIds)(?=[?#/]|$)/;
const IDENTITY_WRITE = /\/accounts:(signUp|update|delete|sendOobCode)(?=[?#/]|$)/;
const isWrite = (url, method) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;
  if (url.includes('/google.firestore.v1.Firestore/Write/')) return true;
  if (/\/documents\//.test(url) && (method === 'PATCH' || method === 'DELETE')) return true;
  if (/\/documents[/:]/.test(url) && method === 'POST') return !READ_SUFFIX.test(url);
  let host = '';
  try { host = new URL(url).hostname; } catch { return false; }
  if (host === 'identitytoolkit.googleapis.com' && IDENTITY_WRITE.test(url)) return true;
  return host.endsWith('cloudfunctions.net') || host.endsWith('run.app');
};

const browser = await chromium.launch({ executablePath: exe, headless: false });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await context.route('**/*', (route) => {
  const req = route.request();
  const bare = req.url().split('?')[0];
  if (FORBIDDEN.some((f) => req.url().includes(f))) { result.blocked.push(`FORBIDDEN ${bare}`); return route.abort('blockedbyclient'); }
  if (isWrite(req.url(), req.method())) { result.blocked.push(`WRITE ${req.method()} ${bare}`); return route.abort('blockedbyclient'); }
  return route.continue();
});
// The app signs out after 15 idle minutes, judged from this stamp, so every load marks the session active.
await context.addInitScript(() => {
  if (location.protocol.startsWith('http')) localStorage.setItem('ff1_session_activity', String(Date.now()));
});
const page = await context.newPage();
const signedIn = () => page.getByText('Standings', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 30_000 });

const load = async (p, theme, glass) => {
  await page.evaluate(([t, g]) => { localStorage.setItem('lol_theme', t); localStorage.setItem('lol_glass', g); }, [theme, glass]);
  await page.goto(`${BASE}${p.path}`);
  await signedIn();
  await page.waitForTimeout(4000); // the listeners land, the sign-in cover clears, the engine draws
  if (p.click) {
    await page.getByRole('button', { name: new RegExp(p.click) }).first().click();
    await page.waitForTimeout(4000); // the modal's picks load, the drawer settles
  }
};

// Sample points in screenshot pixels (deviceScaleFactor 2). Tiles and lens hosts: 20px inside each corner,
// clear of the rounded rim (batch 0 ruling, Task 8). Lifted rows: 4px inside the left edge at mid-height,
// left of the rank. In Open a g-surface has no material, so its points read the field itself.
const probes = () => page.evaluate(() => {
  const out = [];
  const add = (name, el, kind) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.width < 40) return;
    const pts = kind === 'row'
      ? [[r.left + 4, (r.top + r.bottom) / 2]]
      : [[r.left + 20, r.top + 20], [r.right - 20, r.top + 20], [r.left + 20, r.bottom - 20], [r.right - 20, r.bottom - 20]];
    const inView = pts.filter(([, y]) => y > 0 && y < innerHeight);
    if (inView.length) out.push([name, inView.map(([x, y]) => `${Math.round(x * 2)},${Math.round(y * 2)}`).join(' ')]);
  };
  document.querySelectorAll('[data-glass-host]').forEach((el, i) => add(`lens-${i}`, el, 'tile'));
  [...document.querySelectorAll('.glass-dense:not(.g-surface)')].slice(0, 8).forEach((el, i) => add(`lifted-${i}`, el, 'row'));
  [...document.querySelectorAll('.g-surface:not([data-glass-host])')].slice(0, 8).forEach((el, i) => add(`surface-${i}`, el, 'tile'));
  return out;
});

const perf = async () => {
  const canvases = await page.evaluate(() => document.querySelectorAll('canvas').length);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.evaluate(() => {
    const gaps = (window.__gaps = []);
    let last = performance.now();
    const tick = (t) => { gaps.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 650, yDistance: -1400, speed: 280, gestureSourceType: 'touch' });
  const gaps = await page.evaluate(() => window.__gaps);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.detach();
  const over50 = gaps.filter((g) => g > 50).length;
  return { canvases, frames: gaps.length, over50, worstMs: Math.round(Math.max(...gaps)), pass: over50 <= 3 };
};

try {
  await page.goto(`${BASE}/`);
  await page.getByRole('status', { name: 'Environment: STAGING' }).waitFor({ timeout: 30_000 });
  await page.locator('#login-email').fill(env.E2E_MEMBER_EMAIL);
  await page.locator('#login-password').fill(env.E2E_MEMBER_PASSWORD);
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  await page.locator('#login-email').waitFor({ state: 'hidden', timeout: 30_000 });
  await signedIn();
  for (const p of pages) {
    for (const theme of ['dark', 'light']) {
      for (const glass of ['clear', 'frosted', 'open']) {
        await load(p, theme, glass);
        const file = `${OUT}/${p.name}-${theme}-${glass}`;
        await page.screenshot({ path: `${file}.png` });
        writeFileSync(`${file}.probes`, (await probes()).map(([n, pts]) => `probe ${n} ${pts}`).join('\n') + '\n');
        result.shots.push(`${file}.png`);
      }
    }
  }
  for (const p of pages.filter((q) => q.perf)) {
    await load(p, 'dark', 'clear');
    result.perf.push({ name: p.name, ...(await perf()) });
  }
  result.ok = true;
} catch (e) {
  result.reason = redact(String(e).split('\n')[0]);
}
await browser.close();
finish(result.ok ? 0 : 1);
```

- [ ] **Step 2: The contrast sampler, the lint wrapper and the page list**

`.superpowers/glass-v2/si-contrast.sh`:

```bash
#!/bin/bash
# si-contrast.sh <dir>: sample every probe of every shot signed-in.mjs took. Dark reads muted #C0C0C0,
# light the v2 muted #424247. One line per probe; exit 1 if any worst is under 4.5:1. A worst under
# about 2:1 means the point landed on text or a glyph: look at the PNG there before counting it.
set -uo pipefail
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
rc=0
for f in "$1"/*.probes; do
  png="${f%.probes}.png"
  ink=C0C0C0; [[ $(basename "$f") == *-light-* ]] && ink=424247
  while read -r _ name pts; do
    [ -z "${pts:-}" ] && continue
    w=$(python3 "$S/sample.py" "$png" "$ink" $pts | tail -1 | awk '{print $2}' | cut -d: -f1)
    echo "$(basename "$png" .png) $name $w"
    if awk -v w="$w" 'BEGIN { exit !(w < 4.5) }'; then rc=1; fi
  done < "$f"
done
exit $rc
```

`.superpowers/glass-v2/lint.sh`:

```bash
#!/bin/bash
# lint.sh: npm run lint, or, while the user's preview owns dev-preview.* in the repo root, the same tsc
# run without that file. tsconfig.json has no include, so tsc would typecheck the preview too.
set -euo pipefail
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
if ! ls dev-preview.* >/dev/null 2>&1; then exec npm run lint; fi
echo "lint.sh: dev-preview.* present, typechecking without it"
cfg=.superpowers/glass-v2/tsconfig.lint.json
printf '{ "extends": "../../tsconfig.json", "include": ["../../**/*"], "exclude": ["../../dev-preview.tsx", "../../.superpowers", "../../**/node_modules", "../../dist"] }\n' > "$cfg"
exec npx tsc --noEmit -p "$cfg"
```

`.superpowers/glass-v2/b1-pages.json`:

```json
[
  { "name": "home", "path": "/" },
  { "name": "standings", "path": "/standings" },
  { "name": "battle", "path": "/standings?view=executive", "perf": true },
  { "name": "radar", "path": "/standings?view=executive", "click": "Position" },
  { "name": "inspect", "path": "/standings?view=executive", "click": "^Inspect " },
  { "name": "popular", "path": "/standings?view=popular", "perf": true },
  { "name": "entities", "path": "/standings?view=entities", "perf": true },
  { "name": "insights", "path": "/standings?view=insights", "perf": true },
  { "name": "p22", "path": "/standings?view=p22", "perf": true },
  { "name": "rules", "path": "/standings?rules=1" },
  { "name": "hall", "path": "/league?view=hall" }
]
```

`"^Inspect "` matches the Gap Ladder rows' `aria-label="Inspect <name>"` and not the battle panels' bare "Inspect" buttons. `"Position"` is the Battle Board's "My Position" button (named "Position P<n>" on a phone).

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
chmod +x .superpowers/glass-v2/si-contrast.sh .superpowers/glass-v2/lint.sh
node --check .superpowers/glass-v2/signed-in.mjs && bash -n .superpowers/glass-v2/si-contrast.sh && bash -n .superpowers/glass-v2/lint.sh && node -e "JSON.parse(require('fs').readFileSync('.superpowers/glass-v2/b1-pages.json','utf8'))" && echo tools-ok
```

Expected: `tools-ok`. Do not run `signed-in.mjs` now: the batch's sign-ins are spent in Task 7.

- [ ] **Step 3: Confirm the baseline**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
.superpowers/glass-v2/v1-same.sh b1/t1; git status --short
```

Expected: the typecheck passes, `# fail 0`, `119` allowlist entries, eight `identical` lines, and `git status` showing only `?? dev-preview.html` and `?? dev-preview.tsx` (or nothing). If `v1-same.sh` reports `DIFFERENT`, rerun it once (`b1/t1b`); only a line that differs twice counts, and then stop and report.

---

### Task 2: Nested pills and chrome, the Open model gaps, and the sweep

Tracker: `[GLASS-19]`.

**Files:**
- Modify: `styles/glass.css` (the nested rule, about lines 321–328)
- Modify: `utils/glassContrast.test.ts` (`NESTED`, `v2NestedSurfaces`, `v2NestedHolds`; the Open lifted-row test; three new tests)
- Modify: `utils/glassSweep.ts` (the header comment, `WIDE`)

**Interfaces:**
- Consumes: `block`, `prop`, `v2`, `V2_ORBS`, `openBackdrops`, `themeCss`, `INK_BLOCKS`, `hexRgb`, `brighten`, `THEMES` from the existing test file.
- Produces: a nested rule whose inner list is `:is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome)`, relied on by Tasks 3–6 (pills and tooltips inside glass).

Why: batch 0 modelled nested `glass` and `glass-dense` only. A pill, a chrome control or a tooltip inside a tile still compounds the parent's `saturate(150%)` in dark Clear (ruling T3). Standings puts pills inside tiles (the Team Inspection close button, the Gap Ladder search sits beside tiles, the drawers hold pills) and a `glass-raised` tooltip inside a lifted row. Pills and chrome take `--g-tint` and tooltips `--g-tint-raised`, so modelling the three tints covers every inner material.

- [ ] **Step 1: Make the test name the wider rule (failing)**

In `utils/glassContrast.test.ts`, replace

```ts
const NESTED = (theme: Theme, glass: Glass) =>
  `:root[data-theme="${theme}"][data-glass="${glass}"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense) {`;
```

with

```ts
// Inner: a sub-panel (glass), a lifted row (glass-dense), a tooltip (glass-raised), a pill or a chrome control.
const NESTED = (theme: Theme, glass: Glass | 'open') =>
  `:root[data-theme="${theme}"][data-glass="${glass}"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome) {`;
```

Replace

```ts
const v2NestedSurfaces = (theme: Theme, glass: Glass, inner: '--g-tint' | '--g-tint-dense'): [string, Rgb][] =>
```

with

```ts
// Pills and chrome take --g-tint, as glass does; a tooltip takes --g-tint-raised.
const v2NestedSurfaces = (theme: Theme, glass: Glass, inner: '--g-tint' | '--g-tint-dense' | '--g-tint-raised'): [string, Rgb][] =>
```

and in `v2NestedHolds` replace

```ts
  for (const inner of ['--g-tint', '--g-tint-dense'] as const) {
```

with

```ts
  for (const inner of ['--g-tint', '--g-tint-dense', '--g-tint-raised'] as const) {
```

Directly after the `for (const glass of ['clear', 'frosted'] as const) { … }` loop that holds the nested and pill-hairline tests, add

```ts
test('the dark nested rule, Clear and its Open twin, covers every inner material', () => {
  for (const glass of ['clear', 'open'] as const) {
    assert.ok(css.includes(NESTED('dark', glass)), `the dark ${glass} nested rule was renamed or narrowed`);
  }
});
```

Run: `node --experimental-transform-types --test utils/glassContrast.test.ts 2>&1 | grep -E "^not ok|^# (pass|fail)"`
Expected: FAIL. `v2 dark · clear: nested glass holds …` fails (the test no longer finds the rule, so it models a second `saturate(150%)`, about 3.8:1 for muted), and so does `the dark nested rule … covers every inner material`.

- [ ] **Step 2: Widen the rule**

In `styles/glass.css`, replace

```css
/* A material inside a material samples its parent's surface, which the parent's saturate() has
   already pushed once. A second 150% puts muted text on a sub-panel over the red orb at 3.8:1.
   Only dark Clear needs it; glassContrast.test.ts models every combination. */
:root[data-theme="dark"][data-glass="open"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense),
:root[data-theme="dark"][data-glass="clear"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense) {
```

with

```css
/* A material inside a material (a sub-panel, a lifted row, a tooltip, a pill or a chrome control)
   samples its parent's surface, which the parent's saturate() has already pushed once. A second 150%
   puts muted text on a sub-panel over the red orb at 3.8:1. Only dark Clear needs it;
   glassContrast.test.ts models every combination. */
:root[data-theme="dark"][data-glass="open"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome),
:root[data-theme="dark"][data-glass="clear"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome) {
```

Run: `node --experimental-transform-types --test utils/glassContrast.test.ts 2>&1 | grep -E "^not ok|^# (pass|fail)"`
Expected: `# fail 0`.

- [ ] **Step 3: The Open lifted row on hover, and why it keeps 150%**

In the test `open ${theme}: the remaining glass (Clear values) holds every ink over the softened field`, replace

```ts
      const tinted = over(parseRgba(v2(theme, 'clear', '--g-tint-dense')), applyFilter(field, v2(theme, 'clear', '--g-blur')));
      for (const surface of [tinted, over(parseRgba(v2(theme, 'clear', '--g-hi')), tinted)]) {
```

with

```ts
      // A lifted row inside a stripped tile gets the nested saturate(100%), but a lifted card on the page
      // itself (the P22 wall, the Gap Ladder) keeps 150%, the darker case, so the model keeps 150%.
      const tinted = over(parseRgba(v2(theme, 'clear', '--g-tint-dense')), applyFilter(field, v2(theme, 'clear', '--g-blur')));
      for (const surface of [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(v2(theme, 'clear', hi)), tinted))]) {
```

- [ ] **Step 4: Three guards the review asked for**

At the end of `utils/glassContrast.test.ts`, append

```ts
// The banner, nested and skeleton models measure v2 glass over the v2 field only. Open reuses them
// because its field is nowhere stronger than the v2 field.
test('open: the softened field is no stronger than the v2 field, orb by orb', () => {
  for (const theme of ['dark', 'light'] as const) {
    const open = block(`:root[data-theme="${theme}"][data-glass="open"] {`);
    const v2Field = block(V2_ORBS[theme]);
    for (const v of ['--lf-orb-red', '--lf-orb-blue', '--lf-orb-purple', '--lf-orb-yellow', '--lf-dot']) {
      assert.ok(Number(prop(open, v)) <= Number(prop(v2Field, v)), `${theme} ${v}: Open ${prop(open, v)} over v2 ${prop(v2Field, v)}`);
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

// An unconverted page in Open keeps its v1 tiles, which take the Clear values, over the global Open
// field. In light that field is stronger than the v1 field it replaces (blue 0.34 against 0.26).
test('open light: v1 Clear glass on an unconverted page holds every v1 ink over the Open field', () => {
  const body = block(':root[data-theme="light"][data-glass="clear"]');
  const bright = Number(/brightness\(([\d.]+)\)/.exec(prop(body, '--g-blur'))?.[1] ?? 1);
  const inks: [string, Rgb][] = [...Object.entries(THEMES.light.inks),
    ...['gp', 'quali', 'sprint', 'fl'].map((c): [string, Rgb] => [`${c} ink`, hexRgb(prop(themeBlock(INK_BLOCKS.light), `--color-category-${c}-ink`))])];
  for (const [where, field] of openBackdrops('light')) {
    for (const layer of ['--g-tint', '--g-tint-dense', '--g-tint-raised']) {
      const tinted = over(parseRgba(prop(body, layer)), brighten(field, bright));
      for (const surface of [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(prop(body, hi)), tinted))]) {
        for (const [name, ink] of inks) {
          const ratio = contrast(ink, surface);
          assert.ok(ratio >= 4.5, `${name} on v1 ${layer} over the Open ${where} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  }
});
```

Run: `node --experimental-transform-types --test utils/glassContrast.test.ts 2>&1 | grep -E "^not ok|^# (pass|fail)"`
Expected: `# fail 0`. All three guard properties batch 0 already holds: the review modelled the v1 case at 5.39:1 worst and the Open blocks are softer orb by orb. If one fails, stop and report its message: a modelling claim batch 0 relied on is wrong, and tuning is the user's call.

- [ ] **Step 5: The sweep's regex and comment**

In `utils/glassSweep.ts`, replace

```ts
// Apart from glassSweep.test.ts so the allowlist generator in the rollout plan (batch 0, Task 4) can import it.
```

with

```ts
// Apart from glassSweep.test.ts so a one-line node command can print the current hits.
```

and replace

```ts
export const WIDE = /(?<![\w-])bg-(?:black\/|white\/|pure-white\/|elev-|\[#|[a-z]+-900\/)/;
```

with

```ts
export const WIDE = /(?<![\w-])bg-(?:black\/|white\/|pure-white\/|elev-|\[#|\[(?:rgba?|hsla?|color-mix)\(|[a-z]+-900\/)/;
```

Run: `npm test 2>&1 | grep -E "^not ok|^# (pass|fail)"`
Expected: `# fail 0`. No line in `components/` or `App.tsx` uses an arbitrary `bg-[rgba(…)]`, `bg-[hsl(…)]` or `bg-[color-mix(…)]` today, so the wider regex finds nothing new.

- [ ] **Step 6: v1 and Home unchanged where they should be**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
.superpowers/glass-v2/lint.sh && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
$S/v1-same.sh b1/t2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do node $S/shot.mjs \"http://localhost:5199/dev-preview.html?still&theme=\$t&glass=\$g&v2&lens\" $S/b1/t2/home-\$t-\$g.png >/dev/null; done; done"
$S/home-contrast.sh $S/b1/t2/home
```

Expected: `built in`, `check-glass-chunk: ok`, eight `identical` lines (the rule is scoped to `[data-glass-v2]`), and five `worst` lines within 0.05 of `.superpowers/glass-v2/b0/home-pre.txt` (dark Clear 6.09, dark Frosted 6.95, light Clear 4.85, light Frosted 7.17, gold 4.54). The sample points sit on tiles, not pills, so the pills' change does not move them.

- [ ] **Step 7: Commit**

```bash
git add styles/glass.css utils/glassContrast.test.ts utils/glassSweep.ts
git commit -F - <<'EOF'
fix(ui): nested pills, chrome and tooltips drop the second saturate too

A pill, a chrome control or a raised tooltip inside a material samples the
parent's already saturated surface, as a sub-panel does, so dark Clear
and Open give it saturate(100%) as well. The contrast model covers the
raised tint, the Open lifted row on hover, v1 Clear glass over the Open
light field, the Open field against the v2 field, and the dark inks the
Open model hard-codes. The sweep also catches arbitrary rgba/hsl fills.

Refs: [GLASS-19]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 3: Standings on `PageShell glassV2 bare`

Tracker: `[GLASS-19]`.

**Files:**
- Modify: `components/ui/PageShell.tsx`
- Modify: `components/LeaderboardPage.tsx` (imports; the refresh chip, about line 146; `StandingsView`, about lines 168–169; the loading return, about line 503; the page root, about line 535; the Team Inspection header, about lines 586 and 597; the end of the file)
- Modify: `components/ProfilePage.tsx` (six `StatTile`s, about lines 449–512)
- Modify: `utils/glassSweep.ts` (`PERMANENT_LINES`), `utils/glassSweep.test.ts` (four allowlist entries)

**Interfaces:**
- Consumes: `PageShell`, `useGlassV2`, `TILE_DENSE`.
- Produces: `PageShell`'s `bare?: boolean` and `ref?: React.Ref<HTMLDivElement>`; Standings in the v2 scope, so every later task's components render v2 there.

Standings is not wrapped in `PageShell` today. Its root (`flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto`) sizes itself so the views scroll inside themselves on desktop, and `PageShell`'s own `px-4 md:px-6 pb-24` would change that layout. `bare` keeps the page's classes and adds only the scope. The root also carries `pageRef`, which scrolls the main container to the top on a view change, so `PageShell` passes a `ref` through (React 19 takes `ref` as a prop on a function component).

The "faint square corners behind the light Standings panel" (batch 0, Task 9): the panel's wrapper is `overflow-hidden`, which cuts the panel's lift shadow off along its own square box, below the panel's rounded corners. The inner panel already clips its own scroller, so the wrapper drops `overflow-hidden`. Task 7 checks the shots.

- [ ] **Step 1: `bare` and `ref` on `PageShell`**

In `components/ui/PageShell.tsx`, replace

```tsx
  /** The page is converted to glass v2 (docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md). */
  glassV2?: boolean;
  className?: string;
}

export const PageShell: React.FC<PageShellProps> = ({ children, locked, glassV2, className = '' }) => (
  <div
    data-glass-v2={glassV2 ? '' : undefined}
    className={[
      'w-full max-w-7xl mx-auto px-4 md:px-6',
      locked ? 'flex flex-col h-full min-h-0 overflow-hidden' : 'pb-24',
      className,
    ].filter(Boolean).join(' ')}
  >
```

with

```tsx
  /** The page is converted to glass v2 (docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md). */
  glassV2?: boolean;
  /** The page lays itself out (Standings scrolls inside itself on desktop): only `className` applies. */
  bare?: boolean;
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

export const PageShell: React.FC<PageShellProps> = ({ children, locked, glassV2, bare, className = '', ref }) => (
  <div
    ref={ref}
    data-glass-v2={glassV2 ? '' : undefined}
    className={bare ? className : [
      'w-full max-w-7xl mx-auto px-4 md:px-6',
      locked ? 'flex flex-col h-full min-h-0 overflow-hidden' : 'pb-24',
      className,
    ].filter(Boolean).join(' ')}
  >
```

- [ ] **Step 2: The page root and the loading state**

In `components/LeaderboardPage.tsx`, replace the import

```tsx
import { SegmentedControl, Drawer, type Segment, type Category } from './ui/index.ts';
```

with

```tsx
import { SegmentedControl, Drawer, PageShell, TILE_DENSE, type Segment, type Category } from './ui/index.ts';
```

Below `const ExecutiveDashboardView = lazy(() => import('./ExecutiveDashboardView.tsx'));`, add

```tsx

const PAGE_ROOT = 'flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto';
```

Replace

```tsx
  if (isLoading) return <ListSkeleton rows={10} />;
```

with

```tsx
  // Inside the scope, so the placeholders are glass as well.
  if (isLoading) return <PageShell glassV2 bare className={PAGE_ROOT}><ListSkeleton rows={10} /></PageShell>;
```

Replace

```tsx
      <div ref={pageRef} className="flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto">
```

with

```tsx
      <PageShell glassV2 bare ref={pageRef} className={PAGE_ROOT}>
```

and the end of the file

```tsx
          )}
      </div>
  );
};

export default LeaderboardPage;
```

with

```tsx
          )}
      </PageShell>
  );
};

export default LeaderboardPage;
```

- [ ] **Step 3: The Standings panel, the refresh chip and the Team Inspection header**

Replace

```tsx
        <div className="flex flex-col md:h-full animate-fade-in pb-safe overflow-hidden">
            <div className="flex flex-col md:h-full glass-dense rounded-3xl overflow-hidden">
```

with

```tsx
        // No overflow-hidden here: it cut the panel's lift shadow off square below the rounded corners.
        <div className="flex flex-col md:h-full animate-fade-in pb-safe">
            <div className={`flex flex-col md:h-full overflow-hidden ${TILE_DENSE}`}>
```

Check the surrounding code before saving: the comment sits inside `return (`, directly before the JSX, which is valid. If the editor or `tsc` objects, move it to the line above `return (`.

Replace

```tsx
                        <span className="text-[9px] bg-pure-white/10 px-1.5 py-0.5 rounded-full text-highlight-silver ml-1 font-mono">
```

with

```tsx
                        <span className="text-[9px] border border-pure-white/15 px-1.5 py-0.5 rounded-full text-highlight-silver ml-1 font-mono">
```

Replace

```tsx
                    <div className="relative flex items-center justify-center p-4 border-b border-pure-white/10 bg-pure-white/5">
```

with

```tsx
                    <div className="relative flex items-center justify-center p-4 border-b border-pure-white/10">
```

and

```tsx
                            className="absolute right-4 top-1/2 -translate-y-1/2 p-2 hover:bg-pure-white/10 rounded-full text-highlight-silver hover:text-pure-white transition-colors"
```

with

```tsx
                            className="absolute right-4 top-1/2 -translate-y-1/2 p-2 glass-pill glass-interactive rounded-full text-highlight-silver hover:text-pure-white transition-colors"
```

- [ ] **Step 4: No lens in the Team Inspection modal**

In `components/ProfilePage.tsx`, directly below

```tsx
  const showsOwnStanding = !isPublicView && !!setActivePage;
```

add

```tsx
  // The public view is the Standings inspection modal, and a modal never bends: the budget is per page.
  const statLens = !isPublicView;
```

Then give all six stat tiles the prop:

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
sed -i '' 's/<StatTile$/<StatTile lens={statLens}/' components/ProfilePage.tsx
grep -c '<StatTile lens={statLens}' components/ProfilePage.tsx; grep -c '<StatTile' components/ProfilePage.tsx
```

Expected: `6` and `6`. If the counts differ, a `StatTile` opens with props on the same line: add ` lens={statLens}` to it by hand.

- [ ] **Step 5: The CTA badge is a permanent line**

The Battle Board's "My Position" badge (`bg-black/40`) darkens the solid red CTA under it. It is not on glass. In `utils/glassSweep.ts`, replace

```ts
  ['components/ui/Meter.tsx', 'w-full rounded-full bg-pure-white/10 overflow-hidden'],
];
```

with

```ts
  ['components/ui/Meter.tsx', 'w-full rounded-full bg-pure-white/10 overflow-hidden'],
  // A badge on the solid red CTA, not on glass.
  ['components/ExecutiveDashboardView.tsx', 'rounded bg-black/40 px-1.5 py-0.5'],
];
```

- [ ] **Step 6: Drop the fixed entries**

Run: `npm test 2>&1 | grep -E "^not ok|^# (pass|fail)"; node --experimental-transform-types --test utils/glassSweep.test.ts 2>&1 | grep -A12 'every allowlist entry'`
Expected: one failure, `every allowlist entry still matches a line`, listing exactly these four entries:

```text
["components/ExecutiveDashboardView.tsx","<span className={`rounded bg-black/40 px-1.5 py-0.5 ${NUMERIC}`}>"]
["components/LeaderboardPage.tsx","<span className=\"text-[9px] bg-pure-white/10 px-1.5 py-0.5 rounded-full text-highlight-silver ml-1 f"]
["components/LeaderboardPage.tsx","<div className=\"relative flex items-center justify-center p-4 border-b border-pure-white/10 bg-pure-"]
["components/LeaderboardPage.tsx","className=\"absolute right-4 top-1/2 -translate-y-1/2 p-2 hover:bg-pure-white/10 rounded-full text-hi"]
```

Delete those four lines from `ALLOWLIST` in `utils/glassSweep.test.ts`. Then:

```bash
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
.superpowers/glass-v2/v1-same.sh b1/t3
```

Expected: the typecheck passes, `# fail 0`, `115`, `built in`, `check-glass-chunk: ok`, eight `identical` lines.

- [ ] **Step 7: Commit**

```bash
git add components/ui/PageShell.tsx components/LeaderboardPage.tsx components/ProfilePage.tsx utils/glassSweep.ts utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): Standings joins the v2 glass scope

PageShell takes bare for a page that lays itself out, and passes a ref, so
Standings keeps its desktop layout and its scroll-to-top. The standings
panel is a structural surface, so Open hides it, and its wrapper no longer
clips the lift shadow into square corners. The refresh count and the Team
Inspection header lose their fixed fills; the modal's profile never bends.

Refs: [GLASS-19]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 4: Glass lists: `listRowClass`, the race chart, Insights and constructors

Tracker: `[GLASS-19]`.

**Files:**
- Modify: `components/ui/tokens.ts` (below `standingsRow`), `components/ui/index.ts` (the tokens export)
- Test: `utils/standingsRow.test.ts`
- Modify: `components/Dashboard.tsx` (the import list; the standings preview rows, about lines 272–280)
- Modify: `components/standings/RaceChart.tsx`, `components/standings/InsightsView.tsx`, `components/standings/ConstructorPodium.tsx`
- Modify: `utils/glassSweep.test.ts` (seven allowlist entries)

**Interfaces:**
- Consumes: `standingsRow(place, isYou): { lit: boolean; style?: CSSProperties }`.
- Produces: `listRowClass(rows: readonly { lit: boolean }[], i: number): string`, exported from `components/ui/tokens.ts` and `components/ui/index.ts`.

The hairline rule (drop a plain row's hairline when the row below is lifted, because that row's rim is the divider) is written out by hand in `Dashboard.tsx`. Three more lists need it now, so it moves into `tokens.ts` beside `standingsRow`. Every row keeps a 1px border, so the figures column lines up.

- [ ] **Step 1: Write the failing test**

In `utils/standingsRow.test.ts`, replace the import

```ts
import { MEDAL_GLOW, YOU_OUTLINE, standingsRow, withAlpha } from '../components/ui/tokens.ts';
```

with

```ts
import { MEDAL_GLOW, YOU_OUTLINE, standingsRow, listRowClass, withAlpha } from '../components/ui/tokens.ts';
```

and append

```ts
test('listRowClass: a lifted row is glass, a plain row keeps a hairline only above another plain row', () => {
  const rows = [{ lit: true }, { lit: false }, { lit: false }, { lit: true }, { lit: false }];
  assert.equal(listRowClass(rows, 0), 'rounded-xl glass-dense');
  assert.equal(listRowClass(rows, 1), 'border border-transparent border-b-pure-white/10');
  assert.equal(listRowClass(rows, 2), 'border border-transparent');
  assert.equal(listRowClass(rows, 3), 'rounded-xl glass-dense');
  assert.equal(listRowClass(rows, 4), 'border border-transparent');
});
```

Run: `node --experimental-transform-types --test utils/standingsRow.test.ts 2>&1 | grep -E "^not ok|^# (pass|fail)"`
Expected: FAIL with `listRowClass` not exported (a SyntaxError naming it).

- [ ] **Step 2: Implement it**

In `components/ui/tokens.ts`, directly after the closing `};` of `standingsRow`, add

```ts

/**
 * The box of row i in a glass list. A lifted row is its own glass-dense element; a plain row is clear,
 * with a hairline only above another plain row, since a lifted row's rim is its own divider. Every row
 * has a 1px border, so the figures column lines up.
 */
export const listRowClass = (rows: readonly { lit: boolean }[], i: number): string =>
  rows[i].lit ? 'rounded-xl glass-dense'
    : rows[i + 1] !== undefined && !rows[i + 1].lit ? 'border border-transparent border-b-pure-white/10'
    : 'border border-transparent';
```

In `components/ui/index.ts`, replace `  MEDAL_GLOW, YOU_OUTLINE, standingsRow,` with `  MEDAL_GLOW, YOU_OUTLINE, standingsRow, listRowClass,`.

Run: `node --experimental-transform-types --test utils/standingsRow.test.ts 2>&1 | grep -E "^not ok|^# (pass|fail)"`
Expected: `# fail 0`.

- [ ] **Step 3: Home's preview on the helper (no visual change)**

In `components/Dashboard.tsx`, replace `  CATEGORY_THEME, teamColor, withAlpha, NUMERIC, MEDAL_TEXT, standingsRow,` with `  CATEGORY_THEME, teamColor, withAlpha, NUMERIC, MEDAL_TEXT, standingsRow, listRowClass,`, and replace

```tsx
                  const { lit, style } = topSixRows[i];
                  const hairline = !lit && topSixRows[i + 1] !== undefined && !topSixRows[i + 1].lit;
                  return (
                    <div key={u.id} style={style}
                      className={`flex items-center gap-3 px-2 py-2.5 ${
                        lit ? 'rounded-xl glass-dense'
                          : hairline ? 'border border-transparent border-b-pure-white/10' : 'border border-transparent'
                      }`}>
```

with

```tsx
                  return (
                    <div key={u.id} style={topSixRows[i].style}
                      className={`flex items-center gap-3 px-2 py-2.5 ${listRowClass(topSixRows, i)}`}>
```

- [ ] **Step 4: The race chart**

In `components/standings/RaceChart.tsx`, replace

```tsx
import { MEDAL_TEXT } from '../ui/index.ts';
```

with

```tsx
import { MEDAL_TEXT, standingsRow, listRowClass } from '../ui/index.ts';
```

Replace

```tsx
    const maxPoints = Math.max(...users.map(u => u.totalPoints || 0), 1);
```

with

```tsx
    const maxPoints = Math.max(...users.map(u => u.totalPoints || 0), 1);
    const isYou = (user: User) => user.id === currentUser?.id
        || (!!currentUser?.displayName && user.displayName?.toLowerCase() === currentUser.displayName.toLowerCase());
    const rows = users.map((user, idx) => standingsRow(user.rank || idx + 1, isYou(user)));
```

Replace

```tsx
                        const isCurrentUser = user.id === currentUser?.id || (currentUser?.displayName && user.displayName?.toLowerCase() === currentUser.displayName.toLowerCase());

                        return (
                            <div key={user.id} className={`flex items-center gap-1.5 sm:gap-2 md:gap-3 h-10 md:h-12 lg:h-14 group md:hover:bg-pure-white/5 rounded-lg px-1 md:px-2 transition-colors ${isCurrentUser ? 'bg-pure-white/[0.07] border border-pure-white/25 shadow-md ring-1 ring-pure-white/20' : ''}`}>
```

with

```tsx
                        const isCurrentUser = isYou(user);

                        return (
                            <div key={user.id} style={rows[idx].style} className={`flex items-center gap-1.5 sm:gap-2 md:gap-3 h-10 md:h-12 lg:h-14 group px-1 md:px-2 ${listRowClass(rows, idx)}`}>
```

Replace the YOU tag

```tsx
                                        <span className="text-[8px] font-mono font-bold bg-pure-white/15 text-pure-white px-1.5 py-0.2 rounded border border-pure-white/30 shrink-0">
```

with

```tsx
                                        <span className="text-[8px] font-mono font-bold text-pure-white px-1.5 py-0.2 rounded border border-pure-white/30 shrink-0">
```

the track

```tsx
                                    <div className="absolute left-0 right-0 h-px bg-pure-white/10 w-full rounded-full"></div>
```

with

```tsx
                                    <div className="absolute left-0 right-0 border-t border-pure-white/10 w-full"></div>
```

and the tooltip

```tsx
                                            <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-black/80 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover/car:opacity-10 whitespace-nowrap pointer-events-none transition-opacity font-bold uppercase tracking-wider shadow-lg border border-pure-white/10 z-20">
```

with

```tsx
                                            <div className="absolute -top-7 left-1/2 -translate-x-1/2 glass-raised rounded-md text-pure-white text-[10px] px-2 py-1 opacity-0 group-hover/car:opacity-100 whitespace-nowrap pointer-events-none transition-opacity font-bold uppercase tracking-wider z-20">
```

- [ ] **Step 5: Insights**

In `components/standings/InsightsView.tsx`, replace

```tsx
  CATEGORY_THEME, NUMERIC, type Category, type Segment,
} from '../ui/index.ts';
```

with

```tsx
  CATEGORY_THEME, NUMERIC, standingsRow, listRowClass, type Category, type Segment,
} from '../ui/index.ts';
```

Replace

```tsx
  return (
    <div className="flex flex-col md:h-full gap-6 animate-fade-in pb-24 md:pb-safe pt-1 md:overflow-y-auto custom-scrollbar pr-1">
```

with

```tsx
  const rows = ranked.map((user, i) => standingsRow(i + 1, user.id === currentUser?.id));

  return (
    <div className="flex flex-col md:h-full gap-6 animate-fade-in pb-24 md:pb-safe pt-1 md:overflow-y-auto custom-scrollbar pr-1">
```

Replace

```tsx
          <Tile padding="sm">
            {ranked.map((user, i) => {
              const score = scoreOf(user, active);
              const gap = categoryLeader ? score - scoreOf(categoryLeader, active) : 0;
              const isYou = user.id === currentUser?.id;
              return (
                <div
                  key={user.id}
                  className={`flex items-center gap-3 px-2 py-2.5 rounded-lg ${i > 0 ? 'mt-0.5' : ''} ${
                    isYou ? 'bg-pure-white/[0.07] ring-1 ring-inset ring-pure-white/25' : ''
                  }`}
                >
```

with

```tsx
          <Tile padding="sm">
            <div className="flex flex-col gap-1">
            {ranked.map((user, i) => {
              const score = scoreOf(user, active);
              const gap = categoryLeader ? score - scoreOf(categoryLeader, active) : 0;
              const isYou = user.id === currentUser?.id;
              return (
                <div
                  key={user.id}
                  style={rows[i].style}
                  className={`flex items-center gap-3 px-2 py-2.5 ${listRowClass(rows, i)}`}
                >
```

and close the new wrapper: replace

```tsx
              );
            })}
          </Tile>
        ) : (
```

with

```tsx
              );
            })}
            </div>
          </Tile>
        ) : (
```

`ranked` is a `useMemo` declared above that `return (` (line 68), and nothing returns early between them, so `rows` is always computed.

- [ ] **Step 6: Constructors P4 and below**

The podium (P1–P3) is a bar chart of coloured blocks and stays. P4 onward is a plain list: never a podium and never you, so every row is plain. In `components/standings/ConstructorPodium.tsx`, replace

```tsx
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4 border-t border-pure-white/10">
                    {rest.map((team, idx) => (
                        <div key={idx} className="flex items-center gap-4 p-3 bg-pure-white/5 rounded-lg border border-pure-white/5 hover:border-pure-white/20 transition-colors">
                            <div className="w-8 text-center font-mono text-highlight-silver font-bold text-sm bg-pure-white/5 rounded py-1">{idx + 4}</div>
```

with

```tsx
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-3 pt-4 border-t border-pure-white/10">
                    {rest.map((team, idx) => (
                        <div key={idx} className={`flex items-center gap-4 p-3 ${idx < rest.length - 1 ? 'border border-transparent border-b-pure-white/10' : 'border border-transparent'}`}>
                            <div className="w-8 text-center font-mono text-highlight-silver font-bold text-sm py-1">{idx + 4}</div>
```

- [ ] **Step 7: Drop the fixed entries, run everything**

Run: `node --experimental-transform-types --test utils/glassSweep.test.ts 2>&1 | grep -A12 'every allowlist entry'`
Expected: the stale list names exactly seven entries: the four `components/standings/RaceChart.tsx` lines, the one `components/standings/InsightsView.tsx` line, and the two `components/standings/ConstructorPodium.tsx` lines. Delete them from `ALLOWLIST`. Then:

```bash
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -c 'standings/RaceChart\|standings/InsightsView\|standings/ConstructorPodium' utils/glassSweep.test.ts
.superpowers/glass-v2/v1-same.sh b1/t4
```

Expected: the typecheck passes, `# fail 0`, `108`, `built in`, `check-glass-chunk: ok`, `0`, eight `identical` lines.

- [ ] **Step 8: Commit**

```bash
git add components/ui/tokens.ts components/ui/index.ts utils/standingsRow.test.ts components/Dashboard.tsx components/standings/RaceChart.tsx components/standings/InsightsView.tsx components/standings/ConstructorPodium.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): the standings, Insights and constructor lists as glass lists

listRowClass holds the hairline rule Home wrote by hand: a lifted row is
glass, a plain row is clear, with a hairline only above another plain row.
The race chart and Insights lift P1-P3 with their medal glow and your row
with the red outline; constructors P4 down are plain rows. The chart's
Inspect tooltip is glass, and now shows on hover.

Refs: [GLASS-19]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 5: Cards and panels: `RankedTile`, P22, Popularity, the category strip and the rules drawer

Tracker: `[GLASS-19]`.

**Files:**
- Create: `components/ui/RankedTile.tsx`
- Modify: `components/ui/index.ts`
- Modify: `components/standings/P22View.tsx`, `components/standings/TrendsView.tsx`, `components/showcase/CategoryBreakdown.tsx`, `components/PointsTransparency.tsx`
- Modify: `utils/glassSweep.ts` (`PERMANENT_LINES`), `utils/glassSweep.test.ts` (eight allowlist entries)

**Interfaces:**
- Consumes: `Tile`, `standingsRow`, `TILE_INTERACTIVE`, `TONE_THEME`, `CATEGORY_THEME`.
- Produces: `RankedTile: React.FC<{ place: number; isYou: boolean; padding: 'sm' | 'md'; onClick?: () => void; children: React.ReactNode }>`, exported from `components/ui/index.ts` (Task 6 uses it).

P22's highlight is one of the three dead highlights: a `ring-*` and `bg-*` class on a `Tile`, which the material's shorthands override. A ranked set of cards needs the same lift as a standings row, so `RankedTile` renders either a lifted `glass-dense` card (`standingsRow`'s accents inline) or a plain `Tile`. It has no node test: it is JSX, and `standingsRow` it delegates to is tested. The screenshots in Task 7 check it.

- [ ] **Step 1: `RankedTile`**

`components/ui/RankedTile.tsx`:

```tsx
import React from 'react';
import { Tile } from './Tile.tsx';
import { TILE_INTERACTIVE, standingsRow } from './tokens.ts';

const PADDING = { sm: 'p-3', md: 'p-4 md:p-5' } as const;

/**
 * A card in a ranked set. The podium and your own card are lifted glass, as their rows are in a
 * standings list; every other card is a plain Tile, which Open hides. Pass place 0 where the rank
 * is no podium (the P22 wall).
 */
export const RankedTile: React.FC<{
  place: number;
  isYou: boolean;
  padding: keyof typeof PADDING;
  onClick?: () => void;
  children: React.ReactNode;
}> = ({ place, isYou, padding, onClick, children }) => {
  const { lit, style } = standingsRow(place, isYou);
  if (!lit) return <Tile padding={padding} onClick={onClick}>{children}</Tile>;
  return (
    <div onClick={onClick} style={style}
      className={['rounded-3xl glass-dense', PADDING[padding], onClick ? TILE_INTERACTIVE : ''].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
};
```

In `components/ui/index.ts`, directly below `export { PageShell } from './PageShell.tsx';`, add `export { RankedTile } from './RankedTile.tsx';`.

- [ ] **Step 2: The P22 wall**

In `components/standings/P22View.tsx`, replace

```tsx
import { Tile, StatTile, SectionHeader, EmptyState, Chip, NUMERIC } from '../ui/index.ts';
```

with

```tsx
import { Tile, StatTile, SectionHeader, EmptyState, Chip, RankedTile, NUMERIC } from '../ui/index.ts';
```

Replace

```tsx
              <Tile
                key={user.id}
                padding="md"
                className={isYou ? 'ring-1 ring-inset ring-pure-white/25 bg-pure-white/[0.07]' : ''}
              >
```

with

```tsx
              // Place 0: the wall is no podium, so only your card lifts.
              <RankedTile key={user.id} place={0} isYou={isYou} padding="md">
```

and replace

```tsx
              </Tile>
            );
          })}
```

with

```tsx
              </RankedTile>
            );
          })}
```

If `tsc` objects to the comment directly after `return (`, move it to the line above `return (`.

- [ ] **Step 3: Popularity gets a tile**

In `components/standings/TrendsView.tsx`, replace

```tsx
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-1">
```

with

```tsx
          <Tile padding="sm">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-1 px-1">
```

and replace

```tsx
            ))}
          </div>
        ) : (
          <Tile padding="none">
            <EmptyState icon={TrendingUpIcon} title="No picks to analyse"
```

with

```tsx
            ))}
          </div>
          </Tile>
        ) : (
          <Tile padding="none">
            <EmptyState icon={TrendingUpIcon} title="No picks to analyse"
```

- [ ] **Step 4: The category strip and the meter tracks**

In `components/showcase/CategoryBreakdown.tsx`, replace

```tsx
        <div
          key={k}
          className={`rounded-lg border ${theme.border}/25 bg-pure-white/5 px-1.5 py-1 text-center`}
        >
```

with

```tsx
        <div
          key={k}
          style={{ borderColor: `color-mix(in srgb, ${theme.css} 25%, transparent)` }}
          className="rounded-xl glass g-surface px-1.5 py-1 text-center"
        >
```

The `CategoryBar` track there, and the composition bar's track in `components/standings/EntityPointsView.tsx`, are meter tracks like `Meter.tsx`'s own. In `utils/glassSweep.ts`, replace

```ts
  // A badge on the solid red CTA, not on glass.
  ['components/ExecutiveDashboardView.tsx', 'rounded bg-black/40 px-1.5 py-0.5'],
];
```

with

```ts
  // A badge on the solid red CTA, not on glass.
  ['components/ExecutiveDashboardView.tsx', 'rounded bg-black/40 px-1.5 py-0.5'],
  // Meter tracks, as Meter.tsx's own.
  ['components/showcase/CategoryBreakdown.tsx', 'w-full flex rounded-full overflow-hidden bg-pure-white/10'],
  ['components/standings/EntityPointsView.tsx', 'flex h-1.5 w-full rounded-full overflow-hidden bg-pure-white/10'],
];
```

- [ ] **Step 5: The scoring-rules drawer**

`PointsTransparency` renders only inside the Standings rules drawer (`embedded`), a `glass-raised` sheet, so its cards are nested: `glass`, one radius step smaller (`rounded-2xl`), marked `g-surface`. The top point values are lifted glass with the red edge inline; before, their gradient and border classes lost to the material. In `components/PointsTransparency.tsx`, replace

```tsx
import { PageHeader } from './ui/PageHeader.tsx';
```

with

```tsx
import { PageHeader } from './ui/PageHeader.tsx';
import { CATEGORY_THEME, TONE_THEME } from './ui/index.ts';
```

Replace the `PointTile` opening

```tsx
    <div className={`relative flex flex-col items-center justify-center p-2 md:p-3 rounded-xl border transition-all duration-300 hover:scale-105 select-none ${isTop ? 'bg-gradient-to-b from-primary-red/10 to-transparent border-primary-red/30 shadow-[0_0_15px_rgba(218,41,28,0.1)]' : 'bg-pure-white/5 border-pure-white/5 hover:bg-pure-white/10'}`}>
```

with

```tsx
    <div style={isTop ? { borderColor: 'rgba(218, 41, 28, 0.3)' } : undefined}
        className={`relative flex flex-col items-center justify-center p-2 md:p-3 rounded-xl transition-transform duration-300 hover:scale-105 select-none ${isTop ? 'glass-dense' : 'glass g-surface'}`}>
```

In `PointsCard`, replace

```tsx
    <div className={`glass rounded-3xl flex flex-col overflow-hidden select-none ${className}`}>
        {/* Header */}
        <div className={`px-4 py-3.5 flex items-center gap-3 border-b border-pure-white/5 bg-pure-white/5 shrink-0`}>
            <div className={`p-2 rounded-lg ${headerColor || 'bg-pure-white/5 text-pure-white'}`}>
```

with

```tsx
    <div className={`glass g-surface rounded-2xl flex flex-col overflow-hidden select-none ${className}`}>
        {/* Header */}
        <div className={`px-4 py-3.5 flex items-center gap-3 border-b border-pure-white/5 shrink-0`}>
            <div className={`p-2 rounded-lg ${headerColor || `${TONE_THEME.neutral.bg} text-pure-white`}`}>
```

Replace

```tsx
                            headerColor="bg-pure-white/10 text-pure-white"
```

with

```tsx
                            headerColor={`${TONE_THEME.neutral.bg} text-pure-white`}
```

The Fastest Lap card's figure is the Fastest Lap category, so it takes the category ink (DESIGN.md: never improvise the category colours). Replace

```tsx
                                    <span className="text-4xl font-black text-purple-500">{pointsSystem.fastestLap}</span>
                                    <span className="text-xs text-purple-300 font-bold uppercase">pts</span>
```

with

```tsx
                                    <span className={`text-4xl font-black ${CATEGORY_THEME.fl.text}`}>{pointsSystem.fastestLap}</span>
                                    <span className={`text-xs font-bold uppercase ${CATEGORY_THEME.fl.text}`}>pts</span>
```

and the Scoring Mechanics panel

```tsx
                        <div className="glass rounded-3xl p-5 flex flex-col justify-between flex-1 min-h-[160px]">
```

with

```tsx
                        <div className="glass g-surface rounded-2xl p-5 flex flex-col justify-between flex-1 min-h-[160px]">
```

Leave the "Driver Score" `text-blue-400` and the solid icon badges (`bg-primary-red`, `bg-blue-600`, `bg-purple-600`) as they are: they are not category labels and no sweep rule names them. Task 7 samples the drawer; report a figure under 4.5:1 there to the user rather than choosing a new ink.

- [ ] **Step 6: Drop the fixed entries, run everything**

Run: `node --experimental-transform-types --test utils/glassSweep.test.ts 2>&1 | grep -A14 'every allowlist entry'`
Expected: the stale list names exactly eight entries: `components/standings/P22View.tsx` (1), `components/showcase/CategoryBreakdown.tsx` (2), `components/standings/EntityPointsView.tsx` (1) and `components/PointsTransparency.tsx` (4). Delete them from `ALLOWLIST`. Then:

```bash
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
.superpowers/glass-v2/v1-same.sh b1/t5
```

Expected: the typecheck passes, `# fail 0`, `100`, `built in`, `check-glass-chunk: ok`, eight `identical` lines.

- [ ] **Step 7: Commit**

```bash
git add components/ui/RankedTile.tsx components/ui/index.ts components/standings/P22View.tsx components/standings/TrendsView.tsx components/showcase/CategoryBreakdown.tsx components/PointsTransparency.tsx utils/glassSweep.ts utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): ranked cards, the Popularity tile and the rules drawer in glass

RankedTile lifts the podium and your own card as their standings rows are
lifted, and leaves every other card a plain tile, so the P22 wall's own
highlight renders at last. Popularity sits on a glass tile. The category
strip and the rules cards are nested glass that Open hides; the top point
values are lifted glass with their red edge inline.

Refs: [GLASS-19]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 6: Battle Zone: the Gap Ladder and the Position Radar

Tracker: `[GLASS-19]`.

**Files:**
- Modify: `components/showcase/GapLadder.tsx`, `components/showcase/BattleRadar.tsx`
- Modify: `utils/glassSweep.ts` (`PERMANENT_LINES`), `utils/glassSweep.test.ts` (ten allowlist entries)

**Interfaces:**
- Consumes: `RankedTile` (Task 5), `TILE_BASE`.
- Produces: nothing later tasks use.

The Gap Ladder's leader and you highlights are the second and third dead highlights (classes on a `Tile`). Each ladder card becomes a `RankedTile`: P1–P3 and you are lifted. The leader's amber border and gradient go, because P1's gold glow now marks it, and the amber rank badge stays. The battle panels inside a card are nested glass. The radar's two `StatTile`s sit in a drawer and do not bend. The raw `text-green-400` becomes `text-tone-success`, the token batch 0 moved `StatTile`'s delta to: green-400 does not hold 4.5:1 on light glass.

- [ ] **Step 1: The Gap Ladder**

In `components/showcase/GapLadder.tsx`, replace

```tsx
import { Tile, Chip, EmptyState, CATEGORY_THEME, NUMERIC } from '../ui/index.ts';
```

with

```tsx
import { Tile, Chip, EmptyState, RankedTile, CATEGORY_THEME, NUMERIC } from '../ui/index.ts';
```

In `BattlePanel`, replace

```tsx
    <div className="glass rounded-3xl p-3">
```

with

```tsx
    <div className="glass g-surface rounded-2xl p-3">
```

and

```tsx
          className="flex items-center gap-1 rounded-md border border-pure-white/10 bg-pure-white/5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-highlight-silver transition-colors hover:bg-pure-white/10 hover:text-pure-white"
```

with

```tsx
          className="flex items-center gap-1 rounded-md border border-pure-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-highlight-silver transition-colors hover:border-pure-white/30 hover:text-pure-white"
```

Replace the ladder card's opening

```tsx
                <Tile
                  padding="sm"
                  onClick={() => setExpandedId(expanded ? null : user.id)}
                  className={[
                    isLeader ? 'border-amber-400/50 bg-gradient-to-r from-amber-400/[0.06] to-transparent' : '',
                    isYou ? 'ring-1 ring-inset ring-pure-white/25 bg-pure-white/[0.06]' : '',
                  ].filter(Boolean).join(' ')}
                >
```

with

```tsx
                <RankedTile
                  place={user.rank ?? 0}
                  isYou={isYou}
                  padding="sm"
                  onClick={() => setExpandedId(expanded ? null : user.id)}
                >
```

and its closing

```tsx
                </Tile>
              </React.Fragment>
```

with

```tsx
                </RankedTile>
              </React.Fragment>
```

Replace the rank badge's plain branch

```tsx
                          : 'bg-pure-white/10 border border-pure-white/15 text-highlight-silver'
```

with

```tsx
                          : 'border border-pure-white/15 text-highlight-silver'
```

and the row's inspect button

```tsx
                        className="p-2 rounded-lg bg-pure-white/5 border border-pure-white/10 text-highlight-silver hover:bg-primary-red hover:border-primary-red hover:text-on-primary transition-colors"
```

with

```tsx
                        className="p-2 rounded-lg border border-pure-white/10 text-highlight-silver hover:bg-primary-red hover:border-primary-red hover:text-on-primary transition-colors"
```

- [ ] **Step 2: The Position Radar**

In `components/showcase/BattleRadar.tsx`, replace

```tsx
import { Tile, StatTile, SectionHeader, Chip, CATEGORY_THEME, NUMERIC } from '../ui/index.ts';
```

with

```tsx
import { Tile, StatTile, SectionHeader, Chip, RankedTile, CATEGORY_THEME, NUMERIC } from '../ui/index.ts';
```

In `RivalCard`, replace

```tsx
        <span className={`w-7 h-7 rounded-lg bg-pure-white/10 border border-pure-white/15 text-highlight-silver flex items-center justify-center text-xs font-black ${NUMERIC} shrink-0`}>
```

with

```tsx
        <span className={`w-7 h-7 rounded-lg border border-pure-white/15 text-highlight-silver flex items-center justify-center text-xs font-black ${NUMERIC} shrink-0`}>
```

and

```tsx
      className="mt-2 w-full py-1.5 rounded-lg bg-pure-white/5 border border-pure-white/10 text-highlight-silver hover:bg-primary-red hover:border-primary-red hover:text-on-primary text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5"
```

with

```tsx
      className="mt-2 w-full py-1.5 rounded-lg border border-pure-white/10 text-highlight-silver hover:bg-primary-red hover:border-primary-red hover:text-on-primary text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5"
```

Replace the subject card's opening

```tsx
      <Tile padding="md" className={isYou ? 'ring-1 ring-inset ring-pure-white/25' : ''}>
```

with

```tsx
      <RankedTile place={0} isYou={isYou} padding="md">
```

and its closing

```tsx
      </Tile>

      <div className="grid grid-cols-2 gap-3">
```

with

```tsx
      </RankedTile>

      {/* In a drawer, and a drawer never bends: the frame-rate budget is per page. */}
      <div className="grid grid-cols-2 gap-3">
```

Give both stat tiles below it `lens={false}`: replace

```tsx
        <StatTile
          label="To Overtake"
```

with

```tsx
        <StatTile
          lens={false}
          label="To Overtake"
```

and

```tsx
        <StatTile
          label="Cushion Behind"
```

with

```tsx
        <StatTile
          lens={false}
          label="Cushion Behind"
```

The subject passes `place={0}`: the radar marks whose position it shows, not a podium, and only your own card lifts.

- [ ] **Step 3: The success ink**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
sed -i '' 's/text-green-400/text-tone-success/g' components/showcase/GapLadder.tsx components/showcase/BattleRadar.tsx
grep -c 'text-green-400' components/showcase/GapLadder.tsx components/showcase/BattleRadar.tsx
```

Expected: `components/showcase/GapLadder.tsx:0` and `components/showcase/BattleRadar.tsx:0`.

- [ ] **Step 4: The heat marks are permanent lines**

The close-gap chip tone, the connector line and the two legend dots are data marks (the heat scale), not surfaces. In `utils/glassSweep.ts`, replace

```ts
  // Meter tracks, as Meter.tsx's own.
```

with

```ts
  // The Gap Ladder's heat scale: the close-gap chip tone, the connector line and the legend dots are data.
  ['components/showcase/GapLadder.tsx', "? 'text-pure-white border-pure-white/25 bg-pure-white/5'"],
  ['components/showcase/GapLadder.tsx', "heat === 'battle' ? 'bg-primary-red/60' : 'bg-pure-white/15'"],
  ['components/showcase/GapLadder.tsx', 'w-2 h-2 rounded-full bg-pure-white/70'],
  ['components/showcase/GapLadder.tsx', 'w-2 h-2 rounded-full bg-pure-white/20'],
  // Meter tracks, as Meter.tsx's own.
```

- [ ] **Step 5: Drop the fixed entries, run everything**

Run: `node --experimental-transform-types --test utils/glassSweep.test.ts 2>&1 | grep -A16 'every allowlist entry'`
Expected: the stale list names exactly ten entries: the eight `components/showcase/GapLadder.tsx` lines and the two `components/showcase/BattleRadar.tsx` lines. Delete them from `ALLOWLIST`. Then:

```bash
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
grep -c 'standings/\|showcase/\|LeaderboardPage\|PointsTransparency\|ExecutiveDashboardView' utils/glassSweep.test.ts
.superpowers/glass-v2/v1-same.sh b1/t6
```

Expected: the typecheck passes, `# fail 0`, `90`, `built in`, `check-glass-chunk: ok`, `0` (Standings has no allowlist entry left), eight `identical` lines.

- [ ] **Step 6: Commit**

```bash
git add components/showcase/GapLadder.tsx components/showcase/BattleRadar.tsx utils/glassSweep.ts utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): the Gap Ladder and Position Radar in glass

Ladder cards lift P1-P3 and your own card, so the leader and you
highlights render at last; battle panels are nested glass that Open hides.
The radar lifts the subject when it is you, and its stat tiles do not
bend inside the drawer. Gains read in tone-success, which holds on light
glass where green-400 did not.

Refs: [GLASS-19]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 7: Batch close: real pages, the budget, the design note and the user's review

Tracker: `[GLASS-19]`.

**Files:**
- Create (gitignored): shots under `.superpowers/glass-v2/b1/si/` (and `b1/si2/` if a second run is needed)
- Modify: `DESIGN.md` (the `### v2 rollout` note)
- Modify, only if the budget requires it: the view files whose `StatTile`s exceed it

**Interfaces:**
- Consumes: everything above; `signed-in.mjs`, `si-contrast.sh`, `b1-pages.json` (Task 1).
- Produces: one docs commit (plus a budget commit if needed), then a stop for the user's review. No merge.

- [ ] **Step 1: The whole suite**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs && git status --short
```

Expected: the typecheck passes, `# fail 0`, `built in`, `check-glass-chunk: ok`, and `git status` showing nothing but `dev-preview.*`.

- [ ] **Step 2: The signed-in run (sign-in 1 of 2)**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-in.mjs $S/b1/si $S/b1-pages.json; kill $APP
date -u +%FT%TZ > $S/b1/si/signed-in-at.txt
```

Expected: one JSON line with `"ok":true`, `"shots":66`, five `perf` entries, and `blocked` holding only `WRITE …` entries (check `$S/b1/si/result.json`). If it ends otherwise, do not retry in a loop:
- exit 2 (`lacks E2E_MEMBER_EMAIL…`): report and stop.
- `reason` naming `TOO_MANY_ATTEMPTS_TRY_LATER`: report and stop; the user decides when to try again.
- any `FORBIDDEN` entry: stop at once and report it. Something in the local app reached for production.
- a `reason` naming a click (`radar` or `inspect`): the button's name changed. Fix the regex in `b1-pages.json`, and wait out the 15 minutes before the second run.

- [ ] **Step 3: Look at the pages**

Open these shots (Read tool) and check what each must show. If a shot shows the sign-in screen, a spinner or a blank page, the run did not reach that page: record it and carry it into Step 6's second run.

| Shot | Must show |
|---|---|
| `standings-*` (all six) | Glass panel (gone in Open, rows on the field); your row lifted with the red outline; plain rows clear with hairlines; no square corners below the panel's rounded bottom in light Clear and light Frosted |
| `battle-*` (all six) | Four stat tiles; the ladder with your card lifted (red outline), other cards glass in Clear/Frosted and gone in Open; your battle panels open inside your card |
| `radar-dark-clear`, `radar-light-open` | The drawer, the subject card lifted (you), two flat stat tiles, nested rival cards and category strips |
| `inspect-dark-clear`, `inspect-light-open` | The Team Inspection modal with its glass close button and no grey header band; the profile inside it |
| `popular-*`, `entities-*`, `insights-*`, `p22-*` (dark Clear and light Open of each) | Popularity on a tile; constructor rows P4 down as plain rows; Insights with your row lifted; your P22 card lifted |
| `rules-dark-clear`, `rules-light-open` | The drawer's cards as nested glass (gone in Open); the top point values lifted with the red edge |
| `home-*` (all six) | Unchanged from batch 0 apart from pills inside tiles in dark Clear and Open (decision 6) |
| `hall-dark-clear` | The Hall of Fame; if staging has an archived season, its race chart rows in the new pattern (decision 4) |

If square corners remain below the Standings panel, the shadow hypothesis (Task 3) was wrong: report it with a crop of the corner and leave it for the user, rather than guessing a second fix.

- [ ] **Step 4: Contrast on the real pages**

```bash
S=.superpowers/glass-v2
$S/si-contrast.sh $S/b1/si | tee $S/b1/si-contrast.txt | awk '$3 < 4.5'
```

Expected: no line printed, or only lines whose worst is under about 2:1. Look at each of those in its PNG: a point on text or a glyph is not a failure (note it). A real failure (a surface or field under 4.5:1 for muted ink) is tuned in the global order (lower `saturate()`, then the ink, then the tint), only for this page and never Home's values, and re-checked by the second run. Look at the rules drawer's blue "Driver Score" label in `rules-light-clear.png` and `rules-light-open.png`; if it reads faint, report it at Step 9 (Task 5 left that ink alone on purpose).

If `lint.sh` with the preview present and `npm run lint` without it ever disagree, trust `npm run lint` and tell the user.

- [ ] **Step 5: The frame-rate budget**

```bash
node -e "const r=require('./.superpowers/glass-v2/b1/si/result.json');for(const p of r.perf)console.log(p.name,p.canvases,p.over50,p.worstMs,p.pass?'PASS':'FAIL')"
```

Expected: five lines, each `PASS`, with `canvases` at least the view's lens tile count (Battle 4, Popular 4, Entities 3, Insights 4, P22 3). A failing view keeps its first two stat tiles bending and gives the rest `lens={false}`, with this comment above the first capped tile (fill in the figures from the result):

```tsx
{/* Frame-rate budget (batch 1, <date>): all <n> lens tiles gave <over50> frames over 50 ms on the 390x844, 4x-throttle scroll; two bend. */}
```

Commit a cap on its own (`perf(ui): cap the lens tiles on <view> to the frame-rate budget`, with the `Refs: [GLASS-19]` trailer and the Co-Authored-By line), then re-measure it in Step 6's second run with the same `"perf": true` entry.

- [ ] **Step 6: The second run, only if needed (sign-in 2 of 2)**

Run it only if Steps 3–5 changed code or left a page unshot. Wait until 15 minutes have passed since `b1/si/signed-in-at.txt`. Write `.superpowers/glass-v2/b1-pages-2.json` holding only the pages to reshoot or re-measure (same entries as `b1-pages.json`), and run Step 2's commands with `$S/b1/si2 $S/b1-pages-2.json`. The same stop rules apply. Repeat Steps 3–5 on `b1/si2`.

- [ ] **Step 7: v1 still the same**

```bash
.superpowers/glass-v2/v1-same.sh b1/close
```

Expected: eight `identical` lines.

- [ ] **Step 8: The design note**

In `DESIGN.md`, in `### v2 rollout`, replace

```markdown
the page root and provides the context `useGlassV2()` reads. Never write the attribute by hand.
```

with

```markdown
the page root and provides the context `useGlassV2()` reads. Never write the attribute by hand. A page
that lays itself out (Standings scrolls inside itself on desktop) passes `bare` as well, so `PageShell`
applies only its `className`.
```

Replace

```markdown
  `glass-crystal` look, and admin never loads the engine.
```

with

```markdown
  `glass-crystal` look, and admin never loads the engine. Drawers and modals never bend: the
  frame-rate budget is per page, and a page that fails it caps its stat tiles beside the measurement.
```

Replace

```markdown
- **Standings lists** use `standingsRow` (`components/ui/tokens.ts`): P1–P3 are lifted with a gold,
  silver or bronze glow, your row with a red outline at any position; a hairline is dropped above
  a lifted row. Driver result lists keep team colours.
```

with

```markdown
- **Standings lists** use `standingsRow` and `listRowClass` (`components/ui/tokens.ts`): P1–P3 are
  lifted with a gold, silver or bronze glow, your row with a red outline at any position; a hairline
  is dropped above a lifted row. A ranked set of cards (the P22 wall, the Gap Ladder) uses
  `RankedTile` the same way; pass place 0 where a rank is no podium. Driver result lists keep team
  colours.
```

Replace

```markdown
  the parent's surface, so in dark Clear a nested material drops to `saturate(100%)`;
  `glassContrast.test.ts` models every combination.
```

with

```markdown
  the parent's surface, so in dark Clear a nested material (a sub-panel, a lifted row, a tooltip, a
  pill or a chrome control) drops to `saturate(100%)`; `glassContrast.test.ts` models every combination.
```

and replace

```markdown
Pages without `glassV2` are still v1.
```

with

```markdown
Converted: Home, Standings. Pages without `glassV2` are still v1.
```

```bash
git add DESIGN.md
git commit -F - <<'EOF'
docs(design): Standings converted; bare pages, ranked cards, no lens in sheets

Refs: [GLASS-19]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

- [ ] **Step 9: Human gate: the user reviews Standings**

Stop. Give the user: the `b1/si-contrast.txt` worst figures (and any point read on text), the five perf lines, the shot paths for `standings`, `battle` and `inspect` in all six combinations, the "Decisions this plan makes" list above, and this command (the LAN address is printed, for the iPhone):

```bash
npm run dev -- --mode staging --host
```

Ask them to check Standings on desktop and iPhone in all six combinations (Appearance: Clear · Frosted · Open, dark and light): every view, the scoring-rules drawer, My Position and a Team Inspection; scroll each view with stat tiles to judge the bending; on desktop, that the Standings view still scrolls inside its panel and the Inspect tooltip appears on hovering a car; and Home's pills in dark Clear. Ask for "batch 1 is signed off" or what to change. Do not merge, push to `staging`, or start batch 2.

- [ ] **Step 10: Record the outcome**

Update tracker item `[GLASS-19]`: Commits (SHAs and subjects of Tasks 2–6, any cap, and Task 7), Evidence (test count, the allowlist at 90, the five perf lines, the contrast worsts, the `blocked` list summary, the user's verdict and anything they asked to change). Leave Status `In Progress` and Released In `Unreleased`: nothing has reached staging.

---

## Next plans

Each is written only after the previous batch is signed off.

- `[GLASS-20]` Batch 2: Race and Schedule.
- `[GLASS-21]` Batch 3: Picks.
- `[GLASS-22]` Batch 4: Profile, League, Auth. It takes over the Team Inspection modal's `ProfilePage` fills and the Hall of Fame page.
- `[GLASS-23]` Batch 5: Admin. It models a nested `Banner`'s tone tint (review Minor 9).
- `[GLASS-24]` Batch 6: Promotion.
