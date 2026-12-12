# Liquid Glass v2 Rollout, Batch 2 (Race and Schedule) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the Race page's Weekend and Results views (`SchedulePage`: the next-race hero, the Next 5 Rounds cards, the Full Season grid, the event details modal, the inline Results page, the results body and tabs, the fastest-lap and cancelled panels) to the v2 material and to Open. This includes a bending hero, the next-race card lifted like a highlighted row, sub-panels marked `g-surface`, the dead status borders brought to life, and raw inks moved to theme tokens. The batch 1 tooling fixes come first.

**Architecture:** `RacePage` wraps its body in `PageShell glassV2 bare` for the Weekend and Results views only. Picks stays v1 until batch 3, and the event modal renders inside the body, so it follows the scope. Event cards take their edge from one new helper, `eventEdge` (`components/ui/tokens.ts`). The next race is lifted `glass-dense` (Open keeps it); cancelled, completed and sprint cards carry their hue as an edge only. The hero becomes `<Tile glow lens>`, the same tile Home's next-race card is. Decorative status washes inside a surface carry a new plain class, `g-wash`, which Open hides with its surface. Verification gets the batch 1 fixes (occluded probes dropped, zero-probe and zero-frame runs fail, `ok` honours the budget) and a preview mock of the real `SchedulePage` for the states staging cannot show.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4 (`@utility`), `node --test` with `--experimental-transform-types`, the vendored `components/liquid-glass/` engine behind `lazy.tsx`, Chrome for Testing from the Playwright cache, `playwright-core` from the E2E worktree.

**Spec:** `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md` (sections 2–4, the batch 2 row and the Race and Schedule inventory line) and `docs/superpowers/specs/2026-12-10-open-glass-mode-design.md` (section 5, batches 1–5). Read both first. `docs/superpowers/plans/2026-12-10-liquid-glass-v2-rollout-1-standings.md` built the tools reused here (Task 1) and set the pattern this plan follows; `DESIGN.md` `### v2 rollout` is the current rulebook.

## Global Constraints

