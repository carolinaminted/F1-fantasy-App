# Liquid Glass v2 Rollout, Batch 0 (Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lay the ground every later batch converts pages on: a `PageShell glassV2` prop and context, a lens gate (v2 scope plus `:has()`), a nested-glass contrast model, a widened sweep guard, glass `Banner` tones and loading placeholders inside the scope, Home's two lists as glass lists, and two spikes (nested glass on the iPhone, signed-in screenshots). Every page without `data-glass-v2` stays pixel-identical.

**Architecture:** `PageShell` takes `glassV2`, which sets `data-glass-v2` on its root and provides `GlassV2Context`. `Tile`, `StatTile`, `Banner` and `Skeleton` read the context through `useGlassV2()`, so a component looks v1 everywhere except inside a converted page. The lens decision and the `:has()` check live in the JSX-free `components/ui/lens.ts` so `node --test` covers them. A nested material in dark Clear gets its own `--g-blur` from one rule in `styles/glass.css`. The sweep's scan moves to `utils/glassSweep.ts` so a one-line command can print the allowlist.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4 (`@utility`), `node --test` with `--experimental-transform-types`, the vendored `components/liquid-glass/` engine behind `lazy.tsx`, headless Chromium and Chrome for Testing from the Playwright cache, `playwright-core` from the E2E worktree.

**Spec:** `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md` (read it first). This plan covers batch 0 only. The trial's plan, `docs/superpowers/plans/2026-12-10-liquid-glass-v2.md`, built the preview tools reused here.

## Global Constraints

- Work on branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`. Never commit on `staging` or `prod`. Do not merge, push to `staging`, or deploy.
- Every commit message ends with a `Refs:` trailer naming the tracker item, then a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. A hook refuses a commit without `Refs:`. Batch 0's tracker item is `[GLASS-18]`.
- `git add` names exact paths, never `-A` or `.`. The preview page (`dev-preview.html`, `dev-preview.tsx`) exists in the repo root only while a preview runs, and must never be committed. Run `npm run lint` only when no `dev-preview.*` is present: the preview file itself fails tsc.
- Run the app only with `--mode staging`. Never touch production.
- `utils/glassContrast.test.ts` parses `styles/glass.css` as text. Keep every colour a literal `rgba(r, g, b, a)` or `#RRGGBB`, keep each scoped selector exactly as written, and place the v2 blocks after every v1 block (the parser takes the first match).
- A glass utility never sets `position` and never uses `::before` or `::after`.
- Nothing imports `components/liquid-glass/engine`, `glass-lens` or `glass-layer` directly. The only door is `components/liquid-glass/lazy.tsx`, and `node scripts/check-glass-chunk.mjs` must print ok.
- Read text reaches WCAG AA, 4.5:1, over every orb's peak. Tune in this order: lower `saturate()`, then the ink, then the tint.
- Pages without `data-glass-v2` must not change appearance. Prove it with the byte-identical v1 screenshots against `.superpowers/glass-v2/base/` (`v1-same.sh`, Task 1).
- Comments explain a non-obvious why, never what. Create no new `.md` files except this plan.

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `.superpowers/glass-v2/*` (gitignored) | Preview (rewritten), `v1-same.sh`, `shot.mjs`, `home-contrast.sh`, `signed-in.mjs`, `signed-in-route.json`, shots under `b0/` | 1, 2, 5, 6, 8, 9, 10 |
| `components/ui/PageShell.tsx` | `glassV2` prop, `GlassV2Context`, `useGlassV2` | 1 |
| `components/Dashboard.tsx` | Home on the prop; default lens; skeleton bars; the two lists | 1, 2, 6, 7 |
| `components/ui/lens.ts`, `utils/lensGate.test.ts` | `lensMode`, `supportsHas` | 2 |
| `components/ui/Tile.tsx`, `StatTile.tsx`, `tokens.ts` | The gate; StatTile default and delta token; `GLOW_SHADOW` moves to `tokens.ts`; banner tint values | 2, 5 |
| `styles/glass.css` | The nested dark-Clear rule | 3 |
| `utils/glassContrast.test.ts` | Nested case, pill hairline, `declared()`, banner case | 2, 3, 5 |
| `utils/glassSweep.ts`, `utils/glassSweep.test.ts` | The scan, permanent exceptions, the shrinking allowlist | 4, 5, 6, 7 |
| `components/ui/Banner.tsx` | Glass tones inside the scope | 5 |
| `components/LoadingSkeleton.tsx` | Glass placeholders inside the scope | 6 |
| `DESIGN.md` | Batch 0 note; StatTile delta | 10 |

---

### Task 1: Preview tools for batch 0, and `PageShell glassV2`

Tracker: `[GLASS-18]`.

**Files:**
- Create (gitignored): `.superpowers/glass-v2/v1-same.sh`, `shot.mjs`, `home-contrast.sh`; rewrite `.superpowers/glass-v2/preview.tsx`
- Modify: `components/ui/PageShell.tsx`, `components/Dashboard.tsx:114-118, 357-359`

**Interfaces:**
- Consumes: `run-preview.sh`, `shoot.sh`, `sample.py` from the trial.
- Produces: `PageShell`'s `glassV2?: boolean`; `useGlassV2(): boolean` exported from `components/ui/PageShell.tsx`; preview views `?v2`, `?v2div`, `?nested`, `?banners`; `v1-same.sh <outdir>`; `shot.mjs <url> <png> [W,H]` (prints `{"out","canvases"}` and one `probe <name> <x,y …>` line per `[data-probe]` and lens host); `home-contrast.sh <png-prefix>`; the reference figures in `b0/home-pre.txt`.

Why the attribute move needs proving: the `:has([data-glass-v2])` rules (stronger light field, `body`/`#root` `min-height: 100dvh`) and the scoped variable blocks only need the attribute somewhere above the tiles, and `PageShell`'s own classes read none of the variables. The preview checks that on pixels, because Home itself cannot be shot signed out.

- [ ] **Step 1: Write the three tools**

`.superpowers/glass-v2/v1-same.sh`:

```bash
#!/bin/bash
# v1-same.sh <outdir>: shoot the v1 views (Home and ?banners) in all four combinations and compare
# them with base/ and b0/. Exit 1 on any difference.
set -euo pipefail
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
OUT="$S/$1"
"$S/run-preview.sh" bash -c "for t in dark light; do for g in clear frosted; do
  $S/shoot.sh $OUT \"theme=\$t&glass=\$g\" \"v1-\$t-\$g\"
  $S/shoot.sh $OUT \"theme=\$t&glass=\$g&banners\" \"v1-banners-\$t-\$g\"
done; done" >/dev/null
rc=0
for c in dark-clear dark-frosted light-clear light-frosted; do
  for ref in "base/v1-$c" "b0/v1-banners-$c"; do
    name=$(basename "$ref")
    if [ ! -f "$S/$ref.png" ]; then echo "$name no reference yet"; continue; fi
    if cmp -s "$S/$ref.png" "$OUT/$name.png"; then echo "$name identical"; else echo "$name DIFFERENT"; rc=1; fi
  done
done
exit $rc
```

`.superpowers/glass-v2/shot.mjs`:

```js
// shot.mjs <url> <out.png> [W,H]: a real-browser shot at scroll top once the engine settles, as
// webgl-shot.mjs takes it, plus sample points for every [data-probe] and lens host in screenshot
// pixels (deviceScaleFactor 2). Points sit 12px in from the sides and 5px in from the top and bottom:
// inside a rounded-3xl corner and clear of any row's text.
import { createRequire } from 'node:module';
const require = createRequire(process.env.PW_FROM ?? '/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-harness/e2e/');
const { chromium } = require('playwright-core');
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const [width, height] = (process.argv[4] ?? '390,844').split(',').map(Number);
const browser = await chromium.launch({ executablePath: exe, headless: false });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await context.newPage();
await page.goto(process.argv[2], { waitUntil: 'load' });
await page.waitForTimeout(4000);
const found = await page.evaluate(() => {
  const named = [...document.querySelectorAll('[data-probe]')].map((el) => [el.getAttribute('data-probe'), el]);
  const lenses = [...document.querySelectorAll('[data-glass-host]')].map((el, i) => [`lens-${i}`, el]);
  return {
    canvases: document.querySelectorAll('canvas').length,
    probes: [...named, ...lenses].map(([name, el]) => {
      const r = el.getBoundingClientRect();
      const mid = (r.left + r.right) / 2;
      const pts = [[r.left + 12, r.top + 5], [mid, r.top + 5], [r.right - 12, r.top + 5],
        [r.left + 12, r.bottom - 5], [mid, r.bottom - 5], [r.right - 12, r.bottom - 5]];
      return [name, pts.filter(([, y]) => y > 0 && y < innerHeight)
        .map(([x, y]) => `${Math.round(x * 2)},${Math.round(y * 2)}`).join(' ')];
    }),
  };
});
await page.screenshot({ path: process.argv[3] });
await browser.close();
console.log(JSON.stringify({ out: process.argv[3], canvases: found.canvases }));
for (const [name, pts] of found.probes) if (pts) console.log(`probe ${name} ${pts}`);
```

`.superpowers/glass-v2/home-contrast.sh`:

```bash
#!/bin/bash
# home-contrast.sh <png-prefix>: the trial's real-browser figures for <prefix>-<theme>-<glass>.png,
# at its doubled sample points. Dark reads #C0C0C0, light #424247, and light Clear also medal gold.
set -euo pipefail
S=/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2
PREFIX=$1
P="600,458 660,400 680,300 120,486 52,824 52,1016"
for c in "dark-clear C0C0C0" "dark-frosted C0C0C0" "light-clear 424247" "light-frosted 424247" "light-clear 653E04"; do
  read -r combo ink <<< "$c"
  echo "$combo #$ink $(python3 "$S/sample.py" "$PREFIX-$combo.png" "$ink" $P | tail -1)"
done
```

```bash
chmod +x .superpowers/glass-v2/v1-same.sh .superpowers/glass-v2/home-contrast.sh
```

- [ ] **Step 2: Confirm the baselines still hold at HEAD, with the trial's preview**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
.superpowers/glass-v2/v1-same.sh b0/head; git status --short
```

Expected: four `v1-… identical` lines, four `v1-banners-… no reference yet` lines (the trial's preview has no banners view), exit 0, and an empty `git status`. If a `v1-` line says `DIFFERENT`, stop: `base/` no longer describes v1 at HEAD and nothing below can prove isolation.

- [ ] **Step 3: Rewrite the preview**

Replace `.superpowers/glass-v2/preview.tsx` with the code below. The v1 path (no `?v2`, no `?v2div`) renders exactly the DOM the trial's preview did, so `base/` stays valid. The `?v2` path wraps the page in `PageShell glassV2`, as a converted page has it, with `main`'s horizontal padding moved to `PageShell`'s `px-4` so the 390px layout is unchanged.

```tsx
import './styles/index.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider } from './contexts/ThemeContext.tsx';
import { LightField, Tile, StatTile, SectionHeader, Chip, GlassButton, PageShell, Banner } from './components/ui/index.ts';
import { ListSkeleton } from './components/LoadingSkeleton.tsx';
import { GlassLayerSlot } from './components/liquid-glass/lazy.tsx';
import { F1CarIcon } from './components/icons/F1CarIcon.tsx';

