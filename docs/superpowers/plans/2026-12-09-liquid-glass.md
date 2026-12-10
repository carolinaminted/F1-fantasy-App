# Liquid Glass UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn every surface of Lights Out League into liquid glass over an ambient light field. Add a member preference, Glass: Clear (default) or Frosted, independent of Dark/Light. Put WebGL refraction on a few hero controls.

**Architecture:**
- **Materials:** `styles/glass.css` holds CSS-variable materials (`glass`, `glass-dense`, `glass-raised`, `glass-chrome`, `glass-pill`, `glass-scrim`, `glass-lens`, `glass-cta`), keyed on `:root[data-theme][data-glass]`. `<LightField>` paints the canvas behind everything.
- **Sweep:** a sweep-guard test drives replacing the hand-rolled surface classes, wave by wave.
- **WebGL:** a vendored MIT WebGL engine (`bilalgursen/liquid-glass` @ `476bd84`) is lazy-loaded. It hosts a lens inside the app's existing accessible controls, and its built-in fallback is the CSS lens.

**Tech Stack:** React 19, TypeScript 5.8 (`npm run lint` = `tsc --noEmit`), Vite 6, Tailwind CSS v4 (`@utility`), node `--test` with `--experimental-transform-types` (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-09-liquid-glass-design.md`. Read it before starting any task.

## Global Constraints

- Work only in the worktree `/Users/jhh/Codebase/jhh-ai/.worktrees/lol-liquid-glass` on branch `feat/liquid-glass`. Never commit on `staging` or `prod`.
- Presentation only: no change to Firestore, Functions, `firestore.rules`, routes, scoring or data flow.
- Identity kept: Exo 2 headings `font-black uppercase italic`; Rosso Corsa `#DA291C` is the one accent; the four category colors (GP red, Quali blue, Sprint yellow, FL purple) are never improvised; `NUMERIC` (tabular) for compared figures.
- Glass preference: values `'clear' | 'frosted'`, storage key `lol_glass` (localStorage only), default `clear`. `prefers-reduced-transparency: reduce` forces `frosted`.
- Theme stays as is: storage key `lol_theme`, default `dark`.
- Contrast: body and muted text must reach **4.5:1** on every material in all four combinations, measured over the Rosso orb's peak.
- No new runtime npm dependency. `@ui-sdk/*` is never added.
- The vendored engine files are never edited, except one optional `// @ts-nocheck` first line (see Task 1).
- Glass on containers only, never on per-row elements of a list or table.
- Admin (`activePage === 'admin'`) never mounts the WebGL engine.
- Every commit passes `npm run lint`, `npm test` and `npm run build -- --mode staging`.
- Commit messages are conventional and scoped (`feat(ui):`, `style(ui):`, `docs(design):`), end with `Refs: [GLASS-nn]`, then a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never deploy, never push to `staging` or `prod`, never sign a release gate. Pushing `feat/liquid-glass` to origin is allowed once the user approves it.
- Run the app only with `--mode staging`. Never use `prod-staging` or `production`.

## File map

| File | Responsibility |
|---|---|
| `utils/glassPreference.ts` (new) | Glass style type, storage key, parse and resolve rules |
| `utils/contrast.ts` (new) | rgba parsing, alpha compositing, WCAG luminance and contrast |
| `utils/glassPreference.test.ts`, `utils/contrast.test.ts`, `utils/glassContrast.test.ts`, `utils/glassSweep.test.ts` (new) | Unit tests, the material contrast check, the sweep guard |
| `contexts/ThemeContext.tsx` | Gains `glass`, `glassChoice`, `glassForced`, `setGlass` |
| `index.html` | Pre-paint script also sets `data-glass` |
| `styles/glass.css` (new) | All materials, light-field styles, the four combination blocks |
| `styles/index.css` | Imports `glass.css` |
| `components/ui/LightField.tsx` (new) | The ambient backdrop |
| `components/profile/AppearanceSettings.tsx` (new) | Theme and Glass switches on Profile |
| `components/ui/TabBar.tsx` (new) | Floating mobile tab bar, extracted from `App.tsx` |
| `components/ui/GlassButton.tsx` (new) | Primary CTA with tinted WebGL glass |
| `components/liquid-glass/*` (new, vendored) | `engine.ts`, `glass-layer.tsx`, `dom-snapshot.ts`, `glass-lens.tsx`, `LICENSE`, `VENDORED.md` |
| `components/liquid-glass/lazy.tsx` (new, ours) | `GlassLensSlot`, `GlassLayerSlot`, `GlassEngineProvider` |
| `scripts/check-glass-chunk.mjs` (new) | Fails if the engine is in an eagerly loaded chunk |
| `components/ui/tokens.ts`, `Tile.tsx`, `SegmentedControl.tsx`, `ThemeSwitch.tsx`, `DataTable.tsx`, `Modal.tsx`, `Sheet.tsx`, `Drawer.tsx`, `Banner.tsx`, `EmptyState.tsx`, `EventSelector.tsx`, `Meter.tsx`, `PageHeader.tsx`, `Chip.tsx` | Primitives moved onto materials |
| `App.tsx`, `index.tsx` | Shell: LightField mount, floating header, glass rail, TabBar, engine provider |
| 30+ page components | The sweep (Tasks 10–14) |
| `DESIGN.md`, `components/DevUiGallery.tsx` | Docs and gallery (Task 15) |

## The sweep rules (used by Tasks 6 and 10–14)

These rules turn a hand-rolled surface into a material. Apply them to every line that the sweep-guard
regex matches: `bg-accent-gray/NN`, `bg-carbon-black/NN`, `backdrop-blur*`, `bg-carbon-fiber`.

| What the element is | Remove | Add |
|---|---|---|
| Card, tile, panel, list container (fewer than ~6 rows) | `bg-accent-gray/NN`, `backdrop-blur*`, `border border-pure-white/NN` | `glass` + `rounded-3xl` (keep a smaller existing radius only on elements under 48 px tall) |
| Table, leaderboard or list container with ~6+ rows | same | `glass-dense` + `rounded-3xl` |
| Sticky header, toolbar or bar that content scrolls under | `bg-carbon-black/NN`, `backdrop-blur*`, bottom border | `glass-chrome` |
| Control, chip, input, small badge, icon well | `bg-carbon-black/NN` or `bg-accent-gray/NN`, `backdrop-blur*`, border | `glass-pill` (add `rounded-full` on chips and buttons; inputs keep `rounded-xl`) |
| Dropdown, popover, menu, modal or sheet panel | `bg-accent-gray/NN`, `bg-carbon-fiber`, `shadow-2xl`, `ring-*` | `glass-raised` + `rounded-3xl` |
| Full-screen overlay behind a modal, sheet or drawer | `bg-carbon-black/NN`, `backdrop-blur*` | `glass-scrim` |
| A dark wash over a photo or illustration, not a surface | `bg-carbon-black/NN` | `bg-black/NN` (same NN; it must stay dark in light theme) |
| Decorative `bg-carbon-fiber` texture layer | the whole element | nothing (delete it) |
| Hover state on a glass element (`hover:bg-accent-gray/NN`) | that class | `glass-interactive` |

Keep: tone colors (`bg-green-500/10` and the like), category and team inline styles, `border-l-4` accent edges,
`bg-primary-red*`, layout and spacing. Only the surface classes change.

A file is finished when `grep -nE "bg-accent-gray/[0-9]+|bg-carbon-black/[0-9]+|backdrop-blur|bg-carbon-fiber" <file>`
prints only comment lines. When it is finished, remove it from `NOT_YET_SWEPT` in `utils/glassSweep.test.ts`.

## How to look at it (used by every wave)

1. From the worktree: `npm run dev -- --mode staging`. If you are on the same machine, open the URL it prints.
2. Use the `run` skill or the browser tool to capture screenshots. Signing in to staging needs credentials: **ask the user to sign in** in the opened browser. Never ask for a password in chat.
3. Set each combination by running this in the console, then reload:
   ```js
   localStorage.setItem('lol_theme','dark'); localStorage.setItem('lol_glass','clear'); location.reload()
   ```
   Repeat with `light` and with `frosted`.
4. Capture each page the task touched, at 390×844 and at 1440×900, in all four combinations. Save the screenshots under `/Users/jhh/Codebase/jhh-ai/.worktrees/lol-liquid-glass/.superpowers/glass-shots/<task>/` (gitignored, and it survives across sessions), named `<page>-<theme>-<glass>-<width>.png`.
5. **Stop and show the user** the screenshot paths, with a one-line note per page. Wait for their go before the next wave.

---

### Task 1: Vendor the engine and run the spike (GLASS-01)

**Files:**
- Create: `components/liquid-glass/engine.ts`, `glass-layer.tsx`, `dom-snapshot.ts`, `glass-lens.tsx`, `LICENSE`, `VENDORED.md`
- Create (throwaway, **never committed**): `spike/glass-spike.html`, `spike/glass-spike.tsx`

**Interfaces:**
- Produces: `GlassLens` (default export of `glass-lens.tsx`; props `{ value: string | number | null; orientation?: 'horizontal' | 'vertical'; disabled?: boolean }`) and `GlassLayer` (default export of `glass-layer.tsx`; props as upstream `GlassLayerProps`, of which we use `material`, `tint`, `blur`, `swell`, `pull`, `disabled`). Their types are `GlassLensProps` and `GlassLayerProps`.
- The lens contract (from upstream): the host element has `data-glass-host` and `relative isolate`; `<GlassLens>` is its first child; options carry `role="tab"` or `role="radio"`; the selected option contains a `<span data-glass-highlight>`, whose background and corners are the lens's. Without WebGL2, or under reduced motion, the highlight simply jumps. That flat highlight *is* our CSS lens.

- [ ] **Step 1: Install dependencies in the worktree**

Run: `cd /Users/jhh/Codebase/jhh-ai/.worktrees/lol-liquid-glass && npm ci`
Expected: completes; `node_modules/` exists.

- [ ] **Step 2: Vendor the four engine files and the license at the pinned commit**

```bash
cd /Users/jhh/Codebase/jhh-ai/.worktrees/lol-liquid-glass
SHA=476bd84cf60d344ce76c76625bfde2ece43bfe4b
mkdir -p components/liquid-glass
for f in engine.ts glass-layer.tsx dom-snapshot.ts glass-lens.tsx; do
  gh api "repos/bilalgursen/liquid-glass/contents/src/components/liquid-glass/$f?ref=$SHA" --jq .content | base64 -d > "components/liquid-glass/$f"
done
gh api "repos/bilalgursen/liquid-glass/contents/LICENSE?ref=$SHA" --jq .content | base64 -d > components/liquid-glass/LICENSE
wc -c components/liquid-glass/*
```
Expected sizes: engine.ts 161539, glass-layer.tsx 71002, dom-snapshot.ts 39099, glass-lens.tsx 28320.

- [ ] **Step 3: Confirm the four files import nothing outside themselves and React**

Run: `grep -hE "^import|from '" components/liquid-glass/*.ts* | grep -vE "'react'|'\./" ; echo "exit:$?"`
Expected: no import lines printed (exit 1 from grep). If anything else appears, stop and report it.

- [ ] **Step 4: Typecheck**

Run: `npm run lint`
Expected: PASS. If errors appear **only** in `components/liquid-glass/*`, add `// @ts-nocheck` as the very first line of each failing vendored file, and re-run until it passes. Record which files needed it.

- [ ] **Step 5: Write `components/liquid-glass/VENDORED.md`**

```markdown
# Vendored: liquid-glass engine

Source: https://github.com/bilalgursen/liquid-glass, commit 476bd84cf60d344ce76c76625bfde2ece43bfe4b,
path src/components/liquid-glass/. License: MIT (LICENSE in this folder).

Files: engine.ts, glass-layer.tsx, dom-snapshot.ts, glass-lens.tsx. They are copied verbatim, as
upstream asks ("the look lives in the exact shader constants and spring values").

Only local change: <list the files that got `// @ts-nocheck` in Task 1 Step 4, or "none">.

Not vendored, deliberately: the library's ready-made controls (glass-tabs, glass-button, …).
They wrap @ui-sdk/react 0.1.0-beta, and the app's own accessible controls host the lens instead.
Our wrapper is lazy.tsx, which is ours, not upstream's.

To update: re-run the fetch loop in the liquid-glass plan (Task 1 Step 2) at a new commit, diff it,
re-test on an iPhone, and update the commit above.
```

- [ ] **Step 6: Commit the vendored engine**

Nothing imports it yet, so it is not in any bundle.

```bash
git add components/liquid-glass
git commit -m "chore(ui): vendor the liquid-glass WebGL engine (MIT, 476bd84)

Refs: [GLASS-01]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 7: Write the throwaway spike page**

`spike/glass-spike.html`:
```html
<!doctype html>
<html lang="en" data-theme="dark" data-glass="clear">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>glass spike</title></head>
<body style="margin:0;background:#0A0A0A;color:#fff;font-family:system-ui">
<div id="root"></div>
<script type="module" src="./glass-spike.tsx"></script>
</body></html>
```

`spike/glass-spike.tsx`:
```tsx
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import GlassLens from '../components/liquid-glass/glass-lens';

const css = `
.orb{position:fixed;border-radius:50%;filter:blur(48px);animation:d 16s ease-in-out infinite alternate;pointer-events:none}
@keyframes d{50%{transform:translate(30px,-40px) scale(1.1)}}
.bar{position:fixed;left:12px;right:12px;bottom:16px;height:64px;border-radius:999px;display:flex;padding:6px;gap:4px;
  background:rgba(255,255,255,.06);backdrop-filter:blur(5px) saturate(220%);border:1px solid rgba(255,255,255,.15)}
.bar button{all:unset;flex:1;text-align:center;font:700 11px system-ui;letter-spacing:.08em;text-transform:uppercase;position:relative;border-radius:999px;color:#ccc}
.bar button[aria-selected=true]{color:#fff}
.hl{position:absolute;inset:0;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.28),rgba(255,255,255,.08));box-shadow:inset 0 1px 0 rgba(255,255,255,.9)}
[data-glass-moving] .hl{opacity:0}
`;

function Spike() {
  const tabs = ['Home', 'Race', 'Standings', 'League', 'Profile'];
  const [on, setOn] = useState('Home');
  return (
    <>
      <style>{css}</style>
      <div className="orb" style={{ width: 300, height: 300, background: '#DA291C', top: '5%', right: '-10%', opacity: .6 }} />
      <div className="orb" style={{ width: 220, height: 220, background: '#3B82F6', top: '45%', left: '-15%', opacity: .45, animationDuration: '21s' }} />
      <svg style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} viewBox="0 0 280 600" preserveAspectRatio="none">
        <path d="M40 80 C 140 40, 250 70, 240 170 S 120 240, 150 320 S 260 380, 230 470 S 70 560, 40 470 S 20 300, 60 230 S -10 120, 40 80 Z" fill="none" stroke="#DA291C" strokeWidth="3" />
      </svg>
      <main style={{ position: 'relative', padding: '24px 16px 120px' }}>
        {Array.from({ length: 40 }, (_, i) => (
          <div key={i} style={{ padding: 14, margin: '8px 0', borderRadius: 18, background: 'rgba(255,255,255,.05)' }}>
            Row {i + 1} — scroll me under the bar
          </div>
        ))}
      </main>
      <div className="bar" role="tablist" data-glass-host="" style={{ isolation: 'isolate' }}>
        <GlassLens value={on} />
        {tabs.map(t => (
          <button key={t} role="tab" aria-selected={t === on} onClick={() => setOn(t)}>
            {t === on && <span className="hl" data-glass-highlight="" />}
            <span style={{ position: 'relative', zIndex: 20 }}>{t}</span>
          </button>
        ))}
      </div>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Spike />);
```

- [ ] **Step 8: Run the spike on the desktop and serve it to the phone**

Run: `npm run dev -- --mode staging --host`
Open `http://localhost:<port>/spike/glass-spike.html` in desktop Chrome. Tap the tabs: the lens should swell and travel, bending the red line and the orbs as it passes. Scroll: the rows pass under the bar. In the Chrome Performance panel, record 5 s of scrolling and note any long frames.

- [ ] **Step 9: Human gate — the iPhone check**

Stop. Give the user the LAN URL Vite printed (`http://<LAN-IP>:<port>/spike/glass-spike.html`). Ask them to open it in Safari on their iPhone, tap through the tabs, scroll, and report one of:
- **PASS:** the lens draws and bends, and scrolling is smooth
- **FALLBACK:** no glass draws, but the flat highlight jumps correctly
- **FAIL:** jank, visual breakage or a crash

- [ ] **Step 10: Record the result and delete the spike**

```bash
rm -rf spike
git status --short   # expected: clean
```
Write the result in the GLASS-01 tracker row (Evidence: the browser, iPhone model and iOS version if given, and the verdict). Set Status `Completed` on PASS or FALLBACK, `Blocked` on FAIL.
- On **PASS**, Tasks 8–9 run as written.
- On **FALLBACK** or **FAIL**, skip `GlassLensSlot` and `GlassLayerSlot` in Tasks 8–9 and keep only their CSS parts (each step is marked *CSS-only path*).

---

### Task 2: Glass preference (GLASS-02)

**Files:**
- Create: `utils/glassPreference.ts`, `utils/glassPreference.test.ts`
- Modify: `contexts/ThemeContext.tsx`, `index.html:19-34`

**Interfaces:**
- Produces: `type GlassStyle = 'clear' | 'frosted'`; `GLASS_STORAGE_KEY = 'lol_glass'`; `DEFAULT_GLASS = 'clear'`; `REDUCED_TRANSPARENCY_QUERY`; `parseStoredGlass(raw: string | null): GlassStyle`; `resolveGlass(chosen: GlassStyle, reducedTransparency: boolean): GlassStyle`.
- Produces on `useTheme()`: `glass: GlassStyle` (what renders), `glassChoice: GlassStyle` (what the member picked), `glassForced: boolean` (true while the OS forces Frosted), `setGlass(style: GlassStyle): void`.

- [ ] **Step 1: Write the failing test** — `utils/glassPreference.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStoredGlass, resolveGlass, DEFAULT_GLASS, GLASS_STORAGE_KEY } from './glassPreference.ts';

test('the storage key and default are the ones index.html duplicates', () => {
  assert.equal(GLASS_STORAGE_KEY, 'lol_glass');
  assert.equal(DEFAULT_GLASS, 'clear');
});

test('parseStoredGlass accepts only the two styles', () => {
  assert.equal(parseStoredGlass('clear'), 'clear');
  assert.equal(parseStoredGlass('frosted'), 'frosted');
  assert.equal(parseStoredGlass(null), 'clear');
  assert.equal(parseStoredGlass('FROSTED'), 'clear');
  assert.equal(parseStoredGlass(''), 'clear');
});

test('reduced transparency forces frosted whatever was chosen', () => {
  assert.equal(resolveGlass('clear', true), 'frosted');
  assert.equal(resolveGlass('frosted', true), 'frosted');
  assert.equal(resolveGlass('clear', false), 'clear');
  assert.equal(resolveGlass('frosted', false), 'frosted');
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test`
Expected: FAIL, cannot find module `./glassPreference.ts`.

- [ ] **Step 3: Implement** — `utils/glassPreference.ts`

```ts
/**
 * The member's glass style. Independent of the theme: four combinations, all first-class.
 * The key and default are duplicated by the pre-paint script in index.html, which cannot import.
 */
export type GlassStyle = 'clear' | 'frosted';

export const GLASS_STORAGE_KEY = 'lol_glass';
export const DEFAULT_GLASS: GlassStyle = 'clear';
export const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)';

export const parseStoredGlass = (raw: string | null): GlassStyle =>
  raw === 'clear' || raw === 'frosted' ? raw : DEFAULT_GLASS;

/** An accessibility setting outranks taste: a device asking for less transparency gets Frosted. */
export const resolveGlass = (chosen: GlassStyle, reducedTransparency: boolean): GlassStyle =>
  reducedTransparency ? 'frosted' : chosen;
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test`
Expected: PASS (the existing scoring tests pass too).

- [ ] **Step 5: Extend `contexts/ThemeContext.tsx`**

Add the imports at the top:
```ts
import {
  GLASS_STORAGE_KEY, REDUCED_TRANSPARENCY_QUERY, parseStoredGlass, resolveGlass, type GlassStyle,
} from '../utils/glassPreference.ts';
```
Add these helpers after `applyTheme`:
```ts
const readStoredGlass = (): GlassStyle => {
  try {
    return parseStoredGlass(localStorage.getItem(GLASS_STORAGE_KEY));
  } catch {
    return parseStoredGlass(null);
  }
};

const writeStoredGlass = (style: GlassStyle): void => {
  try {
    localStorage.setItem(GLASS_STORAGE_KEY, style);
  } catch {
    /* Preference is lost on reload; the session still honours it. */
  }
};

const prefersReducedTransparency = (): boolean =>
  window.matchMedia?.(REDUCED_TRANSPARENCY_QUERY).matches ?? false;
```
Extend `ThemeContextType`:
```ts
  /** What the glass renders as: the choice, unless the OS asks for reduced transparency. */
  glass: GlassStyle;
  /** What the member picked in Profile → Appearance. */
  glassChoice: GlassStyle;
  /** True while the OS forces Frosted; Appearance disables the switch and says why. */
  glassForced: boolean;
  setGlass: (style: GlassStyle) => void;
```
Inside `ThemeProvider`, after the existing state:
```ts
  const [glassChoice, setGlassChoice] = useState<GlassStyle>(readStoredGlass);
  const [glassForced, setGlassForced] = useState<boolean>(prefersReducedTransparency);
  const glass = resolveGlass(glassChoice, glassForced);

  const setGlass = useCallback((next: GlassStyle) => {
    setGlassChoice(next);
    writeStoredGlass(next);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.glass = glass;
  }, [glass]);

  useEffect(() => {
    const query = window.matchMedia?.(REDUCED_TRANSPARENCY_QUERY);
    if (!query) return;
    const onChange = () => setGlassForced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
```
Replace the `value` memo:
```ts
  const value = useMemo(
    () => ({ mode, theme, setMode, toggle, glass, glassChoice, glassForced, setGlass }),
    [mode, theme, setMode, toggle, glass, glassChoice, glassForced, setGlass],
  );
```

- [ ] **Step 6: Extend the pre-paint script in `index.html`**

Inside the existing `try`, after `document.documentElement.style.colorScheme = theme;`, add:
```js
          var glass = localStorage.getItem('lol_glass');
          if (glass !== 'clear' && glass !== 'frosted') glass = 'clear';
          if (window.matchMedia && window.matchMedia('(prefers-reduced-transparency: reduce)').matches) glass = 'frosted';
          document.documentElement.dataset.glass = glass;
```
Inside the `catch`, add `document.documentElement.dataset.glass = 'clear';`. Extend the comment above the script: "The glass key `lol_glass` and its 'clear' default are duplicated from utils/glassPreference.ts the same way."

- [ ] **Step 7: Verify and commit**

Run: `npm run lint && npm test && npm run build -- --mode staging`
Expected: all pass.
```bash
git add utils/glassPreference.ts utils/glassPreference.test.ts contexts/ThemeContext.tsx index.html
git commit -m "feat(ui): add the Clear/Frosted glass preference

Refs: [GLASS-02]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Glass materials and the contrast check (GLASS-02)

**Files:**
- Create: `utils/contrast.ts`, `utils/contrast.test.ts`, `styles/glass.css`, `utils/glassContrast.test.ts`
- Modify: `styles/index.css`

**Interfaces:**
- Produces CSS utilities: `glass`, `glass-dense`, `glass-raised`, `glass-chrome`, `glass-pill`, `glass-scrim`, `glass-interactive`, `glass-lens`, `glass-cta`.
- Produces CSS variables, per combination: `--g-blur`, `--g-tint`, `--g-tint-dense`, `--g-tint-raised`, `--g-hi`, `--g-hi2`, `--g-hi-hover`, `--g-edge`, `--g-spec`, `--g-rim`, `--g-rim2`, `--g-sheen`, `--g-lift`, `--g-scrim`, `--lens-bg`, `--lens-shadow`.
- Produces CSS variables, per theme: `--lf-orb-red`, `--lf-orb-blue`, `--lf-orb-purple`, `--lf-orb-yellow`, `--lf-dot` (peak opacities).
- Produces from `utils/contrast.ts`: `type Rgb = [number, number, number]`; `type Rgba = [number, number, number, number]`; `parseRgba(s: string): Rgba`; `over(top: Rgba, bottom: Rgb): Rgb`; `brighten(c: Rgb, k: number): Rgb`; `luminance(c: Rgb): number`; `contrast(a: Rgb, b: Rgb): number`.

- [ ] **Step 1: Write the failing test** — `utils/contrast.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRgba, over, brighten, luminance, contrast } from './contrast.ts';

