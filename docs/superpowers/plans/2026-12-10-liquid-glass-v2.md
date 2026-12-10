# Liquid Glass v2 (Home trial) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Clear glass see-through and the light theme vivid on the Home page only, with five tiles that bend the backdrop if a spike allows it, and leave every other page pixel-identical.

**Architecture:** The material utilities in `styles/glass.css` gain a border colour and inset-rim variable that default to today's look. Four blocks scoped to `[data-glass-v2]` (set on the Home root) carry the new values; the light field strengthens through `:root:has([data-glass-v2])`. `utils/glassContrast.test.ts` holds the scoped blocks to WCAG AA with `saturate()` modelled. `Tile` and `StatTile` gain a `lens` prop that mounts the vendored WebGL layer.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind v4 (`@utility`, `@theme`), `node --test`, the vendored `components/liquid-glass/` engine, headless Chromium from the Playwright cache for screenshots.

**Spec:** `docs/superpowers/specs/2026-12-10-liquid-glass-v2-design.md` (read it first; this plan covers its sequencing steps 1–6. Step 7, the rollout, gets its own plan after the user signs Home off.)

## Global Constraints

- Work on branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`. Never commit on `staging` or `prod`. Do not merge, push to `staging`, or deploy: this plan ends at the user's review of Home.
- Every commit message ends with a `Refs:` trailer naming the task's tracker item, then `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. A hook refuses a commit with no `Refs:` line.
- `git add` names exact paths. Never `git add -A` or `git add .`: the preview page (`dev-preview.html`, `dev-preview.tsx`) exists in the repo root while a preview runs and must never be committed.
- Run the app only with `--mode staging`. Never touch production.
- `npm run lint` is the typecheck (`tsc --noEmit`). `npm test` runs every `*.test.ts`. Both must pass before each commit.
- `utils/glassContrast.test.ts` parses `styles/glass.css` as text. Keep every colour a literal `rgba(r, g, b, a)` or `#RRGGBB`, keep each scoped selector exactly as written in this plan, and place the v2 blocks **after** every v1 block (the parser takes the first match).
- A glass utility never sets `position` and never uses `::before` or `::after`.
- Nothing imports `components/liquid-glass/engine`, `glass-lens` or `glass-layer` directly. The only door is `components/liquid-glass/lazy.tsx`.
- Read text reaches WCAG AA, 4.5:1, over every orb's peak. When a v2 assertion fails, tune in this order: lower `saturate()`, then change the ink, then raise the tint.
- Outside the `[data-glass-v2]` scope nothing may change appearance. The four category hues (GP red, Qualifying blue, Sprint yellow, Fastest Lap purple) never change hue, only shade.
- Comments explain a non-obvious why, never what. No new `.md` files other than this plan.

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `.superpowers/glass-v2/*` (gitignored) | Preview page, screenshot, sampling and frame-rate tools; spike result | 1 |
| `utils/contrast.ts`, `utils/contrast.test.ts` | `saturate()` and `applyFilter()` | 2 |
| `utils/glassContrast.test.ts` | v2 assertions | 3, 4 |
| `styles/glass.css` | Rim variables in the utilities, the scoped v2 blocks, the light field under `:has()`, `glass-crystal` | 3, 4, 5 |
| `styles/theme.css` | The `--color-tone-danger` token | 4 |
| `components/ui/Tile.tsx`, `StatTile.tsx` | Inline glow shadow; the `lens` prop | 3, 5 |
| `components/ui/tokens.ts`, `Countdown.tsx` | Red read text moves to `text-tone-danger` | 4 |
| `components/Dashboard.tsx`, `components/ChampionHero.tsx` | The scope attribute; `lens` on five tiles; two ink fixes | 3, 4, 5 |
| `DESIGN.md` | A short trial note under Material | 6 |

---

### Task 1: Preview tools and the bending spike

Tracker: `[GLASS-11]`. Nothing in this task is committed: every file lives under `.superpowers/glass-v2/`, which `.gitignore` already covers.

**Files:**
- Create: `.superpowers/glass-v2/preview.html`, `preview.tsx`, `run-preview.sh`, `shoot.sh`, `sample.py`, `perf.mjs`
- Create: `.superpowers/glass-v2/spike-result.json` (the task's deliverable)

**Interfaces:**
- Consumes: `GlassLayerSlot` from `components/liquid-glass/lazy.tsx` (props used: `tint`, `dark`, `blur`, `swell`, `pull`, `live`, `slack`).
- Produces: `run-preview.sh <command…>` (serves `http://localhost:5199/dev-preview.html` while the command runs, then removes the page); `shoot.sh <outdir> <query> <name>`; `sample.py <png> <ink-hex> x,y…`; `spike-result.json` with `{ "tiles": "five" | "hero" | "none", "live": boolean, "slackY": number }`, read by Task 5.

The preview page must live in the repo root while it is served: Tailwind only generates classes for files it scans, and it skips gitignored folders. `run-preview.sh` copies it in and always removes it.

- [ ] **Step 1: Write the preview page**

`.superpowers/glass-v2/preview.html`:

```html
<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<link href="https://fonts.googleapis.com/css2?family=Exo+2:wght@400;600;700;900&display=swap" rel="stylesheet">
<script>
  const q = new URLSearchParams(location.search);
  localStorage.setItem('lol_theme', q.get('theme') || 'dark');
  localStorage.setItem('lol_glass', q.get('glass') || 'clear');
  document.documentElement.dataset.theme = q.get('theme') || 'dark';
  document.documentElement.dataset.glass = q.get('glass') || 'clear';
  if (q.has('still')) document.write('<style>*,*::before,*::after{animation-duration:0.01ms!important;animation-iteration-count:1!important}</style>');
</script>
<style>
/* Mock of the dark trial values, for the spike only. Task 3 replaces it with real CSS. */
[data-mock] .glass{border:1px solid rgba(255,255,255,0.14);background:linear-gradient(rgba(12,12,14,0.14),rgba(12,12,14,0.14)) padding-box;-webkit-backdrop-filter:blur(5px) saturate(150%);backdrop-filter:blur(5px) saturate(150%)}
[data-mock] .glass:not([class*="shadow-"]){box-shadow:inset 1px 1px 0 rgba(255,255,255,.55),inset -1px -1px 0 rgba(255,255,255,.18),0 14px 34px -12px rgba(0,0,0,.6)}
</style>
</head><body><div id="root"></div><script type="module" src="/dev-preview.tsx"></script></body></html>
```

`.superpowers/glass-v2/preview.tsx`:

```tsx
import './styles/index.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider } from './contexts/ThemeContext.tsx';
import { LightField, Tile, StatTile, SectionHeader, Chip, GlassButton } from './components/ui/index.ts';
import { GlassLayerSlot } from './components/liquid-glass/lazy.tsx';
import { F1CarIcon } from './components/icons/F1CarIcon.tsx';

// ?theme= ?glass= ?still  ?mock (Task 1 look)  ?v2 (scope attribute)  ?spike=1|5  ?live ?slack  ?lens
const q = new URLSearchParams(location.search);
const SPIKE = Number(q.get('spike') || 0);
const lens = { lens: q.has('lens') } as object;
const ROWS = Array.from({ length: 40 }, (_, i) => [String(i + 1), i === 3 ? 'You' : `Member ${i + 1}`, (1412 - i * 31).toLocaleString()]);
const STATS: [string, string, string?][] = [['Championship Rank', '#4'], ['Total Points', '1,284', 'pts'], ['Last Grand Prix', '86', 'pts'], ['Points Per Event', '58']];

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
        <main data-mock={q.has('mock') ? '' : undefined} data-glass-v2={q.has('v2') ? '' : undefined}
          className="relative p-4 pt-[4.75rem] pb-28 space-y-6 max-w-5xl mx-auto">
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
                  <span className={`font-mono tabular-nums ${q.has('v2') ? 'text-tone-danger' : 'text-ghost-white'}`}>{pts}</span>
                </div>
              ))}
            </Tile>
          </div>
        </main>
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

(`text-tone-danger` is only used with `?v2`, and has no CSS until Task 4; before then that column renders in inherited ink. The v1 baselines never use it, so they stay comparable.)

- [ ] **Step 2: Write the tools**

`.superpowers/glass-v2/run-preview.sh`:

```bash
#!/bin/bash
# run-preview.sh <command...>: serve the preview on :5199 while the command runs, then clean up.
set -euo pipefail
REPO=/Users/jhh/Codebase/jhh-ai/lights-out-league
HERE="$REPO/.superpowers/glass-v2"
cp "$HERE/preview.html" "$REPO/dev-preview.html"
cp "$HERE/preview.tsx" "$REPO/dev-preview.tsx"
cd "$REPO"
npx vite --mode staging --port 5199 --strictPort --host > "$HERE/vite.log" 2>&1 &
VITE=$!
trap 'kill $VITE 2>/dev/null || true; rm -f "$REPO/dev-preview.html" "$REPO/dev-preview.tsx"' EXIT
for _ in $(seq 1 60); do curl -sf http://localhost:5199/dev-preview.html >/dev/null && break; sleep 0.25; done
"$@"
```

`.superpowers/glass-v2/shoot.sh`:

```bash
#!/bin/bash
# shoot.sh <outdir> <query> <name> [WxH]: one settled screenshot of the preview (default 390x844).
set -euo pipefail
B="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell"
mkdir -p "$1"
"$B" --hide-scrollbars --window-size="${4:-390,844}" --virtual-time-budget=3000 \
  --screenshot="$1/$3.png" "http://localhost:5199/dev-preview.html?still&$2" >/dev/null 2>&1
echo "$1/$3.png"
```

`.superpowers/glass-v2/sample.py`:

```python
#!/usr/bin/env python3
"""sample.py <png> <ink-hex> x,y [x,y ...]: the background at each point and the ink's contrast on it."""
import struct, subprocess, sys, tempfile, os

def lin(v):
    c = v / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def lum(c):
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])