// ?theme= ?glass= ?still  ?mock (trial Task 1 look)  ?spike=1|5  ?live ?slack  ?lens
// ?v2: the page root is <PageShell glassV2>, as a converted page has it.
// ?v2div: PageShell around a hand-written <div data-glass-v2>, Home before batch 0 (Task 1 only).
// ?nested: the nested-glass spike in place of Home.  ?banners: the five Banner tones and a ListSkeleton.
const q = new URLSearchParams(location.search);
const SPIKE = Number(q.get('spike') || 0);
const V2 = q.has('v2') || q.has('v2div');
const lens = { lens: q.has('lens') } as object;
const ROWS = Array.from({ length: 40 }, (_, i) => [String(i + 1), i === 3 ? 'You' : `Member ${i + 1}`, (1412 - i * 31).toLocaleString()]);
const STATS: [string, string, string?][] = [['Championship Rank', '#4'], ['Total Points', '1,284', 'pts'], ['Last Grand Prix', '86', 'pts'], ['Points Per Event', '58']];
const NESTED_ROWS = ['Max Verstappen', 'Lando Norris', 'You', 'Oscar Piastri', 'Charles Leclerc'];

const SpikeHost: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <div data-glass-host="" className={`relative isolate rounded-3xl glass ${className}`}>
    <GlassLayerSlot tint={0.18} dark={{ tint: 0.14 }} blur={5} swell={false} pull={false}
      live={q.has('live')} slack={q.has('slack') ? { y: 256 } : undefined} />
    <div className="relative z-20">{children}</div>
  </div>
);

const hero = (
  <div className="text-center">
    <div className="flex items-center justify-center gap-2 mb-2">
      <Chip label="Round 1" tone="neutral" size="xs" />
      <Chip label="Next Grand Prix" tone="info" size="xs" />
      <Chip label="Lineup submitted" tone="success" size="xs" />
    </div>
    <div className="flex justify-center gap-1.5 mb-3">
      {[0, 1, 2, 3, 4].map(i => <span key={i} className={`w-3 h-3 rounded-full ${i < 2 ? 'bg-primary-red shadow-[0_0_10px_rgba(218,41,28,0.9)]' : 'bg-primary-red/25'}`} />)}
    </div>
    <h1 className="text-3xl md:text-5xl font-black uppercase italic tracking-tighter text-pure-white leading-none">Australian Grand Prix</h1>
    <p className="text-sm text-highlight-silver mt-1.5">Australia · Albert Park Circuit</p>
    <GlassButton size="lg" className="w-full mt-5">Make Picks</GlassButton>
  </div>
);

const home = (
  <>
    {SPIKE >= 1 ? <SpikeHost className="p-6">{hero}</SpikeHost> : <Tile glow padding="lg" {...lens}>{hero}</Tile>}
    <div>
      <SectionHeader title="Your Season" icon={F1CarIcon} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {STATS.map(([label, value, unit]) => SPIKE === 5 ? (
          <SpikeHost key={label} className="p-4">
            <span className="text-[10px] text-highlight-silver uppercase tracking-wider font-bold">{label}</span>
            <div className="mt-1.5 text-3xl font-black leading-none font-mono tabular-nums text-pure-white">{value}</div>
          </SpikeHost>
        ) : <StatTile key={label} label={label} value={value} unit={unit} {...lens} />)}
      </div>
    </div>
    <div>
      <SectionHeader title="Standings" icon={F1CarIcon} />
      <Tile padding="sm">
        {ROWS.map(([p, n, pts]) => (
          <div key={p} className="flex items-center gap-3 px-2 py-2.5 border-b border-pure-white/10 last:border-0">
            <span className={`w-6 font-mono tabular-nums ${p === '1' ? 'text-medal-gold' : 'text-highlight-silver'}`}>{p}</span>
            <span className="flex-1 font-semibold text-pure-white">{n}</span>
            <span className={`font-mono tabular-nums ${V2 ? 'text-tone-danger' : 'text-ghost-white'}`}>{pts}</span>
          </div>
        ))}
      </Tile>
    </div>
  </>
);