test('parseRgba reads rgba(), rgb() and #hex', () => {
  assert.deepEqual(parseRgba('rgba(12, 12, 14, 0.38)'), [12, 12, 14, 0.38]);
  assert.deepEqual(parseRgba('rgb(255,255,255)'), [255, 255, 255, 1]);
  assert.deepEqual(parseRgba('#DA291C'), [218, 41, 28, 1]);
});

test('over composites by alpha', () => {
  assert.deepEqual(over([255, 255, 255, 0.5], [0, 0, 0]), [127.5, 127.5, 127.5]);
  assert.deepEqual(over([10, 20, 30, 1], [0, 0, 0]), [10, 20, 30]);
});

test('brighten multiplies and clamps', () => {
  assert.deepEqual(brighten([200, 100, 10], 1.5), [255, 150, 15]);
});

test('WCAG anchors: black/white is 21, equal colours are 1', () => {
  assert.equal(Math.round(contrast([0, 0, 0], [255, 255, 255])), 21);
  assert.equal(contrast([90, 90, 90], [90, 90, 90]), 1);
  assert.ok(Math.abs(luminance([255, 255, 255]) - 1) < 1e-9);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test` — Expected: FAIL, module not found.

- [ ] **Step 3: Implement** — `utils/contrast.ts`

```ts
/** Just enough colour maths to hold the glass materials to WCAG contrast. */
export type Rgb = [number, number, number];
export type Rgba = [number, number, number, number];

export function parseRgba(s: string): Rgba {
  const t = s.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(t);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const fn = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(t);
  if (!fn) throw new Error(`Unparseable colour: ${s}`);
  return [Number(fn[1]), Number(fn[2]), Number(fn[3]), fn[4] === undefined ? 1 : Number(fn[4])];
}

export const over = ([r, g, b, a]: Rgba, [R, G, B]: Rgb): Rgb =>
  [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)];

export const brighten = ([r, g, b]: Rgb, k: number): Rgb =>
  [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)];

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export const luminance = ([r, g, b]: Rgb): number =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

