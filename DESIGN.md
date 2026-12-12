---
version: alpha
name: lights-out-league-design
description: A Formula 1 fantasy league app whose surfaces read as **broadcast timing-screen meets pit-wall telemetry**. The canvas is near-black (`#0A0A0A`) carrying a single brand voltage — Rosso Corsa (`#DA291C`) — used scarcely on primary actions, section icons, and the Grand Prix scoring category. Everything is **liquid glass** over an ambient light field: every surface is a material utility (`glass`, `glass-dense`, `glass-raised`, `glass-chrome`, `glass-pill`), never a hand-rolled card. Type is **Exo 2**, and headings are the app's loudest signature — `font-black uppercase italic` with wide tracking, the visual register of a race broadcast lower-third. Every figure a reader compares vertically is rendered in tabular monospace numerals. Four scoring categories (Grand Prix red, Qualifying blue, Sprint yellow, Fastest Lap purple) carry fixed colors across every surface; that mapping is the system's single most load-bearing convention.

colors:
  primary: "#DA291C"
  canvas: "#0A0A0A"
  surface-card: "#2C2C2C"
  ink: "#FFFFFF"
  body: "#F5F5F5"
  muted: "#C0C0C0"
  on-primary: "#FFFFFF"
  category-gp: "#DA291C"
  category-quali: "var(--color-blue-500)"
  category-sprint: "var(--color-yellow-500)"
  category-fl: "var(--color-purple-500)"
  semantic-success: "var(--color-green-400)"
  semantic-warning: "var(--color-amber-400)"
  semantic-danger: "#DA291C"
  semantic-info: "var(--color-indigo-300)"
  hairline: "rgba(255,255,255,0.10)"
  hairline-hover: "rgba(255,255,255,0.25)"
  staging-badge: "#facc15"

typography:
  page-title:
    fontFamily: "'Exo 2', sans-serif"
    fontSize: "24px / 30px (md)"
    fontWeight: 900
    textTransform: uppercase
    fontStyle: italic
    letterSpacing: wider
  section-title:
    fontFamily: "'Exo 2', sans-serif"
    fontSize: "18px / 20px (md)"
    fontWeight: 900
    textTransform: uppercase
    fontStyle: italic
    letterSpacing: wide
  stat-value:
    fontFamily: "ui-monospace, tabular-nums"
    fontSize: "30px / 36px (md)"
    fontWeight: 900
    lineHeight: 1.0
  body-md:
    fontFamily: "'Exo 2', sans-serif"
    fontSize: 14px
    fontWeight: 400
  micro-label:
    fontFamily: "'Exo 2', sans-serif"
    fontSize: 10px
    fontWeight: 700
    textTransform: uppercase
    letterSpacing: wider
  chip:
    fontSize: "10px (sm) / 9px (xs)"
    fontWeight: 700
    textTransform: uppercase
    letterSpacing: wider
  numeric:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
    fontVariantNumeric: tabular-nums

rounded:
  lg: 8px      # rounded-lg — inputs, textareas
  3xl: 24px    # rounded-3xl — every tile (dominant)
  full: 9999px # controls, chips, pick slots, tab bar, CTA, meters

spacing:
  tile-sm: 12px            # p-3
  tile-md: 16px / 20px     # p-4 md:p-5 — default
  tile-lg: 24px / 32px     # p-6 md:p-8
  gutter: 16px / 24px      # px-4 md:px-6
  container-max: 1280px    # max-w-7xl
  tab-bar-clearance: 96px  # pb-24

components:
  tile:
    material: glass
    rounded: "{rounded.3xl}"
    padding: "{spacing.tile-md}"
  stat-tile:
    typography: "{typography.stat-value}"
    label: "{typography.micro-label}"
  data-table-header:
    material: glass-chrome
    typography: "{typography.micro-label}"
    padding: "12px 10px"
    position: sticky
  chip:
    rounded: "{rounded.full}"
    typography: "{typography.chip}"
    padding: "8px 4px (sm) / 6px 2px (xs)"
  meter:
    track: "{colors.ink} @ 10%"
    rounded: "{rounded.full}"
    height: "4px (sm) / 6px (md)"
---

# Lights Out League — DESIGN.md