// The three pieces the spec asks the iPhone to judge: a full glass sub-panel inside a tile, a glass list
// (clear rows on hairlines, the leader and your row on glass-dense), and a StatTile grid on its default lens.
const nested = (
  <div>
    <SectionHeader title="Nested glass" icon={F1CarIcon} />
    <Tile padding="md">
      <div data-probe="sub-panel" className="rounded-2xl glass p-4">
        <span className="text-[10px] text-highlight-silver uppercase tracking-wider font-bold">Sub-panel</span>
        <p className="mt-1.5 text-sm text-pure-white">Full glass, one radius step smaller than its tile.</p>
        <p className="mt-1 text-sm"><span className="text-category-gp-ink">Grand Prix</span> · <span className="text-medal-gold">P1</span> · <span className="text-tone-danger">-3 pts</span></p>
      </div>
      <div className="mt-4">
        {NESTED_ROWS.map((n, i) => (
          <div key={n} data-probe={n === 'You' ? 'your-row' : undefined}
            className={`flex items-center gap-3 px-2 py-2.5 ${n === 'You' || i === 0 ? 'rounded-xl glass-dense' : 'border-b border-pure-white/10 last:border-b-0'}`}>
            <span className={`w-6 text-center font-black font-mono tabular-nums ${i === 0 ? 'text-medal-gold' : 'text-highlight-silver'}`}>{i + 1}</span>
            <span className="flex-1 truncate text-sm font-bold text-pure-white">{n}</span>
            <span className="text-sm font-bold font-mono tabular-nums text-highlight-silver">{(1412 - i * 31).toLocaleString()}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {STATS.map(([label, value, unit], i) => <StatTile key={label} label={label} value={value} unit={unit} delta={i % 2 ? -3 : 17} />)}
      </div>
    </Tile>
  </div>
);

const banners = (
  <div className="space-y-3">
    {(['info', 'success', 'warning', 'danger', 'neutral'] as const).map(tone => (
      <div key={tone} data-probe={`banner-${tone}`}>
        <Banner tone={tone} title={`${tone[0].toUpperCase()}${tone.slice(1)} banner`} message="Results are in for the Australian Grand Prix." />
      </div>
    ))}
    <ListSkeleton rows={3} />
  </div>
);

const page = q.has('nested') ? nested : q.has('banners') ? banners : home;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <LightField />
    <div className="fixed inset-0 text-ghost-white overflow-hidden">
      <header className="absolute inset-x-3 top-2 z-50 grid grid-cols-3 items-center rounded-full px-4 py-2 glass-chrome">
        <F1CarIcon className="w-10 h-10 text-primary-red" />
        <span className="font-semibold text-lg text-center">Jordan Hale</span>
        <span className="text-sm font-medium text-highlight-silver justify-self-end">Log Out</span>
      </header>
      <div id="scroller" className="absolute inset-0 overflow-y-auto">
        {V2 ? (
          <main data-mock={q.has('mock') ? '' : undefined} className="relative pt-[4.75rem] pb-28 max-w-5xl mx-auto">
            {q.has('v2div')
              ? <PageShell><div data-glass-v2="" className="space-y-6">{page}</div></PageShell>
              : <PageShell {...{ glassV2: true }} className="space-y-6">{page}</PageShell>}
          </main>
        ) : (
          <main data-mock={q.has('mock') ? '' : undefined} className="relative p-4 pt-[4.75rem] pb-28 space-y-6 max-w-5xl mx-auto">
            {page}
          </main>
        )}
      </div>
      <nav className="absolute inset-x-3 bottom-3 z-50 grid h-16 grid-cols-5 items-center gap-1 rounded-full p-1.5 glass-chrome md:hidden">
        {['Home', 'Picks', 'Race', 'Standings', 'League'].map((l, i) => (
          <span key={l} className={`relative flex h-full flex-col items-center justify-center rounded-full text-[9px] font-bold uppercase tracking-wider ${i === 0 ? 'text-pure-white' : 'text-highlight-silver'}`}>
            {i === 0 && <span className="absolute inset-0 rounded-full glass-lens" />}
            <span className="relative">{l}</span>
          </span>
        ))}
      </nav>
    </div>
  </ThemeProvider>
);
```

(`{...{ glassV2: true }}` lets the file run at HEAD, before the prop exists: Vite strips types and React ignores the unknown prop there.)

- [ ] **Step 4: Take the batch 0 references at HEAD**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do
  $S/shoot.sh $S/b0 \"theme=\$t&glass=\$g&banners\" \"v1-banners-\$t-\$g\"
  $S/shoot.sh $S/b0/pre \"theme=\$t&glass=\$g&v2div\" \"v2-\$t-\$g\"
  $S/shoot.sh $S/b0/pre \"theme=\$t&glass=\$g&v2div&lens\" \"v2lens-\$t-\$g\"
  node $S/shot.mjs \"http://localhost:5199/dev-preview.html?still&theme=\$t&glass=\$g&v2div&lens\" $S/b0/pre/home-\$t-\$g.png
done; done"
$S/v1-same.sh b0/t1-pre
$S/home-contrast.sh $S/b0/pre/home | tee $S/b0/home-pre.txt
```

Expected: `v1-same.sh` prints eight `identical` lines (the rewritten preview's v1 path matches `base/`). `home-pre.txt` holds five `worst` lines. Compare them with the trial's final figures: dark clear 6.09, dark frosted 6.95, light clear 4.85, light frosted 7.17, gold 4.54. Each should be within 0.15. If one is not, the trial probably shot without `still` (the orbs mid-drift): repeat that one shot with `still&` removed from the URL, and if that lands within 0.15 drop `still` from every later `shot.mjs` Home URL in this plan. Either way, `home-pre.txt` is the reference from here on.

- [ ] **Step 5: The prop and the context**

Replace `components/ui/PageShell.tsx` with:

```tsx
import React, { createContext, useContext } from 'react';

// Read by the lens gate, Banner and Skeleton, so a converted page says it is v2 in one place.
const GlassV2Context = createContext(false);
export const useGlassV2 = (): boolean => useContext(GlassV2Context);

interface PageShellProps {
  children: React.ReactNode;
  /**
   * `locked` reproduces the old `isLockedLayout` behaviour from App.tsx: the page fills the
   * viewport and scrolling happens inside child containers (DataTable) rather than on the page.
   */
  locked?: boolean;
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
    {/* Only a v2 page provides the context, so a plain PageShell nested in one inherits it, as the CSS scope does. */}
    {glassV2 ? <GlassV2Context.Provider value>{children}</GlassV2Context.Provider> : children}
  </div>
);
```

In `components/Dashboard.tsx`, replace

```tsx
    <PageShell>
      {/* The liquid glass v2 trial: styles/glass.css scopes its new values to this attribute. */}
      <div data-glass-v2="">
      <EasterEggOverlay {...egg} />
```

with

```tsx
    <PageShell glassV2>
      <EasterEggOverlay {...egg} />
```

and at the end of the component replace

```tsx
      <div className="h-8" />
      </div>
    </PageShell>
```

with

```tsx
      <div className="h-8" />
    </PageShell>
```

- [ ] **Step 6: Prove the move changes nothing**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do
  $S/shoot.sh $S/b0/post \"theme=\$t&glass=\$g&v2\" \"v2-\$t-\$g\"
  $S/shoot.sh $S/b0/post \"theme=\$t&glass=\$g&v2&lens\" \"v2lens-\$t-\$g\"
  node $S/shot.mjs \"http://localhost:5199/dev-preview.html?still&theme=\$t&glass=\$g&v2&lens\" $S/b0/post/home-\$t-\$g.png
done; done"
for f in $S/b0/pre/v2-*.png $S/b0/pre/v2lens-*.png; do cmp -s "$f" "$S/b0/post/$(basename "$f")" && echo "$(basename "$f") identical" || echo "$(basename "$f") DIFFERENT"; done
$S/home-contrast.sh $S/b0/post/home | diff - $S/b0/home-pre.txt && echo "real-browser figures unchanged"
$S/v1-same.sh b0/t1
```

Expected: eight `identical` lines for the headless v2 shots, `real-browser figures unchanged` (if `diff` prints a line, every changed figure must be within 0.05 of `home-pre.txt`: the engine's first frame can move a sample by a hundredth), and eight `identical` lines from `v1-same.sh`.

- [ ] **Step 7: Typecheck, test, build, commit**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs && git status --short`
Expected: `# fail 0`, a `built in` line, `check-glass-chunk: ok`, and `git status` listing only the two modified files.

```bash
git add components/ui/PageShell.tsx components/Dashboard.tsx
git commit -F - <<'EOF'
feat(ui): PageShell takes glassV2, and Home moves onto it

A converted page now says it is v2 once: the prop sets data-glass-v2 on
the page root and provides GlassV2Context, which the lens gate, Banner
and Skeleton read in the tasks that follow. Home drops its hand-written
wrapper. The preview's headless and real-browser shots are unchanged.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 2: The lens gate, `StatTile`'s default, and its delta token

Tracker: `[GLASS-18]`.

**Files:**
- Modify: `components/ui/lens.ts`, `components/ui/Tile.tsx`, `components/ui/StatTile.tsx:50, 53-55`, `components/ui/tokens.ts`, `components/Dashboard.tsx` (the four `StatTile`s), `utils/glassContrast.test.ts:5`
- Create: `utils/lensGate.test.ts`

**Interfaces:**
- Consumes: `useGlassV2` from Task 1.
- Produces: `lensMode(lens: boolean | undefined, inV2: boolean, hasSelector: boolean): 'off' | 'crystal' | 'bend'` and `supportsHas(css: { supports(condition: string): boolean } | undefined): boolean` in `components/ui/lens.ts`; `GLOW_SHADOW` now exported from `components/ui/tokens.ts`; `StatTile`'s `lens` defaults to `true`.

The gate: a tile bends only inside a v2 page and only where `:has()` works. Without `:has()` the `body:has([data-glass-v2])` rule cannot give the engine a page to draw and the layer paints black, so iOS 15.0–15.3 gets the Crystal look (`glass-crystal`, no WebGL). Admin needs nothing new: `GlassEngineProvider` in `App.tsx` already makes `GlassLayerSlot` render nothing there, which leaves the Crystal look. `GLOW_SHADOW` moves to `tokens.ts`, beside `TILE_BASE`, because it restates the tile material's shadow; `lens.ts` keeps lens settings only. Both files stay JSX-free.

- [ ] **Step 1: Write the failing tests**

Create `utils/lensGate.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lensMode, supportsHas } from '../components/ui/lens.ts';

test('outside a v2 page a tile never bends and keeps its v1 look', () => {
  assert.equal(lensMode(true, false, true), 'off');
  assert.equal(lensMode(undefined, false, true), 'off');
});

test('inside a v2 page a lens tile bends where :has() works', () => {
  assert.equal(lensMode(true, true, true), 'bend');
});

test('without :has() a lens tile keeps the Crystal look, never a black layer', () => {
  assert.equal(lensMode(true, true, false), 'crystal');
});

test('a tile that does not ask for the lens stays plain', () => {
  assert.equal(lensMode(false, true, true), 'off');
  assert.equal(lensMode(undefined, true, true), 'off');
});

test('supportsHas asks for the :has() selector and survives a missing CSS object', () => {
  const asked: string[] = [];
  assert.equal(supportsHas({ supports: (condition: string) => { asked.push(condition); return true; } }), true);
  assert.deepEqual(asked, ['selector(:has(*))']);
  assert.equal(supportsHas({ supports: () => false }), false);
  assert.equal(supportsHas(undefined), false);
});
```

In `utils/glassContrast.test.ts`, replace line 5

```ts
import { LENS_TINT, GLOW_SHADOW } from '../components/ui/lens.ts';
```

with

```ts
import { LENS_TINT } from '../components/ui/lens.ts';
import { GLOW_SHADOW } from '../components/ui/tokens.ts';
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|lensMode|GLOW_SHADOW|SyntaxError" | head`
Expected: failures, because `lensMode` and `supportsHas` are not exported and `tokens.ts` has no `GLOW_SHADOW`.

- [ ] **Step 3: Implement the gate and move the shadow**

Replace `components/ui/lens.ts` with:

```ts
// Kept apart from Tile.tsx so node --test can import it: it cannot load JSX.

// Once the engine is ready it replaces the CSS tint with its own, drawn over an unblurred picture of
// the page. In light that is too thin to hold the muted ink at 4.5:1 over the orbs' peaks, so light
// glass takes a denser tint; dark keeps 0.18. Hoisted: `optics` is a dependency of the layer's redraw.
export const LENS_TINT = 0.36;
export const LENS_OPTICS = { dark: { tint: 0.18 } };

export type LensMode = 'off' | 'crystal' | 'bend';

// Without :has() the body:has([data-glass-v2]) rule in glass.css cannot give the engine a page to draw
// and the layer paints black, so those browsers (iOS 15.0–15.3) keep the Crystal look.
export const lensMode = (lens: boolean | undefined, inV2: boolean, hasSelector: boolean): LensMode =>
  !lens || !inV2 ? 'off' : hasSelector ? 'bend' : 'crystal';

export const supportsHas = (css: { supports(condition: string): boolean } | undefined): boolean =>
  css?.supports('selector(:has(*))') ?? false;
```

In `components/ui/tokens.ts`, after the `TILE_INTERACTIVE` line (line 59), add:

```ts

// Inline for the same reason as the accent borders: a shadow class would replace the material's
// whole box-shadow, rim included, and only win or lose on Tailwind's emit order. This restates
// `@utility glass`'s box-shadow, so --g-glow is the only difference, and it is set only inside the v2
// scope. Elsewhere this is the material's own shadow, as the old glow class lost to it.
export const GLOW_SHADOW = 'var(--g-rim-inset, 0 0 #0000), var(--g-crystal, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-glow, var(--g-lift))';
```

Replace `components/ui/Tile.tsx` with:

```tsx
import React from 'react';
import { GlassLayerSlot } from '../liquid-glass/lazy.tsx';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { useGlassV2 } from './PageShell.tsx';
import { TILE_BASE, TILE_INTERACTIVE, CATEGORY_THEME, GLOW_SHADOW, withAlpha, type Category } from './tokens.ts';
import { LENS_TINT, LENS_OPTICS, lensMode, supportsHas } from './lens.ts';

interface TileProps {
  children: React.ReactNode;
  /** Category accent, or a raw hex for team-linked tiles. */
  accent?: Category | string;
  /** Draws the accent as a left edge rather than tinting the whole border. */
  accentEdge?: boolean;
  onClick?: () => void;
  /** Reserved for the primary CTA, the live countdown, and the champion row. Nowhere else. */
  glow?: boolean;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /** Bend the backdrop through this tile (WebGL), over the Crystal look. Only inside a v2 page. */
  lens?: boolean;
}

const PADDING = { none: '', sm: 'p-3', md: 'p-4 md:p-5', lg: 'p-6 md:p-8' } as const;

// Support cannot change while the page is open, so it is read once.
const HAS_SELECTOR = supportsHas(typeof CSS === 'undefined' ? undefined : CSS);

// Its own component so that only lens tiles subscribe to the theme.
const TileLens: React.FC = () => {
  const { glass } = useTheme();
  return <GlassLayerSlot tint={LENS_TINT} optics={LENS_OPTICS} blur={5} swell={false} pull={false} live
    slack={{ y: 256 }} disabled={glass === 'frosted'} />;
};

export const Tile: React.FC<TileProps> = ({
  children, accent, accentEdge, onClick, glow, className = '', padding = 'md', lens,
}) => {
  const mode = lensMode(lens, useGlassV2(), HAS_SELECTOR);
  const isHex = typeof accent === 'string' && accent.startsWith('#');
  const category = !isHex && accent ? CATEGORY_THEME[accent as Category] : undefined;

  const style: React.CSSProperties = {};
  if (isHex && accent) {
    if (accentEdge) style.borderLeftColor = accent;
    else {
      style.borderColor = withAlpha(accent, 0.5);
      style.backgroundColor = withAlpha(accent, 0.08);
    }
  } else if (category) {
    // Painted inline for the same reason team hexes are: a class here only ties with the base
    // border and loses or wins on Tailwind's emit order.
    style.borderColor = accentEdge
      ? category.css
      : `color-mix(in srgb, ${category.css} 50%, transparent)`;
  }
  if (glow) style.boxShadow = GLOW_SHADOW;

  return (
    <div
      onClick={onClick}
      style={style}
      data-glass-host={mode === 'bend' ? '' : undefined}
      className={[
        TILE_BASE,
        PADDING[padding],
        onClick ? TILE_INTERACTIVE : '',
        accentEdge ? 'border-l-4' : '',
        mode !== 'off' ? 'relative isolate glass-crystal' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {mode === 'bend' && <TileLens />}
      {/* The layer's canvas sits above the host's background; content has to sit above the canvas. */}
      {mode !== 'off' ? <div className="relative z-20">{children}</div> : children}
    </div>
  );
};
```

In `components/ui/StatTile.tsx`, change the `lens` doc comment (line 24) to:

```tsx
  /** Bend the backdrop through it. On by default; it only takes effect inside a v2 page. */
```

Replace line 50

```tsx
  label, value, unit, secondary, delta, deltaLabel, sparkline, accent, accentEdge, icon: Icon, className = '', lens,
```

with

```tsx
  label, value, unit, secondary, delta, deltaLabel, sparkline, accent, accentEdge, icon: Icon, className = '', lens = true,
```

and replace line 55

```tsx
    : delta > 0 ? 'text-green-400' : 'text-tone-danger';
```

with

```tsx
    : delta > 0 ? 'text-tone-success' : 'text-tone-danger';
```

(`--color-tone-success` is exactly green-400 in dark and green-700 in v1 light; the light v2 block darkens it to `#0D5126`. The only `StatTile` with a `delta` today is in `DevUiGallery.tsx`, so no member page changes.)

In `components/Dashboard.tsx`, the four Your Season tiles now take the default. In each of these four lines, replace `<StatTile lens label=` with `<StatTile label=`:

```tsx
          <StatTile lens label="Championship Rank" value={user?.rank ? `#${user.rank}` : '—'} icon={TrophyIcon} />
          <StatTile lens label="Total Points" value={totalPoints.toLocaleString()} unit="pts" />
          <StatTile lens label="Last Grand Prix" value={lastEventPoints ?? '—'} unit={lastEventPoints !== null ? 'pts' : undefined} />
          <StatTile lens label="Points Per Event" value={perEvent.length ? Math.round(perEvent.reduce((n, e) => n + e.points, 0) / perEvent.length) : '—'}
```

Leave `<Tile glow lens padding="lg" …>` on the hero as it is: a `Tile` has no default.

- [ ] **Step 4: Run the tests and the typecheck**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)"`
Expected: `# fail 0`.

- [ ] **Step 5: Check the gate in a real browser**

```bash
S=.superpowers/glass-v2; U='http://localhost:5199/dev-preview.html?still&theme=dark&glass=clear'
$S/run-preview.sh bash -c "
  node $S/shot.mjs '$U&v2'        $S/b0/t2/v2.png
  node $S/shot.mjs '$U&v2&lens'   $S/b0/t2/v2-lens.png
  node $S/shot.mjs '$U&lens'      $S/b0/t2/v1-lens.png
  node $S/shot.mjs '$U&v2&nested' $S/b0/t2/nested.png" | grep canvases
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do node $S/shot.mjs \"http://localhost:5199/dev-preview.html?still&theme=\$t&glass=\$g&v2&lens\" $S/b0/t2/home-\$t-\$g.png >/dev/null; done; done"
$S/home-contrast.sh $S/b0/t2/home | diff - $S/b0/home-pre.txt && echo "real-browser figures unchanged"
$S/v1-same.sh b0/t2
```

Expected, with `canvases` written N for `v2`, M for `v2-lens`, and k = (M − N) / 5 (one layer per lens tile, so normally k is 1):
- `v1-lens` reports N: outside the scope nothing bends, even with `lens`;
- `nested` reports 4k: its four `StatTile`s carry no `lens` prop and bend by default;
- `real-browser figures unchanged` (each changed figure within 0.05);
- eight `identical` lines from `v1-same.sh`.

Open `b0/t2/nested.png`: the four stat tiles bend the field at their edges, `+17` reads green and `-3` red.

- [ ] **Step 6: Build and commit**

Run: `npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs`
Expected: a `built in` line and `check-glass-chunk: ok`.

```bash
git add components/ui/lens.ts components/ui/Tile.tsx components/ui/StatTile.tsx components/ui/tokens.ts components/Dashboard.tsx utils/glassContrast.test.ts utils/lensGate.test.ts
git commit -F - <<'EOF'
feat(ui): gate the lens on the v2 page and :has(); StatTile bends by default

A tile bends only inside a page that passes glassV2, and only where
:has() works: without it the full-height rule cannot give the engine a
page to draw and the layer paints black, so iOS 15.0-15.3 keeps the
Crystal look. StatTile now asks for the lens by default. Its positive
delta moves from raw green-400 to the tone-success token, and
GLOW_SHADOW moves beside TILE_BASE in tokens.ts.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 3: Nested-glass contrast, and two test tidy-ups

Tracker: `[GLASS-18]`.

**Files:**
- Modify: `styles/glass.css` (one rule after the pinned-dark v2 blocks, before the `@property --g-crystal` comment at line 287)
- Test: `utils/glassContrast.test.ts`

**Interfaces:**
- Consumes: `v2`, `v2Block`, `v2Surfaces`, `prop`, `block`, `css`, `hexRgb`, `themeBlock`, `INK_BLOCKS`, `THEMES`, `LIGHT_V2_INKS`, `declared` from the test file.
- Produces: the selector `:root[data-theme="dark"][data-glass="clear"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense) {`, and `v2NestedHolds(ink, theme, glass, what)` for later batches.

A nested `backdrop-filter` samples its parent (the backdrop root), not the page. So the inner surface is the inner tint over the parent's surface (its tint over the filtered field, at rest, lit or hovered), with the inner filter chain applied to that parent surface. Sub-panels are `glass`; highlighted list rows are `glass-dense`. Modelled at HEAD, dark Clear fails: the parent's `saturate(150%)` has already pushed the red orb once, and a second pass puts muted text on a `glass` sub-panel over the red orb at about 3.8:1. The first tuning step is to lower `saturate()`, and only for nested materials, so Home's signed-off look is untouched: at `saturate(100%)` the worst case models 4.78:1 (110% gives 4.59, 120% fails at 4.39). Every other combination passes as it is (worst ink): dark Frosted 6.89, light Clear 4.85 (medal gold), light Frosted 8.09.

- [ ] **Step 1: Write the failing tests**

Append to `utils/glassContrast.test.ts`:

```ts
// ── Rollout batch 0. Spec: docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md ──
// Nested glass: a material inside a material samples its parent's painted surface (the backdrop
// root), not the page, so the inner filter chain runs on the parent surface. Sub-panels are `glass`;
// highlighted list rows are `glass-dense`.
const NESTED = (theme: Theme, glass: Glass) =>
  `:root[data-theme="${theme}"][data-glass="${glass}"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense) {`;
const nestedBlur = (theme: Theme, glass: Glass) =>
  css.includes(NESTED(theme, glass)) ? prop(block(NESTED(theme, glass)), '--g-blur') : v2(theme, glass, '--g-blur');
const v2NestedSurfaces = (theme: Theme, glass: Glass, inner: '--g-tint' | '--g-tint-dense'): [string, Rgb][] =>
  v2Surfaces(theme, glass).flatMap(([where, parent]) => {
    const tinted = over(parseRgba(v2(theme, glass, inner)), applyFilter(parent, nestedBlur(theme, glass)));
    return [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(v2(theme, glass, hi)), tinted))]
      .map((surface): [string, Rgb] => [`${where}, inside a tile`, surface]);
  });
const v2NestedHolds = (ink: Rgb, theme: Theme, glass: Glass, what: string) => {
  for (const inner of ['--g-tint', '--g-tint-dense'] as const) {
    for (const [where, surface] of v2NestedSurfaces(theme, glass, inner)) {
      const ratio = contrast(ink, surface);
      assert.ok(ratio >= 4.5, `${what} on ${inner} over the ${where} is ${ratio.toFixed(2)}:1`);
    }
  }
};
for (const glass of ['clear', 'frosted'] as const) {
  test(`v2 dark · ${glass}: nested glass holds body, muted, category and red inks`, () => {
    v2NestedHolds(THEMES.dark.inks.body, 'dark', glass, 'body ink');
    v2NestedHolds(THEMES.dark.inks.muted, 'dark', glass, 'muted ink');
    for (const category of ['gp', 'quali', 'sprint', 'fl']) {
      v2NestedHolds(hexRgb(prop(themeBlock(INK_BLOCKS.dark), `--color-category-${category}-ink`)), 'dark', glass, `${category} ink`);
    }
    v2NestedHolds(hexRgb(prop(v2Block('dark', glass), '--color-tone-danger')), 'dark', glass, '--color-tone-danger');
  });
  test(`v2 light · ${glass}: nested glass holds body and every scoped ink`, () => {
    v2NestedHolds(THEMES.light.inks.body, 'light', glass, 'body ink');
    for (const token of LIGHT_V2_INKS) {
      v2NestedHolds(hexRgb(prop(v2Block('light', glass), token)), 'light', glass, token);
    }
  });
  // Dark pills share the tile hairline. Only light gives pills their own darker edge, because a pill
  // there sits on a card of the same white.
  test(`v2 dark · ${glass}: the pill hairline is the tile hairline`, () => {
    assert.equal(v2('dark', glass, '--g-pill-border'), v2('dark', glass, '--g-border'));
  });
}

test('declared() reads property names past a comment', () => {
  assert.deepEqual(declared('\n  /* why; with: punctuation */ --g-a: 1;\n  --g-b: rgba(0, 0, 0, 0);\n'), ['--g-a', '--g-b']);
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|not ok|inside a tile|declared" | head`
Expected: two failures. `v2 dark · clear: nested glass …` names `muted ink on --g-tint over the red orb, inside a tile` at about 3.8–4.0:1, and `declared() reads property names past a comment` fails its `deepEqual`. The pill-hairline tests pass at once: they pin today's equality so it cannot drift.

- [ ] **Step 3: Make `declared()` skip comments**

In `utils/glassContrast.test.ts`, replace

```ts
const declared = (body: string) => body.split(';').map(d => d.slice(0, d.indexOf(':')).trim()).filter(Boolean);
```

with

```ts
const declared = (body: string) =>
  body.replace(/\/\*[\s\S]*?\*\//g, '').split(';').map(d => d.slice(0, d.indexOf(':')).trim()).filter(Boolean);
```

- [ ] **Step 4: Lower `saturate()` for nested materials in dark Clear**

In `styles/glass.css`, after the block that ends

```css
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.14), inset 0 14px 22px -16px rgba(255, 255, 255, 0.16);
  --color-tone-danger: #F4BFBB;
}

/* Registered so it does not inherit: a lens tile's inner glow must not reach a nested `glass`
```

insert, between that block's `}` and the `/* Registered` comment:

```css
/* A material inside a material samples its parent's surface, which the parent's saturate() has
   already pushed once. A second 150% puts muted text on a sub-panel over the red orb at 3.8:1.
   Only dark Clear needs it; glassContrast.test.ts models every combination. */
:root[data-theme="dark"][data-glass="clear"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense) {
  --g-blur: blur(5px) saturate(100%);
}

```

- [ ] **Step 5: Run the tests**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head`
Expected: `# fail 0`. If a nested case still fails, follow the global order: lower `saturate()` in this rule to 90%, then darken the named ink inside its scoped block (multiply each channel by 0.95, keep the hue), then raise that combination's `--g-tint` by 0.02. Re-run after each change. The screen check of this model is in Task 8.

- [ ] **Step 6: Isolation, build, commit**

Run: `.superpowers/glass-v2/v1-same.sh b0/t3 && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs`
Expected: eight `identical` lines, a `built in` line, `check-glass-chunk: ok`.

```bash
git add styles/glass.css utils/glassContrast.test.ts
git commit -F - <<'EOF'
test(ui): model nested glass, and stop dark Clear saturating twice

A nested backdrop-filter samples its parent's surface, which the parent's
saturate(150%) has already pushed, so muted text on a sub-panel over the
red orb modelled 3.8:1. Nested materials in dark Clear drop to
saturate(100%) (4.78:1); the other combinations already pass. The test
also pins the dark pill hairline to the tile hairline, and declared()
now skips comments.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 4: The widened sweep guard and its allowlist

Tracker: `[GLASS-18]`.

**Files:**
- Create: `utils/glassSweep.ts`
- Modify: `utils/glassSweep.test.ts` (whole file below)

**Interfaces:**
- Produces: `WIDE`, `stripComments`, `sweptFiles(root)`, `exemptLine(lines, i)`, `PERMANENT_FILES`, `PERMANENT_LINES`, `wideHits(root): [file, line][]` from `utils/glassSweep.ts`; `ALLOWLIST` in the test, which Tasks 5–7 and every later batch edit.

The existing guard blocks only `bg-accent-gray/N`, `bg-carbon-black`, `backdrop-blur` and `bg-carbon-fiber`, which is how the fixed fills in the spec's inventory got through. The wide pattern adds `bg-black/`, `bg-white/`, `bg-pure-white/`, `bg-elev-`, `bg-[#` and `bg-*-900/`, state prefixes included (a `hover:bg-pure-white/5` row hover is one of the fills the spec converts). Two kinds of exception stay apart:
- **Permanent:** the solid-on-purpose screens (`RedFlagScreen`, `EasterEgg`, `LightField`, `Toast`), a `glass:solid` note on the line or the line above, a native `<option>`, and documented tints (the neutral tone in `tokens.ts`, the `Meter` track). Team tints are inline `withAlpha` styles and never match. They live in `glassSweep.ts`.
- **Allowlist:** every other current offender, keyed by file and a substring of the line (the first 100 characters of the trimmed line, not a line number, which drifts). Each batch deletes its own entries. A shared component that keeps a v1 path (`Banner`, `LoadingSkeleton`, `DataTable`) keeps its entries until promotion deletes that path. A stale entry fails the suite.

- [ ] **Step 1: Write the scan**

Create `utils/glassSweep.ts`:

```ts
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Apart from glassSweep.test.ts so the allowlist generator in the rollout plan (batch 0, Task 4) can import it.

export const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'liquid-glass' ? [] : walk(p);
    return /\.(tsx?|jsx?)$/.test(name) ? [p] : [];
  });

export const sweptFiles = (root: string): string[] =>
  [...walk(join(root, 'components')), join(root, 'App.tsx')].map(p => relative(root, p));

// The OS paints a native <option> popup; a `glass:solid` note marks a deliberate solid surface.
export const exemptLine = (lines: string[], i: number): boolean =>
  lines[i].includes('<option') || `${lines[i - 1] ?? ''}${lines[i]}`.includes('glass:solid');

// A fill from a class looks the same in Clear and Frosted, and on a glass element it loses to the
// material's background shorthand, which Tailwind emits later.
export const WIDE = /(?<![\w-])bg-(?:black\/|white\/|pure-white\/|elev-|\[#|[a-z]+-900\/)/;

// Solid on purpose (DESIGN.md, Depth). These never leave.
export const PERMANENT_FILES: Readonly<Record<string, string>> = {
  'components/RedFlagScreen.tsx': 'pinned-dark stage',
  'components/EasterEgg.tsx': 'pinned-dark stage',
  'components/ui/LightField.tsx': 'the canvas',
  'components/Toast.tsx': 'pinned-dark tone fills',
};

// Documented tints (DESIGN.md, Semantic Tones). Team tints are inline withAlpha() styles and never match.
export const PERMANENT_LINES: readonly (readonly [file: string, substring: string])[] = [
  ['components/ui/tokens.ts', "neutral: { text: 'text-highlight-silver'"],
  ['components/ui/Meter.tsx', 'w-full rounded-full bg-pure-white/10 overflow-hidden'],
];

export const wideHits = (root: string): [file: string, line: string][] =>
  sweptFiles(root).filter(f => !(f in PERMANENT_FILES)).flatMap(f => {
    const lines = readFileSync(join(root, f), 'utf8').split('\n');
    return lines.flatMap((line, i): [string, string][] =>
      WIDE.test(stripComments(line)) && !exemptLine(lines, i)
        && !PERMANENT_LINES.some(([pf, sub]) => pf === f && line.includes(sub))
        ? [[f, line.trim()]] : []);
  });
```

- [ ] **Step 2: Write the tests, with an empty allowlist**

Replace `utils/glassSweep.test.ts` with:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments, sweptFiles, exemptLine, WIDE, PERMANENT_LINES, wideHits } from './glassSweep.ts';

/**
 * Every surface goes through a glass material utility (DESIGN.md, Material). This test finds
 * hand-rolled surface classes in components/ and App.tsx, translucent or solid. An unlisted file
 * must contain none; a file in NOT_YET_SWEPT must still contain one, so the list can only shrink.
 */
const ROOT = new URL('..', import.meta.url).pathname;
const SURFACE = /bg-accent-gray\/\d+|bg-carbon-black\/\d+|backdrop-blur|bg-carbon-fiber/;
// A solid surface token hides the light field as surely as a translucent one. A line keeps one
// only with a `glass:solid` note on it or the line above (the canvas itself, an opaque
// transition), or on a native <option>, whose popup the OS paints.
const SOLID = /(?<![\w-])bg-(?:carbon-black|accent-gray)(?![\w/-])/;

// Empty: every surface is a material. A new entry here is a regression.
const NOT_YET_SWEPT = new Set<string>([]);

const files = sweptFiles(ROOT);
const hasSolid = (src: string) => {
  const lines = src.split('\n');
  return lines.some((line, i) => SOLID.test(stripComments(line)) && !exemptLine(lines, i));
};

const offending = files.filter(f => {
  const src = readFileSync(join(ROOT, f), 'utf8');
  return SURFACE.test(stripComments(src)) || hasSolid(src);
});

test('no hand-rolled surface outside the not-yet-swept list', () => {
  const stray = offending.filter(f => !NOT_YET_SWEPT.has(f));
  assert.deepEqual(stray, [], 'Use a glass material utility (see the sweep rules in the plan)');
});

test('the not-yet-swept list only names files that still need sweeping', () => {
  const done = [...NOT_YET_SWEPT].filter(f => !offending.includes(f));
  assert.deepEqual(done, [], 'Remove these from NOT_YET_SWEPT: they are clean now');
});

// ── The wide sweep (v2 rollout spec, section 2, Guard) ──
test('the wide sweep catches the fills the rollout names, and only those', () => {
  for (const cls of ['bg-black/20', 'bg-white/5', 'bg-pure-white/[0.07]', 'bg-elev-1', 'bg-[#008CFF]',
    'bg-red-900/30', 'bg-amber-900/30', 'bg-indigo-900/90', 'hover:bg-pure-white/10']) {
    assert.ok(WIDE.test(`className="${cls}"`), cls);
  }
  for (const cls of ['bg-primary-red/10', 'bg-green-500/10', 'text-white/50', 'border-pure-white/10',
    'bg-pure-white', 'from-black/20', 'glass-dense']) {
    assert.ok(!WIDE.test(`className="${cls}"`), cls);
  }
});

// Shrinks batch by batch: converting a page deletes that page's entries. Keyed by the start of the
// trimmed line rather than a line number, which drifts with every edit above it.
const ALLOWLIST: [file: string, substring: string][] = [
];

const hits = wideHits(ROOT);

test('no hand-rolled fill outside the allowlist', () => {
  const stray = hits.filter(([f, line]) => !ALLOWLIST.some(([af, sub]) => af === f && line.includes(sub)));
  assert.deepEqual(stray, [], 'Put the fill on its own glass layer, or a documented exception in glassSweep.ts');
});

test('every allowlist entry still matches a line, so fixed ones get removed', () => {
  const stale = ALLOWLIST.filter(([af, sub]) => !hits.some(([f, line]) => f === af && line.includes(sub)));
  assert.deepEqual(stale, [], 'Remove these from ALLOWLIST: the line is fixed or gone');
});

test('every permanent line exception still names a line with a fill', () => {
  const stale = PERMANENT_LINES.filter(([f, sub]) =>
    !readFileSync(join(ROOT, f), 'utf8').split('\n').some(line => line.includes(sub) && WIDE.test(line)));
  assert.deepEqual(stale, [], 'Remove these from PERMANENT_LINES');
});
```

- [ ] **Step 3: Run it to see it fail**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head`
Expected: exactly one failure, `no hand-rolled fill outside the allowlist`. The `WIDE` and permanent-line tests pass.

- [ ] **Step 4: Generate the allowlist and paste it**

```bash
node --experimental-transform-types --no-warnings --input-type=module -e "
const { wideHits } = await import('./utils/glassSweep.ts');
const seen = new Set();
for (const [file, line] of wideHits(process.cwd())) {
  const entry = JSON.stringify([file, line.slice(0, 100)]);
  if (!seen.has(entry)) { seen.add(entry); console.log('  ' + entry + ','); }
}" | tee /dev/stderr | wc -l
```

Expected: the entries, then `128` (142 offending lines in 44 files at `b5abe7a`, 128 distinct after repeated lines collapse; Tasks 1–3 touch none of them). Paste the printed lines, unchanged, between `const ALLOWLIST: [file: string, substring: string][] = [` and `];`. Nine of them are Home's (`components/Dashboard.tsx`): five hero skeleton bars, three standings skeleton bars and the `isYou ?` row. Tasks 6 and 7 remove those.

- [ ] **Step 5: Run the tests, commit**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)"`
Expected: `# fail 0`.

```bash
git add utils/glassSweep.ts utils/glassSweep.test.ts
git commit -F - <<'EOF'
test(ui): widen the glass sweep to every fixed fill, with a shrinking allowlist

The sweep only knew bg-accent-gray, bg-carbon-black, backdrop-blur and
bg-carbon-fiber, so fills inside glass that look the same in Clear and
Frosted went unnoticed. It now catches bg-black/, bg-white/,
bg-pure-white/, bg-elev-, bg-[# and bg-*-900/. The 128 current offenders
start on an allowlist keyed by file and line text that each batch
shrinks, and a stale entry fails. The solid-on-purpose screens and the
documented tints are permanent exceptions in glassSweep.ts.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 5: Glass `Banner` tones inside the v2 scope

Tracker: `[GLASS-18]`.

**Files:**
- Modify: `components/ui/Banner.tsx`, `components/ui/tokens.ts`
- Test: `utils/glassContrast.test.ts`

**Interfaces:**
- Consumes: `useGlassV2` (Task 1), `v2`, `v2Backdrops`, `v2Block`, `hexRgb`, `THEMES` (test file).
- Produces: `BANNER_TINT: Record<'info' | 'success' | 'warning' | 'danger', string>` and `BANNER_TINT_ALPHA` in `components/ui/tokens.ts`.

**Decision: scoped, through the context.** Inside a v2 page the four solid tones become `glass-raised` with the tone's hue painted inline as a tint under the material and as a 2px bottom edge. That is how `Tile` paints a team accent (inline `backgroundColor` beneath the gradient layers, inline border colour), and it is the only way that works: a `bg-*` or `border-*` class loses to the material's shorthands on Tailwind's emit order. Outside a v2 page `Banner` renders exactly as today.

**Trade-off, stated for the user.** The three announcement banners (results, general, maintenance) render in `App.tsx`'s shell, above every `PageShell`, so no page's scope reaches them: they keep their solid tones until promotion (batch 6), like the header and tab bar. The only live `Banner`s inside a page are admin's (`ManageSchedulePage` warning, `AdminUserProfileView` neutral), which convert in batch 5. In batch 0 the glass tones are seen in the preview (`?v2&banners`) only. Doing it unscoped would change every v1 page, which the global constraints forbid.

Text in the v2 path: the title keeps `text-pure-white` (it flips to near-black in light), the message moves to `text-highlight-silver` (the muted ink, darkened in the light v2 blocks), the icon to the tone's `TONE_THEME` text token. Starting tint: 0.24. The model puts muted text at about 7.4:1 in dark Clear and 7.7:1 in light Clear at that value, because `--g-tint-raised` covers most of it.

- [ ] **Step 1: Write the failing test**

In `utils/glassContrast.test.ts`, change the `tokens.ts` import added in Task 2 to:

```ts
import { GLOW_SHADOW, BANNER_TINT, BANNER_TINT_ALPHA } from '../components/ui/tokens.ts';
```

Append:

```ts
// Banner tones inside the v2 scope: glass-raised with the tone's hue as a tint beneath the material,
// the way Tile paints a team accent. Title and message must hold over every orb.
for (const [tone, hue] of Object.entries(BANNER_TINT)) {
  for (const theme of ['dark', 'light'] as const) {
    for (const glass of ['clear', 'frosted'] as const) {
      test(`v2 ${theme} · ${glass}: ${tone} banner text reaches 4.5:1`, () => {
        const inks: [string, Rgb][] = theme === 'dark'
          ? [['body', THEMES.dark.inks.body], ['muted', THEMES.dark.inks.muted]]
          : [['body', THEMES.light.inks.body], ['muted', hexRgb(prop(v2Block('light', glass), '--color-highlight-silver'))]];
        for (const [where, field] of v2Backdrops(theme)) {
          const toned = over([...hexRgb(hue), BANNER_TINT_ALPHA], applyFilter(field, v2(theme, glass, '--g-blur')));
          const tinted = over(parseRgba(v2(theme, glass, '--g-tint-raised')), toned);
          for (const surface of [tinted, over(parseRgba(v2(theme, glass, '--g-hi')), tinted)]) {
            for (const [name, ink] of inks) {
              const ratio = contrast(ink, surface);
              assert.ok(ratio >= 4.5, `${name} ink over the ${where} is ${ratio.toFixed(2)}:1`);
            }
          }
        }
      });
    }
  }
}
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|BANNER_TINT|SyntaxError" | head`
Expected: the contrast file fails to load: `tokens.ts` does not export `BANNER_TINT`.

- [ ] **Step 3: The tint values**

In `components/ui/tokens.ts`, after the `TONE_THEME` object (line 53), add:

```ts

/**
 * A Banner tone inside the v2 glass scope: the hue as a tint beneath glass-raised and as its bottom
 * edge. Solid hues (indigo-500, green-500, amber-500, Rosso), not the text inks, which darken in light.
 */
export const BANNER_TINT: Record<Exclude<Tone, 'neutral'>, string> = {
  info: '#6366F1', success: '#22C55E', warning: '#F59E0B', danger: '#DA291C',
};
export const BANNER_TINT_ALPHA = 0.24;
```

- [ ] **Step 4: The v2 path in `Banner`**

In `components/ui/Banner.tsx`, replace line 2

```tsx
import { type Tone } from './tokens.ts';
```

with

```tsx
import { BANNER_TINT, BANNER_TINT_ALPHA, TONE_THEME, withAlpha, type Tone } from './tokens.ts';
import { useGlassV2 } from './PageShell.tsx';
```

Replace the start of the component, from `const t = BANNER_TONE[tone];` through the outer `<div className=…>` line:

```tsx
  const t = BANNER_TONE[tone];
  return (
    <div className={`${t.bg} ${t.border} text-pure-white px-4 py-3 border-b-2 flex flex-col sm:flex-row items-center justify-between gap-3 animate-fade-in-down ${className}`}>
```

with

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
    <div style={style} className={`${surface} text-pure-white px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 animate-fade-in-down ${className}`}>
```

Then replace the two reads of the old fields:

```tsx
            <Icon className={`w-6 h-6 ${t.accent}`} />
```

with

```tsx
            <Icon className={`w-6 h-6 ${accent}`} />
```

and

```tsx
          {message && <p className={`text-xs mt-1 italic ${t.body}`}>{message}</p>}
```

with

```tsx
          {message && <p className={`text-xs mt-1 italic ${body}`}>{message}</p>}
```

The `BANNER_TONE` lines are unchanged, so their allowlist entries stay until promotion deletes the v1 path.

- [ ] **Step 5: Run the tests**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head`
Expected: `# fail 0`.

- [ ] **Step 6: Look, measure, prove v1 unchanged**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do
  node $S/shot.mjs \"http://localhost:5199/dev-preview.html?still&theme=\$t&glass=\$g&v2&banners\" $S/b0/t5/banners-\$t-\$g.png > $S/b0/t5/probes-\$t-\$g.txt
done; done"
bash <<'EOF'
S=.superpowers/glass-v2
for c in dark-clear dark-frosted light-clear light-frosted; do
  ink=C0C0C0; [[ $c == light-* ]] && ink=424247
  for tone in info success warning danger; do
    pts=$(grep "^probe banner-$tone " $S/b0/t5/probes-$c.txt | cut -d' ' -f3-)
    echo "$c $tone $(python3 $S/sample.py $S/b0/t5/banners-$c.png $ink $pts | tail -1)"
  done
done
EOF
$S/v1-same.sh b0/t5
```

(The sampling loop runs in bash because zsh does not split the unquoted `$pts` into separate points.)

Expected: sixteen `worst` lines, each 4.5:1 or better; eight `identical` lines from `v1-same.sh` (the v1 banners view is unchanged). Open the four `banners-*.png`: the info, success, warning and danger banners are glass (the field shows through in Clear, softly in Frosted), each tone is recognisable by its bottom edge and tint, and the neutral banner looks as it did. If two tones cannot be told apart in any combination, raise `BANNER_TINT_ALPHA` by 0.08 (at most 0.40), re-run Step 5 and this step.

- [ ] **Step 7: Build and commit**

Run: `npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs`
Expected: `built in`, `check-glass-chunk: ok`.

```bash
git add components/ui/Banner.tsx components/ui/tokens.ts utils/glassContrast.test.ts
git commit -F - <<'EOF'
feat(ui): glass Banner tones inside a v2 page

Inside a page that passes glassV2, the info, success, warning and danger
banners are glass-raised with the tone's hue painted inline as a tint
beneath the material and as the bottom edge, as Tile paints a team
accent. Outside the scope nothing changes, which also keeps the shell's
announcement banners solid until promotion. The contrast test holds
banner text to 4.5:1 over every orb.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 6: Glass loading placeholders

Tracker: `[GLASS-18]`.

**Files:**
- Modify: `components/LoadingSkeleton.tsx:5-7`, `components/Dashboard.tsx` (the two skeleton blocks)
- Test: `utils/glassSweep.test.ts` (allowlist entries)

**Interfaces:**
- Consumes: `useGlassV2` (Task 1).
- Produces: `Skeleton` renders `glass-dense` inside a v2 page. `ListSkeleton`, `CardGridSkeleton` and `ProfileSkeleton` compose it, so they follow.

Same scoping as `Banner`, for the same reason. `AppSkeleton` and its `Bar` are left alone: they render before the app, outside every page. Home's own pulse bars (the hero while schedules load, the standings preview while the league table loads) move onto `Skeleton`, which takes their eight allowlist entries off. Inside a tile each bar is nested glass, which Task 3 modelled.

- [ ] **Step 1: The scoped `Skeleton`**

In `components/LoadingSkeleton.tsx`, add after `import React from 'react';`:

```tsx
import { useGlassV2 } from './ui/PageShell.tsx';
```

and replace

```tsx
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`animate-pulse bg-pure-white/5 rounded ${className}`} />
);
```

with

```tsx
// Inside a v2 page a placeholder is glass, so it answers Clear and Frosted like the tile it stands in for.
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => {
  const v2 = useGlassV2();
  return <div className={`animate-pulse ${v2 ? 'glass-dense' : 'bg-pure-white/5'} rounded ${className}`} />;
};
```

- [ ] **Step 2: Home's bars onto `Skeleton`**

In `components/Dashboard.tsx`, add after the `ChampionHero` import:

```tsx
import { Skeleton } from './LoadingSkeleton.tsx';
```

Replace the hero placeholder

```tsx
          <Tile glow padding="lg">
            <div className="animate-pulse flex flex-col lg:flex-row lg:items-center gap-6">
              <div className="flex-1 flex flex-col items-center lg:items-start gap-3">
                <div className="h-4 w-40 rounded bg-pure-white/10" />
                <div className="h-10 w-64 max-w-full rounded bg-pure-white/10" />
                <div className="h-4 w-48 rounded bg-pure-white/10" />
              </div>
              <div className="lg:w-72 shrink-0 flex flex-col gap-3">
                <div className="h-16 rounded-xl bg-pure-white/10" />
                <div className="h-12 rounded-xl bg-pure-white/10" />
              </div>
            </div>
          </Tile>
```

with

```tsx
          <Tile glow padding="lg">
            <div className="flex flex-col lg:flex-row lg:items-center gap-6">
              <div className="flex-1 flex flex-col items-center lg:items-start gap-3">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-10 w-64 max-w-full" />
                <Skeleton className="h-4 w-48" />
              </div>
              <div className="lg:w-72 shrink-0 flex flex-col gap-3">
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-12 rounded-xl" />
              </div>
            </div>
          </Tile>
```

and the standings placeholder

```tsx
              <div className="animate-pulse space-y-1">
                {[0, 1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="flex items-center gap-3 px-2 py-2.5">
                    <div className="w-6 h-4 rounded bg-pure-white/10" />
                    <div className="h-4 flex-1 rounded bg-pure-white/10" style={{ maxWidth: `${70 - i * 6}%` }} />
                    <div className="w-12 h-4 rounded bg-pure-white/10" />
                  </div>
                ))}
              </div>
```

with

```tsx
              <div className="space-y-1">
                {[0, 1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="flex items-center gap-3 px-2 py-2.5">
                    <Skeleton className="w-6 h-4" />
                    <div className="flex-1" style={{ maxWidth: `${70 - i * 6}%` }}><Skeleton className="h-4 w-full" /></div>
                    <Skeleton className="w-12 h-4" />
                  </div>
                ))}
              </div>
```

(The parent `animate-pulse` goes because each `Skeleton` pulses itself; two would multiply.)

- [ ] **Step 3: Run the sweep to see what changed**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head`
Expected: one failure, `every allowlist entry still matches a line`, listing the eight `components/Dashboard.tsx` skeleton entries (each a `<div className="… rounded bg-pure-white/10" …` or `<div className="h-16 rounded-xl …"` / `"h-12 rounded-xl …"` line) and the `components/LoadingSkeleton.tsx` entry that starts `<div className={\`animate-pulse bg-pure-white/5 rounded`. No other failure.

- [ ] **Step 4: Update the allowlist**

In `utils/glassSweep.test.ts`, delete the eight Dashboard skeleton entries the failure listed, and replace the stale `LoadingSkeleton.tsx` entry with:

```ts
  ["components/LoadingSkeleton.tsx","v2 ? 'glass-dense' : 'bg-pure-white/5'"],
```

(It stays until promotion deletes the v1 path.)

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)"`
Expected: `# fail 0`.

- [ ] **Step 5: Look, prove v1 unchanged, commit**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do $S/shoot.sh $S/b0/t6 \"theme=\$t&glass=\$g&v2&banners\" \"skeleton-\$t-\$g\" 390,1200; done; done"
$S/v1-same.sh b0/t6
npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
```

Expected: eight `identical` lines (the v1 banners view holds a `ListSkeleton`, so the v1 placeholder is proven unchanged), `built in`, `check-glass-chunk: ok`. In the four `skeleton-*.png` the three placeholder rows below the banners are glass blocks with a hairline and rim, see-through in Clear.

```bash
git add components/LoadingSkeleton.tsx components/Dashboard.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): glass loading placeholders inside a v2 page

Skeleton is glass-dense inside a page that passes glassV2, so the list,
card-grid and profile placeholders answer Clear and Frosted like the
tiles they stand in for. Home's own pulse bars move onto Skeleton, which
takes their eight entries off the sweep allowlist. AppSkeleton renders
before the app and is unchanged.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 7: Home's two lists as glass lists

Tracker: `[GLASS-18]`.

**Files:**
- Modify: `components/Dashboard.tsx` (the Standings preview rows and the Last Grand Prix rows)
- Test: `utils/glassSweep.test.ts` (one allowlist entry)

**Interfaces:**
- Consumes: `glass-dense`, `withAlpha`, `teamColor`.
- Produces: the list pattern every later batch copies: plain rows clear above a `border-pure-white/10` hairline, highlighted rows as their own `glass-dense` element.

A list is one glass surface (the `Tile`). Plain rows get no fill. The leader and your row get their own `glass-dense` layer: the row element itself carries the material, because a `bg-*` or `ring-*` class on a glass element loses to its shorthands. In the Standings preview that is P1 and you (the same row if you lead); the gold rank still marks P1. In Last Grand Prix it is the winner.

**Decision on the team tint:** it survives. Every finisher row keeps its team colour as a 3px left edge, the documented "accent layered on a material" pattern. The winner's glass row also keeps the 10% tint, painted inline beneath the material as `Tile` paints a hex accent, where the material's density covers most of it. The plain rows lose their 10% fill: that fill is what looked the same in Clear and Frosted. All of it is inline style, so nothing is added to the sweep.

- [ ] **Step 1: The Standings preview rows**

In `components/Dashboard.tsx`, replace

```tsx
              {topSix.map((u, i) => {
                const isYou = u.id === user?.id;
                return (
                  <div key={u.id}
                    className={`flex items-center gap-3 px-2 py-2.5 rounded-lg ${
                      isYou ? 'bg-pure-white/[0.07] ring-1 ring-inset ring-pure-white/25' : ''
                    } ${i > 0 ? 'mt-0.5' : ''}`}>
```

with

```tsx
              {topSix.map((u, i) => {
                const lit = i === 0 || u.id === user?.id;
                return (
                  <div key={u.id}
                    className={`flex items-center gap-3 px-2 py-2.5 ${
                      lit ? 'rounded-xl glass-dense' : 'border-b border-pure-white/10 last:border-b-0'
                    }`}>
```

- [ ] **Step 2: The Last Grand Prix rows**

Replace

```tsx
              <div className="space-y-1.5">
                {topFinishers.map((d, i) => {
                  const color = teamColor(d.constructorId, allConstructors);
                  return (
                    <div key={d.id}
                      style={color ? { borderColor: withAlpha(color, 0.45), backgroundColor: withAlpha(color, 0.1) } : undefined}
                      className="flex items-center gap-3 rounded-lg border border-pure-white/10 px-3 py-2">
```

with

```tsx
              <div>
                {topFinishers.map((d, i) => {
                  const color = teamColor(d.constructorId, allConstructors);
                  // Inline, so it lands on the winner's glass row too: a border class loses to the material's shorthand.
                  const edge: React.CSSProperties = color ? { borderLeftWidth: 3, borderLeftStyle: 'solid', borderLeftColor: color } : {};
                  return (
                    <div key={d.id}
                      style={i === 0 && color ? { ...edge, backgroundColor: withAlpha(color, 0.1) } : edge}
                      className={`flex items-center gap-3 px-3 py-2 ${
                        i === 0 ? 'rounded-xl glass-dense' : 'border-b border-pure-white/10 last:border-b-0'
                      }`}>
```

- [ ] **Step 3: Run the sweep to see what changed**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head`
Expected: one failure, `every allowlist entry still matches a line`, listing `["components/Dashboard.tsx","isYou ? 'bg-pure-white/[0.07] ring-1 ring-inset ring-pure-white/25' : ''"]`.

- [ ] **Step 4: Remove it, run everything**

Delete that entry from `ALLOWLIST`. Then confirm Home has no entry left:

```bash
grep -c '"components/Dashboard.tsx"' utils/glassSweep.test.ts
npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs
.superpowers/glass-v2/v1-same.sh b0/t7
```

Expected: `0`, `# fail 0`, `built in`, `check-glass-chunk: ok`, eight `identical` lines. The preview's `?nested` list uses the same row classes, so Task 8's shots show this pattern; the real rows are seen in Task 9 (if the signed-in route works) and at the user's review.

- [ ] **Step 5: Commit**

```bash
git add components/Dashboard.tsx utils/glassSweep.test.ts
git commit -F - <<'EOF'
feat(ui): Home's standings and last-result lists as glass lists

Plain rows are clear above a hairline; the leader and your row in the
standings preview, and the winner in the last result, are their own
glass-dense layer. The old highlight was a fill and ring class that
looked the same in Clear and Frosted. Team colours stay as an inline
left edge, plus a tint beneath the winner's glass.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task 8: The nested-glass spike (human gate)

Tracker: `[GLASS-18]`. Nothing in this task is committed: every file lives under `.superpowers/glass-v2/`.

**Files:**
- Create (gitignored): shots and probe files under `.superpowers/glass-v2/b0/t8/`

**Interfaces:**
- Consumes: the preview's `?nested` and `?banners` views (Task 1), `shot.mjs`, `shoot.sh`, `sample.py`, `perf.mjs`, the model figures from Task 3.
- Produces: the user's verdict on nested glass, recorded in `[GLASS-18]`'s Evidence. Batches 1–6 convert sub-panels only after a yes.

The `?nested` view is a glass tile holding a full-glass sub-panel, a glass list (clear hairline rows, the leader and your row on `glass-dense`) and a grid of four `StatTile`s on their default lens.

- [ ] **Step 1: Shoot all four combinations, headless and real**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do
  $S/shoot.sh $S/b0/t8 \"theme=\$t&glass=\$g&v2&nested\" \"nested-\$t-\$g\" 390,1100
  node $S/shot.mjs \"http://localhost:5199/dev-preview.html?still&theme=\$t&glass=\$g&v2&nested\" $S/b0/t8/real-\$t-\$g.png > $S/b0/t8/probes-\$t-\$g.txt
done; done"
cat $S/b0/t8/probes-dark-clear.txt
```

Expected: four headless and four real-browser PNGs; the probe file names `sub-panel`, `your-row` and `lens-0` to `lens-3` (the lens hosts only bend in the real browser and in Clear).

- [ ] **Step 2: Check the nested model against the screen**

```bash
bash <<'EOF'
S=.superpowers/glass-v2
for c in dark-clear dark-frosted light-clear light-frosted; do
  ink=C0C0C0; [[ $c == light-* ]] && ink=424247
  for p in sub-panel your-row lens-0 lens-1 lens-2 lens-3; do
    pts=$(grep "^probe $p " $S/b0/t8/probes-$c.txt | cut -d' ' -f3-)
    [ -n "$pts" ] && echo "$c $p $(python3 $S/sample.py $S/b0/t8/real-$c.png $ink $pts | tail -1)"
  done
done
EOF
```

(The loop runs in bash because zsh does not split the unquoted `$pts` into separate points.)

Expected: every `worst` at 4.5:1 or better. The model's worst for muted ink on a nested `glass` panel is 4.78 (dark Clear), 6.89 (dark Frosted), 5.18 (light Clear) and 8.64 (light Frosted), each over the brightest orb peak; the screen samples sit wherever the panel happens to lie, so they should come out at or above those figures. If the `sub-panel` worst in any combination is more than 0.5 below its model figure, the model is wrong about what a nested backdrop sees (for example the browser gives the panel only its parent's own paint, not the filtered page). Stop and report the figures instead of tuning.