def pixel(png, x, y):
    out = os.path.join(tempfile.gettempdir(), 'glass-v2-px.bmp')
    subprocess.run(['sips', '-c', '1', '1', '--cropOffset', str(y), str(x), png, '-s', 'format', 'bmp', '--out', out],
                   check=True, capture_output=True)
    d = open(out, 'rb').read()
    off = struct.unpack('<I', d[10:14])[0]
    return (d[off + 2], d[off + 1], d[off])

png, ink_hex, points = sys.argv[1], sys.argv[2].lstrip('#'), sys.argv[3:]
ink = tuple(int(ink_hex[i:i + 2], 16) for i in (0, 2, 4))
worst = 99.0
for p in points:
    x, y = (int(v) for v in p.split(','))
    bg = pixel(png, x, y)
    hi, lo = max(lum(ink), lum(bg)), min(lum(ink), lum(bg))
    ratio = (hi + 0.05) / (lo + 0.05)
    worst = min(worst, ratio)
    print(f'{p:>9}  bg {bg}  {ratio:.2f}:1')
print(f'worst {worst:.2f}:1')
```

`.superpowers/glass-v2/perf.mjs`:

```js
// perf.mjs <url>: v1's frame-rate rule. 390x844, 4x CPU throttle, a 5-second touch scroll.
import { createRequire } from 'node:module';
const require = createRequire(process.env.PW_FROM ?? '/Users/jhh/Codebase/jhh-ai/.worktrees/lol-e2e-harness/e2e/');
const { chromium } = require('playwright-core');
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;

const browser = await chromium.launch({ executablePath: exe, headless: false });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await context.newPage();
await page.goto(process.argv[2], { waitUntil: 'load' });
await page.waitForTimeout(4000); // the engine chunk and the layers' first paint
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
await page.screenshot({ path: process.argv[3] ?? '/dev/null' }).catch(() => {});
await browser.close();
const over50 = gaps.filter((g) => g > 50).length;
console.log(JSON.stringify({ canvases, frames: gaps.length, over50, worstMs: Math.round(Math.max(...gaps)), pass: over50 <= 3 }));
```

Then:

```bash
chmod +x .superpowers/glass-v2/run-preview.sh .superpowers/glass-v2/shoot.sh .superpowers/glass-v2/sample.py
```

If `perf.mjs` cannot load `playwright-core` (the E2E worktree is gone), install a private copy and point at it: `npm i --prefix .superpowers/glass-v2 playwright-core@1.63` and run with `PW_FROM=$PWD/.superpowers/glass-v2/`.

- [ ] **Step 3: Take the v1 baselines**

These are compared again in Tasks 3 and 4 to prove nothing changed outside the scope.

```bash
cd /Users/jhh/Codebase/jhh-ai/lights-out-league
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do $S/shoot.sh $S/base \"theme=\$t&glass=\$g\" \"v1-\$t-\$g\"; done; done"
git status --short
```

Expected: four PNG paths printed, and `git status --short` prints nothing (the preview page was removed).

- [ ] **Step 4: Run the frame-rate check, simplest setup first**

```bash
S=.superpowers/glass-v2
U='http://localhost:5199/dev-preview.html?theme=dark&glass=clear&mock'
$S/run-preview.sh bash -c "
  node $S/perf.mjs '$U&spike=0'            $S/spike-0.png
  node $S/perf.mjs '$U&spike=5'            $S/spike-5.png
  node $S/perf.mjs '$U&spike=5&slack'      $S/spike-5-slack.png
  node $S/perf.mjs '$U&spike=5&live&slack' $S/spike-5-live.png
  node $S/perf.mjs '$U&spike=1&live&slack' $S/spike-1-live.png"
