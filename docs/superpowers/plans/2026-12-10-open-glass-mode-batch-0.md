# Open Glass Mode, Batch 0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Open, a third glass setting beside Clear and Frosted, in which tiles vanish inside a converted (v2) page and content sits on a softened light field, and show it on Home.

**Architecture:** `GlassStyle` gains `'open'`, stored and pre-painted like the other two. In CSS every block scoped to `[data-glass="clear"]` lists its `[data-glass="open"]` twin first in the same selector list, so the glass that remains in Open (controls, lifted rows, the shell) takes the Clear values with no duplicated colours. Two Open-only blocks soften the field. A structural-surface marker class, `g-surface`, rides on `TILE_BASE` and `TILE_DENSE`; one unlayered rule strips a marked surface inside `[data-glass-v2]` in Open. `TileLens` mounts nothing in Open.

**Tech Stack:** React 19, TypeScript, Tailwind v4, `node --test` with `--experimental-transform-types`, the preview tools in `.superpowers/glass-v2/`.

**Spec:** `docs/superpowers/specs/2026-12-10-open-glass-mode-design.md` (read it first). Context: `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md` and the batch 0 plan, `docs/superpowers/plans/2026-12-10-liquid-glass-v2-rollout-0-foundation.md`, whose Tasks 9 and 10 run after this plan.

## Global Constraints

- Branch `feat/liquid-glass-v2` in `/Users/jhh/Codebase/jhh-ai/lights-out-league`. Never commit on `staging` or `prod`; do not merge, push or deploy.
- Every commit message ends with `Refs: [GLASS-18]`, a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `git add` exact paths only. Never commit `dev-preview.*`. Run `npm run lint` only when no `dev-preview.*` sits in the repo root; if the user's preview server owns those files, typecheck with them excluded and say so.
- `utils/glassContrast.test.ts` parses `styles/glass.css` as text: keep colours literal, keep every existing selector string exactly as written (an Open twin goes **before** its Clear selector in the same list, so the Clear selector is still followed by exactly what it was followed by).
- A glass utility never sets `position` and never uses `::before`/`::after`.
- Read text reaches 4.5:1 over every orb's peak.
- Clear and Frosted must not change appearance: `.superpowers/glass-v2/v1-same.sh` stays identical (a `DIFFERENT` counts only if it reproduces on two reruns), and Home's real-browser figures (`home-contrast.sh` against `b0/home-pre.txt`) stay within 0.05.
- If the user's preview holds port 5199, do not stop it or touch root `dev-preview.*`; serve temporary root copies from that server and delete them afterwards.
- Comments explain a non-obvious why. No new `.md` files beyond this plan.

---

### Task O1: The setting

**Files:**
- Modify: `utils/glassPreference.ts`, `utils/glassPreference.test.ts`, `index.html` (the pre-paint script, lines ~17-18 comment and ~30-31), `components/ui/GlassSwitch.tsx`, `components/profile/AppearanceSettings.tsx`

**Interfaces:**
- Produces: `GlassStyle = 'clear' | 'frosted' | 'open'`; `parseStoredGlass` accepts `'open'`; `resolveGlass(chosen, true)` is still `'frosted'`.

- [ ] **Step 1: Failing test.** In `utils/glassPreference.test.ts` replace the second test with:

```ts
test('parseStoredGlass accepts only the three styles', () => {
  assert.equal(parseStoredGlass('clear'), 'clear');
  assert.equal(parseStoredGlass('frosted'), 'frosted');
  assert.equal(parseStoredGlass('open'), 'open');
  assert.equal(parseStoredGlass(null), 'clear');
  assert.equal(parseStoredGlass('FROSTED'), 'clear');
  assert.equal(parseStoredGlass('OPEN'), 'clear');
  assert.equal(parseStoredGlass(''), 'clear');
});
```

and add to the third test:

```ts
  assert.equal(resolveGlass('open', true), 'frosted');
  assert.equal(resolveGlass('open', false), 'open');
```

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|three styles"` — Expected: a failure (`'open'` parses to `'clear'`).

- [ ] **Step 2: Implement.** In `utils/glassPreference.ts`:

```ts
/**
 * The member's glass style. Independent of the theme: six combinations, all first-class.
 * The key and default are duplicated by the pre-paint script in index.html, which cannot import.
 */
export type GlassStyle = 'clear' | 'frosted' | 'open';
…
export const parseStoredGlass = (raw: string | null): GlassStyle =>
  raw === 'clear' || raw === 'frosted' || raw === 'open' ? raw : DEFAULT_GLASS;
```

In `index.html` change `if (glass !== 'clear' && glass !== 'frosted') glass = 'clear';` to `if (glass !== 'clear' && glass !== 'frosted' && glass !== 'open') glass = 'clear';`.

`GlassSwitch.tsx` options:

```ts
const OPTIONS: { value: GlassStyle; label: string }[] = [
  { value: 'clear', label: 'Clear' },
  { value: 'frosted', label: 'Frosted' },
  { value: 'open', label: 'Open' },
];
```

and its doc comment's first line becomes `Clear/Frosted/Open switch for the desktop rail, …` with `(three radios, …)`. Check in a browser that `GlassLensSlot` slides between three options (Step 4); if it assumes two, report it rather than editing the engine.

`AppearanceSettings.tsx`: add `{ value: 'open', label: 'Open' }` to `GLASSES`, and change the unforced help text to `'Clear lets the light show through. Frosted is calmer to read. Open drops the tiles.'`.

- [ ] **Step 3: Tests and typecheck.** `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)"` — Expected: `# fail 0`.

- [ ] **Step 4: Check the preview honours it.** The preview has no settings page, so the switches are seen at the user's review. With the preview served (see Global Constraints), load `…/dev-preview.html?theme=dark&glass=open&v2&lens` in a small Playwright script (load `playwright-core` as `shot.mjs` does) and print `document.documentElement.dataset.glass`. Expected: `open`. Open renders exactly like Clear until Task O2 (no CSS yet).

- [ ] **Step 5: Commit.**