- [ ] **Step 3: The frame-rate rule on the nested view**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh node $S/perf.mjs 'http://localhost:5199/dev-preview.html?theme=dark&glass=clear&v2&nested' $S/b0/t8/perf-nested.png
```

Expected: one JSON line with `"pass":true` and `canvases` equal to 4k (Task 2 Step 5). If it fails, record it: the stat-tile budget is set per page in batches 1–6, and this spike only says whether four lens tiles inside a tile can hold the rule.

- [ ] **Step 4: Human gate — the iPhone check**

Stop. Give the user the eight PNG paths from Step 1, the sampled figures from Step 2, the perf line, and this command (same Wi-Fi; the LAN address is in `.superpowers/glass-v2/vite.log`):

```bash
.superpowers/glass-v2/run-preview.sh bash -c 'read -r -p "Press Enter to stop the preview "'
```

URLs to open on the iPhone, in Clear and Frosted, dark and light (change `theme=` and `glass=`):

```text
http://<LAN address>:5199/dev-preview.html?theme=dark&glass=clear&v2&nested
http://<LAN address>:5199/dev-preview.html?theme=dark&glass=clear&v2&banners
```

Ask four questions: does the sub-panel read as a lighter, edged panel inside the tile rather than a second window; are the leader and your row clearly lifted while the other rows stay clear; do the four stat tiles bend and keep up while scrolling; do the four banner tones read as glass and stay recognisable. Record the answers in the Evidence of `[GLASS-18]`. If the user rejects nested glass, stop the batch here and report: the spec's "full glass for every sub-panel" decision has to be revisited before any page converts.

---

### Task 9: The signed-in screenshot route (spike)

Tracker: `[GLASS-18]`. Nothing in this task is committed.

**Files:**
- Create (gitignored): `.superpowers/glass-v2/signed-in.mjs`, `.superpowers/glass-v2/signed-in-route.json`, shots under `.superpowers/glass-v2/b0/si/`

**Interfaces:**
- Consumes: `playwright-core` and the sign-in recipe of the E2E harness (worktree `/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-harness/`, branch `feat/e2e-harness`, unmerged); the staging member account from `.env.e2e`.
- Produces: `signed-in-route.json` with `{ "route": "signed-in" | "preview-mocks", "ok", "at", "base", "shots", "blocked", "reason"? }`, which decides how batches 1–6 verify their pages.

What the harness does, read from `e2e/setup/auth.setup.ts`, `e2e/lib/app.ts`, `e2e/lib/env.ts` and `e2e/lib/guards.ts`: credentials come from `.env.e2e` (gitignored, mode 600) as `E2E_MEMBER_EMAIL` / `E2E_MEMBER_PASSWORD`, found at the repo root or, from a worktree, in the main checkout (`/Users/jhh/Codebase/jhh-ai/lights-out-league/.env.e2e`, which exists); `E2E_ENV_FILE` overrides. Sign-in goes through the UI: wait for the `Environment: STAGING` status badge, fill `#login-email` and `#login-password`, click `Log In`, wait for `#login-email` to hide. Every request naming a production project, number or host is aborted, and so is every write (Firestore writes, identity-toolkit account changes, Cloud Functions and Cloud Run calls); sign-in works read-only. Firebase throttles password sign-ins per account (`TOO_MANY_ATTEMPTS_TRY_LATER`), so this script signs in once per run and reuses that one context for every shot. It never prints a credential.