```

Expected: five JSON lines. `spike=0` is the control: `pass` is true, and its `canvases` count is the baseline (the Make Picks button has a layer of its own, so it is not 0). Every other line must report more canvases than the control; if it does not, the tile layers did not mount, which is a failure of the spike setup, not a pass. Open each screenshot and confirm the tiles show the light field bent at their edges, not a blank or black rectangle.

- [ ] **Step 5: Decide, and check the look in light**

Read the results in this order and take the first that holds:

| Result | `tiles` | `live` | `slackY` |
|---|---|---|---|
| `spike=5&slack` passes, and after 10 seconds of watching the page the tiles' backdrop has not visibly detached from the drifting orbs | `five` | `false` | `256` |
| `spike=5&live&slack` passes | `five` | `true` | `256` |
| `spike=1&live&slack` passes | `hero` | `true` | `256` |
| none of the above | `none` | `false` | `0` |

Repeat the winning URL with `theme=light` and confirm the tint reads white, not grey (the engine takes white on a light page by default). Write the decision:

```bash
cat > .superpowers/glass-v2/spike-result.json <<'EOF'
{ "tiles": "five", "live": false, "slackY": 256 }
EOF
```

(Replace the three values with the row you took.)

- [ ] **Step 6: Human gate — the iPhone check**

Stop and give the user this command and the URL to open on their iPhone (same Wi-Fi; the LAN address is in `.superpowers/glass-v2/vite.log`). Use the query string of the row chosen in Step 5.

```bash
.superpowers/glass-v2/run-preview.sh bash -c 'read -r -p "Press Enter to stop the preview "'
```

Ask them to scroll the page for a few seconds in dark and in light and say whether the bending tiles keep up and look right. If they report jank or a wrong picture, step down one row in the Step 5 table, rewrite `spike-result.json`, and ask again. Record the final row, the five JSON lines and the user's verdict in the Evidence of tracker item `[GLASS-11]`.

---

### Task 2: `saturate()` in the contrast helpers

Tracker: `[GLASS-12]`.

**Files:**
- Modify: `utils/contrast.ts` (after `brighten`)
- Test: `utils/contrast.test.ts`

**Interfaces:**
- Produces: `saturate(rgb: Rgb, s: number): Rgb` and `applyFilter(rgb: Rgb, filter: string): Rgb`, both exported from `utils/contrast.ts`. `applyFilter` takes a CSS `backdrop-filter` value such as `'blur(5px) saturate(150%)'`.

- [ ] **Step 1: Write the failing tests**

Change the import line of `utils/contrast.test.ts` to:

```ts
import { parseRgba, over, brighten, saturate, applyFilter, luminance, contrast } from './contrast.ts';
```

Append:

```ts
test('saturate(1) changes nothing and saturate(0) is grey', () => {
  assert.deepEqual(saturate([124, 27, 20], 1).map(Math.round), [124, 27, 20]);
  const grey = saturate([124, 27, 20], 0);
  assert.ok(Math.abs(grey[0] - grey[1]) < 0.01 && Math.abs(grey[1] - grey[2]) < 0.01);
});

test('saturate uses the CSS filter matrix and clamps', () => {
  assert.deepEqual(saturate([124, 27, 20], 2.2).map(Math.round), [216, 3, 0]);
});