```bash
git add utils/glassPreference.ts utils/glassPreference.test.ts index.html components/ui/GlassSwitch.tsx components/profile/AppearanceSettings.tsx
git commit -F - <<'EOF'
feat(ui): Open, a third glass setting beside Clear and Frosted

Stored, pre-painted and switched like the other two; a device asking
for reduced transparency still gets Frosted. Open renders as Clear
until the next commits give it its own field and drop the tiles.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task O2: Open's glass values and the softer field

**Files:**
- Modify: `styles/glass.css` (the seven `[data-glass="clear"]` selectors at lines ~31, 69, 113, 157, 193, 256, 290; two new field blocks after the `:root[data-theme="light"]:has([data-glass-v2])` field block near line 22)
- Test: `utils/glassContrast.test.ts`

**Interfaces:**
- Consumes: `css`, `block`, `prop`, `hexRgb`, `over`, `contrast`, `applyFilter`, `parseRgba`, `v2`, `v2Block`, `THEMES`, `ORB_RGB`, `INK_BLOCKS`, `themeBlock`, `LIGHT_V2_INKS` from the test file.
- Produces: selectors `:root[data-theme="dark"][data-glass="open"] {` and `:root[data-theme="light"][data-glass="open"] {` (the Open field); `openBackdrops(theme)` in the test.

Field values, from the model (each orb's peak over the canvas, every ink below at 4.6:1 or better; the binding inks are bronze in dark and gold in light): dark `--lf-orb-red: 0.45; --lf-orb-blue: 0.36; --lf-orb-purple: 0.32; --lf-orb-yellow: 0.12; --lf-dot: 0.45;` (ceilings 0.54 / 0.44 / 0.46 / 0.30); light `--lf-orb-red: 0.34; --lf-orb-blue: 0.34; --lf-orb-purple: 0.32; --lf-orb-yellow: 0.24; --lf-dot: 0.34;` (ceilings 0.40 / 0.44 / 0.41 / 0.46).

- [ ] **Step 1: Failing tests.** Append to `utils/glassContrast.test.ts`:

```ts
// ── Open (spec: docs/superpowers/specs/2026-12-10-open-glass-mode-design.md) ──
// The glass that remains in Open takes the Clear values: every Clear-scoped selector lists its Open
// twin directly before it, so no colour is duplicated and the Clear selector reads as it always did.
test('every Clear-scoped selector has its Open twin in the same list', () => {
  // Up to the block's brace: the nested-glass selector has commas of its own inside :is().
  const clear = [...css.matchAll(/:root\[data-theme="(dark|light)"\]\[data-glass="clear"\][^{]*?(?=\s*\{)/g)].map(m => m[0]);
  assert.ok(clear.length >= 7, `found ${clear.length} Clear selectors`);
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
const openBackdrops = (theme: Theme): [string, Rgb][] => {
  const field = block(`:root[data-theme="${theme}"][data-glass="open"] {`);
  const canvas = THEMES[theme].canvas;
  return [['canvas', canvas], ...Object.entries(ORB_RGB[theme]).map(
    ([name, rgb]): [string, Rgb] => [`${name} orb`, over([...rgb, Number(prop(field, `--lf-orb-${name}`))], canvas)])];
};
const openInks = (theme: Theme): [string, Rgb][] => theme === 'dark'
  ? [['body', THEMES.dark.inks.body], ['muted', THEMES.dark.inks.muted],
     ...['gp', 'quali', 'sprint', 'fl'].map((c): [string, Rgb] => [`${c} ink`, hexRgb(prop(themeBlock(INK_BLOCKS.dark), `--color-category-${c}-ink`))]),
     ['tone-danger', hexRgb(prop(v2Block('dark', 'clear'), '--color-tone-danger'))], ...OPEN_DARK_EXTRA]
  : [['body', THEMES.light.inks.body], ...LIGHT_V2_INKS.map((t): [string, Rgb] => [t, hexRgb(prop(v2Block('light', 'clear'), t))])];
for (const theme of ['dark', 'light'] as const) {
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
      const tinted = over(parseRgba(v2(theme, 'clear', '--g-tint-dense')), applyFilter(field, v2(theme, 'clear', '--g-blur')));
      for (const surface of [tinted, over(parseRgba(v2(theme, 'clear', '--g-hi')), tinted)]) {
        for (const [name, ink] of openInks(theme)) {
          const ratio = contrast(ink, surface);
          assert.ok(ratio >= 4.5, `${name} on a lifted row over the ${where} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  });
}
```

Run: `npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head` — Expected: failures: the twin test (`missing Open twin`) and the four Open tests (`missing block :root[data-theme="dark"][data-glass="open"] {`).

- [ ] **Step 2: The Open twins.** In `styles/glass.css` change each of the seven Clear selectors so its Open twin comes first in the same list. Exactly:

```css
:root, :root[data-theme="dark"][data-glass="open"], :root[data-theme="dark"][data-glass="clear"] {
```
```css
:root[data-theme="light"][data-glass="open"],
:root[data-theme="light"][data-glass="clear"] {
```
```css
:root[data-theme="light"][data-glass="open"] [data-theme="dark"]:not([data-toast]),
:root[data-theme="light"][data-glass="clear"] [data-theme="dark"]:not([data-toast]) {
```
```css
:root[data-theme="dark"][data-glass="open"] [data-glass-v2],
:root[data-theme="dark"][data-glass="clear"] [data-glass-v2] {
```
```css
:root[data-theme="light"][data-glass="open"] [data-glass-v2],
:root[data-theme="light"][data-glass="clear"] [data-glass-v2] {
```
```css
:root[data-theme="light"][data-glass="open"] [data-glass-v2] [data-theme="dark"]:not([data-toast]),
:root[data-theme="light"][data-glass="clear"] [data-glass-v2] [data-theme="dark"]:not([data-toast]) {
```
```css
:root[data-theme="dark"][data-glass="open"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense),
:root[data-theme="dark"][data-glass="clear"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense) {
```

Read each block's current opener before replacing it; if any differs from the list above, report it instead of guessing.

- [ ] **Step 3: The softer field.** Directly after the `:root[data-theme="light"]:has([data-glass-v2]) { … }` field block, insert:

```css
/* Open: text sits on the field itself, so the field is softened until every ink holds 4.5:1 at
   each orb's peak (glassContrast.test.ts). Later than the v2 light field, which it outranks. */
:root[data-theme="dark"][data-glass="open"] {
  --lf-orb-red: 0.45; --lf-orb-blue: 0.36; --lf-orb-purple: 0.32; --lf-orb-yellow: 0.12; --lf-dot: 0.45;
}
:root[data-theme="light"][data-glass="open"] {
  --lf-orb-red: 0.34; --lf-orb-blue: 0.34; --lf-orb-purple: 0.32; --lf-orb-yellow: 0.24; --lf-dot: 0.34;
}
```

- [ ] **Step 4: Tests.** `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)|not ok" | head` — Expected `# fail 0`. If an Open ink test fails, lower the named orb's value by 0.02 at a time, re-running after each, and report every change.

- [ ] **Step 5: Isolation.** `.superpowers/glass-v2/v1-same.sh b0/o2` — eight `identical`. Home at rest in Clear and Frosted: shoot `?still&theme=$t&glass=$g&v2&lens` with `shot.mjs` for the four combinations, `home-contrast.sh` the prefix, `diff` against `b0/home-pre.txt` — unchanged within 0.05. `npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs`.

- [ ] **Step 6: Commit.**

```bash
git add styles/glass.css utils/glassContrast.test.ts
git commit -F - <<'EOF'
feat(ui): Open takes the Clear glass over a softened light field

Every Clear-scoped block lists its Open twin first, so the glass that
stays in Open (controls, lifted rows, the shell) uses the Clear values
with no duplicated colour. Two Open blocks soften the orbs until every
ink holds 4.5:1 directly on the field; the contrast test models both.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

### Task O3: Tiles vanish in Open

**Files:**
- Modify: `components/ui/tokens.ts` (`TILE_BASE`, `TILE_DENSE`), `styles/glass.css` (one rule after the Task O2 field blocks), `components/ui/Tile.tsx` (`TileLens`), `docs/superpowers/specs/2026-12-10-open-glass-mode-design.md` (one line), `utils/glassContrast.test.ts` (one structural test)
- Modify (gitignored): `.superpowers/glass-v2/preview.tsx` only if needed for the checks below

**Interfaces:**
- Consumes: `GlassStyle` with `'open'` (O1), the Open field (O2).
- Produces: the marker class `g-surface` that batches 1–5 add to their sub-panels.

Why the rule uses `!important`: `Tile` paints accents inline (a hex tint as `backgroundColor`, a whole-border colour, the glow as `boxShadow`), and only `!important` beats an inline style. A tile with `accentEdge` keeps its left edge: it carries meaning.

- [ ] **Step 1: Failing test.** Append to `utils/glassContrast.test.ts`:

```ts
test('open: a structural surface is stripped inside a converted page, keeping only an accent edge', () => {
  const body = block(':root[data-glass="open"] [data-glass-v2] .g-surface {');
  for (const decl of ['background: none !important', 'box-shadow: none !important', 'backdrop-filter: none !important',
    'border-top-color: transparent !important', 'border-right-color: transparent !important', 'border-bottom-color: transparent !important']) {
    assert.ok(body.includes(decl), `missing ${decl}`);
  }
  assert.ok(block(':root[data-glass="open"] [data-glass-v2] .g-surface:not(.border-l-4) {').includes('border-left-color: transparent !important'));
});
```

(`utils/glassSweep.test.ts` needs no change: `g-surface` is not a fill.) Run `npm test 2>&1 | grep -E "^# (pass|fail)|structural surface"` — Expected: failure, `missing block`.

- [ ] **Step 2: The rule.** In `styles/glass.css`, after the two Open field blocks from O2:

```css
/* Open: a structural surface (g-surface: every Tile, and sub-panels as their batch converts them)
   disappears inside a converted page. !important because Tile paints accents and the glow inline.
   An accentEdge tile keeps its left edge: the category or team it marks is information. */
:root[data-glass="open"] [data-glass-v2] .g-surface {
  background: none !important;
  border-top-color: transparent !important;
  border-right-color: transparent !important;
  border-bottom-color: transparent !important;
  box-shadow: none !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}
:root[data-glass="open"] [data-glass-v2] .g-surface:not(.border-l-4) {
  border-left-color: transparent !important;
}
```

- [ ] **Step 3: The marker.** In `components/ui/tokens.ts`:

```ts
/** One tile spec, so page-local variants stop drifting apart. Glass: see styles/glass.css. g-surface marks it structural: Open hides it. */
export const TILE_BASE = 'rounded-3xl glass g-surface transition-all duration-200';
/** Long lists and tables: the same glass with more tint, so rows read over a moving backdrop. */
export const TILE_DENSE = 'rounded-3xl glass-dense g-surface transition-all duration-200';
```

- [ ] **Step 4: No lens in Open.** In `components/ui/Tile.tsx`, `TileLens`:

```tsx
// Its own component so that only lens tiles subscribe to the theme. In Open there is no tile to bend through.
const TileLens: React.FC = () => {
  const { glass } = useTheme();
  if (glass === 'open') return null;
  return <GlassLayerSlot tint={LENS_TINT} optics={LENS_OPTICS} blur={5} swell={false} pull={false} live
    slack={{ y: 256 }} disabled={glass === 'frosted'} />;
};
```

In the spec, section 2, replace the line ``- **No bending.** `lensMode` returns `'off'` in Open: there is no surface to bend through.`` with ``- **No bending.** `TileLens` mounts nothing in Open: there is no surface to bend through.`` (keep the rest of that bullet).

- [ ] **Step 5: Tests.** `npm run lint && npm test 2>&1 | grep -E "^# (pass|fail)"` — Expected `# fail 0` (the sweep is unaffected; the class is not a fill).

- [ ] **Step 6: Look and measure.**

```bash
S=.superpowers/glass-v2
# serve the preview as Global Constraints say, then:
for t in dark light; do
  node $S/shot.mjs "http://localhost:5199/dev-preview.html?still&theme=$t&glass=open&v2&lens" $S/b0/o3/home-$t-open.png > $S/b0/o3/probes-home-$t.txt
  node $S/shot.mjs "http://localhost:5199/dev-preview.html?still&theme=$t&glass=open&v2&nested&you=5" $S/b0/o3/nested-$t-open.png > $S/b0/o3/probes-nested-$t.txt
done
```

Expected: the `canvases` count in Open is the Clear count minus one per lens tile (no lens mounts; GlassButton keeps its own). Open the four PNGs: no tile backgrounds, borders, rims or shadows remain on Home's hero, stat tiles or list tile; the section headers, text, Make Picks button, header and tab bar, the podium rows' glass and glow, and your row's red outline remain; nothing shifted position compared with the Clear shots (`b0/t7b/` and `b0/pre/`). Sample text-free points beside the stat values and the list rows (ink `C0C0C0` dark, `424247` light; pick points 4px left of the value's first glyph and in the gap between label and value — report the coordinates) and report each worst figure; every one 4.5:1 or better. Then `v1-same.sh b0/o3` (eight identical), Home Clear/Frosted figures against `b0/home-pre.txt` (within 0.05), `npm run build -- --mode staging 2>&1 | tail -1 && node scripts/check-glass-chunk.mjs`.

- [ ] **Step 7: Commit.**

```bash
git add components/ui/tokens.ts styles/glass.css components/ui/Tile.tsx utils/glassContrast.test.ts docs/superpowers/specs/2026-12-10-open-glass-mode-design.md
git commit -F - <<'EOF'
feat(ui): tiles vanish in Open inside a converted page

Every Tile now carries g-surface, and in Open one rule strips a marked
surface inside a v2 page: fill, border, rim, blur, shadow and glow, with
an accent edge kept because it carries meaning. No lens mounts in Open.
Controls, lifted rows and the shell stay glass. Home shows it now; each
later batch marks its own sub-panels.

Refs: [GLASS-18]

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
```

---

## After this plan

Return to the batch 0 plan (`docs/superpowers/plans/2026-12-10-liquid-glass-v2-rollout-0-foundation.md`) at Task 9. Its Task 10 design note gains two bullets in the `### v2 rollout` block, after **Lists**:

```markdown
- **Standings lists** use `standingsRow` (`components/ui/tokens.ts`): P1–P3 are lifted with a gold,
  silver or bronze glow, your row with a red outline at any position; a hairline is dropped above
  a lifted row. Driver result lists keep team colours.
- **Open** (Clear · Frosted · Open): inside a v2 page, every `g-surface` (each `Tile`, and each
  sub-panel a batch converts) loses its material and content sits on a softened field. Controls,
  lifted rows, modals and the shell keep the Clear glass. A new structural surface takes
  `g-surface`; a control never does.
```

Its Task 10 user review adds Open: dark Open and light Open on Home, desktop and iPhone.