- [ ] **Step 1: Write the script**

`.superpowers/glass-v2/signed-in.mjs`:

```js
// signed-in.mjs <outdir>: sign in once to the local app (--mode staging) as the E2E member and shoot
// Home and Standings at 390x844 in all four combinations. Read-only and never production, by the
// E2E harness's own request rules (e2e/lib/guards.ts). Credentials are read, never printed.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(process.env.PW_FROM ?? '/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-harness/e2e/');
const { chromium } = require('playwright-core');
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const BASE = process.env.SI_BASE ?? 'http://127.0.0.1:5198';
const OUT = process.argv[2];
const RESULT = '/Users/jhh/Codebase/jhh-ai/lights-out-league/.superpowers/glass-v2/signed-in-route.json';
const ENV_FILE = process.env.E2E_ENV_FILE ?? '/Users/jhh/Codebase/jhh-ai/lights-out-league/.env.e2e';

const result = { route: 'preview-mocks', ok: false, at: new Date().toISOString(), base: BASE, shots: [], blocked: [] };
const finish = (code) => {
  writeFileSync(RESULT, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result));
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

mkdirSync(OUT, { recursive: true });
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
try {
  await page.goto(`${BASE}/`);
  await page.getByRole('status', { name: 'Environment: STAGING' }).waitFor({ timeout: 30_000 });
  await page.locator('#login-email').fill(env.E2E_MEMBER_EMAIL);
  await page.locator('#login-password').fill(env.E2E_MEMBER_PASSWORD);
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  await page.locator('#login-email').waitFor({ state: 'hidden', timeout: 30_000 });
  await signedIn();
  for (const [name, path] of [['home', '/'], ['standings', '/standings']]) {
    for (const theme of ['dark', 'light']) {
      for (const glass of ['clear', 'frosted']) {
        await page.evaluate(([t, g]) => { localStorage.setItem('lol_theme', t); localStorage.setItem('lol_glass', g); }, [theme, glass]);
        await page.goto(`${BASE}${path}`);
        await signedIn();
        await page.waitForTimeout(4000); // the listeners land, the sign-in cover clears, the engine draws
        const file = `${OUT}/${name}-${theme}-${glass}.png`;
        await page.screenshot({ path: file });
        result.shots.push(file);
      }
    }
  }
  result.ok = true;
  result.route = 'signed-in';
} catch (e) {
  result.reason = redact(String(e).split('\n')[0]);
}
await browser.close();
finish(result.ok ? 0 : 1);
```