export const contrast = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
```

- [ ] **Step 4: Run the tests to verify they pass** — `npm test`, Expected: PASS.

- [ ] **Step 5: Write `styles/glass.css`**

```css
/*
 * Liquid glass. Spec: docs/superpowers/specs/2026-12-09-liquid-glass-design.md
 *
 * Four combinations, data-theme × data-glass, each a block of variables. Components never read
 * the combination: they use a utility. The rim is a gradient border (border-box layer under a
 * transparent border), so no material needs ::before/::after or a position. That matters: a
 * utility that set `position` would fight `absolute`/`fixed` classes on Tailwind's emit order.
 *
 * utils/glassContrast.test.ts parses this file. Keep each value a literal rgba()/#hex, and keep
 * the four combination selectors exactly as written.
 */

:root, :root[data-theme="dark"] {
  --lf-orb-red: 0.55; --lf-orb-blue: 0.42; --lf-orb-purple: 0.38; --lf-orb-yellow: 0.14; --lf-dot: 0.55;
}
:root[data-theme="light"] {
  --lf-orb-red: 0.33; --lf-orb-blue: 0.26; --lf-orb-purple: 0.22; --lf-orb-yellow: 0.20; --lf-dot: 0.33;
}

:root, :root[data-theme="dark"][data-glass="clear"] {
  --g-blur: blur(5px) saturate(220%) brightness(1.1);
  --g-tint: rgba(12, 12, 14, 0.38);
  --g-tint-dense: rgba(12, 12, 14, 0.58);
  --g-tint-raised: rgba(22, 22, 26, 0.72);
  --g-hi: rgba(255, 255, 255, 0.12);
  --g-hi2: rgba(255, 255, 255, 0.07);
  --g-hi-hover: rgba(255, 255, 255, 0.18);
  --g-edge: rgba(255, 255, 255, 0.08);
  --g-spec: rgba(255, 255, 255, 0.6);
  --g-rim: rgba(255, 255, 255, 0.95);
  --g-rim2: rgba(255, 255, 255, 0.45);
  --g-sheen: rgba(255, 255, 255, 0.12);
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
  --g-edge: rgba(255, 255, 255, 0.10);
  --g-spec: rgba(255, 255, 255, 0.18);
  --g-rim: rgba(255, 255, 255, 0.25);
  --g-rim2: rgba(255, 255, 255, 0.06);
  --g-sheen: rgba(255, 255, 255, 0.03);
  --g-lift: 0 14px 34px -12px rgba(0, 0, 0, 0.55);
  --g-scrim: rgba(5, 5, 6, 0.7);
  --lens-bg: rgba(255, 255, 255, 0.12);
  --lens-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
:root[data-theme="light"][data-glass="clear"] {
  --g-blur: blur(6px) saturate(200%) brightness(1.06);
  --g-tint: rgba(255, 255, 255, 0.46);
  --g-tint-dense: rgba(255, 255, 255, 0.62);
  --g-tint-raised: rgba(255, 255, 255, 0.74);
  --g-hi: rgba(255, 255, 255, 0.30);
  --g-hi2: rgba(255, 255, 255, 0.22);
  --g-hi-hover: rgba(255, 255, 255, 0.45);
  --g-edge: rgba(255, 255, 255, 0.55);
  --g-spec: rgba(255, 255, 255, 1);
  --g-rim: rgba(255, 255, 255, 1);
  --g-rim2: rgba(255, 255, 255, 0.7);
  --g-sheen: rgba(255, 255, 255, 0.45);
  --g-lift: 0 14px 34px -14px rgba(20, 20, 30, 0.25);
  --g-scrim: rgba(240, 240, 238, 0.5);
  --lens-bg: linear-gradient(180deg, #FFFFFF, rgba(255, 255, 255, 0.8));
  --lens-shadow: 0 4px 14px rgba(0, 0, 0, 0.14), inset 0 1px 0 #FFFFFF, inset 0 0 0 1px rgba(0, 0, 0, 0.04);
}
:root[data-theme="light"][data-glass="frosted"] {
  --g-blur: blur(36px) saturate(150%);
  --g-tint: rgba(255, 255, 255, 0.84);
  --g-tint-dense: rgba(255, 255, 255, 0.9);
  --g-tint-raised: rgba(255, 255, 255, 0.92);
  --g-hi: rgba(255, 255, 255, 0.10);
  --g-hi2: rgba(255, 255, 255, 0.05);
  --g-hi-hover: rgba(255, 255, 255, 0.2);
  --g-edge: rgba(0, 0, 0, 0.06);
  --g-spec: rgba(255, 255, 255, 1);
  --g-rim: rgba(255, 255, 255, 0.7);
  --g-rim2: rgba(255, 255, 255, 0.3);
  --g-sheen: rgba(255, 255, 255, 0.2);
  --g-lift: 0 14px 34px -14px rgba(20, 20, 30, 0.2);
  --g-scrim: rgba(240, 240, 238, 0.7);
  --lens-bg: #FFFFFF;
  --lens-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
}

/* One recipe, five densities. --g-fill picks the tint layer; everything else is shared. */
@utility glass {
  --g-fill: var(--g-tint);
  border: 1px solid transparent;
  background:
    linear-gradient(180deg, var(--g-sheen), transparent 45%) padding-box,
    linear-gradient(150deg, var(--g-hi), transparent 50%, var(--g-hi2)) padding-box,
    linear-gradient(var(--g-fill), var(--g-fill)) padding-box,
    linear-gradient(140deg, var(--g-rim), var(--g-edge) 30%, var(--g-edge) 70%, var(--g-rim2)) border-box;
  -webkit-backdrop-filter: var(--g-blur);
  backdrop-filter: var(--g-blur);
  box-shadow: inset 0 1px 0 var(--g-spec), var(--g-lift);
}
@utility glass-dense {
  --g-fill: var(--g-tint-dense);
  border: 1px solid transparent;
  background:
    linear-gradient(180deg, var(--g-sheen), transparent 45%) padding-box,
    linear-gradient(150deg, var(--g-hi), transparent 50%, var(--g-hi2)) padding-box,
    linear-gradient(var(--g-fill), var(--g-fill)) padding-box,
    linear-gradient(140deg, var(--g-rim), var(--g-edge) 30%, var(--g-edge) 70%, var(--g-rim2)) border-box;
  -webkit-backdrop-filter: var(--g-blur);
  backdrop-filter: var(--g-blur);
  box-shadow: inset 0 1px 0 var(--g-spec), var(--g-lift);
}
@utility glass-raised {
  --g-fill: var(--g-tint-raised);
  border: 1px solid transparent;
  background:
    linear-gradient(180deg, var(--g-sheen), transparent 45%) padding-box,
    linear-gradient(150deg, var(--g-hi), transparent 50%, var(--g-hi2)) padding-box,
    linear-gradient(var(--g-fill), var(--g-fill)) padding-box,
    linear-gradient(140deg, var(--g-rim), var(--g-edge) 30%, var(--g-edge) 70%, var(--g-rim2)) border-box;
  -webkit-backdrop-filter: var(--g-blur);
  backdrop-filter: var(--g-blur);
  box-shadow: inset 0 1px 0 var(--g-spec), 0 30px 60px -20px rgba(0, 0, 0, 0.6);
}
@utility glass-chrome {
  --g-fill: var(--g-tint);
  border: 1px solid transparent;
  background:
    linear-gradient(180deg, var(--g-sheen), transparent 45%) padding-box,
    linear-gradient(150deg, var(--g-hi), transparent 50%, var(--g-hi2)) padding-box,
    linear-gradient(var(--g-fill), var(--g-fill)) padding-box,
    linear-gradient(140deg, var(--g-rim), var(--g-edge) 30%, var(--g-edge) 70%, var(--g-rim2)) border-box;
  -webkit-backdrop-filter: var(--g-blur);
  backdrop-filter: var(--g-blur);
  box-shadow: inset 0 1px 0 var(--g-spec), 0 18px 40px -14px rgba(0, 0, 0, 0.65);
}
@utility glass-pill {
  --g-fill: var(--g-tint);
  border: 1px solid transparent;
  background:
    linear-gradient(180deg, var(--g-sheen), transparent 55%) padding-box,
    linear-gradient(var(--g-fill), var(--g-fill)) padding-box,
    linear-gradient(140deg, var(--g-rim), var(--g-edge) 35%, var(--g-edge) 65%, var(--g-rim2)) border-box;
  -webkit-backdrop-filter: var(--g-blur);
  backdrop-filter: var(--g-blur);
  box-shadow: inset 0 1px 0 var(--g-spec);
}
@utility glass-scrim {
  background: var(--g-scrim);
  -webkit-backdrop-filter: blur(8px) saturate(140%);
  backdrop-filter: blur(8px) saturate(140%);
}
@utility glass-interactive {
  cursor: pointer;
  transition: transform 200ms, box-shadow 200ms;
  &:hover { --g-hi: var(--g-hi-hover); }
  &:active { transform: scale(0.99); }
}
/* The flat lens: the selected option's highlight. The WebGL lens swells out of it; without WebGL it is the lens. */
@utility glass-lens {
  background: var(--lens-bg);
  box-shadow: var(--lens-shadow);
}
/* The primary CTA's own face, the look before (or without) its tinted WebGL glass. */
@utility glass-cta {
  background-color: #DA291C;
  background-image: radial-gradient(120% 140% at 30% 0%, #FF6A5C 0%, #DA291C 45%, #8F140C 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), inset 0 -6px 14px rgba(0, 0, 0, 0.25), 0 8px 24px -6px rgba(218, 41, 28, 0.7);
}

/* ── Light field (components/ui/LightField.tsx) ── */
.light-orb {
  position: absolute;
  border-radius: 9999px;
  filter: blur(60px);
  will-change: transform;
  animation: light-drift 18s ease-in-out infinite alternate;
}
.light-orb-red    { width: 55vmax; height: 55vmax; top: -18vmax; right: -16vmax; background: #DA291C; opacity: var(--lf-orb-red); }
.light-orb-blue   { width: 38vmax; height: 38vmax; top: 38%; left: -18vmax; background: var(--color-category-quali); opacity: var(--lf-orb-blue); animation-duration: 23s; }
.light-orb-purple { width: 34vmax; height: 34vmax; bottom: -12vmax; right: -6vmax; background: var(--color-category-fl); opacity: var(--lf-orb-purple); animation-duration: 27s; }
.light-orb-yellow { width: 22vmax; height: 22vmax; top: 22%; left: 42%; background: var(--color-category-sprint); opacity: var(--lf-orb-yellow); animation-duration: 31s; }
/* Desktop has the room: three more, dimmer, so the wide canvas is not empty between the corners. */
.light-orb-red2    { width: 26vmax; height: 26vmax; top: 58%; left: 14%; background: #DA291C; opacity: calc(var(--lf-orb-red) * 0.55); animation-duration: 24s; animation-delay: -6s; }
.light-orb-blue2   { width: 22vmax; height: 22vmax; top: 4%; left: 16%; background: var(--color-category-quali); opacity: calc(var(--lf-orb-blue) * 0.7); animation-duration: 29s; animation-delay: -9s; }
.light-orb-purple2 { width: 20vmax; height: 20vmax; top: 28%; right: 4%; background: var(--color-category-fl); opacity: calc(var(--lf-orb-purple) * 0.75); animation-duration: 19s; animation-delay: -3s; }
/* Small glowing dots: sharp enough for the glass to bend, so Clear and Frosted read differently.
   Colour comes from --c; a dot never exceeds --lf-dot, which is at most the Rosso orb's peak that
   the contrast check measures against. */
.light-dot {
  position: absolute;
  border-radius: 9999px;
  background: var(--c);
  box-shadow: 0 0 calc(var(--s) * 2) var(--c);
  filter: blur(calc(var(--s) / 5));
  width: var(--s);
  height: var(--s);
  opacity: var(--lf-dot);
  will-change: transform;
  animation: light-drift 19s ease-in-out infinite alternate;
}
.light-wide { display: none; }
@media (min-width: 1024px) { .light-wide { display: block; } }
@keyframes light-drift {
  0%   { transform: translate(0, 0) scale(1); }
  50%  { transform: translate(4vmax, -5vmax) scale(1.12); }
  100% { transform: translate(-3vmax, 3vmax) scale(0.94); }
}
.light-watermark {
  position: absolute;
  right: -2vmax;
  top: 18vh;
  font-weight: 900;
  font-style: italic;
  font-size: 46vmin;
  line-height: 1;
  letter-spacing: -0.04em;
  color: transparent;
  -webkit-text-stroke: 2px rgba(218, 41, 28, 0.45);
  user-select: none;
}
```

- [ ] **Step 6: Import it** — `styles/index.css` becomes:

```css
@import "tailwindcss";
@import "./theme.css";
@import "./base.css";
@import "./glass.css";
```

- [ ] **Step 7: Write the material contrast test** — `utils/glassContrast.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRgba, over, brighten, contrast, type Rgb } from './contrast.ts';

/**
 * Worst case for legibility: text on a material sitting over the Rosso orb's peak. The model is
 * canvas, then the orb at its peak opacity, then backdrop brightness(), then the tint, then
 * (optionally) the white highlight. Saturate() and blur are ignored: blur only lowers the peak,
 * and saturating a near-pure red barely moves its luminance. The ink values are the theme.css tokens.
 */
const css = readFileSync(new URL('../styles/glass.css', import.meta.url), 'utf8');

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

const THEMES = {
  dark:  { canvas: [10, 10, 10] as Rgb,    inks: { body: [255, 255, 255] as Rgb, muted: [192, 192, 192] as Rgb } },
  light: { canvas: [247, 247, 245] as Rgb, inks: { body: [10, 10, 10] as Rgb,    muted: [86, 86, 90] as Rgb } },
};
const RED: Rgb = [218, 41, 28];

for (const theme of ['dark', 'light'] as const) {
  const orb = Number(prop(block(`:root[data-theme="${theme}"] {`), '--lf-orb-red'));
  for (const glass of ['clear', 'frosted'] as const) {
    const body = block(`:root[data-theme="${theme}"][data-glass="${glass}"]`);
    const bright = Number(/brightness\(([\d.]+)\)/.exec(prop(body, '--g-blur'))?.[1] ?? 1);
    for (const layer of ['--g-tint', '--g-tint-dense', '--g-tint-raised']) {
      test(`${theme} · ${glass} · ${layer}: text reaches 4.5:1 over the red orb`, () => {
        const backdrop = brighten(over([...RED, orb], THEMES[theme].canvas), bright);
        const tinted = over(parseRgba(prop(body, layer)), backdrop);
        const lit = over(parseRgba(prop(body, '--g-hi')), tinted);
        for (const [name, ink] of Object.entries(THEMES[theme].inks)) {
          const worst = Math.min(contrast(ink, tinted), contrast(ink, lit));
          assert.ok(worst >= 4.5, `${name} ink is ${worst.toFixed(2)}:1`);
        }
      });
    }
  }
}
```

- [ ] **Step 8: Run it**

Run: `npm test`
Expected: PASS for all 12 cases. If one fails, raise that combination's tint alpha in `glass.css` in steps of 0.04 until it passes. Never lower the orb instead. Record any change in the commit message.

- [ ] **Step 9: Verify the build emits the utilities**

Run: `npm run build -- --mode staging && grep -o "glass-chrome" dist/assets/*.css | head -1`
Tailwind v4 emits a custom utility only if a source file uses it, so this grep may print nothing until Task 4. Confirm the build passes; do not add dummy usages.

- [ ] **Step 10: Commit**

```bash
git add utils/contrast.ts utils/contrast.test.ts utils/glassContrast.test.ts styles/glass.css styles/index.css
git commit -m "feat(ui): add liquid glass materials with a WCAG contrast check

Refs: [GLASS-02]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Light field and a transparent shell (GLASS-02)

**Files:**
- Create: `components/ui/LightField.tsx`
- Modify: `components/ui/index.ts` (export), `index.tsx`, `App.tsx:927`, `App.tsx:~985` (carbon-fiber overlay), `App.tsx:1094`

**Interfaces:**
- Consumes: `.light-orb*`, `.light-dot`, `.light-wide`, `.light-watermark` from `styles/glass.css`.
- Produces: `LightField: React.FC` (no props).

- [ ] **Step 1: Create `components/ui/LightField.tsx`**

```tsx
import React from 'react';

/**
 * What the glass refracts. Mounted once, fixed, behind the app. Soft orbs alone are not enough:
 * blurring a blur looks the same at any strength, so Clear and Frosted read the same. The small
 * glowing dots and the outlined number are what make the glass visible. No circuit line: it was
 * tried in the GLASS-01 spike and distracted from scrolling. Transform-only motion
 * (composited); base.css's reduced-motion rule stills it.
 */
// [colour, size px, top, left, desktop only]. Desktop has the room, so it gets six more.
const DOTS: [string, number, string, string, boolean?][] = [
  ['#DA291C', 14, '18%', '22%'], ['var(--color-category-quali)', 10, '52%', '58%'],
  ['var(--color-category-fl)', 12, '70%', '30%'], ['var(--color-category-sprint)', 8, '84%', '80%'],
  ['#DA291C', 9, '90%', '12%'], ['var(--color-category-quali)', 7, '12%', '48%'],
  ['#DA291C', 12, '26%', '90%', true], ['var(--color-category-fl)', 9, '76%', '50%', true],
  ['var(--color-category-sprint)', 11, '46%', '34%', true], ['var(--color-category-quali)', 13, '86%', '62%', true],
  ['var(--color-category-fl)', 8, '34%', '70%', true], ['#DA291C', 6, '62%', '88%', true],
];

export const LightField: React.FC = () => (
  <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-carbon-black">
    <span className="light-orb light-orb-red" />
    <span className="light-orb light-orb-blue" />
    <span className="light-orb light-orb-purple" />
    <span className="light-orb light-orb-yellow" />
    <span className="light-orb light-orb-red2 light-wide" />
    <span className="light-orb light-orb-blue2 light-wide" />
    <span className="light-orb light-orb-purple2 light-wide" />
    {DOTS.map(([c, s, top, left, wide], i) => (
      <span
        key={i}
        className={wide ? 'light-dot light-wide' : 'light-dot'}
        style={{ '--c': c, '--s': `${s}px`, top, left, animationDelay: `${-i * 2}s` } as React.CSSProperties}
      />
    ))}
    <span className="light-watermark">01</span>
  </div>
);

export default LightField;
```
Add `export { LightField } from './LightField.tsx';` to `components/ui/index.ts`, following that file's existing export style.

- [ ] **Step 2: Mount it once** — in `index.tsx`

Import `LightField` from `./components/ui/LightField.tsx`, and render `<LightField />` as the first child inside `<ThemeProvider>`, before `<ToastProvider>`.

- [ ] **Step 3: Let the shell show it**

- `App.tsx:927`: change `fixed inset-0 bg-carbon-black text-ghost-white …` to `fixed inset-0 text-ghost-white …` (drop `bg-carbon-black`).
- `App.tsx` scroll container: delete the line `<div className="absolute inset-0 bg-carbon-fiber opacity-10 pointer-events-none fixed"></div>`.
- `App.tsx:1094` (the `min-h-screen bg-carbon-black` screen): drop `bg-carbon-black`.
- `App.tsx:1032` (the login transition overlay): leave it **opaque**. It deliberately covers the app.

- [ ] **Step 4: Look at it**

Run: `npm run dev -- --mode staging`. Signed out, the sign-in screen should show orbs, the glowing dots and "01" behind it, in dark and in light. At 1440 px wide there are three more orbs and six more dots than at 390 px. If the AuthScreen root paints an opaque `bg-carbon-black`, that is expected until Task 12.

- [ ] **Step 5: Verify and commit**

Run: `npm run lint && npm test && npm run build -- --mode staging` — Expected: pass.
```bash
git add components/ui/LightField.tsx components/ui/index.ts index.tsx App.tsx
git commit -m "feat(ui): add the ambient light field behind the app

Refs: [GLASS-02]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Profile → Appearance (GLASS-02)

**Files:**
- Create: `components/profile/AppearanceSettings.tsx`
- Modify: `components/ProfilePage.tsx` (after `{identity}`, about line 433)

**Interfaces:**
- Consumes: `useTheme()` → `theme`, `setMode`, `glassChoice`, `glassForced`, `setGlass`; `SegmentedControl`, `Segment`, `SectionHeader`, `Tile` from `components/ui`; `SunIcon`, `MoonIcon`.
- Produces: `AppearanceSettings: React.FC` (no props).

- [ ] **Step 1: Create the component**

```tsx
import React from 'react';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import type { GlassStyle } from '../../utils/glassPreference.ts';
import { SegmentedControl, type Segment } from '../ui/SegmentedControl.tsx';
import { SectionHeader } from '../ui/SectionHeader.tsx';
import { Tile } from '../ui/Tile.tsx';
import { SunIcon } from '../icons/SunIcon.tsx';
import { MoonIcon } from '../icons/MoonIcon.tsx';

const THEMES: Segment<'dark' | 'light'>[] = [
  { value: 'dark', label: 'Dark', icon: MoonIcon },
  { value: 'light', label: 'Light', icon: SunIcon },
];
const GLASSES: Segment<GlassStyle>[] = [
  { value: 'clear', label: 'Clear' },
  { value: 'frosted', label: 'Frosted' },
];

export const AppearanceSettings: React.FC = () => {
  const { theme, setMode, glassChoice, glassForced, setGlass } = useTheme();
  return (
    <div>
      <SectionHeader title="Appearance" subtitle="Saved on this device" />
      <Tile padding="md" className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">Theme</p>
          <SegmentedControl segments={THEMES} value={theme} onChange={setMode} fullWidth />
        </div>
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">Glass</p>
          <div className={glassForced ? 'pointer-events-none opacity-60' : ''} aria-disabled={glassForced || undefined}>
            <SegmentedControl segments={GLASSES} value={glassForced ? 'frosted' : glassChoice} onChange={setGlass} fullWidth />
          </div>
          <p className="text-xs text-highlight-silver">
            {glassForced
              ? 'Your device asks for reduced transparency, so Frosted is on.'
              : 'Clear lets the track show through. Frosted is calmer to read.'}
          </p>
        </div>
      </Tile>
    </div>
  );
};

export default AppearanceSettings;
```
Before writing this, check the real import paths and prop names in `SectionHeader.tsx` and `components/ui/index.ts`. If `SectionHeader` requires `icon`, pass `ProfileIcon` from `../icons/ProfileIcon.tsx`. If `Tile` does not forward `className` to its root, wrap the content in a `div` instead.

- [ ] **Step 2: Place it on the member's own profile**

In `components/ProfilePage.tsx`, directly after `{identity}`:
```tsx
        {showEditControls && <AppearanceSettings />}
```
and add the import. Use `showEditControls` because it is true only on your own profile; the public view must not show it.

- [ ] **Step 3: Look at it**

In dev (signed in): open Profile, flip Theme and Glass, and reload. Both choices persist, and `document.documentElement.dataset.glass` follows. In Chrome DevTools → Rendering, emulate `prefers-reduced-transparency: reduce`: the Glass switch locks on Frosted and shows the device message.

- [ ] **Step 4: Verify and commit**

Run: `npm run lint && npm test && npm run build -- --mode staging`.
```bash
git add components/profile/AppearanceSettings.tsx components/ProfilePage.tsx
git commit -m "feat(profile): add Appearance with Theme and Glass switches

Refs: [GLASS-02]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 5: Wave review**

Follow "How to look at it": Sign-in and Profile, four combinations, two widths. **Stop for the user's go.**

---

### Task 6: Sweep guard and the primitives (GLASS-03)

**Files:**
- Create: `utils/glassSweep.test.ts`
- Modify: `components/ui/tokens.ts:52-55`, `Tile.tsx`, `DataTable.tsx:45,51`, `Modal.tsx:31,41-45`, `Sheet.tsx:30,38`, `Drawer.tsx:36,44`, `Banner.tsx:20,28`, `EmptyState.tsx:16`, `EventSelector.tsx:103,130`, `Meter.tsx:43`, `PageHeader.tsx:27`, `Chip.tsx:26`

**Interfaces:**
- Produces: `TILE_BASE = 'rounded-3xl glass transition-all duration-200'`, `TILE_DENSE = 'rounded-3xl glass-dense transition-all duration-200'`, `TILE_INTERACTIVE = 'glass-interactive'`. Their names stay the same; `TILE_DENSE` is new.

- [ ] **Step 1: Write the guard test** — `utils/glassSweep.test.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Every surface goes through a glass material utility (DESIGN.md, Material). This test finds
 * hand-rolled surface classes in components/ and App.tsx. NOT_YET_SWEPT is the honest to-do
 * list: a listed file must still contain one (so the list only shrinks), and an unlisted file
 * must contain none. It is empty when the redesign is complete.
 */
const ROOT = new URL('..', import.meta.url).pathname;
const SURFACE = /bg-accent-gray\/\d+|bg-carbon-black\/\d+|backdrop-blur|bg-carbon-fiber/;

const NOT_YET_SWEPT = new Set<string>([
  'App.tsx',
  'components/AdminAnnouncementsPage.tsx',
  'components/AdminPage.tsx',
  'components/AdminUserProfileView.tsx',
  'components/AuthScreen.tsx',
  'components/Dashboard.tsx',
  'components/DatabaseManagerPage.tsx',
  'components/DevUiGallery.tsx',
  'components/EasterEgg.tsx',
  'components/ErrorBoundary.tsx',
  'components/ExecutiveDashboardView.tsx',
  'components/LeaderboardPage.tsx',
  'components/ManageSchedulePage.tsx',
  'components/ManageUsersPage.tsx',
  'components/PicksForm.tsx',
  'components/PointsTransparency.tsx',
  'components/ProfilePage.tsx',
  'components/RedFlagScreen.tsx',
  'components/ResultsForm.tsx',
  'components/ResultsManagerPage.tsx',
  'components/SchedulePage.tsx',
  'components/ScoringSettingsPage.tsx',
  'components/SessionWarningModal.tsx',
  'components/Toast.tsx',
  'components/admin/AdminToolShell.tsx',
  'components/league/DuesStatus.tsx',
  'components/league/SeasonPodium.tsx',
  'components/picks/OptionSheet.tsx',
  'components/picks/SlotCard.tsx',
  'components/picks/SlotGroup.tsx',
  'components/profile/AccountMenu.tsx',
  'components/profile/EditProfileForm.tsx',
  'components/profile/HistoryList.tsx',
  'components/showcase/CategoryBreakdown.tsx',
  'components/showcase/GapLadder.tsx',
  'components/standings/ConstructorPodium.tsx',
  'components/standings/EntityPointsView.tsx',
  'components/ui/ThemeSwitch.tsx',
  'components/ui/SegmentedControl.tsx',
]);

const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'liquid-glass' ? [] : walk(p);
    return /\.(tsx?|jsx?)$/.test(name) ? [p] : [];
  });

const files = [...walk(join(ROOT, 'components')), join(ROOT, 'App.tsx')].map(p => relative(ROOT, p));
const offending = files.filter(f => SURFACE.test(stripComments(readFileSync(join(ROOT, f), 'utf8'))));

test('no hand-rolled surface outside the not-yet-swept list', () => {
  const stray = offending.filter(f => !NOT_YET_SWEPT.has(f));
  assert.deepEqual(stray, [], 'Use a glass material utility (see the sweep rules in the plan)');
});

test('the not-yet-swept list only names files that still need sweeping', () => {
  const done = [...NOT_YET_SWEPT].filter(f => !offending.includes(f));
  assert.deepEqual(done, [], 'Remove these from NOT_YET_SWEPT: they are clean now');
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test`
Expected: FAIL in the first test. It lists the `components/ui/*` primitives that are not in `NOT_YET_SWEPT` (Banner, DataTable, Drawer, EmptyState, EventSelector, Meter, Modal, PageHeader, Sheet, tokens). That is exactly this task's scope.

- [ ] **Step 3: Tokens** — `components/ui/tokens.ts:52-55`

```ts
/** One tile spec, so page-local variants stop drifting apart. Glass: see styles/glass.css. */
export const TILE_BASE = 'rounded-3xl glass transition-all duration-200';
/** Long lists and tables: the same glass with more tint, so rows read over a moving backdrop. */
export const TILE_DENSE = 'rounded-3xl glass-dense transition-all duration-200';
export const TILE_INTERACTIVE = 'glass-interactive';
```
Export `TILE_DENSE` from `components/ui/index.ts` wherever `TILE_BASE` is exported.

- [ ] **Step 4: Tile glow** — `components/ui/Tile.tsx`

Replace `glow ? 'shadow-[0_0_30px_rgba(218,41,28,0.18)]' : ''` with:
```ts
        glow ? 'shadow-[inset_0_1px_0_var(--g-spec),0_0_0_1px_rgba(218,41,28,0.4),0_0_44px_-6px_rgba(218,41,28,0.6)]' : '',
```

- [ ] **Step 5: DataTable** — `components/ui/DataTable.tsx`

- Line 45: `'w-full rounded-xl border border-pure-white/10 bg-accent-gray/30'` → `'w-full rounded-3xl glass-dense'`
- Line 51: `className="sticky top-0 z-10 bg-carbon-black/95 backdrop-blur-sm"` → `className="sticky top-0 z-10 glass-chrome"`

- [ ] **Step 6: Overlays**

- `Modal.tsx:31`: `bg-carbon-black/90 backdrop-blur-sm` → `glass-scrim`
- `Modal.tsx` panel: `'w-full max-h-[85vh] flex flex-col bg-accent-gray rounded-xl ring-1 ring-pure-white/10 border'` → `'w-full max-h-[85vh] flex flex-col glass-raised rounded-3xl'`. In the `urgent` branch use `'shadow-[0_0_0_1px_rgba(218,41,28,0.5),0_0_50px_rgba(218,41,28,0.25)]'`; in the other branch use `''`.
- `Sheet.tsx:30`: `bg-carbon-black/90 backdrop-blur-sm` → `glass-scrim`
- `Sheet.tsx:38`: `bg-accent-gray border-t md:border border-pure-white/10 rounded-t-2xl md:rounded-xl ring-1 ring-pure-white/10 shadow-2xl` → `glass-raised rounded-t-3xl md:rounded-3xl`
- `Drawer.tsx:36`: `bg-carbon-black/80 backdrop-blur-sm` → `glass-scrim`
- `Drawer.tsx:44`: `bg-accent-gray border-l border-pure-white/10 shadow-2xl` → `glass-raised rounded-l-3xl`

- [ ] **Step 7: The rest of the primitives**

- `Banner.tsx:20`: neutral `bg: 'bg-accent-gray/90'` → `bg: 'glass-raised'`. Line 28: remove `backdrop-blur-md` and `shadow-lg`. The tone banners keep their tone bg.
- `EmptyState.tsx:16`: `bg-accent-gray/60 border border-pure-white/10` → `glass-pill`
- `EventSelector.tsx:103`: reword the comment so it does not name the class ("an ancestor that creates a stacking context, such as a glass container"). Line 130: `bg-carbon-black/95 border-b border-pure-white/10 … backdrop-blur-sm` → `glass-chrome`, keeping the layout classes.
- `Meter.tsx:43`: the track `bg-carbon-black/80` → `bg-pure-white/10`. This is a track, not a surface; the ink token flips with the theme.
- `PageHeader.tsx:27`: remove `backdrop-blur-sm` only. The red icon well stays red.
- `Chip.tsx:26`: `rounded-md` → `rounded-full`.

- [ ] **Step 8: Run the guard and the checks**

Run: `npm test && npm run lint && npm run build -- --mode staging`
Expected: PASS. If the second guard test complains, a listed file became clean; remove it from `NOT_YET_SWEPT`.

- [ ] **Step 9: Commit**

```bash
git add utils/glassSweep.test.ts components/ui
git commit -m "style(ui): move the shared primitives onto glass materials

Refs: [GLASS-03]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 10: Wave review**

Screens: Home, Standings (DataTable), any Modal or Sheet (open the pick option sheet), Profile. Four combinations, two widths. **Stop for the user's go.**

---

### Task 7: Shell: floating header, glass rail, TabBar (GLASS-04)

**Files:**
- Create: `components/ui/TabBar.tsx`
- Modify: `App.tsx` (aside ~134, account dropdown ~159, SideNavItem ~86-90, header ~958, scroll container ~985, bottom nav ~1014-1020, `NavItem` ~1114-1125), `utils/glassSweep.test.ts` (drop `App.tsx` from the list if it ends clean)

**Interfaces:**
- Consumes: `Page` type from `App.tsx`.
- Produces: `interface TabItem { icon: React.FC<React.SVGProps<SVGSVGElement>>; label: string; page: Page }`; `TabBar: React.FC<{ items: TabItem[]; activePage: Page; onNavigate: (page: Page) => void; lens?: React.ReactNode }>`. The `lens` slot is filled in Task 8.

- [ ] **Step 1: Create `components/ui/TabBar.tsx`**

```tsx
import React from 'react';
import type { Page } from '../../App.tsx';

export interface TabItem {
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  label: string;
  page: Page;
}

interface TabBarProps {
  items: TabItem[];
  activePage: Page;
  onNavigate: (page: Page) => void;
  /** The WebGL lens (Task 8). It must be the host's first child. */
  lens?: React.ReactNode;
}

/**
 * The floating mobile tab bar. A glass capsule inset from the edges and lifted above the home
 * indicator. The selected tab carries the flat glass-lens highlight; the WebGL lens, when it
 * loads, swells out of that highlight and travels between tabs (the GlassLens contract:
 * data-glass-host, role="tab", a data-glass-highlight span in the selected tab).
 */
export const TabBar: React.FC<TabBarProps> = ({ items, activePage, onNavigate, lens }) => (
  <nav
    role="tablist"
    aria-label="Main"
    data-glass-host=""
    className="absolute inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 isolate grid h-16 grid-cols-5 items-center gap-1 rounded-full p-1.5 glass-chrome md:hidden"
  >
    {lens}
    {items.map(({ icon: Icon, label, page }) => {
      const active = activePage === page;
      return (
        <button
          key={page}
          type="button"
          role="tab"
          aria-selected={active}
          aria-current={active ? 'page' : undefined}
          onClick={() => onNavigate(page)}
          className={`relative flex h-full flex-col items-center justify-center rounded-full transition-colors duration-200 [[data-glass-moving]_&]:transition-none ${
            active ? 'text-pure-white [[data-glass-traveling]_&]:text-highlight-silver' : 'text-highlight-silver hover:text-pure-white'
          }`}
        >
          {active && <span aria-hidden="true" data-glass-highlight="" className="absolute inset-0 rounded-full glass-lens [[data-glass-moving]_&]:opacity-0" />}
          <Icon className={`relative z-20 mb-0.5 h-5 w-5 ${active ? 'text-primary-red drop-shadow-[0_0_6px_rgba(218,41,28,0.7)]' : ''}`} />
          <span className="relative z-20 text-[9px] font-bold uppercase tracking-wider">{label}</span>
        </button>
      );
    })}
  </nav>
);

export default TabBar;
```

- [ ] **Step 2: Use it in `App.tsx`**

Add a module-level constant after the `Page` type:
```tsx
const TABS: TabItem[] = [
  { icon: HomeIcon, label: 'Home', page: 'home' },
  { icon: PicksIcon, label: 'Race', page: 'race' },
  { icon: LeaderboardIcon, label: 'Standings', page: 'leaderboard' },
  { icon: LeagueIcon, label: 'League', page: 'league-hub' },
  { icon: ProfileIcon, label: 'Profile', page: 'profile' },
];
```
Replace the whole `<nav className="absolute bottom-0 …">…</nav>` block with:
```tsx
        <TabBar items={TABS} activePage={activePage} onNavigate={navigateToPage} />
```
Delete the now-unused `NavItem` component and its props interface at the bottom of the file. Import `TabBar` and `type TabItem` from `./components/ui/TabBar.tsx`. The icons are already imported.

- [ ] **Step 3: Floating header (mobile)**

Change the `<header className="relative py-4 px-6 grid grid-cols-3 items-center bg-carbon-black/50 backdrop-blur-sm border-b border-accent-gray md:hidden shrink-0 z-50">` to:
```tsx
        <header className="absolute inset-x-3 top-[calc(0.5rem+env(safe-area-inset-top))] z-50 grid grid-cols-3 items-center rounded-full px-4 py-2 glass-chrome md:hidden">
```
Then let content scroll under it: on the scroll container `className`, add `pt-[calc(4.75rem+env(safe-area-inset-top))] md:pt-0`. Its `pb-[calc(6rem+env(safe-area-inset-bottom))]` already clears the tab bar.

- [ ] **Step 4: Glass rail (desktop)**

- The aside at ~134: `bg-carbon-black border-r border-accent-gray` → `glass-chrome m-3 rounded-3xl`, and `h-screen` → `h-[calc(100vh-1.5rem)]`.
- The account dropdown at ~159: `bg-carbon-black border border-pure-white/10 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)]` → `glass-raised rounded-2xl`.
- `SideNavItem` active state: `'bg-accent-gray text-pure-white font-semibold'` → `'glass-lens text-pure-white font-semibold'`; `rounded-lg` → `rounded-full`.

- [ ] **Step 5: Sweep the rest of `App.tsx`**

Run: `grep -nE "bg-accent-gray/[0-9]+|bg-carbon-black/[0-9]+|backdrop-blur|bg-carbon-fiber" App.tsx`
Apply the sweep rules to each remaining line. The `fixed inset-0 z-[150] … bg-carbon-black/60` overlay at ~899 is a scrim, so it becomes `glass-scrim`. When the grep prints nothing, remove `'App.tsx'` from `NOT_YET_SWEPT`.

- [ ] **Step 6: Verify and commit**

Run: `npm test && npm run lint && npm run build -- --mode staging`.
```bash
git add components/ui/TabBar.tsx App.tsx utils/glassSweep.test.ts
git commit -m "feat(ui): float the header and tab bar, glass the desktop rail

Refs: [GLASS-04]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 7: Wave review**

Screens: Home and Standings scrolled halfway (content under the header and tab bar), plus the desktop rail. Check on 390×844 that the first content row is not hidden under the header, and that the last row clears the tab bar. **Stop for the user's go.**

---

### Task 8: WebGL lens on the tab bar, segmented controls and theme switch (GLASS-05)

**Files:**
- Create: `components/liquid-glass/lazy.tsx`, `scripts/check-glass-chunk.mjs`
- Modify: `package.json` (script), `App.tsx` (provider and TabBar lens), `components/ui/SegmentedControl.tsx`, `components/ui/ThemeSwitch.tsx`, `utils/glassSweep.test.ts`

**Interfaces:**
- Consumes: `GlassLens` / `GlassLayer` default exports and their prop types (Task 1); `TabBar`'s `lens` prop (Task 7).
- Produces: `GlassLensSlot(props: GlassLensProps)`, `GlassLayerSlot(props: GlassLayerProps)`, `GlassEngineProvider` (a React context provider; `value: boolean`).

- [ ] **Step 1: Create `components/liquid-glass/lazy.tsx`** (*CSS-only path: skip; go to Step 4 and render no lens*)

```tsx
import React, { Suspense, createContext, useContext } from 'react';
import type { GlassLensProps } from './glass-lens';
import type { GlassLayerProps } from './glass-layer';

/**
 * Our only door into the vendored engine. Nothing else may import ./engine, ./glass-lens or
 * ./glass-layer directly: the dynamic import here is what keeps the engine out of the entry
 * chunk (scripts/check-glass-chunk.mjs fails the build check otherwise). Without WebGL2, on
 * admin, or before the chunk arrives, the slots render nothing and the flat glass-lens
 * highlight is the whole look.
 */
const Lens = React.lazy(() => import('./glass-lens'));
const Layer = React.lazy(() => import('./glass-layer'));

const GlassEngineContext = createContext(true);
export const GlassEngineProvider = GlassEngineContext.Provider;

const canGlass = typeof window !== 'undefined' && 'WebGL2RenderingContext' in window;

// The provider covers the shell; the path check covers what renders outside App (the Toast
// lives in ToastProvider, in index.tsx), so admin never loads the engine either way.
const onAdmin = () => window.location.pathname.startsWith('/admin');

export function GlassLensSlot(props: GlassLensProps) {
  const enabled = useContext(GlassEngineContext);
  if (!enabled || !canGlass || onAdmin()) return null;
  return <Suspense fallback={null}><Lens {...props} /></Suspense>;
}

export function GlassLayerSlot(props: GlassLayerProps) {
  const enabled = useContext(GlassEngineContext);
  if (!enabled || !canGlass || onAdmin()) return null;
  return <Suspense fallback={null}><Layer {...props} /></Suspense>;
}
```

- [ ] **Step 2: Write the chunk check** — `scripts/check-glass-chunk.mjs`

```js
#!/usr/bin/env node
// Fails if the WebGL glass engine is in a chunk the page loads up front. Run after a build.
import { readFileSync, readdirSync } from 'node:fs';

const MARKER = '#version 300 es'; // GLSL source in engine.ts survives minification
const html = readFileSync('dist/index.html', 'utf8');
const eager = [
  ...html.matchAll(/<script[^>]+src="\/?([^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/?([^"]+\.js)"/g),
].map(m => m[1]);
const has = f => readFileSync(`dist/${f}`, 'utf8').includes(MARKER);
const eagerHits = eager.filter(has);
const lazyHits = readdirSync('dist/assets').filter(f => f.endsWith('.js')).map(f => `assets/${f}`).filter(has);

if (eagerHits.length) {
  console.error(`check-glass-chunk: engine is in an eager chunk: ${eagerHits.join(', ')}`);
  process.exit(1);
}
if (!lazyHits.length) {
  console.error('check-glass-chunk: engine not found in any chunk (is GlassLensSlot used?)');
  process.exit(1);
}
console.log(`check-glass-chunk: ok — engine only in lazy chunk(s): ${lazyHits.join(', ')}`);
```
Add to `package.json` scripts: `"check:glass-chunk": "node scripts/check-glass-chunk.mjs"`.

- [ ] **Step 3: Provider and the TabBar lens in `App.tsx`**

Wrap the shell's main column content (header, scroll container, TabBar) in `<GlassEngineProvider value={activePage !== 'admin'}> … </GlassEngineProvider>`. Pass `lens={<GlassLensSlot value={activePage} />}` to `<TabBar>`. Import both from `./components/liquid-glass/lazy.tsx`.

- [ ] **Step 4: SegmentedControl** — `components/ui/SegmentedControl.tsx`

Change the bar's container class from `'inline-flex items-center gap-1 rounded-xl border border-pure-white/10 bg-carbon-black/60 p-1'` to `'relative isolate inline-flex items-center gap-1 rounded-full glass-pill p-1'`. Add `data-glass-host=""` to that `div`. Make `<GlassLensSlot value={value} />` its first child (*CSS-only path: omit it*). Change each button to:
```tsx
          <button
            key={seg.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(seg.value)}
            className={[
              'relative flex items-center justify-center gap-1.5 rounded-full font-bold uppercase tracking-wider transition-colors duration-150 [[data-glass-moving]_&]:transition-none',
              size === 'sm' ? 'text-[10px] px-2.5 py-1.5' : 'text-xs px-3.5 py-2',
              fullWidth ? 'flex-1' : '',
              active
                ? 'text-pure-white [[data-glass-traveling]_&]:text-highlight-silver'
                : 'text-highlight-silver hover:text-pure-white',
            ].filter(Boolean).join(' ')}
          >
            {active && <span aria-hidden="true" data-glass-highlight="" className="absolute inset-0 rounded-full glass-lens [[data-glass-moving]_&]:opacity-0" />}
            {Icon && <Icon className="relative z-20 w-3.5 h-3.5" />}
            <span className="relative z-20">{seg.label}</span>
            {seg.count !== undefined && (
              <span className={`relative z-20 ml-0.5 font-mono tabular-nums ${active ? 'opacity-80' : 'opacity-60'}`}>
                ({seg.count})
              </span>
            )}
          </button>
```
`SegmentSelect` (the mobile `<select>`): change `rounded-lg border border-accent-gray bg-carbon-black` to `rounded-full glass-pill`. It has no slash class, but it is a surface. Remove `'components/ui/SegmentedControl.tsx'` from `NOT_YET_SWEPT`.

The active segment used to be a red fill. Now it is a glass lens with white ink, which follows "one accent, used sparingly". Check the 12 call sites by grepping `SegmentedControl` and confirm none relies on the red fill to convey meaning. Each one is a view picker, so none should.

- [ ] **Step 5: ThemeSwitch becomes a two-option radiogroup** — replace the body of `components/ui/ThemeSwitch.tsx`

```tsx
import React from 'react';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { GlassLensSlot } from '../liquid-glass/lazy.tsx';
import { SunIcon } from '../icons/SunIcon.tsx';
import { MoonIcon } from '../icons/MoonIcon.tsx';

/**
 * Persistent light/dark switch for the desktop rail. Two radios on a glass track; the selected
 * side holds the glass lens, which swells and travels when you switch (GlassLens contract).
 */
export const ThemeSwitch: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { theme, setMode } = useTheme();
  const options = [
    { value: 'light' as const, label: 'Light mode', Icon: SunIcon },
    { value: 'dark' as const, label: 'Dark mode', Icon: MoonIcon },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      data-glass-host=""
      className={`relative isolate flex w-full items-center rounded-full p-1 glass-pill ${className}`}
    >
      <GlassLensSlot value={theme} />
      {options.map(({ value, label, Icon }) => {
        const on = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            onClick={() => setMode(value)}
            className={`relative flex flex-1 items-center justify-center rounded-full py-1.5 transition-colors duration-200 [[data-glass-moving]_&]:transition-none ${
              on ? 'text-pure-white [[data-glass-traveling]_&]:text-highlight-silver' : 'text-highlight-silver hover:text-pure-white'
            }`}
          >
            {on && <span aria-hidden="true" data-glass-highlight="" className="absolute inset-0 rounded-full glass-lens [[data-glass-moving]_&]:opacity-0" />}
            <Icon className="relative z-20 h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
};

export default ThemeSwitch;
```
(*CSS-only path: drop the `GlassLensSlot` line and its import.*) Remove `'components/ui/ThemeSwitch.tsx'` from `NOT_YET_SWEPT`.

`components/ui/GlassSwitch.tsx` (added in GLASS-03, under ThemeSwitch in the desktop rail) has the same sliding-thumb shape. Give it the same radiogroup-with-lens treatment so the pair stays matched, keeping its `glassForced` handling.

- [ ] **Step 6: Verify, including the chunk check**

Run: `npm test && npm run lint && npm run build -- --mode staging && npm run check:glass-chunk`
Expected: all pass. The last prints `ok — engine only in lazy chunk(s): …` (*CSS-only path: skip the chunk check*).

- [ ] **Step 7: Look at it on desktop Chrome**

Tap through the tabs, the Standings segments and the rail switch. The lens swells and travels. Under DevTools "Emulate prefers-reduced-motion", the highlight jumps with no spring. On Admin, Network shows no engine chunk being requested on a fresh load straight into `/admin`.

- [ ] **Step 8: Commit**

```bash
git add components/liquid-glass/lazy.tsx scripts/check-glass-chunk.mjs package.json App.tsx components/ui/SegmentedControl.tsx components/ui/ThemeSwitch.tsx utils/glassSweep.test.ts
git commit -m "feat(ui): add the WebGL glass lens to the tab bar, segments and theme switch

Refs: [GLASS-05]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: GlassButton and the glass Toast (GLASS-05)

**Files:**
- Create: `components/ui/GlassButton.tsx`
- Modify: `components/ui/index.ts`, `components/Toast.tsx`, `components/Dashboard.tsx` (~177), `components/PicksForm.tsx` (~596), `components/AuthScreen.tsx` (six submits, ~400–646), `utils/glassSweep.test.ts`

**Interfaces:**
- Consumes: `GlassLayerSlot` (Task 8).
- Produces: `GlassButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'md' | 'lg' | 'xl' }>`.

- [ ] **Step 1: Create `components/ui/GlassButton.tsx`**

```tsx
import React from 'react';
import { GlassLayerSlot } from '../liquid-glass/lazy.tsx';

type GlassButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'md' | 'lg' | 'xl' };

// Height and type size live here, never in a caller's className: two h-* classes on one element
// resolve by Tailwind's emit order, not by the order you wrote them.
const SIZE = { md: 'h-10 px-5 text-sm', lg: 'h-12 px-7 text-base', xl: 'h-14 px-8 text-xl' } as const;

/**
 * The primary CTA, and only the primary CTA (DESIGN.md: glow is rare). Red tinted glass: the
 * WebGL layer paints the host's own background colour with light and a press swell. Before
 * it loads, or without WebGL, `glass-cta` is the finished look.
 */
export const GlassButton: React.FC<GlassButtonProps> = ({
  size = 'md', className = '', type = 'button', children, ...rest
}) => (
  <button
    type={type}
    data-glass-host=""
    className={[
      'relative isolate inline-flex items-center justify-center gap-2 rounded-full glass-cta',
      'font-black uppercase italic tracking-wider text-on-primary',
      'disabled:cursor-not-allowed disabled:opacity-40',
      SIZE[size],
      className,
    ].join(' ')}
    {...rest}
  >
    <GlassLayerSlot material="tinted" pull={false} disabled={rest.disabled} />
    <span className="relative z-20 inline-flex items-center gap-2">{children}</span>
  </button>
);

export default GlassButton;
```
(*CSS-only path: drop the `GlassLayerSlot` line.*) Export it from `components/ui/index.ts`.

- [ ] **Step 2: Toast** — `components/Toast.tsx`

Keep the toast pinned to `data-theme="dark"`. Find each toast body's container (run `grep -n className components/Toast.tsx`), apply the sweep rules (`glass-raised rounded-3xl`), and add `data-glass-host=""` plus `relative isolate`. Make `<GlassLayerSlot tint={0.55} blur={6} swell={false} pull={false} />` its first child. Remove `'components/Toast.tsx'` from `NOT_YET_SWEPT` once its grep is clean.

- [ ] **Step 3: Adopt GlassButton for the primary CTAs**

These are the only conversions (verified against `bcf26ec`; re-check the line numbers with `grep -n 'type="submit"\|Make Picks' <file>`):

| File | Button | Becomes |
|---|---|---|
| `components/Dashboard.tsx` ~177 | Make Picks / Edit Picks (`w-full h-12 rounded-xl bg-primary-red …`) | `<GlassButton size="lg" className="w-full" onClick={…}>` |
| `components/PicksForm.tsx` ~596 | Lock In Picks (`type="submit"`, `w-full h-14 … text-xl`) | `<GlassButton type="submit" size="xl" className="w-full" disabled={…}>`, keeping the Lock/Submit icon and the label logic |
| `components/AuthScreen.tsx` ~400, 425, 454, 554, 601, 646 | each form's `type="submit"` (`w-full bg-primary-red … py-3 px-4 rounded-lg shadow-lg shadow-primary-red/20`) | `<GlassButton type="submit" size="lg" className="w-full" disabled={…}>` |

Keep every handler, `type`, `disabled` expression, label and aria attribute. Drop the old `disabled:bg-accent-gray` / `disabled:cursor-wait` classes, because GlassButton's `disabled:opacity-40` replaces them. `ChampionHero`'s small buttons and the Dashboard's `py-2 px-5` button at ~197 are secondary: do not convert them.

- [ ] **Step 4: Verify and commit**

Run: `npm test && npm run lint && npm run build -- --mode staging && npm run check:glass-chunk`.
```bash
git add components/ui/GlassButton.tsx components/ui/index.ts components/Toast.tsx components/Dashboard.tsx components/PicksForm.tsx components/AuthScreen.tsx utils/glassSweep.test.ts
git commit -m "feat(ui): add GlassButton for primary CTAs and a glass toast

Refs: [GLASS-05]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
(Stage only the files that changed.)

- [ ] **Step 5: Wave review, plus the second iPhone check**

Push the branch only after asking the user: "Push feat/liquid-glass to origin?" Then give the user the LAN dev URL to open on their iPhone: tab bar, a segmented control, Make picks, and a toast (save a profile edit to trigger one). **Stop for the user's go.**

---

### Task 10: Member surfaces A: Home and Picks (GLASS-06)

**Files (apply the sweep rules to each):** `components/Dashboard.tsx`, `components/HomePage.tsx`, `components/ChampionHero.tsx`, `components/ExecutiveDashboardView.tsx`, `components/PicksForm.tsx`, `components/picks/SlotCard.tsx`, `components/picks/SlotGroup.tsx`, `components/picks/OptionSheet.tsx`, `components/picks/LineupReview.tsx`, `utils/glassSweep.test.ts`

- [ ] **Step 1: List the work**

Run: `grep -nE "bg-accent-gray/[0-9]+|bg-carbon-black/[0-9]+|backdrop-blur|bg-carbon-fiber" components/Dashboard.tsx components/HomePage.tsx components/ChampionHero.tsx components/ExecutiveDashboardView.tsx components/PicksForm.tsx components/picks/*.tsx`

- [ ] **Step 2: Apply the sweep rules line by line**

Picks specifics: a `SlotCard` is a pick slot, so it takes `glass-pill rounded-full` and keeps its team-color `border-l-4` bar. A `SlotGroup` is a category section, so it takes `glass rounded-3xl` and keeps its category accent edge. `OptionSheet` options inside the sheet are rows: **no glass per row**; use `hover:bg-pure-white/5`. The countdown on Home keeps `Tile glow`.

- [ ] **Step 3: Shrink the guard list**

For each file whose grep is now clean, remove it from `NOT_YET_SWEPT`.
Run: `npm test && npm run lint && npm run build -- --mode staging` — Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add components/Dashboard.tsx components/HomePage.tsx components/ChampionHero.tsx components/ExecutiveDashboardView.tsx components/PicksForm.tsx components/picks utils/glassSweep.test.ts
git commit -m "style(ui): glass Home and Picks

Refs: [GLASS-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 5: Wave review**

Screens: Home, Picks (the form and the option sheet open). **Stop for the user's go.**

---

### Task 11: Member surfaces B: Race, Standings, League, Profile (GLASS-06)

**Files:** `components/SchedulePage.tsx`, `components/RacePage.tsx`, `components/LeaderboardPage.tsx`, `components/standings/*.tsx`, `components/showcase/*.tsx`, `components/league/*.tsx`, `components/LeagueHubPage.tsx`, `components/ProfilePage.tsx`, `components/profile/*.tsx`, `components/PointsTransparency.tsx`, `utils/glassSweep.test.ts`

- [ ] **Step 1: List the work**

Run: `grep -nE "bg-accent-gray/[0-9]+|bg-carbon-black/[0-9]+|backdrop-blur|bg-carbon-fiber" components/SchedulePage.tsx components/RacePage.tsx components/LeaderboardPage.tsx components/standings/*.tsx components/showcase/*.tsx components/league/*.tsx components/LeagueHubPage.tsx components/ProfilePage.tsx components/profile/*.tsx components/PointsTransparency.tsx`

- [ ] **Step 2: Apply the sweep rules**

`SchedulePage` has 22 surfaces; go top to bottom. Standings and leaderboard containers use `glass-dense`, as does every list of 6 or more rows. Hall of Fame and the podiums keep the medal colors and the champion glow. The `AccountMenu` dropdown takes `glass-raised`.

- [ ] **Step 3: Shrink the guard list and run the checks**

Run: `npm test && npm run lint && npm run build -- --mode staging` — Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add components utils/glassSweep.test.ts
git commit -m "style(ui): glass Race, Standings, League and Profile

Refs: [GLASS-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 5: Frame-rate check**

Open Standings and SchedulePage at 390×844 in Chrome with 4× CPU throttling. Record 5 s of fast scrolling in the Performance panel. Report the number of frames over 50 ms. If there are more than 3, find the culprit, usually glass applied per row or a stacked `backdrop-filter`, and fix it before review.

- [ ] **Step 6: Wave review** — those pages, four combinations, two widths. **Stop for the user's go.**

---

### Task 12: Auth and error screens (GLASS-06)

**Files:** `components/AuthScreen.tsx`, `components/ErrorBoundary.tsx`, `components/LoadingSkeleton.tsx` (only if it matches the guard), `utils/glassSweep.test.ts`

- [ ] **Step 1: Sweep `AuthScreen.tsx` (17 surfaces)**

Its root drops any opaque `bg-carbon-black` so the light field shows: this is the first impression. The auth card takes `glass-raised rounded-3xl`, inputs take `glass-pill rounded-xl`, and the submit is already a `GlassButton` from Task 9. Then sweep `ErrorBoundary.tsx`.

- [ ] **Step 2: Checks, guard list, commit**

Run: `npm test && npm run lint && npm run build -- --mode staging`.
```bash
git add components/AuthScreen.tsx components/ErrorBoundary.tsx components/LoadingSkeleton.tsx utils/glassSweep.test.ts
git commit -m "style(auth): glass the sign-in screen over the light field

Refs: [GLASS-06]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 3: Wave review** — signed out: sign-in, sign-up and reset in four combinations, two widths. **Stop for the user's go.**

---

### Task 13: Feedback surfaces (GLASS-07)

**Files:** `components/SessionWarningModal.tsx`, `components/GeneralAnnouncementBanner.tsx`, `components/ResultsAnnouncementBanner.tsx`, `components/AdminMaintenanceBanner.tsx`, `components/RedFlagScreen.tsx`, `components/EasterEgg.tsx`, `utils/glassSweep.test.ts`

- [ ] **Step 1: Sweep them**

`RedFlagScreen` and `EasterEgg` keep `data-theme="dark"` on their roots. Their panels take the material, which then renders dark glass in both themes. Do not glass the red-flag gradient itself; it is a stage effect.

- [ ] **Step 2: Checks, guard list, commit**

Run: `npm test && npm run lint && npm run build -- --mode staging`.
```bash
git add components/SessionWarningModal.tsx components/GeneralAnnouncementBanner.tsx components/ResultsAnnouncementBanner.tsx components/AdminMaintenanceBanner.tsx components/RedFlagScreen.tsx components/EasterEgg.tsx utils/glassSweep.test.ts
git commit -m "style(ui): glass the feedback surfaces

Refs: [GLASS-07]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Admin inherits the materials (GLASS-08)

**Files:** `components/AdminPage.tsx`, `AdminAnnouncementsPage.tsx`, `AdminUserProfileView.tsx`, `DatabaseManagerPage.tsx`, `ManageSchedulePage.tsx`, `ManageUsersPage.tsx`, `ResultsForm.tsx`, `ResultsManagerPage.tsx`, `ScoringSettingsPage.tsx`, `components/admin/AdminToolShell.tsx`, `components/league/DuesStatus.tsx` (if still listed), `utils/glassSweep.test.ts`

- [ ] **Step 1: Sweep with the rules**

No layout changes, no `GlassButton`, no lens slots. The engine is already off on admin through the provider from Task 8. ResultsForm inputs take `glass-pill rounded-xl`.

- [ ] **Step 2: Guard list to empty, except `DevUiGallery.tsx` (Task 15)**

Run: `npm test && npm run lint && npm run build -- --mode staging && npm run check:glass-chunk`.

- [ ] **Step 3: Commit**

```bash
git add components utils/glassSweep.test.ts
git commit -m "style(admin): admin surfaces inherit the glass materials

Refs: [GLASS-08]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 4: Wave review** — Admin home, ResultsForm, DatabaseManager, Season Control, in dark·clear and light·frosted only. **Stop for the user's go.**

---

### Task 15: DESIGN.md, gallery and final verification (GLASS-09)

**Files:** `DESIGN.md`, `components/DevUiGallery.tsx`, `utils/glassSweep.test.ts`, `docs/superpowers/specs/2026-12-09-liquid-glass-design.md` (status line)

- [ ] **Step 1: Gallery**

Sweep `DevUiGallery.tsx`. Then add a "Materials" section showing one of each of `glass`, `glass-dense`, `glass-raised`, `glass-chrome`, `glass-pill`, `glass-lens` and a `GlassButton`, each labeled with its utility name. Remove it from `NOT_YET_SWEPT`; the set is now empty. Change the set's declaration comment to: "Empty: every surface is a material. A new entry here is a regression."

- [ ] **Step 2: Rewrite DESIGN.md**

- **Overview, rule 2:** "Everything is glass. Surfaces are material utilities (`glass`, `glass-dense`, `glass-raised`, `glass-chrome`, `glass-pill`) over the ambient light field; never hand-roll a surface."
- **Replace "Elevation & Depth" with "Material":**
  - the four combinations (data-theme × data-glass) and the Glass preference (`lol_glass`, default Clear, reduced transparency forces Frosted)
  - a table of utilities with their use (copy the spec's §1 table plus `glass-dense`, `glass-scrim`, `glass-interactive`, `glass-lens`, `glass-cta`)
  - the light field
  - the 4.5:1 rule and `utils/glassContrast.test.ts`
  - the lift shadow, which replaces the old "no drop-shadow ladder" rule
- **Shapes:** tiles `rounded-3xl`; controls, chips, slots, tab bar and CTA `rounded-full`.
- **Textures:** carbon fiber is retired from overlays and the shell.
- **Components:** add `TabBar`, `GlassButton`, `LightField` and `AppearanceSettings`, plus the WebGL lens contract (data-glass-host, role tab/radio, data-glass-highlight), and note that `components/liquid-glass/` is vendored (see `VENDORED.md`).
- **Don't:** "Don't hand-roll a surface: use a material utility (`utils/glassSweep.test.ts` enforces it)." Also: "Don't put glass on per-row elements." And: "Don't import from `components/liquid-glass/` except through `lazy.tsx`."
- **Motion:** add the light-field drift and the lens spring (decorative; reduced motion stills both).

- [ ] **Step 3: Full verification**

```bash
npm test && npm run lint && npm run build -- --mode staging && npm run check:glass-chunk
grep -rnE "bg-accent-gray/[0-9]+|bg-carbon-black/[0-9]+|backdrop-blur|bg-carbon-fiber" components App.tsx | grep -v "components/liquid-glass/" ; echo "grep exit: $?"
```
Expected: everything passes, and the grep prints only comment lines (or nothing).

- [ ] **Step 4: Commit**

```bash
git add DESIGN.md components/DevUiGallery.tsx utils/glassSweep.test.ts
git commit -m "docs(design): rewrite DESIGN.md for the liquid glass material system

Refs: [GLASS-09]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 5: Final review package for the user**

1. Screenshot matrix of every member page in all four combinations at two widths.
2. Dispatch `lol-agents:change-verifier` on `feat/liquid-glass` versus `origin/staging`. Relay its full report: every failing check with output, and every `not_checked` item.
3. Ask the user for the final iPhone Safari pass on the LAN dev URL.
4. Report: test, lint, build and chunk-check output; frame-rate numbers from Task 11; the contrast test's 12 passing cases.

Then **stop**. Merging to `staging`, `./deploy-staging.sh`, gates and release are the user's calls, each with its own approval. The branch lands on `staging` only after the HO-40 SEC merges, and never ahead of `[ROLL-07]` if they collide.