test('applyFilter runs saturate and brightness in written order and skips blur', () => {
  assert.deepEqual(applyFilter([200, 100, 10], 'blur(40px)'), [200, 100, 10]);
  assert.deepEqual(applyFilter([200, 100, 10], 'blur(6px) saturate(100%) brightness(1.5)').map(Math.round), [255, 150, 15]);
  assert.deepEqual(applyFilter([124, 27, 20], 'blur(5px) saturate(220%)').map(Math.round), [216, 3, 0]);
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|saturate|applyFilter" | head`
Expected: failures, because `saturate` and `applyFilter` are not exported.

- [ ] **Step 3: Implement**

In `utils/contrast.ts`, after `brighten`:

```ts
const clamp = (v: number) => Math.max(0, Math.min(255, v));

/** CSS saturate(): the filter's own matrix, applied to sRGB values as a browser does. */
export const saturate = ([r, g, b]: Rgb, s: number): Rgb => [
  clamp((0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b),
  clamp((0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b),
  clamp((0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b),
];

/** A backdrop-filter value, applied in the order it is written. blur() is skipped: it only lowers a peak. */
export const applyFilter = (rgb: Rgb, filter: string): Rgb => {
  let out = rgb;
  for (const [, fn, arg] of filter.matchAll(/(saturate|brightness)\(([\d.]+%?)\)/g)) {
    const k = arg.endsWith('%') ? Number(arg.slice(0, -1)) / 100 : Number(arg);
    out = fn === 'saturate' ? saturate(out, k) : brighten(out, k);
  }
  return out;
};
```

- [ ] **Step 4: Run the tests and the typecheck**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)"`
Expected: `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add utils/contrast.ts utils/contrast.test.ts
git commit -F - <<'EOF'
test(ui): model CSS saturate() in the glass contrast helpers

The contrast test ignored saturate(), and dark Clear applies 220% of it:
muted text over the red orb measures 4.0:1 on screen while the model
says it passes. applyFilter runs a backdrop-filter value in written order.

Refs: [GLASS-12]

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
EOF
```

---

### Task 3: Rim on the edge, the dark v2 values, and the Home scope

Tracker: `[GLASS-12]`, `[GLASS-13]`.

**Files:**
- Modify: `styles/glass.css` (the five material utilities; new blocks after line 139, the end of the pinned-dark v1 blocks)
- Modify: `components/ui/Tile.tsx` (the `glow` shadow)
- Modify: `components/Dashboard.tsx` (the scope attribute)
- Test: `utils/glassContrast.test.ts`

**Interfaces:**
- Consumes: `applyFilter` from Task 2.
- Produces: CSS variables `--g-border`, `--g-pill-border`, `--g-rim-inset` read by the utilities; the `data-glass-v2` attribute on Home; test helpers `v2`, `v2Block`, `v2Holds`, `v2Surfaces` in `utils/glassContrast.test.ts`, reused by Task 4.

- [ ] **Step 1: Write the failing tests**

In `utils/glassContrast.test.ts`, change the import to:

```ts
import { parseRgba, over, brighten, applyFilter, contrast, type Rgb } from './contrast.ts';
```

Append at the end of the file:

```ts
// ── v2: the Home trial. Spec: docs/superpowers/specs/2026-12-10-liquid-glass-v2-design.md ──
// Blocks scoped to [data-glass-v2]. Unlike the v1 cases above, the backdrop goes through the whole
// filter chain, saturate() included. The v1 blocks keep the old model until the rollout: with
// saturate() modelled, v1 dark Clear fails (muted text over the red orb measures 4.0:1 on screen),
// and fixing v1's values is the rollout itself.
type Theme = 'dark' | 'light';
type Glass = 'clear' | 'frosted';
const v1Block = (theme: Theme, glass: Glass) => block(`:root[data-theme="${theme}"][data-glass="${glass}"]`);
const v2Block = (theme: Theme, glass: Glass) => block(`:root[data-theme="${theme}"][data-glass="${glass}"] [data-glass-v2] {`);
const maybe = (body: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(body)?.[1].trim();
/** A v2 value, or the v1 value for anything the v2 block leaves alone. */
const v2 = (theme: Theme, glass: Glass, name: string) =>
  maybe(v2Block(theme, glass), name) ?? prop(v1Block(theme, glass), name);
const V2_ORBS: Record<Theme, string> = {
  dark: ':root[data-theme="dark"] {',
  light: ':root[data-theme="light"]:has([data-glass-v2]) {',
};
const v2Backdrops = (theme: Theme): [string, Rgb][] => {
  const orbs = block(V2_ORBS[theme]);
  const canvas = THEMES[theme].canvas;
  return [['canvas', canvas], ...Object.entries(ORB_RGB[theme]).map(
    ([name, rgb]): [string, Rgb] => [`${name} orb`, over([...rgb, Number(prop(orbs, `--lf-orb-${name}`))], canvas)])];
};
/** Every surface text can sit on: the tint over each filtered backdrop, at rest, lit and hovered. */
const v2Surfaces = (theme: Theme, glass: Glass): [string, Rgb][] =>
  v2Backdrops(theme).flatMap(([where, field]) => {
    const tinted = over(parseRgba(v2(theme, glass, '--g-tint')), applyFilter(field, v2(theme, glass, '--g-blur')));
    return [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(v2(theme, glass, hi)), tinted))]
      .map((surface): [string, Rgb] => [where, surface]);
  });
const v2Holds = (ink: Rgb, theme: Theme, glass: Glass, what: string) => {
  for (const [where, surface] of v2Surfaces(theme, glass)) {
    const ratio = contrast(ink, surface);
    assert.ok(ratio >= 4.5, `${what} over the ${where} is ${ratio.toFixed(2)}:1`);
  }
};
const UNDER_THE_FILL = ['--g-rim', '--g-rim2', '--g-edge', '--g-pill-edge'];

for (const glass of ['clear', 'frosted'] as const) {
  test(`v2 dark · ${glass}: body, muted and category inks reach 4.5:1 with the filter chain modelled`, () => {
    v2Holds(THEMES.dark.inks.body, 'dark', glass, 'body ink');
    v2Holds(THEMES.dark.inks.muted, 'dark', glass, 'muted ink');
    for (const category of ['gp', 'quali', 'sprint', 'fl']) {
      const ink = hexRgb(prop(themeBlock(INK_BLOCKS.dark), `--color-category-${category}-ink`));
      v2Holds(ink, 'dark', glass, `${category} ink`);
    }
  });
  // The v1 rim is a border-box background layer: it lies under the whole translucent fill and
  // washes the tile white from two corners. v2 empties that layer and draws the rim as inset shadows.
  test(`v2 dark · ${glass}: nothing lies under the fill`, () => {
    for (const name of UNDER_THE_FILL) {
      assert.equal(parseRgba(v2('dark', glass, name))[3], 0, `${name} must be fully transparent`);
    }
    assert.ok(maybe(v2Block('dark', glass), '--g-rim-inset'), 'the rim moves to --g-rim-inset');
    assert.ok(parseRgba(v2('dark', glass, '--g-border'))[3] > 0, 'the hairline is --g-border');
  });
}
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|missing block" | head`
Expected: four failures with `missing block :root[data-theme="dark"][data-glass="clear"] [data-glass-v2] {` (and the frosted one).

- [ ] **Step 3: Give the utilities the two variables**

In `styles/glass.css`, in each of `@utility glass`, `glass-dense`, `glass-raised` and `glass-chrome`, replace

```css
  border: 1px solid transparent;
```

with

```css
  border: 1px solid var(--g-border, transparent);
```

and replace the four `box-shadow` lines with, in the same order:

```css
  /* glass */        box-shadow: var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-lift);
  /* glass-dense */  box-shadow: var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-lift);
  /* glass-raised */ box-shadow: var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), 0 30px 60px -20px rgba(0, 0, 0, 0.6);
  /* glass-chrome */ box-shadow: var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), 0 18px 40px -14px rgba(0, 0, 0, 0.65);
```

(Write only the `box-shadow: …;` part; the leading comments above just say which utility each line belongs to.)

In `@utility glass-pill`, the border and shadow become:

```css
  border: 1px solid var(--g-pill-border, var(--g-border, transparent));
  box-shadow: var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec);
```

Extend the file's header comment (lines 4–7) with one sentence:

```css
 * --g-border and --g-rim-inset are unset outside the v2 trial, so a material there renders as v1.
```

- [ ] **Step 4: Add the dark v2 blocks**

In `styles/glass.css`, immediately after the second pinned-dark v1 block (the one ending at line 139) and before the `/* One recipe, five densities.` comment:

```css
/* ── v2: the Home trial (spec 2026-12-10-liquid-glass-v2-design.md) ──
   Scoped to [data-glass-v2]. The rim leaves the border-box layer, which lies under the whole
   translucent fill, for inset shadows on the edge; the tint and the white wash drop.
   glassContrast.test.ts holds these blocks to 4.5:1 with saturate() modelled. Keep them after
   every v1 block: the test takes the first match of a selector. */
:root[data-theme="dark"][data-glass="clear"] [data-glass-v2] {
  --g-blur: blur(5px) saturate(150%);
  --g-tint: rgba(12, 12, 14, 0.14);
  --g-hi: rgba(255, 255, 255, 0.03);
  --g-hi2: rgba(255, 255, 255, 0.02);
  --g-hi-hover: rgba(255, 255, 255, 0.06);
  --g-sheen: rgba(255, 255, 255, 0.03);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-border: rgba(255, 255, 255, 0.14);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.55), inset -1px -1px 0 rgba(255, 255, 255, 0.18);
}
:root[data-theme="dark"][data-glass="frosted"] [data-glass-v2] {
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-border: rgba(255, 255, 255, 0.10);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.25), inset -1px -1px 0 rgba(255, 255, 255, 0.06);
}
```

The first v1 block's selector is `:root, :root[data-theme="dark"][data-glass="clear"]`. The scoped block deliberately has no bare `:root,` alternative: a page with no `data-theme` gets the v1 defaults, and the pre-paint script in `index.html` always sets both attributes.

- [ ] **Step 5: Run the tests**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head`
Expected: `# fail 0`. If a v2 assertion fails, the message names the ink and the orb. Follow the tuning order in Global Constraints (lower `saturate(150%)` in steps of 10 first) and re-run.

- [ ] **Step 6: Keep the hero's glow from replacing the rim**

`Tile`'s `glow` is a Tailwind `shadow-[…]` class that replaces the utility's whole `box-shadow`, so a glowing tile would lose `--g-rim-inset`. Paint it inline, as the file already does for accent borders.

In `components/ui/Tile.tsx`, after the `else if (category) { … }` block and before `return (`, add:

```tsx
  // Inline for the same reason as the accent borders: a shadow class would replace the material's
  // whole box-shadow, rim included, and only win or lose on Tailwind's emit order.
  if (glow) {
    style.boxShadow = 'var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), 0 0 0 1px rgba(218,41,28,0.4), 0 0 44px -6px rgba(218,41,28,0.6)';
  }
```

and delete this line from the `className` array:

```tsx
        glow ? 'shadow-[inset_0_1px_0_var(--g-spec),0_0_0_1px_rgba(218,41,28,0.4),0_0_44px_-6px_rgba(218,41,28,0.6)]' : '',
```

Then check that no other glass element on Home carries its own shadow class:

```bash
grep -nE "glass[^\"']*shadow-\[|shadow-\[[^\"']*glass|TILE_(BASE|DENSE)[^\n]*shadow-\[" components/Dashboard.tsx components/ChampionHero.tsx components/league/SeasonPodium.tsx
```

Expected: no output. If a line appears, that element loses its rim inside the scope: move its shadow to an inline `boxShadow` that starts with `var(--g-rim-inset, 0 0 #0000), `.

- [ ] **Step 7: Put Home in the scope**

In `components/Dashboard.tsx`, the component returns `<PageShell>` … `</PageShell>`. Wrap everything inside it:

```tsx
  return (
    <PageShell>
      {/* The liquid glass v2 trial: styles/glass.css scopes its new values to this attribute. */}
      <div data-glass-v2="">
      <EasterEggOverlay {...egg} />
```

and close the wrapper just before the closing tag:

```tsx
      </div>
    </PageShell>
```

Leave the indentation of the lines in between as it is.

- [ ] **Step 8: Prove nothing changed outside the scope**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do $S/shoot.sh $S/t3 \"theme=\$t&glass=\$g\" \"v1-\$t-\$g\"; done; done; $S/shoot.sh $S/t3 'theme=dark&glass=clear&v2' v2-dark-clear; $S/shoot.sh $S/t3 'theme=dark&glass=frosted&v2' v2-dark-frosted"
for f in v1-dark-clear v1-dark-frosted v1-light-clear v1-light-frosted; do cmp $S/base/$f.png $S/t3/$f.png && echo "$f identical"; done
```

Expected: `identical` for all four. If `cmp` reports a difference, sample both files at `300,229 26,412 26,508 200,668` with `sample.py <png> C0C0C0 …` and compare the `bg` triples: they must match within 1 per channel. A larger difference means the utility edit changed v1; fix it before going on.

Open `t3/v2-dark-clear.png` and `t3/v2-dark-frosted.png`. Expected: no white wash in the tile corners, a thin bright edge top-left, the hero still glowing red, and the header and tab bar unchanged.

- [ ] **Step 9: Check the model against the screen**

```bash
python3 .superpowers/glass-v2/sample.py .superpowers/glass-v2/t3/v2-dark-clear.png C0C0C0 300,229 330,200 340,150 60,243 26,412 26,508
```

Expected: `worst` is 4.5:1 or better and within 0.5 of the test's figure for muted ink over the red orb (about 5.2 at rest). If the screen is more than 0.5 below the model, the model is missing something: stop and report it instead of tuning values.

- [ ] **Step 10: Typecheck, build, commit**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs`
Expected: `# fail 0`, a `built in` line, and `check-glass-chunk: ok`.

```bash
git add styles/glass.css utils/glassContrast.test.ts components/ui/Tile.tsx components/Dashboard.tsx
git commit -F - <<'EOF'
feat(ui): clear glass on Home, with the rim on the edge (dark)

The v1 rim is a border-box background layer under the whole translucent
fill, so its white washed every tile from two corners and put muted
labels at about 1.9:1. The utilities gain --g-border and --g-rim-inset,
unset outside the trial, and Home takes data-glass-v2 with a 14% tint
and saturate(150%). The contrast test holds the scoped blocks with the
filter chain modelled.

Refs: [GLASS-12], [GLASS-13]

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
EOF
```

---

### Task 4: The light theme on Home

Tracker: `[GLASS-12]`, `[GLASS-14]`.

**Files:**
- Modify: `styles/glass.css` (light field under `:has()`, two light v2 blocks, two pinned-dark v2 blocks, an opacity transition on orbs and dots)
- Modify: `styles/theme.css` (`--color-tone-danger`, in the `@theme` block near line 150 and the pinned `[data-theme="dark"]` block near line 274)
- Modify: `components/ui/tokens.ts:51`, `components/ui/Countdown.tsx:68,80`, `components/ui/StatTile.tsx:53`, `components/Dashboard.tsx:276,319`
- Test: `utils/glassContrast.test.ts`

**Interfaces:**
- Consumes: `v2`, `v2Block`, `v2Holds`, `maybe`, `UNDER_THE_FILL`, `hexRgb`, `themeBlock`, `INK_BLOCKS`, `block`, `prop` from the test file as Task 3 left it.
- Produces: the Tailwind class `text-tone-danger`; the light v2 blocks, which also declare `--g-crystal-glow` for Task 5.

Why the light theme needs darker inks: white text gains contrast as dark glass gets clearer, but dark text loses contrast over a stronger orb. With the thin tint the background over the red orb has a relative luminance near 0.47, so any read ink must be at or below about 0.065. Every coloured ink token gets a darker shade of its own hue inside the scope. The values below were computed with the Task 2 model to reach at least 4.6:1 in both light blocks.

- [ ] **Step 1: Write the failing tests**

Append to `utils/glassContrast.test.ts`:

```ts
// Light v2. Dark text loses contrast over a stronger orb, so the scope carries its own darker
// shade of every coloured ink, and the stronger field applies only while a v2 surface is mounted.
const LIGHT_V2_INKS = [
  '--color-highlight-silver',
  '--color-category-gp-ink', '--color-category-quali-ink', '--color-category-sprint-ink', '--color-category-fl-ink',
  '--color-tone-success', '--color-tone-warning', '--color-tone-info', '--color-tone-danger',
  '--color-medal-gold', '--color-medal-silver', '--color-medal-bronze',
];
for (const glass of ['clear', 'frosted'] as const) {
  test(`v2 light · ${glass}: body and every scoped ink reach 4.5:1 with the filter chain modelled`, () => {
    v2Holds(THEMES.light.inks.body, 'light', glass, 'body ink');
    for (const token of LIGHT_V2_INKS) {
      v2Holds(hexRgb(prop(v2Block('light', glass), token)), 'light', glass, token);
    }
  });
  test(`v2 light · ${glass}: nothing lies under the fill`, () => {
    for (const name of UNDER_THE_FILL) {
      assert.equal(parseRgba(v2('light', glass, name))[3], 0, `${name} must be fully transparent`);
    }
    assert.ok(maybe(v2Block('light', glass), '--g-rim-inset'), 'the rim moves to --g-rim-inset');
  });
  // Home holds a pinned-dark stage (EasterEggOverlay). Under the light theme it must get the dark
  // v2 values, not the light ones it would inherit from the scope.
  test(`v2 pinned-dark subtree under light · ${glass} repeats the dark v2 block exactly`, () => {
    const decls = (body: string) => body.split(';').map(d => d.trim()).filter(Boolean);
    assert.deepEqual(
      decls(block(`:root[data-theme="light"][data-glass="${glass}"] [data-glass-v2] [data-theme="dark"]:not([data-toast]) {`)),
      decls(v2Block('dark', glass)),
    );
  });
  test(`v2 dark · ${glass}: red read text reaches 4.5:1`, () => {
    v2Holds(hexRgb(prop(v2Block('dark', glass), '--color-tone-danger')), 'dark', glass, '--color-tone-danger');
  });
}
test('the stronger light field is scoped to a mounted v2 surface, and v1 keeps its orbs', () => {
  assert.equal(prop(block(':root[data-theme="light"] {'), '--lf-orb-red'), '0.33');
  assert.equal(prop(block(V2_ORBS.light), '--lf-orb-red'), '0.50');
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|missing" | head`
Expected: failures naming the missing light blocks and `missing --color-tone-danger`.

- [ ] **Step 3: Add the `tone-danger` token**

Red read text uses `text-primary-red`, which is also the brand fill and cannot be darkened in a scope. Give it a tone token, as success, warning and info already have, that follows the red everywhere outside the trial.

In `styles/theme.css`, in the `@theme` block, after the `--color-tone-info:` line (near line 150):

```css
  --color-tone-danger:  var(--color-primary-red);  /* follows the red; the v2 glass scope overrides it */
```

In the pinned `[data-theme="dark"] {` block, after its `--color-tone-info:` line (near line 274):

```css
  --color-tone-danger:  var(--color-primary-red);
```

Then move the red read text onto it. Each is a one-word change from `text-primary-red` to `text-tone-danger`:

- `components/ui/tokens.ts:51`: `danger:  { text: 'text-tone-danger', border: 'border-primary-red/40', bg: 'bg-primary-red/10' },`
- `components/ui/Countdown.tsx:68`: `<div className={`flex items-center gap-2 text-tone-danger font-bold ${className}`}>`
- `components/ui/Countdown.tsx:80`: `const color = warning ? 'text-tone-danger' : 'text-ghost-white';`
- `components/ui/StatTile.tsx:53`: `: delta > 0 ? 'text-green-400' : 'text-tone-danger';`
- `components/Dashboard.tsx:319`: `<span className={`text-sm font-bold ${NUMERIC} text-tone-danger shrink-0`}>`

Leave `StatTile.tsx:80` (the sparkline, a graphic) and `SectionHeader.tsx:17` (an icon) on `text-primary-red`.

In `components/Dashboard.tsx:276`, the P1 rank uses a raw Tailwind step that is unreadable on light glass. Use the medal token, which is the same yellow-400 in dark:

```tsx
                    <span className={`w-6 text-center font-black ${NUMERIC} ${i === 0 ? 'text-medal-gold' : 'text-highlight-silver'}`}>
```

- [ ] **Step 4: Add the light field and the light blocks**

In `styles/glass.css`, directly after the `:root[data-theme="light"] { --lf-orb-red: 0.33; … }` block at the top of the file:

```css
/* Stronger only while a v2 surface is mounted. Over these orbs the v1 light blocks fail the
   category-ink check (about 4.1:1), so every other page keeps the field above. */
:root[data-theme="light"]:has([data-glass-v2]) {
  --lf-orb-red: 0.50; --lf-orb-blue: 0.42; --lf-orb-purple: 0.38; --lf-orb-yellow: 0.28; --lf-dot: 0.50;
}
```

In the `.light-orb` rule and the `.light-dot` rule, add one declaration each so the field eases when a member moves between Home and another page:

```css
  transition: opacity 600ms ease;
```

After the dark v2 blocks from Task 3, add:

```css
:root[data-theme="light"][data-glass="clear"] [data-glass-v2] {
  --g-tint: rgba(255, 255, 255, 0.18);
  --g-hi: rgba(255, 255, 255, 0.06);
  --g-hi2: rgba(255, 255, 255, 0.03);
  --g-hi-hover: rgba(255, 255, 255, 0.12);
  --g-sheen: rgba(255, 255, 255, 0.10);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-border: rgba(10, 10, 20, 0.08);
  --g-pill-border: rgba(10, 10, 10, 0.22);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.95), inset -1px -1px 0 rgba(255, 255, 255, 0.55);
  --g-lift: 0 14px 34px -14px rgba(20, 20, 30, 0.30);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.45), inset 0 14px 22px -16px rgba(255, 255, 255, 0.50);
  --color-highlight-silver: #424247;
  --color-category-gp-ink: #8B150D;
  --color-category-quali-ink: #184099;
  --color-category-sprint-ink: #643D04;
  --color-category-fl-ink: #62229C;
  --color-tone-success: #0D5126;
  --color-tone-warning: #733506;
  --color-tone-info: #3A34A9;
  --color-tone-danger: #8B150D;
  --color-medal-gold: #653E04;
  --color-medal-silver: #3E4752;
  --color-medal-bronze: #7E2A08;
}
:root[data-theme="light"][data-glass="frosted"] [data-glass-v2] {
  --g-blur: blur(30px) saturate(180%);
  --g-tint: rgba(255, 255, 255, 0.62);
  --g-hi: rgba(255, 255, 255, 0.06);
  --g-hi2: rgba(255, 255, 255, 0.03);
  --g-hi-hover: rgba(255, 255, 255, 0.12);
  --g-sheen: rgba(255, 255, 255, 0.10);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-border: rgba(10, 10, 20, 0.08);
  --g-pill-border: rgba(10, 10, 10, 0.22);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.95), inset -1px -1px 0 rgba(255, 255, 255, 0.55);
  --g-lift: 0 14px 34px -14px rgba(20, 20, 30, 0.30);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.45), inset 0 14px 22px -16px rgba(255, 255, 255, 0.50);
  --color-highlight-silver: #424247;
  --color-category-gp-ink: #8B150D;
  --color-category-quali-ink: #184099;
  --color-category-sprint-ink: #643D04;
  --color-category-fl-ink: #62229C;
  --color-tone-success: #0D5126;
  --color-tone-warning: #733506;
  --color-tone-info: #3A34A9;
  --color-tone-danger: #8B150D;
  --color-medal-gold: #653E04;
  --color-medal-silver: #3E4752;
  --color-medal-bronze: #7E2A08;
}
```

Light Clear declares no `--g-blur`: it keeps v1's `blur(6px) saturate(200%) brightness(1.06)`.

- [ ] **Step 5: Give the dark blocks their red ink and crystal glow, and pin them under light**

Add two declarations to **both** dark v2 blocks from Task 3 (Clear and Frosted), at the end of each:

```css
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.14), inset 0 14px 22px -16px rgba(255, 255, 255, 0.16);
  --color-tone-danger: #F4BFBB;
```

(`#F4BFBB` is the dark Grand Prix ink: red read text over the red orb is about 1.7:1 otherwise.)

Then, after the light v2 blocks, repeat each dark v2 block for a pinned-dark subtree. They must match the dark blocks declaration for declaration, with no comment inside the braces, because the test compares the text:

```css
/* The Easter egg stage inside Home is pinned dark. Under the light theme it would inherit the
   light v2 values from the scope; these repeat the dark v2 blocks for it. The test holds each
   one equal to its dark block. */
:root[data-theme="light"][data-glass="clear"] [data-glass-v2] [data-theme="dark"]:not([data-toast]) {
  --g-blur: blur(5px) saturate(150%);
  --g-tint: rgba(12, 12, 14, 0.14);
  --g-hi: rgba(255, 255, 255, 0.03);
  --g-hi2: rgba(255, 255, 255, 0.02);
  --g-hi-hover: rgba(255, 255, 255, 0.06);
  --g-sheen: rgba(255, 255, 255, 0.03);
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-border: rgba(255, 255, 255, 0.14);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.55), inset -1px -1px 0 rgba(255, 255, 255, 0.18);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.14), inset 0 14px 22px -16px rgba(255, 255, 255, 0.16);
  --color-tone-danger: #F4BFBB;
}
:root[data-theme="light"][data-glass="frosted"] [data-glass-v2] [data-theme="dark"]:not([data-toast]) {
  --g-spec: rgba(255, 255, 255, 0);
  --g-rim: rgba(255, 255, 255, 0);
  --g-rim2: rgba(255, 255, 255, 0);
  --g-edge: rgba(255, 255, 255, 0);
  --g-pill-edge: rgba(255, 255, 255, 0);
  --g-border: rgba(255, 255, 255, 0.10);
  --g-rim-inset: inset 1px 1px 0 rgba(255, 255, 255, 0.25), inset -1px -1px 0 rgba(255, 255, 255, 0.06);
  --g-crystal-glow: inset 0 -10px 18px -10px rgba(255, 255, 255, 0.14), inset 0 14px 22px -16px rgba(255, 255, 255, 0.16);
  --color-tone-danger: #F4BFBB;
}
```

If Task 3's tuning changed a dark value, copy the tuned value here too.

- [ ] **Step 6: Run the tests**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head`
Expected: `# fail 0`. If an ink assertion fails, darken that ink (multiply its three channels by 0.95 and round) and re-run; do not change its hue.

- [ ] **Step 7: Screenshots, isolation and the model check**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do $S/shoot.sh $S/t4 \"theme=\$t&glass=\$g\" \"v1-\$t-\$g\"; $S/shoot.sh $S/t4 \"theme=\$t&glass=\$g&v2\" \"v2-\$t-\$g\"; done; done"
for f in v1-dark-clear v1-dark-frosted v1-light-clear v1-light-frosted; do cmp $S/base/$f.png $S/t4/$f.png && echo "$f identical"; done
python3 $S/sample.py $S/t4/v2-light-clear.png 424247 300,229 330,200 340,150 60,243 26,412 26,508
python3 $S/sample.py $S/t4/v2-light-frosted.png 424247 300,229 330,200 340,150 60,243 26,412 26,508
```

Expected: all four v1 files `identical` (the light ones too: with no `data-glass-v2` on the page the `:has()` block does not apply). Both `worst` lines at 4.5:1 or better and within 0.5 of the test's figure (about 4.9 for Clear, 7.2 for Frosted).

Open the four `v2-*` shots. Expected in light: the bloom shows through the tiles in strong colour, the page behind is more colourful than `base/v1-light-clear.png`, coloured text (the chips, the gold `1`, the red points column) is dark and readable, and the header and tab bar are unchanged.

- [ ] **Step 8: Commit**

```bash
npm run build -- --mode staging 2>&1 | tail -1
git add styles/glass.css styles/theme.css utils/glassContrast.test.ts components/ui/tokens.ts components/ui/Countdown.tsx components/ui/StatTile.tsx components/Dashboard.tsx
git commit -F - <<'EOF'
feat(ui): a vivid light theme on Home

Light tiles were close to solid white. Inside the trial scope the tint
drops to 18% (62% for Frosted) and the orbs strengthen, but only while a
v2 surface is mounted: over the stronger orbs the v1 light blocks fail
the category-ink check. Dark text loses contrast over a stronger orb, so
the scope carries a darker shade of every coloured ink, and red read
text moves to a tone-danger token that follows the red everywhere else.

Refs: [GLASS-12], [GLASS-14]

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
EOF
```

---

### Task 5: The bending tiles

Tracker: `[GLASS-15]`.

**Files:**
- Modify: `styles/glass.css` (`@property --g-crystal`, `@utility glass-crystal`, the `glass` utility's shadow)
- Modify: `components/ui/Tile.tsx`, `components/ui/StatTile.tsx`
- Modify: `components/Dashboard.tsx` (lines 140 and 211–214), `components/ChampionHero.tsx:43`

**Interfaces:**
- Consumes: `.superpowers/glass-v2/spike-result.json` from Task 1 (`tiles`, `live`, `slackY`); `--g-crystal-glow` from Task 4; `GlassLayerSlot` and `useTheme`.
- Produces: `lens?: boolean` on `Tile` and `StatTile`; the `glass-crystal` utility.

Read `spike-result.json` first. If `tiles` is `"none"`, do Steps 1–2 and 5–7 only, and in Step 2 leave out `TileLens` and the `GlassLayerSlot` (the five tiles then get the Crystal look and no WebGL). If it is `"hero"`, skip the four `StatTile`s in Step 4.

- [ ] **Step 1: The Crystal look**

The inner glow must not be inherited: the hero contains pills that read the same shadow variables. A registered custom property with `inherits: false` stays on the tile.

In `styles/glass.css`, before `@utility glass {`:

```css
/* Registered so it does not inherit: a lens tile's inner glow must not reach the pills inside it. */
@property --g-crystal {
  syntax: "*";
  inherits: false;
  initial-value: 0 0 #0000;
}
```

Change the `glass` utility's shadow (only `glass`; `Tile` is the only lens host) to:

```css
  box-shadow: var(--g-rim-inset, 0 0 #0000), var(--g-crystal, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-lift);
```

After `@utility glass-interactive { … }`, add:

```css
/* A lens tile's CSS look: the material plus an inner edge glow. The WebGL layer bends the
   backdrop on top of it; before it loads, without WebGL2 and in Frosted, this is the whole tile. */
@utility glass-crystal {
  --g-crystal: var(--g-crystal-glow, 0 0 #0000);
}
```

- [ ] **Step 2: `lens` on `Tile`**

In `components/ui/Tile.tsx`, add the imports:

```tsx
import { GlassLayerSlot } from '../liquid-glass/lazy.tsx';
import { useTheme } from '../../contexts/ThemeContext.tsx';
```

Add to `TileProps`:

```tsx
  /** Bend the backdrop through this tile (WebGL), over the Crystal look. Clear glass only. */
  lens?: boolean;
```

Above the `Tile` component, add (use `live` and `slack` exactly as `spike-result.json` records them: drop the `live` attribute when it is `false`, and use its `slackY` for `y`):

```tsx
// Its own component so that only lens tiles subscribe to the theme.
const TileLens: React.FC = () => {
  const { glass } = useTheme();
  return <GlassLayerSlot tint={0.18} dark={{ tint: 0.14 }} blur={5} swell={false} pull={false}
    slack={{ y: 256 }} disabled={glass === 'frosted'} />;
};
```

Add `lens` to the destructured props. In the glow block from Task 3, the inline shadow gains the crystal variable:

```tsx
    style.boxShadow = 'var(--g-rim-inset, 0 0 #0000), var(--g-crystal, 0 0 #0000), inset 0 1px 0 var(--g-spec), 0 0 0 1px rgba(218,41,28,0.4), 0 0 44px -6px rgba(218,41,28,0.6)';
```

Replace the returned element with:

```tsx
  return (
    <div
      onClick={onClick}
      style={style}
      data-glass-host={lens ? '' : undefined}
      className={[
        TILE_BASE,
        PADDING[padding],
        onClick ? TILE_INTERACTIVE : '',
        accentEdge ? 'border-l-4' : '',
        lens ? 'relative isolate glass-crystal' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {lens && <TileLens />}
      {/* The layer's canvas sits above the host's background; content has to sit above the canvas. */}
      {lens ? <div className="relative z-20">{children}</div> : children}
    </div>
  );
```

- [ ] **Step 3: `lens` on `StatTile`**

In `components/ui/StatTile.tsx`, add to `StatTileProps`:

```tsx
  /** Passed to the Tile: bend the backdrop through it. */
  lens?: boolean;
```

Add `lens` to the destructured props and pass it on:

```tsx
    <Tile className={className} padding="md" lens={lens} accent={accentEdge ? accent : undefined} accentEdge={accentEdge}>
```

- [ ] **Step 4: Turn it on for the five Home tiles**

`components/Dashboard.tsx:140`, the in-season next-race tile:

```tsx
          <Tile glow lens padding="lg" className="relative overflow-hidden">
```

`components/Dashboard.tsx:211–214`: add `lens` to each of the four `StatTile`s, for example:

```tsx
          <StatTile lens label="Championship Rank" value={user?.rank ? `#${user.rank}` : '—'} icon={TrophyIcon} />
```

`components/ChampionHero.tsx:43`, the champion's glow tile:

```tsx
    <Tile glow lens padding="lg" className="relative overflow-hidden">
```

That tile's first child is an `absolute inset-0` checkered overlay. Inside the new content wrapper it now spans the content box, not the padded tile, which is fine at its 3% opacity; do not restructure it.

- [ ] **Step 5: Typecheck, test, build**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs`
Expected: `# fail 0`, a `built in` line, `check-glass-chunk: ok` (the engine must still be in a lazy chunk only).

- [ ] **Step 6: Look at it, and re-run the frame-rate rule on the real components**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "
  for t in dark light; do for g in clear frosted; do $S/shoot.sh $S/t5 \"theme=\$t&glass=\$g&v2&lens\" \"lens-\$t-\$g\"; done; done
  for t in dark light; do for g in clear frosted; do $S/shoot.sh $S/t5 \"theme=\$t&glass=\$g\" \"v1-\$t-\$g\"; done; done
  node $S/perf.mjs 'http://localhost:5199/dev-preview.html?theme=dark&glass=clear&v2&lens' $S/t5/perf-dark.png
  node $S/perf.mjs 'http://localhost:5199/dev-preview.html?theme=light&glass=clear&v2&lens' $S/t5/perf-light.png
  node $S/perf.mjs 'http://localhost:5199/dev-preview.html?theme=dark&glass=frosted&v2&lens' $S/t5/perf-frosted.png"
for f in v1-dark-clear v1-dark-frosted v1-light-clear v1-light-frosted; do cmp $S/base/$f.png $S/t5/$f.png && echo "$f identical"; done
```

Expected:
- the two Clear `perf` lines report `"pass":true` and more `canvases` than the Frosted line, which has only the Make Picks button's layer (the same count as Task 1's `spike=0` control);
- the four v1 files are `identical`;
- in the `lens-*` shots (headless, so CSS only) the hero and the four stat tiles show a soft inner glow at their top and bottom edges, the Standings tile does not, and the pills inside the hero have no glow;
- in `perf-dark.png` and `perf-light.png` (a real browser) those tiles bend the light field at their edges and their text is sharp and above the glass.

If a Clear `perf` line fails, step down as in Task 1 Step 5 (five → hero → none), remove `lens` from the tiles that no longer get it, and update `spike-result.json`.

- [ ] **Step 7: Commit**

```bash
git add styles/glass.css components/ui/Tile.tsx components/ui/StatTile.tsx components/Dashboard.tsx components/ChampionHero.tsx
git commit -F - <<'EOF'
feat(ui): bending glass on Home's hero and Your Season tiles

Tile and StatTile take a lens prop that mounts the WebGL layer over a
Crystal inner glow. The glow is a registered, non-inherited property so
it stays off the pills inside the hero. In Frosted, before the engine
loads and without WebGL2, the Crystal look is the whole tile.

Refs: [GLASS-15]

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
EOF
```

---

### Task 6: Verification, the design note, and the user's review

Tracker: `[GLASS-16]`.

**Files:**
- Modify: `DESIGN.md` (the Material section, after the "Four combinations" subsection)

**Interfaces:**
- Consumes: everything above.
- Produces: the final screenshot set in `.superpowers/glass-v2/final/` and a stop for the user's review. No merge.

- [ ] **Step 1: The final screenshot set**

```bash
S=.superpowers/glass-v2
$S/run-preview.sh bash -c "for t in dark light; do for g in clear frosted; do
  $S/shoot.sh $S/final \"theme=\$t&glass=\$g&v2&lens\" \"home-\$t-\$g-390\"
  $S/shoot.sh $S/final \"theme=\$t&glass=\$g&v2&lens\" \"home-\$t-\$g-1440\" 1440,900
done; done"
```

Expected: eight files. Open each. At 1440 check that the extra desktop orbs do not put a tile over a brighter backdrop than the phone shots showed.

- [ ] **Step 2: Measured contrast for the record**

```bash
S=.superpowers/glass-v2; P="300,229 330,200 340,150 60,243 26,412 26,508"
python3 $S/sample.py $S/final/home-dark-clear-390.png    C0C0C0 $P
python3 $S/sample.py $S/final/home-dark-frosted-390.png  C0C0C0 $P
python3 $S/sample.py $S/final/home-light-clear-390.png   424247 $P
python3 $S/sample.py $S/final/home-light-frosted-390.png 424247 $P
```

Expected: every `worst` line at 4.5:1 or better. Keep the four `worst` figures for the tracker.

- [ ] **Step 3: The whole suite, once more**

Run: `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)" && npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs && git status --short`
Expected: `# fail 0`, `built in`, `check-glass-chunk: ok`, and an empty `git status` (no `dev-preview.*` left behind).

- [ ] **Step 4: The trial note in `DESIGN.md`**

In `DESIGN.md`, in the Material section, after the paragraph that ends "so nothing flashes on load." and before `### Utilities`, add:

```markdown
### v2 trial (Home only)

Home carries `data-glass-v2`, and `glass.css` scopes a second set of values to it
(spec: `docs/superpowers/specs/2026-12-10-liquid-glass-v2-design.md`). Inside the scope:

- the rim is drawn on the edge (`--g-border`, `--g-rim-inset`), not on the layer under the fill,
  so Clear is see-through: a 14% tint in dark, 18% in light;
- the light theme's orbs are stronger while Home is mounted (`:root:has([data-glass-v2])`), and
  every coloured ink has a darker shade of its own hue so it reads on the thinner glass;
- red read text uses `text-tone-danger`, which follows `primary-red` everywhere else;
- `Tile` and `StatTile` take `lens`: a WebGL layer that bends the backdrop over the
  `glass-crystal` inner glow. Home uses it on the hero and the four Your Season tiles.

Every other page is still v1. Do not add `data-glass-v2` or `lens` elsewhere until the rollout.
```

If the spike ended at `"hero"` or `"none"`, change the last bullet to say which tiles bend (or that none do and the five carry the Crystal look only).

- [ ] **Step 5: Commit**

```bash
git add DESIGN.md
git commit -F - <<'EOF'
docs(design): note the liquid glass v2 trial on Home

Refs: [GLASS-16]

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
EOF
```

- [ ] **Step 6: Human gate — the user reviews the real Home**

Stop. Give the user the eight screenshot paths, the four measured `worst` figures, and this command:

```bash
npm run dev -- --mode staging --host
```

Ask them to sign in, look at Home in all four combinations on desktop and on their iPhone (the LAN address is printed by the command), open one other page to confirm it is unchanged, and say either "Home is signed off" or what to change. Do not merge, push to `staging`, or start the rollout: the rollout gets its own plan after the sign-off.

- [ ] **Step 7: Record the outcome**

Update tracker items `[GLASS-11]` to `[GLASS-16]`: Commits (SHA and subject), Evidence (test count, the measured figures, the spike result, the user's verdict). Leave Status `In Progress` and Released In `Unreleased`; nothing has reached staging.