- Work on branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`. Never commit on `staging` or `prod`. Do not merge, push to `staging`, or deploy.
- Every commit message ends with `Refs: [GLASS-20]`, then a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. A hook refuses a commit without `Refs:`.
- `git add` names exact paths, never `-A` or `.`. Never commit `dev-preview.html` or `dev-preview.tsx` (the user's running preview owns them). Typecheck with `.superpowers/glass-v2/lint.sh`, which runs `npm run lint` when no `dev-preview.*` is present and excludes it otherwise. If the user's preview holds port 5199, do not stop it; `run-preview.sh` backs up and restores the root `dev-preview.*` files around its own run.
- Run the app only with `--mode staging`, on port 5198. Never touch production. `signed-in.mjs` aborts every production request and every write.
- Sign in at most twice in this batch (Task 7), at least 15 minutes apart: Firebase throttles repeated password sign-ins per account. On `TOO_MANY_ATTEMPTS_TRY_LATER`, stop and report.
- `utils/glassContrast.test.ts` parses `styles/glass.css` as text. Keep every colour a literal `rgba(r, g, b, a)` or `#RRGGBB`, keep each scoped selector exactly as the test spells it, keep every Clear-scoped selector paired with its Open twin in the same list, and keep the v2 blocks after every v1 block.
- A glass utility never sets `position` and never uses `::before` or `::after`. `g-surface` and `g-wash` are plain classes, never utilities.
- Never put a `bg-*`, `ring-*`, border-colour or shadow class on a glass element: the material's shorthands are emitted later and win. Accents on glass go inline (`style`). An inline `boxShadow` on a glass element replaces the material's shadow, so it restates the material's layers, starting with `var(--g-rim-inset, 0 0 #0000)` (in v2 the rim *is* a shadow).
- A structural surface (a tile, a card, a sub-panel) carries `g-surface`. A control (button, input, chip, pill), a lifted row or card, a modal, a drawer and a tooltip never does.
- Do not add `glass-interactive` to a see-through card: the hover sheen (`--g-sheen`) is still outside the contrast model (rollout spec, "Carried from the Home trial").
- Nothing imports `components/liquid-glass/engine`, `glass-lens` or `glass-layer` directly; `node scripts/check-glass-chunk.mjs` must print ok.
- Read text reaches 4.5:1 over every orb's peak in all six combinations (dark/light × Clear/Frosted/Open). Tune in this order: lower `saturate()`, then the ink, then the tint. No new colour values: use existing tokens and values already in the file.
- Pages without `data-glass-v2` must not change. Prove the v1 views with `v1-same.sh`; a `DIFFERENT` counts only if the same line differs on two reruns (batch 0 ruling).
- Never byte-compare headless shots of lens tiles (WebGL's first frame varies). Judge lens tiles from real-browser shots, sampling 20px inside the rim.
- `components/SchedulePage.tsx` has trailing spaces on many lines (`isCancelled `, `event: Event; `). Where a step names a region by its first and last lines, select it in the file; do not retype the old text from this plan.
- Comments explain a non-obvious why, never what. Create no new `.md` files except this plan.

## Decisions this plan makes

Each is reported to the user at the Task 7 review.

1. **Weekend and Results are v2; Picks waits for batch 3.** The scope sits on `RacePage`'s body, switched on for those two views. The Picks · Weekend · Results switch sits above the body and stays v1 until batch 3. In light, the field eases stronger and back as you move between Picks and the other two.
2. **Only the next-race hero bends.** It is the page's top tile (the spec's "Race next-event card"), built exactly as Home's next-race tile (`Tile glow lens`). The Results view has no lens: its tile is a results document with its own scroller (batch 1 decision 1). The modal never bends (batch 1 decision 2). This adds one lens tile to the iPhone scroll-lag item `[GLASS-25]`.
3. **The hero matches Home.** Its red gradient wash goes, and the v2 `--g-glow` ring carries "next". A cancelled next race has no glow and a red edge and tint (`Tile accent`), still dimmed.
4. **The next race's card is lifted**, as your row is in a standings list: its own `glass-dense` with a red outline and glow, kept in Open. Cancelled, completed and sprint cards carry their hue as an edge only. Those edges now render: until now they were border-colour classes on glass, which the material's shorthand overrode (the spec's dead-highlight pattern). Plain grid cards lose their silver edge for the material's hairline.
5. **Inline, the event panel is the Results page's tile.** In the Results view it becomes `glass g-surface` (Open hides it); opened over the Weekend view it stays the raised modal.
6. **Status washes go with their surface in Open.** The tint gradients inside a grid card and the event panel carry `g-wash`; Open hides them with the surface, so nothing is drawn around a former tile. They are unchanged in Clear and Frosted.
7. **The fastest-lap panel turns purple.** It was red; Fastest Lap is the purple category everywhere (`DESIGN.md`, Scoring Categories). Its panel is nested glass with the purple left edge, which Open keeps.
8. **The cancelled panel is glass with a red edge, no tint fill.** A tone tint nested in glass is modelled in batch 5 (batch 1's next-plans note); the red "!" badge keeps its own small tint.
9. **Result rows no longer fill on hover**, as in Standings (batch 1 decision 7). The position still brightens.
10. **Raw inks become tokens.** Reds become `text-tone-danger`, greens `text-tone-success`, yellows `text-category-sprint-ink`, the P1 crown `text-medal-gold`. In light they take the darker v2 inks, so they are readable for the first time. In dark, `tone-danger` is the paler `#F4BFBB` in place of red-300/400. Faded muted inks (`text-highlight-silver/70` and lower) are left alone, as in batch 1.
11. **`EventSelector` in the modal header is unchanged.** Its option rows are lifted with the admin batch, where the spec places them; its dropdown takes the v2 values from the scope.
12. **Staging cannot show results.** It serves an unscored 2027 calendar (round 1, a Sprint weekend, is next). The signed-in shots show the hero, the cards, the grid, the timetable modal and Results Pending. The podium, result table, fastest lap and cancelled states are judged in a preview mock that renders the real `SchedulePage` over a fixed calendar.

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `.superpowers/glass-v2/*` (gitignored) | `probe-points.mjs` (new, shared probes), `signed-in.mjs` and `si-contrast.sh` (fixed), `preview-shots.mjs` (new), `preview.tsx` (`?race=` mock), `b2-pages.json`, `b2-preview.json`, shots under `b2/` | 1, 7 |
| `components/ui/tokens.ts`, `utils/eventEdge.test.ts` | `EventState`, `eventState`, `EVENT_HUE`, `eventEdge` | 2 |
| `components/RacePage.tsx` | The v2 scope on the Weekend and Results body | 3 |
| `components/SchedulePage.tsx` | Hero, cards, grid, event panel, results view, inks | 3, 4, 5, 6 |
| `styles/glass.css` | The `g-wash` rule beside the Open surface rule | 4 |
| `utils/glassSweep.test.ts` | The nine `SchedulePage` allowlist entries go (90 → 81) | 4, 5 |
| `DESIGN.md` | The v2 rollout note | 7 |

---

### Task 1: Verification tools

Tracker: `[GLASS-20]`. Nothing in this task is committed: every file lives under `.superpowers/glass-v2/`, which is gitignored.

**Files:**
- Create (gitignored): `.superpowers/glass-v2/probe-points.mjs`, `.superpowers/glass-v2/preview-shots.mjs`, `.superpowers/glass-v2/b2-pages.json`, `.superpowers/glass-v2/b2-preview.json`
- Modify (gitignored): `.superpowers/glass-v2/signed-in.mjs`, `.superpowers/glass-v2/si-contrast.sh`, `.superpowers/glass-v2/preview.tsx`

**Interfaces:**
- Consumes: `sample.py` (`sample.py <png> <ink-hex> x,y …`, last line `worst N.NN:1`), `run-preview.sh <command…>` (serves the preview on :5199 while the command runs), `v1-same.sh <outdir>`.
- Produces: `probePoints` (a function for `page.evaluate`, returning `[name, "x,y x,y …"][]`); `signed-in.mjs <outdir> <pages.json>`, whose pages may now carry `"scroll": <px>`, with `result.json` `perf[]` gaining `scrolls` and `ok` false on a failed budget (`reason: "perf budget: <names>"`); `preview-shots.mjs <outdir> <cases.json>` (`PREVIEW_V2=1` for the v2 render) → `<outdir>/<case>-<theme>-<glass>.png` and `.probes`, `result.json` `{ ok, at, v2, shots[], failed[] }`; `si-contrast.sh <dir>` printing `<shot> NO-PROBES 0` for a shot with no probe and exiting 1.

The batch 1 close found four tool gaps: `si-contrast.sh` passed a shot with no probes; probes could land on tiles hidden under a modal's scrim; a perf run with zero frames passed; and `ok` ignored `perf[].pass`. This task fixes all four. Staging's calendar has no scored race, so it also adds a preview mock of the real `SchedulePage`.

- [ ] **Step 1: Shared probe points that skip covered points**

`.superpowers/glass-v2/probe-points.mjs`:

```js
// probePoints: pass to page.evaluate. Sample points in screenshot pixels (deviceScaleFactor 2). Tiles and lens
// hosts: 20px inside each corner, clear of the rounded rim (batch 0 ruling). Lifted rows and cards: 4px inside
// the left edge at mid-height. In Open a g-surface has no material, so its points read the field itself.
// A point another element covers (a modal's scrim, the header, the tab bar) is dropped, and the cap of eight
// counts only elements that kept a point: the batch 1 close sampled tiles under a scrim and missed the modal's.
export const probePoints = () => {
  const out = [];
  const add = (name, el, kind) => {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.width < 40) return false;
    const pts = kind === 'row'
      ? [[r.left + 4, (r.top + r.bottom) / 2]]
      : [[r.left + 20, r.top + 20], [r.right - 20, r.top + 20], [r.left + 20, r.bottom - 20], [r.right - 20, r.bottom - 20]];
    const seen = pts.filter(([x, y]) => y > 0 && y < innerHeight && el.contains(document.elementFromPoint(x, y)));
    if (!seen.length) return false;
    out.push([name, seen.map(([x, y]) => `${Math.round(x * 2)},${Math.round(y * 2)}`).join(' ')]);
    return true;
  };
  const take = (selector, prefix, kind) => {
    let n = 0;
    for (const el of document.querySelectorAll(selector)) if (n < 8 && add(`${prefix}-${n}`, el, kind)) n++;
  };
  take('[data-glass-host]', 'lens', 'tile');
  take('.glass-dense:not(.g-surface)', 'lifted', 'row');
  take('.g-surface:not([data-glass-host])', 'surface', 'tile');
  return out;
};
```

- [ ] **Step 2: Fix `signed-in.mjs`**

Edit the live file (it differs from the copy in the batch 1 plan; match these strings in the file). Make five replacements.

1. Below `import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';` add:

```js
import { probePoints } from './probe-points.mjs';
```

2. Replace the header's last line,

```js
// pages.json: [{ "name": "battle", "path": "/standings?view=executive", "click"?: "<button name regex>", "perf"?: true }]
```

with

```js
// pages.json: [{ "name": "battle", "path": "/standings?view=executive", "click"?: "<button name regex>", "scroll"?: <px>, "perf"?: true }]
```

3. In `load`, replace

```js
    await page.waitForTimeout(4000); // the modal's picks load, the drawer settles
  }
};
```

with

```js
    await page.waitForTimeout(4000); // the modal's picks load, the drawer settles
  }
  if (p.scroll) {
    // The wheel scrolls whatever is under the pointer; mid-screen is the page, not the fixed header.
    await page.mouse.move(195, 500);
    await page.mouse.wheel(0, p.scroll);
    await page.waitForTimeout(1500);
  }
};
```

4. Replace the whole probe block, from the comment line `// Sample points in screenshot pixels (deviceScaleFactor 2). Tiles and lens hosts: 20px inside each corner,` down to and including the `});` that closes `const probes = () => page.evaluate(() => {`, with:

```js
const probes = () => page.evaluate(probePoints);
```

5. In `perf`, replace

```js
      requestAnimationFrame(tick);
    });
    await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 650, yDistance: -1400, speed: 280, gestureSourceType: 'touch' });
    const gaps = await page.evaluate(() => window.__gaps);
    const over50 = gaps.filter((g) => g > 50).length;
    return { canvases, frames: gaps.length, over50, worstMs: Math.round(Math.max(...gaps)), pass: over50 <= 3 };
```

with

```js
      requestAnimationFrame(tick);
      window.__scrolls = 0;
      addEventListener('scroll', () => { window.__scrolls++; }, { capture: true, passive: true });
    });
    await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 650, yDistance: -1400, speed: 280, gestureSourceType: 'touch' });
    const [gaps, scrolls] = await page.evaluate(() => [window.__gaps, window.__scrolls]);
    const over50 = gaps.filter((g) => g > 50).length;
    // Too few frames, or no scroll at all, measured nothing; such a run must not pass (batch 1 close).
    const measured = gaps.length >= 30 && scrolls > 0;
    return { canvases, frames: gaps.length, scrolls, over50, worstMs: gaps.length ? Math.round(Math.max(...gaps)) : null, pass: measured && over50 <= 3 };
```

and replace

```js
  result.ok = result.failed.length === 0;
```

with

```js
  const slow = result.perf.filter((q) => !q.pass).map((q) => q.name);
  if (slow.length) result.reason = `perf budget: ${slow.join(', ')}`;
  result.ok = result.failed.length === 0 && slow.length === 0;
```

- [ ] **Step 3: Fail `si-contrast.sh` on a shot with no probes**

Replace the whole of `.superpowers/glass-v2/si-contrast.sh` with:

```bash
#!/bin/bash
# si-contrast.sh <dir>: sample every probe of every shot signed-in.mjs or preview-shots.mjs took. Dark reads
# muted #C0C0C0, light the v2 muted #424247. One line per probe; exit 1 if any worst is under 4.5:1, or if a
# shot has no probe at all (a page that never loaded, or every point covered), which proves nothing. A worst
# under about 2:1 means the point landed on text or a glyph: look at the PNG there before counting it.
set -uo pipefail
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
if ! ls "$1"/*.probes >/dev/null 2>&1; then echo "si-contrast: no .probes files in $1"; exit 1; fi
rc=0
for f in "$1"/*.probes; do
  png="${f%.probes}.png"
  ink=C0C0C0; [[ $(basename "$f") == *-light-* ]] && ink=424247
  n=0
  while read -r _ name pts; do
    [ -z "${pts:-}" ] && continue
    n=$((n + 1))
    w=$(python3 "$S/sample.py" "$png" "$ink" $pts | tail -1 | awk '{print $2}' | cut -d: -f1)
    echo "$(basename "$png" .png) $name $w"
    if awk -v w="$w" 'BEGIN { exit !(w < 4.5) }'; then rc=1; fi
  done < "$f"
  if [ "$n" -eq 0 ]; then echo "$(basename "$png" .png) NO-PROBES 0"; rc=1; fi
done
exit $rc
```

- [ ] **Step 4: The `?race=` preview mock**

In `.superpowers/glass-v2/preview.tsx`, directly above the line

```tsx
const page = q.has('nested') ? nested : q.has('banners') ? banners : home;
```

insert:

```tsx
// ?race=weekend|modal|results|cancelled (&cancelnext): the real SchedulePage over a fixed calendar, for the states
// staging's unscored 2027 calendar cannot show (results, podium, fastest lap, a cancelled race or hero). Loaded
// lazily, so the other views never fetch it and their shots stay byte-identical.
const RACE = q.get('race');
const RaceMock = React.lazy(async () => {
  const [{ default: SchedulePage }, { SeasonProvider }, { EntityClass }] = await Promise.all([
    import('./components/SchedulePage.tsx'), import('./contexts/SeasonContext.tsx'), import('./types.ts')]);
  const at = (days: number, hours = 0) => new Date(Date.now() + days * 86_400_000 + hours * 3_600_000).toISOString();
  const TEAMS = [['scarlet', 'Scarlet', '#DC2626'], ['azure', 'Azure', '#2563EB'], ['papaya', 'Papaya', '#F97316'],
    ['emerald', 'Emerald', '#059669'], ['silver', 'Silver', '#9CA3AF']] as const;
  const constructors = TEAMS.map(([id, name, color]) => ({ id, name, color, class: EntityClass.A, isActive: true }));
  const drivers = TEAMS.flatMap(([id, name]) => [1, 2].map((n) =>
    ({ id: `${id}${n}`, name: `${name} Driver ${n}`, constructorId: id, class: EntityClass.A, isActive: true })));
  const order = drivers.map((d) => d.id);
  const rotate = (n: number) => [...order.slice(n), ...order.slice(0, n)];
  const SPOTS = [['Bahrain', 'Sakhir', 'Bahrain International Circuit'], ['Saudi Arabia', 'Jeddah', 'Jeddah Corniche Circuit'],
    ['Australia', 'Melbourne', 'Albert Park Circuit'], ['Japan', 'Suzuka', 'Suzuka Circuit'],
    ['China', 'Shanghai', 'Shanghai International Circuit'], ['Miami', 'Miami Gardens', 'Miami International Autodrome'],
    ['Italy', 'Imola', 'Autodromo Enzo e Dino Ferrari'], ['Monaco', 'Monte Carlo', 'Circuit de Monaco']];
  const DAYS = [-20, -13, -6, 4, 11, 18, 25, 32];
  const events = SPOTS.map(([country, location, circuit], i) => ({
    id: `r${i + 1}`, round: i + 1, name: `${country} GP`, country, location, circuit, hasSprint: i === 2 || i === 3,
    lockAtUtc: at(DAYS[i], -24), softDeadlineUtc: at(DAYS[i], -24), raceAtUtc: at(DAYS[i]),
  }));
  const schedules = Object.fromEntries(events.map((e, i) => [e.id, {
    eventId: e.id, hasSprint: e.hasSprint, fp1: at(DAYS[i], -50), fp2: at(DAYS[i], -46), fp3: at(DAYS[i], -28),
    sprintQualifying: e.hasSprint ? at(DAYS[i], -46) : undefined, sprint: e.hasSprint ? at(DAYS[i], -28) : undefined,
    qualifying: at(DAYS[i], -24), race: at(DAYS[i]),
  }]));
  const raceResults = {
    r1: { grandPrixFinish: order, gpQualifying: rotate(1), fastestLap: 'azure1', p22Driver: null },
    r3: { grandPrixFinish: rotate(2), gpQualifying: rotate(3), sprintFinish: rotate(4), sprintQualifying: rotate(5),
      fastestLap: 'papaya2', p22Driver: null },
  };
  const season = { scoredEventIds: new Set(['r1', 'r3']), seasonId: '2027', label: '2027 season', status: 'active',
    champions: [], finalPodium: [], p22Award: [] } as never;
  const inline = RACE === 'results' || RACE === 'cancelled';
  const target = RACE === 'modal' || RACE === 'results' ? 'r3' : RACE === 'cancelled' ? 'r2' : null;
  const cancelled = new Set(['r2', ...(q.has('cancelnext') ? ['r4'] : [])]);
  return { default: () => (
    <SeasonProvider season={season}>
      <SchedulePage schedules={schedules} events={events} raceResults={raceResults} setActivePage={() => {}}
        cancelledEventIds={cancelled} allDrivers={drivers} allConstructors={constructors} initialEventId={target}
        initialViewResults={inline} detailMode={inline ? 'inline' : 'modal'} />
    </SeasonProvider>
  ) };
});
const race = <React.Suspense fallback={null}><RaceMock /></React.Suspense>;
```

Then change that `const page` line to:

```tsx
const page = RACE ? race : q.has('nested') ? nested : q.has('banners') ? banners : home;
```

Add `?race=weekend|modal|results|cancelled (&cancelnext)` to the parameter list in the file's header comment.

- [ ] **Step 5: `preview-shots.mjs`, the case list and the page list**

`.superpowers/glass-v2/preview-shots.mjs`:

```js
// preview-shots.mjs <outdir> <cases.json>: shoot the preview (served on :5199 by run-preview.sh) for every case in
// the six combinations (dark/light × clear/frosted/open), with a .probes file beside each shot, as signed-in.mjs does
// for the app. PREVIEW_V2=1 adds ?v2 (the page under PageShell glassV2); without it the page renders as v1.
// cases.json: [{ "name": "p-full", "query": "race=weekend", "click"?: ["^Full Season$"], "scroll"?: <px> }]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { probePoints } from './probe-points.mjs';
const require = createRequire(process.env.PW_FROM ?? '/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-harness/e2e/');
const { chromium } = require('playwright-core');
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [OUT, CASES] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(CASES, 'utf8'));
const V2 = process.env.PREVIEW_V2 === '1' ? '&v2' : '';

mkdirSync(OUT, { recursive: true });
const result = { ok: false, at: new Date().toISOString(), v2: V2 !== '', shots: [], failed: [] };
const browser = await chromium.launch({ executablePath: exe, headless: false });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await context.newPage();
for (const c of cases) {
  for (const theme of ['dark', 'light']) {
    for (const glass of ['clear', 'frosted', 'open']) {
      const file = `${OUT}/${c.name}-${theme}-${glass}`;
      try {
        await page.goto(`http://localhost:5199/dev-preview.html?theme=${theme}&glass=${glass}&${c.query}${V2}`, { waitUntil: 'load' });
        await page.waitForTimeout(4000); // the lazy page loads, the engine draws
        for (const name of c.click ?? []) {
          await page.getByRole('button', { name: new RegExp(name) }).first().click();
          await page.waitForTimeout(1500);
        }
        if (c.scroll) {
          await page.mouse.move(195, 500);
          await page.mouse.wheel(0, c.scroll);
          await page.waitForTimeout(1500);
        }
        await page.screenshot({ path: `${file}.png` });
        writeFileSync(`${file}.probes`, (await page.evaluate(probePoints)).map(([n, pts]) => `probe ${n} ${pts}`).join('\n') + '\n');
        result.shots.push(`${file}.png`);
      } catch (e) {
        result.failed.push({ name: `${c.name}-${theme}-${glass}`, reason: String(e).split('\n')[0] });
      }
    }
  }
}
await browser.close();
result.ok = result.failed.length === 0;
writeFileSync(`${OUT}/result.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ ok: result.ok, shots: result.shots.length, failed: result.failed }));
process.exit(result.ok ? 0 : 1);
```

`.superpowers/glass-v2/b2-preview.json`:

```json
[
  { "name": "p-weekend", "query": "race=weekend" },
  { "name": "p-cards", "query": "race=weekend", "scroll": 700 },
  { "name": "p-hero-cancelled", "query": "race=weekend&cancelnext" },
  { "name": "p-full", "query": "race=weekend", "click": ["^Full Season$"] },
  { "name": "p-modal", "query": "race=modal" },
  { "name": "p-results", "query": "race=results" },
  { "name": "p-table", "query": "race=results", "scroll": 600 },
  { "name": "p-fl", "query": "race=results", "click": ["^Fastest Lap$"] },
  { "name": "p-cancelled", "query": "race=cancelled" }
]
```

`.superpowers/glass-v2/b2-pages.json`:

```json
[
  { "name": "weekend", "path": "/race?view=weekend", "perf": true },
  { "name": "cards", "path": "/race?view=weekend", "scroll": 700 },
  { "name": "full", "path": "/race?view=weekend", "click": "^Full Season$" },
  { "name": "event", "path": "/race?view=weekend", "click": "^View Details$" },
  { "name": "results", "path": "/race?view=results" },
  { "name": "picks", "path": "/race?view=picks" }
]
```

`"^View Details$"` is the hero's link into the timetable modal; `"^Full Season$"` is the Upcoming · Full Season toggle. `picks` is the unconverted view, shot to show it stayed v1.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
node --check $S/probe-points.mjs && node --check $S/signed-in.mjs && node --check $S/preview-shots.mjs && bash -n $S/si-contrast.sh \
  && node -e "for (const f of ['b2-pages','b2-preview']) JSON.parse(require('fs').readFileSync('$S/'+f+'.json','utf8'))" && echo tools-ok
```

Expected: `tools-ok`. Do not run `signed-in.mjs` now: the batch's sign-ins are spent in Task 7.

- [ ] **Step 6: Prove the zero-probe failure**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2; T=$(mktemp -d)
$S/si-contrast.sh "$T"; echo "empty dir exit $?"
cp $S/b1/si/standings-dark-clear.png "$T/x-dark-clear.png"; : > "$T/x-dark-clear.probes"
$S/si-contrast.sh "$T"; echo "no-probe exit $?"
rm -rf "$T"
```

Expected: `si-contrast: no .probes files in …`, `empty dir exit 1`, then `x-dark-clear NO-PROBES 0`, `no-probe exit 1`.

- [ ] **Step 7: The before set, which also proves the mock**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
$S/run-preview.sh node $S/preview-shots.mjs $S/b2/before $S/b2-preview.json
```

Expected: `{"ok":true,"shots":54,"failed":[]}`. Open `b2/before/p-weekend-dark-clear.png`, `p-full-dark-clear.png`, `p-modal-dark-clear.png`, `p-results-dark-clear.png`, `p-fl-dark-clear.png` and `p-cancelled-dark-clear.png` (Read tool). They must show, in order: the Japan GP hero marked Next and Sprint; the season grid; the Australia GP modal on Race Results over a dimmed page; the inline Australia results with a podium; the fastest-lap panel naming Papaya Driver 2; and the Saudi Arabia "Event Cancelled" panel. If a shot is blank or shows Home, the mock failed: read `$S/vite.log`, fix `preview.tsx`, rerun. Then check that the scrim filter worked:

```bash
cat .superpowers/glass-v2/b2/before/p-modal-dark-clear.probes
```

Expected: at least one `probe surface-…` line, and none whose points fall outside the modal box seen in the PNG.

- [ ] **Step 8: Confirm the baseline**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
.superpowers/glass-v2/v1-same.sh b2/t1; git status --short
```

Expected: the typecheck passes, `# fail 0`, `90` allowlist entries, eight `identical` lines (the `?race` mock must not touch the v1 views), and `git status` showing only `?? dev-preview.html` and `?? dev-preview.tsx` (or nothing). If `v1-same.sh` reports `DIFFERENT`, rerun it once (`b2/t1b`); only a line that differs twice counts, and then stop and report.

---

### Task 2: `eventEdge`, the event card's edge

Tracker: `[GLASS-20]`.

**Files:**
- Modify: `components/ui/tokens.ts` (after `alphaOf`)
- Create: `utils/eventEdge.test.ts`

**Interfaces:**
- Consumes: `alphaOf(color: string, alpha: number): string` (`tokens.ts`), `CSSProperties` (already imported there).
- Produces: `type EventState = 'cancelled' | 'completed' | 'next' | 'sprint' | 'plain'`; `eventState(e: { isCancelled?: boolean; isCompleted?: boolean; isNext?: boolean; hasSprint?: boolean }): EventState`; `EVENT_HUE: Readonly<Record<EventState, string>>`; `eventEdge(state: EventState): { lit: boolean; style?: CSSProperties }`. Tasks 3–5 use all four.

`SchedulePage` ranks an event's status in three places with three copies of the same ladder, and two of them put the border colour in a class, which the material overrides. One helper replaces the ladders and paints the edge inline, as `standingsRow` does.

- [ ] **Step 1: Write the failing test**

`utils/eventEdge.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_HUE, alphaOf, eventEdge, eventState } from '../components/ui/tokens.ts';

const MATERIAL = 'var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec)';
const RED = 'var(--color-primary-red)';

test('an event ranks cancelled, then completed, then next, then sprint', () => {
  assert.equal(eventState({ isCancelled: true, isCompleted: true, isNext: true, hasSprint: true }), 'cancelled');
  assert.equal(eventState({ isCompleted: true, isNext: true, hasSprint: true }), 'completed');
  assert.equal(eventState({ isNext: true, hasSprint: true }), 'next');
  assert.equal(eventState({ hasSprint: true }), 'sprint');
  assert.equal(eventState({}), 'plain');
});

test('the next race is lifted, with a red outline and glow over the restated material layers', () => {
  const { lit, style } = eventEdge('next');
  assert.equal(lit, true);
  assert.equal(EVENT_HUE.next, RED);
  assert.equal(style?.borderColor, alphaOf(RED, 0.6));
  assert.equal(style?.boxShadow, `${MATERIAL}, var(--g-lift), 0 0 20px ${alphaOf(RED, 0.25)}`);
});

test('cancelled, completed and sprint cards carry their hue as an edge only, never a fill', () => {
  assert.equal(EVENT_HUE.cancelled, 'var(--color-status-live)');
  assert.equal(EVENT_HUE.completed, 'var(--color-status-done)');
  assert.equal(EVENT_HUE.sprint, 'var(--color-category-sprint)');
  for (const state of ['cancelled', 'completed', 'sprint'] as const) {
    assert.deepEqual(eventEdge(state), { lit: false, style: { borderColor: alphaOf(EVENT_HUE[state], 0.4) } });
  }
});

test('a plain card keeps the material untouched', () => {
  assert.deepEqual(eventEdge('plain'), { lit: false });
});
```

- [ ] **Step 2: Run it to see it fail**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
node --experimental-transform-types --no-warnings --test utils/eventEdge.test.ts 2>&1 | tail -5
```

Expected: FAIL, with a SyntaxError that `tokens.ts` does not provide an export named `EVENT_HUE`.

- [ ] **Step 3: Implement it**

In `components/ui/tokens.ts`, directly below the `alphaOf` definition (the line ending `` `color-mix(in oklab, ${color} ${Math.round(alpha * 100)}%, transparent)`; ``), add:

```ts

/** Where an event stands, in the order the schedule has always ranked it. */
export type EventState = 'cancelled' | 'completed' | 'next' | 'sprint' | 'plain';

export const eventState = (e: {
  isCancelled?: boolean; isCompleted?: boolean; isNext?: boolean; hasSprint?: boolean;
}): EventState =>
  e.isCancelled ? 'cancelled' : e.isCompleted ? 'completed' : e.isNext ? 'next' : e.hasSprint ? 'sprint' : 'plain';

export const EVENT_HUE: Readonly<Record<EventState, string>> = {
  cancelled: 'var(--color-status-live)',
  completed: 'var(--color-status-done)',
  next: 'var(--color-primary-red)',
  sprint: 'var(--color-category-sprint)',
  plain: 'var(--color-highlight-silver)',
};

/**
 * The edge of an event card. The next race is lifted, as your row is in a standings list: its own glass-dense
 * (never a g-surface, so Open keeps it) with a red outline and glow over the restated material layers. Other
 * states carry their hue as an inline edge, because a border class loses to the material's shorthand.
 */
export const eventEdge = (state: EventState): { lit: boolean; style?: CSSProperties } => {
  const hue = EVENT_HUE[state];
  if (state === 'next') {
    return { lit: true, style: {
      borderColor: alphaOf(hue, 0.6),
      boxShadow: `var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-lift), 0 0 20px ${alphaOf(hue, 0.25)}`,
    } };
  }
  if (state === 'plain') return { lit: false };
  return { lit: false, style: { borderColor: alphaOf(hue, 0.4) } };
};
```

- [ ] **Step 4: Run it to see it pass, then everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
node --experimental-transform-types --no-warnings --test utils/eventEdge.test.ts 2>&1 | grep -E "^# (pass|fail)"
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)"
```

Expected: `# pass 4`, `# fail 0`; then the typecheck passes and `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add components/ui/tokens.ts utils/eventEdge.test.ts
git commit -F - <<'EOF'
feat(ui): eventEdge, one ladder for an event card's status edge

Refs: [GLASS-20]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 3: The Weekend view: scope, hero and the Next 5 Rounds cards

Tracker: `[GLASS-20]`.

**Files:**
- Modify: `components/RacePage.tsx`
- Modify: `components/SchedulePage.tsx` (imports, the concluded tile, `NextRaceHero`, `CompactEventCard`)

**Interfaces:**
- Consumes: `PageShell` (`glassV2`, `bare`, `className`), `Tile` (`glow`, `lens`, `accent`, `padding`, `className`), `eventEdge`, `eventState` (Task 2).
- Produces: `data-glass-v2` on the Race body for `view !== 'picks'`. Every surface below it is a `g-surface` or a lifted card.

- [ ] **Step 1: The scope**

In `components/RacePage.tsx`, change

```tsx
import { SegmentedControl, type Segment } from './ui/index.ts';
```

to

```tsx
import { SegmentedControl, PageShell, type Segment } from './ui/index.ts';
```

and replace

```tsx
      <div className="flex-1 min-h-0 flex flex-col">
        {body}
      </div>
```

with

```tsx
      {/* Weekend and Results are glass v2; Picks converts with batch 3 ([GLASS-21]). The event modal renders
          inside the body, so it follows the scope. */}
      <PageShell glassV2={view !== 'picks'} bare className="flex-1 min-h-0 flex flex-col">
        {body}
      </PageShell>
```

- [ ] **Step 2: Imports and the concluded tile**

In `components/SchedulePage.tsx`, change

```tsx
import { alphaOf } from './ui/tokens.ts';
```

to

```tsx
import { alphaOf, eventEdge, eventState } from './ui/tokens.ts';
import { Tile } from './ui/Tile.tsx';
```

and change

```tsx
                                <div className="glass rounded-3xl p-8 text-center mb-6 opacity-60">
```

to

```tsx
                                <div className="glass g-surface rounded-3xl p-8 text-center mb-6 opacity-60">
```

- [ ] **Step 3: The hero is Home's tile**

Replace the region from the line `const NextRaceHero: React.FC<{ ` through the `};` that closes it (the line before `const EventDetailsModal: React.FC<{ `) with:

```tsx
const NextRaceHero: React.FC<{
    event: Event;
    schedule?: EventSchedule;
    isCancelled?: boolean;
    hasResults?: boolean;
    onOpenModal: (view: 'timetable' | 'results') => void;
}> = ({ event, schedule, isCancelled, hasResults, onOpenModal }) => {
    const raceRaw = schedule?.race || event.lockAtUtc;
    // The page's top tile, built as Home's next-race tile is: the v2 glow ring says "next", so no wash.
    return (
        <Tile glow={!isCancelled} lens accent={isCancelled ? '#EF4444' : undefined} padding="none"
            className={`relative overflow-hidden ${isCancelled ? 'opacity-80' : ''}`}>
            {isCancelled && (
                <div className="absolute top-4 right-4 bg-red-600 text-on-primary px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider z-20 shadow-[0_0_10px_rgba(239,68,68,0.4)]">
                    Cancelled
                </div>
            )}
            <div className="relative z-10 p-5 md:p-8 flex flex-col md:flex-row gap-6 md:gap-8">
                <div className="flex-1">
                    <div className="flex items-center gap-2 mb-4 flex-wrap">
                        <span className="glass-pill text-highlight-silver text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                            Round {event.round}
                        </span>
                        <div className="inline-flex items-center gap-1.5 bg-primary-red/20 border border-primary-red/60 text-red-300 text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-[0_0_12px_rgba(218,41,28,0.3)]">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse"></span>
                            <span>Next Grand Prix</span>
                        </div>
                        {event.hasSprint && (
                            <div className="inline-flex items-center gap-1 bg-yellow-500/15 border border-yellow-500/40 text-yellow-400 text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-[0_0_8px_rgba(234,179,8,0.2)]">
                                <SprintIcon className="w-3.5 h-3.5 text-yellow-500" />
                                <span>Sprint Weekend</span>
                            </div>
                        )}
                        {hasResults && (
                            <div className="inline-flex items-center gap-1 bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-[0_0_8px_rgba(16,185,129,0.3)]">
                                <CheckeredFlagIcon className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Results In</span>
                            </div>
                        )}
                    </div>
                    <h2 className="text-3xl md:text-5xl font-black text-pure-white mb-2 leading-none">{event.name}</h2>
                    <div className="flex flex-col gap-1 mb-6">
                        <div className="flex items-center gap-2 text-lg md:text-xl text-highlight-silver">
                            <span className="font-bold text-pure-white">{event.country}</span>
                            <span className="text-highlight-silver/80">, {event.location}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs md:text-sm font-bold text-highlight-silver/70 mt-1">
                            <CircuitRoute eventId={event.id} className="w-5 h-5 text-highlight-silver" />
                            {event.circuit}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <div className="glass g-surface p-4 rounded-2xl" style={{ borderColor: 'rgba(218, 41, 28, 0.3)' }}>
                            <p className="text-xs text-red-400 font-black uppercase tracking-widest mb-1">Lights Out</p>
                            <p className="text-xl md:text-2xl font-bold text-pure-white">
                                {formatSessionDate(raceRaw)} <span className="text-red-400 mx-1.5">•</span> {formatSessionTime(raceRaw)}
                            </p>
                        </div>

                        {hasResults && (
                            <button
                                onClick={() => onOpenModal('results')}
                                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-on-primary font-black text-xs uppercase tracking-wider px-5 py-4 rounded-xl shadow-lg border border-emerald-400/40 transition-all hover:scale-105"
                            >
                                <CheckeredFlagIcon className="w-4 h-4 text-pure-white" />
                                <span>View Race Results</span>
                            </button>
                        )}
                    </div>
                </div>

                <div className="flex-1 glass g-surface rounded-2xl p-5">
                    <h3 className="text-xs md:text-sm font-bold text-pure-white uppercase tracking-wider mb-4 border-b border-pure-white/10 pb-2 flex items-center justify-between">
                        <span className="flex items-center gap-2">
                            <CalendarIcon className="w-4 h-4 text-red-400" />
                            Session Timetable
                        </span>
                        <button
                            onClick={() => onOpenModal('timetable')}
                            className="text-[10px] text-red-300 hover:text-pure-white font-bold uppercase tracking-wider underline"
                        >
                            View Details
                        </button>
                    </h3>
                    <div className="space-y-3">
                        {!event.hasSprint ? (
                            <>
                                <SessionRow label="Practice 1" time={schedule?.fp1} />
                                <SessionRow label="Practice 2" time={schedule?.fp2} />
                                <SessionRow label="Practice 3" time={schedule?.fp3} />
                                <SessionRow label="Qualifying" time={schedule?.qualifying} highlight />
                            </>
                        ) : (
                            <>
                                <SessionRow label="Practice 1" time={schedule?.fp1} />
                                <SessionRow label="Sprint Quali" time={schedule?.sprintQualifying} />
                                <SessionRow label="Sprint" time={schedule?.sprint} highlight accentColor="var(--color-category-sprint)" />
                                <SessionRow label="Qualifying" time={schedule?.qualifying} highlight />
                            </>
                        )}
                        <SessionRow label="Grand Prix" time={raceRaw} isRace accentColor="var(--color-primary-red)" />
                    </div>
                </div>
            </div>
        </Tile>
    );
};
```

What changed, for the reviewer: the root is `Tile` (it brings `g-surface`, the lens, the glow ring and the cancelled red edge and tint); the `absolute inset-0 bg-gradient-to-r from-primary-red/20 …` wash is gone; the two inner panels are `glass g-surface rounded-2xl`. The raw inks stay until Task 6.

- [ ] **Step 4: The Next 5 Rounds cards**

In `CompactEventCard`, replace the region from the line `    const raceRaw = schedule?.race || event.lockAtUtc;` (the one inside `CompactEventCard`, directly above `    return (` and `        <button `) through the line `        >` that closes the button's opening tag, with:

```tsx
    const raceRaw = schedule?.race || event.lockAtUtc;
    const { lit, style } = eventEdge(eventState({ isCancelled, isCompleted, isNext, hasSprint: event.hasSprint }));
    return (
        <button
            onClick={onClick}
            className={`w-full text-left flex flex-col p-4 rounded-3xl ${lit ? 'glass-dense' : 'glass g-surface'} transition-all h-full justify-between group hover:scale-[1.02] ${isCancelled ? 'opacity-75' : ''}`}
            style={style}
        >
```

- [ ] **Step 5: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && node scripts/check-glass-chunk.mjs
grep -n "var(--g-spec)" components/SchedulePage.tsx | grep -v "g-rim-inset"
```

Expected: the typecheck passes, `# fail 0`, `check-glass-chunk: ok`; the grep prints exactly one line, the modal's `glow` helper, which Task 5 fixes.

- [ ] **Step 6: Commit**

```bash
git add components/RacePage.tsx components/SchedulePage.tsx
git commit -F - <<'EOF'
feat(ui): Race Weekend on glass v2; Home's bending hero, the next race's card lifted

Refs: [GLASS-20]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 4: The Full Season grid and `g-wash`

Tracker: `[GLASS-20]`.

**Files:**
- Modify: `styles/glass.css` (beside the Open surface rule)
- Modify: `components/SchedulePage.tsx` (imports, the grid tile, `EventGridCard`)
- Modify: `utils/glassSweep.test.ts` (four entries out)

**Interfaces:**
- Consumes: `eventEdge`, `eventState`, `EVENT_HUE` (Task 2).
- Produces: the plain class `g-wash` (a decorative wash inside a surface; Open hides it with the surface). Task 5 uses it.

- [ ] **Step 1: The `g-wash` rule**

In `styles/glass.css`, directly below

```css
:root[data-glass="open"] [data-glass-v2] .g-surface:not(.border-l-4) {
  border-left-color: transparent !important;
}
```

add

```css
/* A decorative wash painted inside a surface (an event card's status tint) goes with it: in Open nothing is
   drawn where a tile was. */
:root[data-glass="open"] [data-glass-v2] .g-surface .g-wash { display: none; }
```

- [ ] **Step 2: The grid tile and its cards**

In `components/SchedulePage.tsx`, change the tokens import to

```tsx
import { alphaOf, eventEdge, eventState, EVENT_HUE } from './ui/tokens.ts';
```

change

```tsx
                        <div className="glass-dense rounded-3xl p-3 md:p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
```

to

```tsx
                        <div className="glass-dense g-surface rounded-3xl p-3 md:p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
```

and in `EventGridCard`, replace the region from its line `    const accentColor = isCancelled ` (the one directly below `}> = ({ event, schedule, isNext, onClick, isCompleted, isCancelled, hasResults, onViewResults }) => {`) through the line holding `<div className="absolute inset-0 z-0 opacity-10" style={{ background: …` with:

```tsx
    const state = eventState({ isCancelled, isCompleted, isNext, hasSprint: event.hasSprint });
    const accentColor = EVENT_HUE[state];
    const { lit, style } = eventEdge(state);

    const qualiTime = event.hasSprint ? (schedule?.sprintQualifying || schedule?.qualifying) : schedule?.qualifying;
    const qualiLabel = event.hasSprint ? "Sprint Quali" : "Qualifying";

    return (
        <button
            onClick={onClick}
            className={`w-full text-left relative overflow-hidden rounded-2xl transition-all hover:scale-[1.02] flex flex-col h-full min-h-[180px] ${
                lit ? 'glass-dense' : 'glass g-surface'
            } ${isCancelled ? 'opacity-85' : ''}`}
            style={style}
        >
            <div className="g-wash absolute inset-0 z-0 opacity-10" style={{ background: `linear-gradient(135deg, ${accentColor} 0%, transparent 75%)` }} />
```

The card is now one radius step under its grid tile (`rounded-2xl` in `rounded-3xl`), with no `bg-pure-white/5` and no border-colour classes.

- [ ] **Step 3: Drop the four fixed entries**

In `utils/glassSweep.test.ts`, delete these four lines:

```ts
  ["components/SchedulePage.tsx","? 'bg-pure-white/5 border-red-500/40 opacity-85'"],
  ["components/SchedulePage.tsx","? 'bg-pure-white/5 border-emerald-500/30'"],
  ["components/SchedulePage.tsx","? 'bg-pure-white/5 border-primary-red/60 shadow-[0_0_20px_rgba(218,41,28,0.2)]'"],
  ["components/SchedulePage.tsx",": 'bg-pure-white/5'"],
```

- [ ] **Step 4: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts
```

Expected: the typecheck passes, `# fail 0`, `86`.

- [ ] **Step 5: Commit**

```bash
git add styles/glass.css components/SchedulePage.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): Full Season grid on glass v2; status edges render, washes go in Open

Refs: [GLASS-20]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 5: The event panel and the results view

Tracker: `[GLASS-20]`.

**Files:**
- Modify: `components/SchedulePage.tsx` (imports, `EventDetailsModal`, `EventResultsView`, `Podium`, `ResultTable`, `FastestLapDisplay`)
- Modify: `utils/glassSweep.test.ts` (five entries out)

**Interfaces:**
- Consumes: `eventEdge`, `eventState`, `EVENT_HUE` (Task 2), `g-wash` (Task 4), `CATEGORY_THEME` (`tokens.ts`).
- Produces: nothing new.

- [ ] **Step 1: Imports**

Change the tokens import to

```tsx
import { alphaOf, CATEGORY_THEME, eventEdge, eventState, EVENT_HUE } from './ui/tokens.ts';
```

- [ ] **Step 2: The panel's hue and shadow**

In `EventDetailsModal`, replace its `accentColor` ladder (the seven lines from `    const accentColor = isCancelled ` to `                : (event.hasSprint ? 'var(--color-category-sprint)' : 'var(--color-highlight-silver)');`, directly above the `// Inline, like Tile's tone borders` comment) with

```tsx
    const accentColor = EVENT_HUE[eventState({ isCancelled, isCompleted, isNext, hasSprint: event.hasSprint })];
```

and replace

```tsx
    // Inline, like Tile's tone borders: a border class only ties with the material's own border.
    const glow = (rgb: string, a: number, blur = 30) =>
        `inset 0 1px 0 var(--g-spec), 0 30px 60px -20px rgba(0, 0, 0, 0.6), 0 0 ${blur}px rgba(${rgb}, ${a})`;
```

with

```tsx
    // Inline, like Tile's tone borders: a border class only ties with the material's own border. An inline shadow
    // replaces the material's, so it restates the rim first: in v2 the rim is drawn as a shadow.
    const glow = (rgb: string, a: number, blur = 30) =>
        `var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), 0 30px 60px -20px rgba(0, 0, 0, 0.6), 0 0 ${blur}px rgba(${rgb}, ${a})`;
```

- [ ] **Step 3: The panel's material by mode, and its wash**

Replace

```tsx
    const body = (
        <div
            className={`w-full max-w-4xl relative overflow-hidden glass-raised rounded-3xl flex flex-col ${
                inline ? 'mx-auto' : 'animate-scale-in max-h-[90vh]'
            } ${isCancelled ? 'opacity-95' : ''}`}
```

with

```tsx
    // Inline, the panel is the Results page's own tile, which Open hides; over the Weekend view it is a modal.
    const body = (
        <div
            className={`w-full max-w-4xl relative overflow-hidden rounded-3xl flex flex-col ${
                inline ? 'glass g-surface mx-auto' : 'glass-raised animate-scale-in max-h-[90vh]'
            } ${isCancelled ? 'opacity-95' : ''}`}
```

and change

```tsx
                    <div className={`absolute inset-0 bg-gradient-to-br ${gradientClass} via-transparent to-transparent pointer-events-none h-48`}></div>
```

to

```tsx
                    <div className={`g-wash absolute inset-0 bg-gradient-to-br ${gradientClass} via-transparent to-transparent pointer-events-none h-48`}></div>
```

- [ ] **Step 4: The view switch and the timetable panels**

Change

```tsx
                                    ? 'bg-pure-white/10 text-pure-white shadow-md border border-pure-white/20'
```

to

```tsx
                                    ? 'glass-lens text-pure-white'
```

change

```tsx
                                <div className="flex-1 glass p-6 rounded-3xl flex flex-col items-center justify-center text-center" style={{ borderColor: alphaOf(accentColor, 0.25) }}>
```

to

```tsx
                                <div className="flex-1 glass g-surface p-6 rounded-2xl flex flex-col items-center justify-center text-center" style={{ borderColor: alphaOf(accentColor, 0.25) }}>
```

and change

```tsx
                                <div className="flex-1 glass rounded-3xl p-5 md:p-6">
```

to

```tsx
                                <div className="flex-1 glass g-surface rounded-2xl p-5 md:p-6">
```

- [ ] **Step 5: The results view**

In `EventResultsView`, change

```tsx
            <div className="flex flex-col items-center justify-center py-12 text-center p-6 bg-black/30 rounded-xl border border-red-500/20">
```

to

```tsx
            <div className="flex flex-col items-center justify-center py-12 text-center p-6 glass g-surface rounded-2xl" style={eventEdge('cancelled').style}>
```

change

```tsx
            <div className="flex flex-col items-center justify-center py-16 text-center p-6 glass rounded-3xl">
```

to

```tsx
            <div className="flex flex-col items-center justify-center py-16 text-center p-6 glass g-surface rounded-2xl">
```

change

```tsx
        <div className="flex flex-col w-full glass-dense rounded-3xl overflow-hidden">
```

to

```tsx
        <div className="flex flex-col w-full glass-dense g-surface rounded-2xl overflow-hidden">
```

change

```tsx
            <div className="flex bg-pure-white/5 border-b border-pure-white/10 px-2 gap-1 overflow-x-auto no-scrollbar">
```

to

```tsx
            <div className="flex border-b border-pure-white/10 px-2 gap-1 overflow-x-auto no-scrollbar">
```

and change

```tsx
            <div className="bg-black/20 overflow-y-auto max-h-[50vh] custom-scrollbar relative">
```

to

```tsx
            <div className="overflow-y-auto max-h-[50vh] custom-scrollbar relative">
```

- [ ] **Step 6: Rows, the crown and the fastest-lap panel**

In `ResultTable`, change

```tsx
                                    <tr key={index} className="hover:bg-pure-white/5 transition-colors group">
```

to

```tsx
                                    <tr key={index} className="group">
```

In `Podium`, change

```tsx
                            <div className="text-yellow-400 mb-0.5 drop-shadow-md">
```

to

```tsx
                            <div className="text-medal-gold mb-0.5 drop-shadow-md">
```

In `FastestLapDisplay`, replace

```tsx
            <div className="flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-red-950/20 to-transparent rounded-xl border border-primary-red/10">
                <div className="w-16 h-16 bg-primary-red/20 rounded-full flex items-center justify-center mb-3 ring-1 ring-primary-red/50 shadow-[0_0_25px_rgba(218,41,28,0.2)]">
                     <FastestLapIcon className="w-8 h-8 text-red-400" />
```

with

```tsx
            {/* Fastest Lap is the purple category everywhere (DESIGN.md, Scoring Categories). */}
            <div className="flex flex-col items-center justify-center p-6 text-center glass g-surface rounded-xl border-l-4"
                style={{ borderLeftColor: CATEGORY_THEME.fl.css }}>
                <div className="w-16 h-16 bg-category-fl/20 rounded-full flex items-center justify-center mb-3 ring-1 ring-category-fl/50">
                     <FastestLapIcon className={`w-8 h-8 ${CATEGORY_THEME.fl.text}`} />
```

The panel is nested three deep (modal or page tile → results panel → this), one radius step under the results panel. `border-l-4` keeps its purple edge in Open, as an `accentEdge` tile does.

- [ ] **Step 7: Drop the five fixed entries**

In `utils/glassSweep.test.ts`, delete these five lines:

```ts
  ["components/SchedulePage.tsx","? 'bg-pure-white/10 text-pure-white shadow-md border border-pure-white/20'"],
  ["components/SchedulePage.tsx","<div className=\"flex flex-col items-center justify-center py-12 text-center p-6 bg-black/30 rounded-"],
  ["components/SchedulePage.tsx","<div className=\"flex bg-pure-white/5 border-b border-pure-white/10 px-2 gap-1 overflow-x-auto no-scr"],
  ["components/SchedulePage.tsx","<div className=\"bg-black/20 overflow-y-auto max-h-[50vh] custom-scrollbar relative\">"],
  ["components/SchedulePage.tsx","<tr key={index} className=\"hover:bg-pure-white/5 transition-colors group\">"],
```

- [ ] **Step 8: Run everything**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && grep -c '^  \["' utils/glassSweep.test.ts && grep -c '"components/SchedulePage.tsx"' utils/glassSweep.test.ts
grep -n "var(--g-spec)" components/SchedulePage.tsx | grep -v "g-rim-inset"
```

Expected: the typecheck passes, `# fail 0`, `81`, `0`, and the last grep prints nothing.

- [ ] **Step 9: Commit**

```bash
git add components/SchedulePage.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): event panel and results on glass v2; fastest lap turns purple

Refs: [GLASS-20]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 6: Race inks follow the theme

Tracker: `[GLASS-20]`.

**Files:**
- Modify: `components/SchedulePage.tsx`

**Interfaces:**
- Consumes: the tone and category ink tokens (`text-tone-danger`, `text-tone-success`, `text-category-sprint-ink`), which the v2 scope darkens in light.
- Produces: no raw coloured text ink left in `SchedulePage`.

Raw Tailwind inks never change with the theme, so in light they sit at about 2–3:1 on v2 glass. Batch 1 moved its own raw inks to tokens the same way (`text-green-400` → `text-tone-success`).

- [ ] **Step 1: Swap them**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
sed -i '' -E 's/text-red-(300|400|500)/text-tone-danger/g; s/text-emerald-(300|400)/text-tone-success/g; s/text-yellow-(400|500)/text-category-sprint-ink/g' components/SchedulePage.tsx
grep -nE '(^|[^-])text-(red|emerald|yellow|green|amber|orange|purple|blue|indigo)-[0-9]' components/SchedulePage.tsx
```

Expected: the grep prints nothing. Fills (`bg-red-400`, `bg-emerald-600`, …) and borders are untouched: they are chip and badge tints and solid buttons, not read text.

- [ ] **Step 2: Run everything**

```bash
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)"
```

Expected: the typecheck passes, `# fail 0`.

- [ ] **Step 3: Commit**

```bash
git add components/SchedulePage.tsx
git commit -F - <<'EOF'
fix(ui): Race inks follow the theme's tone and category tokens

Refs: [GLASS-20]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 7: Batch close: the preview, the real pages, the budget, the design note and the user's review

Tracker: `[GLASS-20]`.

**Files:**
- Create (gitignored): shots under `.superpowers/glass-v2/b2/after/`, `b2/si/` (and `b2/si2/` if a second run is needed)
- Modify: `DESIGN.md` (the `### v2 rollout` note)

**Interfaces:**
- Consumes: everything above; the Task 1 tools.
- Produces: one docs commit, then a stop for the user's review. No merge.

- [ ] **Step 1: The whole suite**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/lint.sh && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs && git status --short
```

Expected: the typecheck passes, `# fail 0`, `built in`, `check-glass-chunk: ok`, and `git status` showing nothing but `dev-preview.*`.

- [ ] **Step 2: The preview, after**

```bash
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh node $S/preview-shots.mjs $S/b2/after $S/b2-preview.json
$S/si-contrast.sh $S/b2/after | tee $S/b2/after-contrast.txt | awk '$3 < 4.5'
```

Expected: `{"ok":true,"shots":54,"failed":[]}`, then no line printed, or only lines whose worst is under about 2:1 (a point on text: look at it in the PNG and note it). A `NO-PROBES` line is a failure of the shot, not of the page: open that PNG and find out why before going on.

- [ ] **Step 3: Look at the preview**

Open these (Read tool), each beside its `b2/before/` twin:

| Shot | Must show |
|---|---|
| `p-weekend-*` (all six) | The hero as Home's next-race tile: red glow ring, no red wash, bending in dark and light Clear, flat in Frosted, gone in Open with its two inner panels; inks dark and readable in light |
| `p-hero-cancelled-dark-clear`, `-light-clear` | The dimmed hero with a red edge and the Cancelled badge, no glow |
| `p-cards-*` (dark Clear, light Open) | The Japan card lifted with a red outline and glow, kept in Open; the other four glass in Clear and gone in Open; the sprint card with a yellow edge |
| `p-full-*` (all six) | The grid tile with cards one radius step smaller; Bahrain and Australia with green edges, Saudi Arabia red and dimmed, Japan lifted; washes in Clear and Frosted, none in Open |
| `p-modal-dark-clear`, `-light-open` | The raised modal kept in Open, its glow with the rim; Session Timetable vs Race Results with the active option a glass highlight |
| `p-results-*`, `p-table-*` (all six) | The inline Australia panel as the page's tile (gone in Open); podium team colours, gold crown; result rows on hairlines with no grey band behind the tabs or the table |
| `p-fl-dark-clear`, `-light-clear`, `-light-open` | The fastest-lap panel purple, with its left edge kept in Open |
| `p-cancelled-dark-clear`, `-light-open` | The cancelled panel as glass with a red edge (gone in Open) |

- [ ] **Step 4: The signed-in run (sign-in 1 of 2)**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-in.mjs $S/b2/si $S/b2-pages.json; kill $APP
date -u +%FT%TZ > $S/b2/si/signed-in-at.txt
```

Expected: one JSON line with `"ok":true`, `"shots":36`, one `perf` entry, and `blocked` holding only `WRITE …` entries (check `$S/b2/si/result.json`). If it ends otherwise, do not retry in a loop:
- exit 2 (`lacks E2E_MEMBER_EMAIL…`): report and stop.
- `reason` naming `TOO_MANY_ATTEMPTS_TRY_LATER`: report and stop; the user decides when to try again.
- any `FORBIDDEN` entry: stop at once and report it. Something in the local app reached for production.
- `reason: "perf budget: weekend"`: go on; Step 7 deals with it.
- a `failed` entry naming a click (`full` or `event`): the button's name changed. Fix the regex in `b2-pages.json`, and wait out the 15 minutes before the second run.

- [ ] **Step 5: Look at the real pages**

Open these shots. If one shows the sign-in screen, a spinner or a blank page, the run did not reach that page: record it and carry it into Step 8's second run.

| Shot | Must show |
|---|---|
| `weekend-*` (all six) | The Bahrain hero (round 1, Next Grand Prix, Sprint Weekend) as in `p-weekend`; the switch above it still v1 |
| `cards-*` (dark Clear, light Open) | The Bahrain card lifted; the others glass, gone in Open |
| `full-*` (dark Clear, light Open) | The 2027 grid, Bahrain lifted |
| `event-dark-clear`, `event-light-open` | The timetable modal over the dimmed page, both timetable panels nested glass |
| `results-*` (all six) | The inline panel with Results Pending as nested glass |
| `picks-dark-clear`, `picks-light-clear` | The Picks view unchanged from v1 |

- [ ] **Step 6: Contrast on the real pages**

```bash
S=.superpowers/glass-v2
$S/si-contrast.sh $S/b2/si | tee $S/b2/si-contrast.txt | awk '$3 < 4.5'
```

Expected as in Step 2. A real failure (a surface or field under 4.5:1 for muted ink) is tuned in the global order (lower `saturate()`, then the ink, then the tint), only for this page and never Home's values, and re-checked by the second run. `picks-*` lines are the v1 page: report any failure there, do not tune it.

If `lint.sh` with the preview present and `npm run lint` without it ever disagree, trust `npm run lint` and tell the user.

- [ ] **Step 7: The frame-rate budget**

```bash
node -e "const r=require('./.superpowers/glass-v2/b2/si/result.json');for(const p of r.perf)console.log(p.name,p.canvases,p.frames,p.scrolls,p.over50,p.worstMs,p.pass?'PASS':'FAIL')"
```

Expected: one line, `weekend`, with `canvases` at least 1, `frames` at least 30, `scrolls` above 0, and `PASS`. The hero is the page's top tile and keeps its lens whatever this says (rollout spec, section 3); a `FAIL` is reported to the user with its figures, not capped.

- [ ] **Step 8: The second run, only if needed (sign-in 2 of 2)**

Run it only if Steps 5–7 changed code or left a page unshot. Wait until 15 minutes have passed since `b2/si/signed-in-at.txt`. Write `.superpowers/glass-v2/b2-pages-2.json` holding only the pages to reshoot (same entries as `b2-pages.json`), and run Step 4's commands with `$S/b2/si2 $S/b2-pages-2.json`. The same stop rules apply. Repeat Steps 5–7 on `b2/si2`.

- [ ] **Step 9: v1 still the same**

```bash
.superpowers/glass-v2/v1-same.sh b2/close
```

Expected: eight `identical` lines.

- [ ] **Step 10: The design note**

In `DESIGN.md`, in `### v2 rollout`, replace

```markdown
applies only its `className`.
```

with

```markdown
applies only its `className`. A page that hosts a view not yet converted passes `glassV2` for its
converted views only (`RacePage`: Weekend and Results, not Picks).
```

Replace

```markdown
  `RankedTile` the same way; pass place 0 where a rank is no podium. Driver result lists keep team
  colours.
```

with

```markdown
  `RankedTile` the same way; pass place 0 where a rank is no podium. On the schedule, `eventEdge`
  lifts the next race's card the same way; cancelled, completed and sprint cards carry their hue as
  an edge only. Driver result lists keep team colours.
```

Replace

```markdown
  `g-surface`; a control never does.
```

with

```markdown
  `g-surface`; a control never does. A decorative wash inside a surface (an event card's status
  tint) carries `g-wash`, which Open hides with the surface.
```

and replace

```markdown
Converted: Home, Standings. Pages without `glassV2` are still v1.
```

with

```markdown
Converted: Home, Standings, Race (Weekend and Results). Pages without `glassV2` are still v1.
```

```bash
git add DESIGN.md
git commit -F - <<'EOF'
docs(design): Race converted; partial scopes, event edges, g-wash

Refs: [GLASS-20]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

- [ ] **Step 11: Human gate: the user reviews Race**

Stop. Give the user: the worst figures from `b2/after-contrast.txt` and `b2/si-contrast.txt` (and any point read on text), the perf line, the shot paths for `p-weekend`, `p-full`, `p-results` and `weekend` in all six combinations, the "Decisions this plan makes" list above, and these commands (the LAN address is printed, for the iPhone):

```bash
npm run dev -- --mode staging --host
```

```bash
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREVIEW_V2=1 $S/run-preview.sh bash -c 'echo "http://localhost:5199/dev-preview.html?race=results&v2"; read -r'
```

The second serves the mock until Enter is pressed, for the states staging cannot show (`?race=weekend|modal|results|cancelled`, `&cancelnext`, `&theme=light`, `&glass=open`).

Ask them to check Race on desktop and iPhone in all six combinations (Appearance: Clear · Frosted · Open, dark and light): Weekend (the hero bending as they scroll, the cards), Full Season, the timetable modal from View Details, and the Results view; on desktop, that Weekend still scrolls inside its panel with the bending hero; that switching to Picks and back looks right. Ask for "batch 2 is signed off" or what to change. Do not merge, push to `staging`, or start batch 3.

- [ ] **Step 12: Record the outcome**

Update tracker item `[GLASS-20]`: Commits (SHAs and subjects of Tasks 2–7), Evidence (test count, the allowlist at 81, the perf line, the contrast worsts for the preview and the real pages, the `blocked` list summary, the user's verdict and anything they asked to change). Leave Status `In Progress` and Released In `Unreleased`: nothing has reached staging.

---

## Next plans

Each is written only after the previous batch is signed off.

- `[GLASS-21]` Batch 3: Picks. It takes `RacePage` whole (`glassV2` always, the view switch included) and `picks/SlotCard`'s inline shadow, which still lacks the rim.
- `[GLASS-22]` Batch 4: Profile, League, Auth. It takes over the Team Inspection modal's `ProfilePage` fills and the Hall of Fame page.
- `[GLASS-23]` Batch 5: Admin. It lifts `EventSelector`'s option rows (also seen in the Race modal), and models a nested tone tint (the cancelled panel's, and a nested `Banner`'s).
- `[GLASS-24]` Batch 6: Promotion.