> **This file is the narrative layer, not a source of truth for values.**
> Hex values live in [`styles/theme.css`](styles/theme.css) (`@theme` block) and class recipes live in
> [`components/ui/tokens.ts`](components/ui/tokens.ts). This document explains *why* and *when*.
> **Never change a color here and expect it to take effect — change it in `theme.css`.**
> If a value here disagrees with those two files, those two files are right and this file is stale.

## Overview

The app is a Formula 1 fantasy league: players submit picks per session, an admin enters results, and a
scoring engine ranks everyone. Every screen is therefore some flavor of **standings, timing, or entry
form**. The design language borrows from race broadcast graphics — dark canvas, one hot accent, dense
tabular data, aggressive uppercase-italic headings — rather than from generic SaaS dashboards.

Three rules carry most of the weight:

1. **One accent.** Rosso Corsa `#DA291C` is the only saturated brand color. It marks primary actions,
   section icons, danger states, and the Grand Prix category. Everything else is white at an opacity.
2. **Everything is glass.** Surfaces are material utilities (`glass`, `glass-dense`, `glass-raised`,
   `glass-chrome`, `glass-pill`) over the ambient light field; never hand-roll a surface.
3. **Comparable numbers are monospace.** Any figure a reader scans down a column uses `NUMERIC`.

## Color

### Themes

The app ships two themes. **Dark is the default and the design's home** — every value in this
document is its dark value, and an absent preference resolves to dark, never to the OS setting.
Light is opt-in, per device, from the sun/moon toggle in the app header (mobile), the profile
page header (desktop), or the sliding switch under the last item in the desktop SideNav.

The mechanism is one indirection. Tailwind v4 compiles `bg-carbon-black` to
`background-color: var(--color-carbon-black)`, so `styles/theme.css` redefines the brand tokens
under `:root[data-theme="light"]` and every token class in the app follows without a component
change.

**The token names describe roles, not literal colors.** This is a deliberate compromise: honest
names (`--color-ink`, `--color-canvas`) would have meant rewriting ~1,800 usages. Read them as:

| Token | Role | Dark | Light |
|---|---|---|---|
| `--color-carbon-black` | canvas | `#0A0A0A` | `#F7F7F5` |
| `--color-accent-gray` | borders and a few text accents; never a surface (see Material) | `#2C2C2C` | `#D9D9D4` |
| `--color-pure-white` | ink, and hairlines at low opacity | `#FFFFFF` | `#0A0A0A` |
| `--color-ghost-white` | body copy | `#F5F5F5` | `#1C1C1C` |
| `--color-highlight-silver` | muted / micro-labels | `#C0C0C0` | `#424247` |
| `--color-primary-red` | brand, CTAs, danger | `#DA291C` | `#C41E12` |

So in light mode `text-pure-white` renders near-black. That reads wrong and is worth knowing
before you edit anything.

Three consequences you must design around:

1. **The light canvas is `#F7F7F5`, not white**, so white glass still reads as a lifted surface
   over it.
2. **`--color-on-primary` (`#FFFFFF`) is the one ink that never flips.** A red, green or blue
   button is the same color in both themes, so its label stays white. Use it — not
   `text-pure-white` — for any text on a saturated fill, or it will render black-on-red.