- [ ] **Step 2: Run it once**

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
npx vite --mode staging --port 5198 --strictPort --host > $S/app.log 2>&1 &
APP=$!
for _ in $(seq 1 120); do curl -sf http://127.0.0.1:5198/ >/dev/null && break; sleep 0.5; done
node $S/signed-in.mjs $S/b0/si; kill $APP
git status --short
```

Expected: one JSON line with `"ok":true`, `"route":"signed-in"`, eight shot paths and `"blocked"` holding at most write attempts (`WRITE …`), never `FORBIDDEN`; an empty `git status`. Run it once only: a second password sign-in in quick succession risks the throttle.

If it ends otherwise, do not retry in a loop:
- exit 2 (`lacks E2E_MEMBER_EMAIL…`): the credentials are not available locally. Report it and stop: the fallback is per-page preview mocks.
- a `reason` naming `TOO_MANY_ATTEMPTS_TRY_LATER`: the throttle. Report it and stop; the user decides whether to try again later.
- a `reason` naming a referrer or API-key block: rerun once with the app on the harness's port, `--port 3100` and `SI_BASE=http://127.0.0.1:3100 node $S/signed-in.mjs $S/b0/si`. If that fails too, report and stop.
- any `FORBIDDEN` entry: stop at once and report it. Something in the local app reached for production.

- [ ] **Step 3: Confirm the shots are real pages, and record the route**

Open the eight PNGs. Home must show the signed-in Home (the member's name in the header, the hero, Your Season) in v2 glass; Standings must show the leaderboard in its unconverted v1 look. If any shot is the sign-in screen, a loading state or a blank page, set the route by hand:

```bash
node -e "const f='.superpowers/glass-v2/signed-in-route.json';const r=JSON.parse(require('fs').readFileSync(f,'utf8'));r.route='preview-mocks';r.reason='shots did not show signed-in pages';require('fs').writeFileSync(f,JSON.stringify(r,null,2)+'\n')"
```

Sample Home's real figures for the record (the layout differs from the preview, so these are not compared with `home-pre.txt`):

```bash
S=.superpowers/glass-v2
python3 $S/sample.py $S/b0/si/home-dark-clear.png C0C0C0 600,458 660,400 680,300 120,486 52,824 52,1016 | tail -1
python3 $S/sample.py $S/b0/si/home-light-clear.png 424247 600,458 660,400 680,300 120,486 52,824 52,1016 | tail -1
```

Expected: both 4.5:1 or better; if a point lands on text, the ratio there reads near 1:1 and the line is not meaningful, so note it rather than tuning. Record the route, the `blocked` list and these figures in `[GLASS-18]`'s Evidence. With `"signed-in"`, batches 1–6 verify each converted page with this script (one new `[name, path]` pair per page) and compare unconverted pages before and after; with `"preview-mocks"`, each batch builds a preview mock per page, as Home's was, and the user's sign-in review carries the real-app check.

---

### Task 10: Batch close, the design note, and the user's review

Tracker: `[GLASS-18]`.

**Files:**
- Modify: `DESIGN.md` (the Material section's v2 trial note; the `StatTile` component entry)

**Interfaces:**
- Consumes: everything above.
- Produces: one docs commit, then a stop for the user's review. No merge.

- [ ] **Step 1: The whole suite**

Run: `ls dev-preview.* 2>/dev/null; npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs && git status --short`
Expected: no `dev-preview` file listed, `# fail 0`, `built in`, `check-glass-chunk: ok`, an empty `git status`.

- [ ] **Step 2: v1 unchanged, Home unchanged**

```bash
S=.superpowers/glass-v2
$S/v1-same.sh b0/close
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do node $S/shot.mjs \"http://localhost:5199/dev-preview.html?still&theme=\$t&glass=\$g&v2&lens\" $S/b0/close/home-\$t-\$g.png >/dev/null; done; done"
$S/home-contrast.sh $S/b0/close/home | tee $S/b0/home-close.txt
```

Expected: eight `identical` lines, and five `worst` lines matching `home-pre.txt` within 0.05, which itself matched the trial's final figures (dark clear 6.09, dark frosted 6.95, light clear 4.85 with gold `#653E04` 4.54, light frosted 7.17) within 0.15. Every figure at 4.5:1 or better.

- [ ] **Step 3: The design note**

In `DESIGN.md`, in the Material section, replace the line

```markdown
Every other page is still v1. Do not add `data-glass-v2` or `lens` elsewhere until the rollout.
```

with

```markdown
### v2 rollout

The rollout (spec: `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md`) converts
pages batch by batch. A converted page passes `glassV2` to `PageShell`, which sets `data-glass-v2` on
the page root and provides the context `useGlassV2()` reads. Never write the attribute by hand.

- **Bending:** `StatTile` bends by default inside a v2 page; any other `Tile` opts in with `lens`.
  Outside a v2 page neither changes. Without `:has()` (iOS 15.0–15.3) a lens tile keeps the
  `glass-crystal` look, and admin never loads the engine.
- **Lists** are one glass surface: plain rows have no fill and a `border-pure-white/10` hairline;
  your row, the leader, the selected and the hovered row are each their own `glass-dense` element.
  Never put a `bg-*` or `ring-*` class on a glass element: the material's shorthands are emitted
  later and win. Team colours go inline, as an edge or a tint beneath the material.
- **Nested glass:** a sub-panel inside a tile is `glass`, one radius step smaller. Its backdrop is
  the parent's surface, so in dark Clear a nested material drops to `saturate(100%)`;
  `glassContrast.test.ts` models every combination.
- **Banners and placeholders:** inside a v2 page, `Banner` tones are `glass-raised` with the tone's
  hue as a tint beneath the material and as the bottom edge, and `Skeleton` is `glass-dense`. The
  shell's announcement banners sit outside every page and keep their solid tones until promotion.
- `utils/glassSweep.test.ts` refuses new hand-rolled fills (`bg-black/`, `bg-white/`,
  `bg-pure-white/`, `bg-elev-`, `bg-[#`, `bg-*-900/`). Its allowlist shrinks as each batch lands;
  the solid-on-purpose screens and documented tints are permanent exceptions in `utils/glassSweep.ts`.

Pages without `glassV2` are still v1.
```

In the `StatTile` entry, replace

```markdown
sparkline beneath. Delta colors itself — `green-400` up, `primary-red` down, `highlight-silver` flat.
```

with

```markdown
sparkline beneath. Delta colors itself — `tone-success` up, `tone-danger` down, `highlight-silver` flat.
```

- [ ] **Step 4: Commit**

```bash
git add DESIGN.md
git commit -F - <<'EOF'
docs(design): the glassV2 prop, glass lists and nested glass

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

- [ ] **Step 5: Human gate — the user reviews Home and the spike**

Stop. Give the user the `home-close.txt` figures, the Task 8 verdict, the Task 9 route, and these two commands, one at a time.

The real app (sign in; the LAN address is printed for the iPhone):

```bash
npm run dev -- --mode staging --host
```

The spike preview (LAN address in `.superpowers/glass-v2/vite.log`; open `?theme=dark&glass=clear&v2&nested` and `&v2&banners` as in Task 8):

```bash
.superpowers/glass-v2/run-preview.sh bash -c 'read -r -p "Press Enter to stop the preview "'
```

Ask them to check Home in all four combinations on desktop and iPhone (the hero and four stat tiles still bend, the standings preview shows P1 and their own row lifted on glass with clear rows between, the last result shows the winner on glass with team-colour edges), open Standings to confirm it is unchanged, and say "batch 0 is signed off" or what to change. Do not merge, push to `staging`, or start batch 1.

- [ ] **Step 6: Record the outcome**

Update tracker item `[GLASS-18]`: Commits (the SHAs and subjects of Tasks 1–7 and 10), Evidence (test count, the allowlist size after Task 7, which should be 119, the `home-close.txt` figures, the Task 8 figures and verdict, the Task 9 route and `blocked` list, the user's verdict). Leave Status `In Progress` and Released In `Unreleased`: nothing has reached staging.

---

## Next plans

Each is written only after the previous batch is signed off, and uses the route Task 9 recorded.

- `[GLASS-19]` Batch 1: Standings.
- `[GLASS-20]` Batch 2: Race and Schedule.
- `[GLASS-21]` Batch 3: Picks.
- `[GLASS-22]` Batch 4: Profile, League, Auth.
- `[GLASS-23]` Batch 5: Admin.
- `[GLASS-24]` Batch 6: Promotion.