3. **A subtree can opt out entirely** with `data-theme="dark"` on its root element, which
   re-declares the dark palette for everything inside it. `RedFlagScreen`, `EasterEgg` and
   `Toast` use this: they are full-bleed set pieces and overlays where dark is correct in any
   theme. A white red-flag screen would be wrong. The glass variables hang off `:root`, so
   `styles/glass.css` repeats the dark glass values for a pinned-dark subtree; without that it would
   get white glass under white ink. Toast keeps its own tone fills. Two amber actions (the confirm
   dialog's warning button and the P22 confirmation) pin themselves dark the same way, so
   `text-carbon-black`, the canvas token, stays near-black on amber in light.

Light-mode values are chosen to clear WCAG AA (4.5:1) against the light canvas, which is why
several sit a step or two darker than their dark-mode counterparts — see the notes under
Scoring Categories and Semantic Tones.

### Brand Surfaces

| Token | Value | Use |
|---|---|---|
| `--color-carbon-black` | `#0A0A0A` | The canvas under the light field |
| `--color-accent-gray` | `#2C2C2C` | Borders and a few text accents. Never a surface fill |
| `--color-primary-red` | `#DA291C` | Primary CTAs, section icons, danger, GP category, focus ring |
| `--color-pure-white` | `#FFFFFF` | Headings, stat values, hairline borders at low opacity |
| `--color-ghost-white` | `#F5F5F5` | Table body text, long-form copy |
| `--color-highlight-silver` | `#C0C0C0` | Micro-labels, secondary/meta text, neutral tone |

The canvas is **near-black, not pure black** (`#0A0A0A`). Pure black is reserved for the checkered-flag
texture. Surfaces are not painted with these tokens at all: they are glass materials over the light
field (see **Material**).

Values above are the dark theme. See **Themes** for what each token becomes on light.

There is also an elevation ramp (`--color-elev-0`..`-3`) and two neutral fallbacks
(`--color-neutral-fill` / `-edge`, for a constructor whose brand color is missing). These exist so
nothing has to hardcode a hex; the ramp inverts on light, where elevation reads as *lighter*.

### Scoring Categories — the load-bearing convention

Four categories carry fixed colors on **every** surface that mentions them: the leaderboard, Scoring
Rules cards, Insights superlatives, the Schedule, and admin Scoring Settings.

| Category | Token | Dark | Light | Label |
|---|---|---|---|---|
| Grand Prix | `--color-category-gp` | Rosso Corsa `#DA291C` | `#C41E12` | "Grand Prix" |
| Qualifying | `--color-category-quali` | `blue-500` | `blue-600` `#2563EB` | "Qualifying" |
| Sprint | `--color-category-sprint` | `yellow-500` | `yellow-700` `#A16207` | "Sprint" |
| Fastest Lap | `--color-category-fl` | `purple-500` | `purple-600` `#9333EA` | "Fastest Lap" |

**On light, these shift luminance — never hue.** The convention this section protects is the
*mapping* (GP red, Quali blue, Sprint yellow, FL purple), and that is unchanged. But `yellow-500`
reaches only 1.9:1 against the light canvas and `blue-500` 3.3:1; text in them would be unreadable.
Each light value is the lightest step of the same hue that clears AA, which is why sprint drops two
steps rather than one — `yellow-600` still only reaches 2.7:1.

**Text uses a separate ink.** On glass, the light field puts a red-lit backdrop behind every surface,
and the exact colours above fall as low as 2:1 there (GP red over the Rosso orb, dark Clear). So
category *text and glyphs* use `--color-category-*-ink`: the same hue, moved only in luminance until it
reaches 4.5:1 over the canvas and every orb in all six combinations.

| Category | Ink, dark | Ink, light |
|---|---|---|
| Grand Prix | `#F4BFBB` | `#8B150D` |
| Qualifying | `#ACCAFB` | `#184099` |
| Sprint | `#EFC440` | `#643D04` |
| Fastest Lap | `#DCBBFC` | `#62229C` |

On dark, red, blue and purple come out as pale tints. On light they come out deep: Clear glass is
see-through over a strong field, so each is the lightest shade of its hue that still holds there. No saturated red is bright enough to read
against a red-lit backdrop. Edges, fills, bars and charts keep the exact colours. `CATEGORY_THEME[x].text`
*is* the ink, so call sites need no change; `utils/glassContrast.test.ts` enforces it.

**Always consume these through `CATEGORY_THEME` in `tokens.ts`**, which supplies matched `text`,
`border`, `bg`, `ring`, `from`, and `css` variants plus the canonical label. Do not hand-write
`text-blue-500` for a qualifying surface — that is exactly how the mapping drifts, and since
theming it is also how a surface misses the light-mode value entirely. `CATEGORY_THEME` itself
named Tailwind steps directly until the theme work; the tokens above were consumed by nothing.

> **Known trap, already hit once:** use `CATEGORY_THEME[x].css` (a CSS value) when painting a border,
> not `.border` (a class). `TILE_BASE` already sets a border-color class, and two competing classes tie —
> whichever Tailwind emits last wins, which silently rendered the red and blue accents gray.

### Semantic Tones

Consumed through `TONE_THEME` in `tokens.ts`. Each tone is a matched triple of text / border / bg.

| Tone | Text (dark) | Text (light) | Meaning in this app |
|---|---|---|---|
| `neutral` | `highlight-silver` | flips with the token | Default chip, inert metadata |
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

### Medals

P1–P3 ink, wherever a final or current place is shown: the race chart, the champion hero and the
Hall of Fame. Consume it through `MEDAL_TEXT` in `tokens.ts` (`MEDAL_TEXT[place]`), never as
`text-yellow-400`.

| Place | Token | Dark | Light |
|---|---|---|---|
| P1 | `--color-medal-gold` | `yellow-400` | `#653E04` |
| P2 | `--color-medal-silver` | `gray-300` | `#3E4752` |
| P3 | `--color-medal-bronze` | `orange-400` | `#7E2A08` |

The light values are the lightest shade of each hue that holds 4.5:1 on Clear glass over the light
field (`glassContrast.test.ts`). Gold sits next to the Sprint yellow in both
themes, so never use a medal colour as a scoring-category accent.

### Constructor Colors

Team colors are **data, not tokens** — they come from the Firestore constructor row, falling back to the
static `CONSTRUCTORS` grid via `teamColor()`. Because they arrive as hex at runtime, tint them with
`withAlpha(hex, a)` rather than Tailwind opacity utilities. Convention in `Chip` and `Tile`: border at
`0.5` alpha, background at `0.12`.

## Typography

**Exo 2** (Google Fonts, weights 400 / 600 / 700 / 900) is the only display face — a squarish techno
sans that reads as motorsport without being a novelty font. Numerals switch to the system monospace
stack via `NUMERIC`.

### The heading signature

Both heading levels are `font-black uppercase italic` with wide tracking. This is the app's most
recognizable typographic move and should not be softened:

- **Page title** (`PageHeader`) — `text-2xl md:text-3xl font-black uppercase italic tracking-wider text-pure-white`
- **Section title** (`SectionHeader`) — `text-lg md:text-xl font-black uppercase italic tracking-wide text-pure-white`

### The micro-label

A single recipe covers every small label — stat tile captions, table headers, chips, meter labels:

```
text-[10px] font-bold uppercase tracking-wider text-highlight-silver
```

It appears in `StatTile`, `DataTable`, `Meter`, and `Chip` independently. Reuse it verbatim.

### Numerals

`NUMERIC` (`font-mono tabular-nums`) is **mandatory** for any figure a reader compares down a column:
points, positions, gaps, dues, percentages, countdowns. Tabular numerals keep digits from shifting
column width row-to-row — the whole reason a timing screen is legible. Prose numbers ("Round 4") stay
in Exo 2.

## Layout

### Container

`PageShell` is the only page wrapper: `w-full max-w-7xl mx-auto px-4 md:px-6`.

- **Default mode** adds `pb-24` — clearance for the floating mobile `TabBar`.
- **`locked` mode** (`flex flex-col h-full min-h-0 overflow-hidden`) makes the page fill the viewport and
  moves scrolling *inside* a child `DataTable`. Use it for standings-style screens where the header
  should stay put and the table scrolls under it.

### Spacing

Tile padding is a named four-step scale in `Tile` — do not hand-roll padding on a tile:

| `padding` | Classes | Use |
|---|---|---|
| `none` | — | Tile wraps a table or media edge-to-edge |
| `sm` | `p-3` | Dense list rows |
| `md` | `p-4 md:p-5` | **Default** |
| `lg` | `p-6 md:p-8` | Hero / feature tiles |

### Safe area

The floating `TabBar` sits `0.75rem` above `env(safe-area-inset-bottom)`, and the scroll area pads by
the same inset. `.pb-safe` (`env(safe-area-inset-bottom)`) is there for anything else fixed to the
bottom. This is an installable PWA; anything fixed to the bottom needs one or the other.

## Material

Every surface is glass over the light field. Materials live in [`styles/glass.css`](styles/glass.css) as
Tailwind v4 `@utility` classes; spec: `docs/superpowers/specs/2026-12-09-liquid-glass-design.md`.

### Six combinations

`data-theme` (dark / light) × `data-glass` (clear / frosted / open) on `<html>` gives six combinations,
drawn from four blocks of variables in `glass.css`: blur, tints, rim, sheen, lift. **Components never
read the combination**; they use a utility, and the utility reads the variables. Open takes Clear's
block, over a softened light field, and removes every `g-surface` (see **Open**).

The Glass preference is per device, like Theme: `lol_glass` in localStorage, default **Clear**, set
from Profile → Appearance (`AppearanceSettings`) or the desktop rail's Glass switch.
`prefers-reduced-transparency: reduce` forces **Frosted** whatever is stored, and the Glass control
then shows disabled on Frosted. The pre-paint
script in `index.html` sets `data-glass` beside `data-theme`, so nothing flashes on load.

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
`glassContrast.test.ts` models every combination two levels deep. `glass-chrome` itself drops too: it
floats over the page, so wherever a tile scrolls under it, it samples that tile's surface. A sub-panel that holds no controls
is `glass`, one radius step smaller than its tile. A group of controls inside a tile or a modal (a
form's fields, a switch and its Save) is a hairline box (`rounded-2xl border border-pure-white/10`),
not glass, so no glass sits three deep. The exception is a floating menu (the race menu, the rule-set
menu, the rail's account menu): it keeps its glass, and its lifted (`glass-dense`) row sits a third
level deep; that row is checked by shots, not the model (batch 5 measured the race menu's lifted rows
at 9.83-9.99). A floating menu never opens inside a glass (backdrop-filtered) ancestor: a nested
backdrop-filter cannot blur its ancestor's content, so what lies beneath shows through sharp. It is
portalled to the app root instead (`useFloatingMenu`, `components/ui/`).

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

### Utilities

| Utility | Use |
|---|---|
| `glass` | Tiles, lists, cards (`TILE_BASE`) |
| `glass-dense` | Long data: `DataTable` bodies, the Full Season and results lists (`TILE_DENSE`). More tint, so rows read over a moving backdrop. The main League Standings tile is the exception: it is a plain `Tile`, like Home's Last Grand Prix, so Clear reads as clear there without a lens warping a tile that tall |
| `glass-raised` | Modal, Sheet, Drawer: denser fill, stronger lift |
| `glass-chrome` | Floating header, `TabBar`, desktop rail, sticky table headers |
| `glass-pill` | Chips, segmented controls, pick slots, small buttons |
| `glass-scrim` | The dimmed backdrop behind an overlay |
| `glass-interactive` | Added to a material that is clickable: pointer, brighter highlight on hover, `scale(0.99)` on press, no pointer when disabled (`TILE_INTERACTIVE`) |
| `glass-lens` | The selected option's flat highlight. The WebGL lens swells out of it; without WebGL it *is* the lens |
| `glass-cta` | The primary CTA's red face (`GlassButton`), the finished look before or without WebGL |

Category and team accents (`accentEdge`, a hex `accent`) and the rare red glow still layer on top of a
material; they are not materials themselves.

### The light field

[`components/ui/LightField.tsx`](components/ui/LightField.tsx) is mounted once in the app shell,
fixed behind everything, `pointer-events: none`, painting on the `carbon-black` canvas. It draws
blurred orbs in Rosso, Quali blue and FL purple plus a faint Sprint yellow, small glowing dots in the
same colours, and a large outlined italic race-number watermark. Desktop (≥ 1024px) adds three dimmer
orbs and more dots. The dots matter: without crisp detail behind it, Clear and Frosted look the same.
Light theme's orbs sit close to dark's (the red at 0.50 against 0.55; its yellow is stronger), and Open
softens both. The field does not track scroll or route.

### Contrast

Read text on any material reaches **WCAG AA (4.5:1) in every combination, measured over the bare
canvas and over every orb's peak**, with the backdrop through the material's whole filter chain
(`saturate()` and `brightness()`), and the highlight at rest and hovered, with and without the top
sheen. [`utils/glassContrast.test.ts`](utils/glassContrast.test.ts) parses `glass.css` and
`theme.css` and enforces it for every theme × glass × material, one and two levels deep, every
alert and banner tone, the Toast tones, the pinned-dark blocks and Open's softened field. A failure
is tuned in this order: lower `saturate()`, then the ink, then the tint; a highlight that alone
fails comes down. `highlight-silver` stays the floor for read text. Lens tiles and a floating menu's
lifted row are outside the model and are checked by shots.

### Depth

Depth is translucency, blur, a specular rim and a **soft lift shadow**. The old "no drop-shadow
ladder" rule is retired: every surface material except `glass-pill` carries a lift, and `glass-raised` and
`glass-chrome` lift further because they float over the page. That is the whole ladder; do not add
steps.

| Level | Treatment |
|---|---|
| Canvas | `carbon-black` under the light field |
| Surface | `glass` / `glass-dense` |
| Floating | `glass-chrome` (header, tab bar, rail) |
| Overlay | `glass-raised` over `glass-scrim` |
| Glow | `Tile glow` (`--g-glow`): a red ring and bloom, rare: the next-race tile, the champion hero, Season Control's next step |

A few surfaces stay solid on purpose and say so with a `glass:solid` note on the line: the canvas
itself, the `RedFlagScreen` and `EasterEgg` stages, and Venmo's own blue on the two pay buttons.

The way in is glass too. `AppSkeleton` copies the shell's boxes (rail, floating header, tiles, tab
bar) so nothing moves when the app replaces it. `LoginTransition`, the 2.2-second cover a fresh
sign-in plays, mounts its own `LightField` and puts its content on one `glass` card; its three
variants take their colour from the GP, Sprint and Fastest Lap category tokens.

### Textures

Three decorative treatments in [`styles/base.css`](styles/base.css):

- **`.bg-carbon-fiber`** — 20px 45° weave on `#111`. **Retired** from overlays and the shell: those are
  glass now, and no component uses it. The class stays defined in `base.css`.
- **`.bg-checkered-flag`** — 80px checks, `#e0e0e0` / `#050505`. Race-completion and celebration moments only.
- **`.sheen-sweep`** — a skewed white gradient that sweeps across on hover or via `.animate-flare`.

## Shapes

| Token | Value | Use |
|---|---|---|
| `rounded-3xl` | 24px | **Every tile — the dominant radius** |
| `rounded-full` | 9999px | Controls, chips, pick slots, the tab bar, the CTA, meter tracks, icon plates |
| `rounded-lg` | 8px | Inputs and textareas |

Glass reads as a soft, continuous material: tiles are large-radius slabs and everything you tap or
toggle is a capsule. Do not introduce sharp 0px cards.

## Components

All primitives live in [`components/ui/`](components/ui/) and re-export from `index.ts`. **Check that
directory before building anything new** — 23 primitives already exist.

### `Tile`
The universal surface: `TILE_BASE`, which is `rounded-3xl glass g-surface`. Props: `padding`, `accent` (a `Category` key *or* a hex team color), `accentEdge`
(renders `border-l-4`), `glow`, `onClick` (adds `TILE_INTERACTIVE`), `lens` (see **Lens tiles**).

### `StatTile`
A `Tile` plus the standard metric layout: micro-label + optional icon on top, then value in
`text-3xl md:text-4xl font-black leading-none` with `NUMERIC`, optional unit / secondary / delta /
sparkline beneath. Delta colors itself — `tone-success` up, `tone-danger` down, `highlight-silver` flat.
**Use this for any single headline number.**

### `DataTable`
The standings/timing workhorse. A `glass-dense` body under a sticky `glass-chrome` `thead` that rows
scroll beneath; header cells
`px-3 py-2.5` in the micro-label recipe with a `border-b border-pure-white/10`; body cells
`px-3 py-2.5 text-sm text-ghost-white`. Pair with `PageShell locked` so the table scrolls, not the page.
A `<tr>` is no glass element, so a row is never lifted: a clickable row takes `ROW_HOVER`, a
hairline outline, never a fill, and `isHighlighted` outlines the reader's row in red.

### `Chip`
Small uppercase status pill, `rounded-full`. Two sizes: `sm` (`text-[10px] px-2 py-1`) and `xs`
(`text-[9px] px-1.5 py-0.5`). Takes either a `tone` (from `TONE_THEME`) or an explicit hex `color` for
constructor branding — the hex path applies border at `0.5` and background at `0.12` alpha.

### `Meter`
Thin progress bar. Track `bg-pure-white/10 rounded-full`, `h-1` (sm) or `h-1.5` (md). Label and value
in the micro-label recipe. Turns `primary-red` when exhausted.

### `PageHeader` / `SectionHeader`
The two heading levels. `PageHeader` centers a title with an optional icon in a red plate
(`p-2 bg-primary-red/10 rounded-full border border-primary-red/20` + soft red glow) and left/right slots.
`SectionHeader` is a left-aligned row with a `primary-red` icon and an optional action on the right.

### Hall of Fame
`components/league/SeasonPodium.tsx` holds the two pieces the champion hero and the Hall of Fame
share. `SeasonPodium` uses real podium order: P2 left, P1 centre and tallest, P3 right. Co-champions
share the P1 step, and an empty step shows a dash. `P22AwardCard` is a parody trophy, so it never
glows or moves: a dashed border, a tilted `TrashIcon` badge, and one roast line chosen from the
season label so it stays the same all off-season. Only the hero, a single winner tile, glows; a
season in the Hall does not.

### `TabBar`
The floating mobile navigation: a `glass-chrome` capsule inset from the screen edges and lifted above
the home indicator, hidden from `md` up. The selected tab carries a `glass-lens` highlight.

### `GlassButton`
The primary CTA, and only the primary CTA: Make picks, Submit lineup, sign-in. A `glass-cta` capsule
that the WebGL layer paints as red tinted glass with a press swell. Sizes `md`, `lg`, `xl` live in the
component; never set a height in its `className`.

### `LightField`
The ambient field behind every page. See **Material**.

### `AppearanceSettings`
`components/profile/AppearanceSettings.tsx`, on the Profile page: Theme (Dark / Light) and Glass
(Clear / Frosted / Open) as two full-width `SegmentedControl`s, with a note when the device forces Frosted.
On desktop the rail also carries the two as switches (`ThemeSwitch`, `GlassSwitch`).

### The WebGL lens
`SegmentedControl`, `TabBar`, the switches (`ThemeSwitch`, `GlassSwitch`), `GlassButton` and `Toast`
host the vendored liquid-glass engine. A control that wants the travelling lens follows one contract:

- its root carries `data-glass-host`;
- its options carry `role="tab"` or `role="radio"`;
- the selected option contains one flat highlight element marked `data-glass-highlight`
  (the `glass-lens` utility).

The engine loads lazily through a dynamic import, never on admin routes, and the flat highlight is
the complete look until it arrives or when WebGL2 is missing. Props and ARIA stay the control's own;
the highlight is `aria-hidden`.

`components/liquid-glass/` is **vendored** from upstream verbatim (`VENDORED.md` records the commit and
the MIT license). Do not edit those files; reach them only through `lazy.tsx`, the one wrapper that is
ours. `scripts/check-glass-chunk.mjs` (`npm run check:glass-chunk`) fails if engine code reaches an
eagerly loaded chunk.

### Others
`Banner`, `BrandMark`, `Countdown`, `Drawer`, `EmptyState`, `EventSelector`, `GlassSwitch`, `Modal`,
`PageShell`, `SegmentedControl`, `Sheet`, `ThemeSwitch`, `ThemeToggle`.

`/dev/ui` (`DevUiGallery`) shows every primitive and a Materials section with one of each utility,
labeled. Switch Theme and Glass to review it in all six combinations.

### Note on buttons
There is **no general `Button` primitive**. The primary CTA is `GlassButton`. A secondary button is
`SECONDARY_PILL` (`components/ui/tokens.ts`): a glass pill in the muted ink that brightens on hover.
An in-page solid action beside it is `rounded-lg bg-primary-red px-4 py-2 text-xs font-bold uppercase
tracking-wider text-on-primary transition-opacity hover:opacity-90`, the same shape. Older inline red
buttons in other shapes remain. Follow one of these or extract a real primitive — do not invent
another variant.

## Branding

League identity is centralized in [`brand.ts`](brand.ts) — `BRAND.name`, `shortName`, `wordmark`,
`tagline`, `themeColor`. **Never hardcode the league name in a component.** The name is currently a
placeholder pending a rename, which is the entire reason that module exists.

Two touchpoints deliberately sit outside it: email templates in `functions/index.js`, and the `LOL-`
invitation-code prefix in `services/firestoreService.ts`.

Note on terminology: *"lights out"* is the F1 term for a race start. Its use on the Schedule page and in
the easter egg's start sequence is domain vocabulary, **not branding**, and survives any rename.

## Motion

Animations are declared as `--animate-*` tokens in the `@theme` block of `theme.css`: `fade-in-up`,
`fade-in-down`, `drive-in`, `peek-up`, `flag-left` / `flag-right`, `spin-fast`, `spin-1s`, `flare-sweep`,
`victory-lap`, `wiggle`, `progress-fill`, plus `.animate-pulse-red` in `base.css`.

Two more are part of the glass system:

- **Light-field drift** — `light-drift` in `glass.css`: each orb and dot drifts on its own 18–31s
  alternating loop, `transform` only, so it stays on the compositor.
- **The lens spring** — the WebGL lens swells out of the selected highlight and springs to the new
  option, and `GlassButton` swells on press. The engine's springs live in the vendored code.

Both are decorative. Under `prefers-reduced-motion` the field holds still (the global rule in
`base.css`) and the engine freezes every spring at its target, so the highlight jumps.

**All motion is decorative.** Nothing in this app communicates state *only* through movement, which is
what makes the global `prefers-reduced-motion` collapse in `base.css` safe. Keep it that way: if you add
an animation that carries meaning, add a static affordance alongside it.

## Accessibility

- **Focus:** a global `:focus-visible` fallback paints `2px solid var(--color-primary-red)` at 2px offset,
  so controls that only style `focus:*` are still keyboard-navigable. Don't remove outlines without a
  visible replacement.
- **Reduced motion:** globally handled (see above).
- **Contrast:** 4.5:1 on every material in every combination, anywhere on the light field, enforced by
  `utils/glassContrast.test.ts` (see **Material**). `highlight-silver` is the floor for text that must be
  read — use it, not an ad-hoc `white/40`.
- **Reduced transparency:** forces Frosted (see **Material**).
- **Tabular numerals** are an accessibility feature here, not just an aesthetic one.

## Do's and Don'ts

### Do
- Compose surfaces from `Tile` / `StatTile` rather than re-typing `TILE_BASE`.
- Pull category colors from `CATEGORY_THEME` and tones from `TONE_THEME`.
- Apply `NUMERIC` to every figure compared down a column.
- Keep headings `font-black uppercase italic` with tracking.
- Use `CATEGORY_THEME[x].css` for border colors, never `.border`.
- Read the league name from `BRAND`.
- Use `Tile`'s named `padding` steps.
- Check `components/ui/index.ts` before writing a new primitive.

### Don't
- Don't introduce a second saturated brand color. Rosso Corsa is the only voltage.
- Don't hand-roll a surface: use a material utility (`utils/glassSweep.test.ts` enforces it).
- Don't put glass on per-row elements. A list is one glass surface; its rows are not.
- Don't import from `components/liquid-glass/` except through `lazy.tsx`.
- Don't add a shadow step beyond the material lifts and the rare glow.
- Don't use pure black as a surface; the canvas is `#0A0A0A`.
- Don't hand-write category colors like `text-blue-500` on a qualifying surface.
- Don't put proportional numerals in a comparison column.
- Don't add a hex value here without adding it to `theme.css` first.
- Don't hardcode the league name.
- Don't rely on animation alone to convey state.
- Don't invent another button style.

## Responsive Behavior

The app is **mobile-first and installable as a PWA** — the mobile layout is the primary one, not a
fallback. Tailwind defaults apply; `md` (768px) is the only breakpoint most components use.

| Name | Width | Key changes |
|---|---|---|
| Mobile | < 768px | Floating `TabBar` (content needs `pb-24`, safe-area aware); `PageHeader` stacks; tile padding drops a step; page title 24px |
| Desktop | ≥ 768px | `PageHeader` becomes a 3-column grid; gutters 16→24px; tile padding steps up; page title 30px |
| Wide | > 1280px | Content caps at `max-w-7xl` |

`overscroll-behavior-y: none` is set on `body` to suppress iOS elastic bounce for a native feel.

## Environment Badge

`.environment-badge` pins a `#facc15` monospace pill to the bottom-right on non-production builds
(above the tab bar on mobile, at the corner on desktop). It is `pointer-events: none` at `z-index:
10000`. If you see yellow in a screenshot, that build is **not production**.

## Known Gaps

- **No general `Button` primitive.** `GlassButton` covers the primary CTA only. About 35 inline
  `bg-primary-red … rounded-lg` buttons predate the capsule shape; extracting a secondary primitive
  would bring them in line.
- **Two token sources.** `theme.css` holds CSS custom properties; `tokens.ts` holds Tailwind class
  recipes. They agree today and are documented as agreeing, but nothing mechanically enforces it.
- **Category tokens are declared but under-consumed.** The `--color-category-*` variables exist in
  `theme.css`; several surfaces still reach for `CATEGORY_THEME` classes instead. Both routes are
  correct today.
- **Form validation states** beyond focus are not systematized.
- **`components/showcase/`** (`BattleRadar`, `GapLadder`, `PerformanceRadar`, `CategoryBreakdown`) holds
  bespoke data-viz that predates this document and is not fully described by these tokens.
