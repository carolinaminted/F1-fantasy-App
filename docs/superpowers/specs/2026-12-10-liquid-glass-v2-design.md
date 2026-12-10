# Liquid glass v2: clear glass and a stronger light theme — design

Date: 2026-12-10. Branch: `feat/liquid-glass-v2`. Follows
`docs/superpowers/specs/2026-12-09-liquid-glass-design.md` (v1, on staging since 2026-12-10).

## Goal

Two complaints about v1, fixed on the Home page first:

1. **Clear does not look clear.** Tiles read as frosted and whitish. Members should see through a
   Clear tile the way they see through the tab bar's lens.
2. **The light theme is weak.** In both Clear and Frosted, light tiles are close to solid white and
   the bloom barely shows.

Home is the trial. Nothing else changes look until the user signs Home off; the rollout to the other
pages is the last phase and has its own approval.

The loading screens (login transition, `AppSkeleton`) were the first piece of v2 and are done:
`a4d7ee7`, `[GLASS-10]`.

## Decisions

| Question | Decision |
|---|---|
| What "clear" means | Both: see-through tiles everywhere on Home, and real bending (WebGL) on five of them |
| Clear fill | "Thin": a low tint and almost no white wash, with the rim drawn on the edge only |
| Bending tiles | The hero (champion hero and the in-season next-race tile) and the four Your Season stat tiles, if the spike passes |
| Look of the bending tiles | Thin fill plus an inner edge glow ("Crystal"), in CSS; it is the finished look without WebGL |
| Light theme | Stronger orbs, a thin white tint, a darker muted ink and a darker Grand Prix ink |
| Light Frosted | 62% white tint over the stronger orbs |
| Legibility rule | Unchanged: WCAG AA (4.5:1) for read text over every orb's peak. The test learns `saturate()` |
| Trial scope | A `data-glass-v2` attribute on the Home root. Header, tab bar, rail, overlays and other pages keep v1 |
| Bending in Frosted | Off. In Frosted the five tiles are plain frosted tiles |

Out of scope: layouts, information architecture, data flow, scoring, Firestore, Functions, rules and
admin. Production rides with the release after the pen test, as v1 does.

## What v1 got wrong (measured)

These come from headless Chromium screenshots of a mock Home built from the real CSS, sampled pixel
by pixel, on 2026-12-10.

- **The rim bleeds through the tile.** Every material draws its rim as a gradient on a `border-box`
  background layer. That layer lies under the whole tile, and the fill above it is translucent, so
  the rim's white shows across the top-left and bottom-right of every tile. This is the "frosted
  white" look. Where a stat tile's label starts, muted text measures about **1.9:1** in dark Clear.
  In light the rim is pure white, which is most of why light tiles look solid.
- **`saturate()` is not in the contrast model.** Dark Clear applies `saturate(220%)` behind the
  glass. Over the red orb, muted text on today's hero measures **4.0:1**, under the 4.5:1 the test
  believes it enforces.

`utils/glassContrast.test.ts` models canvas, orb, brightness, tint and highlight. It models neither
of these, so it passes.

## 1. Trial scope

`data-glass-v2` goes on the Home page's root element in `components/Dashboard.tsx`. All new tile
values live in blocks scoped to it in `styles/glass.css`:

```
:root[data-theme="dark"][data-glass="clear"]   [data-glass-v2] { … }
:root[data-theme="dark"][data-glass="frosted"] [data-glass-v2] { … }
:root[data-theme="light"][data-glass="clear"]  [data-glass-v2] { … }
:root[data-theme="light"][data-glass="frosted"] [data-glass-v2] { … }
```

Anything rendered outside that element keeps v1: the floating header, `TabBar`, the desktop rail,
and any modal or sheet that portals out of Home.

`EasterEggOverlay` renders inside Home and is pinned dark (`data-theme="dark"`). As in v1, a
pinned-dark subtree under the light theme repeats the dark values, here the dark v2 values, and the
contrast test holds the two blocks equal.

## 2. Rim on the edge

The material utilities (`glass`, `glass-dense`, `glass-raised`, `glass-chrome`, `glass-pill`) gain
two variables:

- `--g-border`: the border colour. Default `transparent`, which is today's value.
- `--g-rim-inset`: inset box-shadows prepended to the utility's shadow. Default none.

With both unset a material renders exactly as it does today. Inside the v2 scope:

- `--g-rim`, `--g-rim2`, `--g-edge` and `--g-pill-edge` are `transparent`, which empties the
  `border-box` layer, so nothing lies under the fill.
- `--g-border` is the hairline, and `--g-rim-inset` draws the bright top-left and dimmer
  bottom-right rim as 1px inset shadows that follow the radius.

No pseudo-element and no `position` are added, which keeps v1's rule that a utility never sets
`position`. `Tile`'s inline accent borders keep working, because they already paint the border
colour inline.

## 3. Dark values (inside the scope)

Starting values. They are tuned against the contrast test during implementation; section 6 gives
the tuning order.

| | Clear | Frosted |
|---|---|---|
| Backdrop filter | `blur(5px) saturate(150%)`, no brightness boost | unchanged |
| Tint | `rgba(12, 12, 14, 0.14)` | unchanged |
| Sheen and highlight | 3% white, 7% hovered | unchanged |
| Hairline (`--g-border`) | 14% white | 10% white |
| Rim (`--g-rim-inset`) | 55% white top-left, 18% bottom-right | 25% and 6% |

Measured in the mock with these Clear values: muted text 5.0:1 and Grand Prix ink 5.7:1 at the
worst point of the hero, over the red orb. The shot the user approved first used
`saturate(220%)` and measured 3.1:1 there; this is the correction. The tiles now show the field's
true colours and no longer a boosted version.

Only the values Home uses are defined: the tile tint, the pill, and the dense tint if Home has a
dense surface. `glass-raised` and `glass-chrome` values are rollout decisions.

## 4. Light values

**The field, app-wide.** The light orbs go to about 1.5× their strength:
`--lf-orb-red 0.50`, `--lf-orb-blue 0.42`, `--lf-orb-purple 0.38`, `--lf-orb-yellow 0.28`,
`--lf-dot 0.50`. The field is mounted once behind every page, so this is not scoped to Home.

**Inside the scope:**

| | Clear | Frosted |
|---|---|---|
| Backdrop filter | `blur(6px) saturate(200%) brightness(1.06)` (v1's) | `blur(30px) saturate(180%)` |
| Tint | `rgba(255, 255, 255, 0.18)` | `rgba(255, 255, 255, 0.62)` |
| Sheen and highlight | 10% and 6% white | 10% and 6% white |
| Hairline | `rgba(10, 10, 20, 0.08)` | the same |
| Rim | 95% white top-left, 55% bottom-right | the same |
| Lift | `0 14px 34px -14px rgba(20, 20, 30, 0.30)` | the same |
| Muted ink (`--color-highlight-silver`) | `#424247` | `#424247` |
| Grand Prix ink (`--color-category-gp-ink`) | `#8A120A` | `#8A120A` |

The two inks are overridden as variables inside the scope. Tailwind's token classes compile to
`var()` references, so no component changes, which is the mechanism the theme flip already uses.

Why light differs from dark: white text gains contrast as dark glass gets clearer, but dark text
loses contrast over a stronger orb. The red orb sets the limit. Measured in the mock with these
values: muted text 5.0:1 on Clear and 7.3:1 on Frosted at the worst point of the hero. The current
Grand Prix ink (`#C41E12`) measured 2.9:1 there; `#8A120A` measures 4.8:1. This is the second
correction.

## 5. Bending tiles

`Tile` and `StatTile` gain a `lens` prop. With it on, the tile:

- becomes a glass host (`data-glass-host`, `relative isolate`), renders `GlassLayerSlot` as its first
  child with the clear material, still under the pointer (`swell={false}`, `pull={false}`), and
  lifts its content above the canvas, as `Toast` does;
- carries `glass-crystal`, a new utility that adds the inner edge glow by extending
  `--g-rim-inset`. Before the engine loads, without WebGL2, and in Frosted, this CSS look is the
  whole tile.

Home turns `lens` on for five tiles: the hero (`ChampionHero`'s glow tile off-season, the
next-race tile in season) and the four Your Season `StatTile`s. The engine still loads only through
`components/liquid-glass/lazy.tsx`, and `scripts/check-glass-chunk.mjs` still guards the entry chunk.

**Gate: the spike comes first.** v1 proved the engine on small controls. A tile is larger, there are
five, they scroll, and the light field behind them moves. A throwaway page answers:

- does a clear layer on a tile-sized host bend the light field correctly;
- what the `live` repaint costs with five layers, and whether `slack` covers scrolling;
- frame rate, on v1's rule: Chrome, 390×844, 4× CPU throttle, a 5-second touch scroll, no more
  than 3 frames over 50 ms;
- the same on a real iPhone, checked by the user.

The outcome is one of: all five bend, only the hero bends, or none do. Sections 1–4 do not depend on
it, and the Crystal look stands in every case.

## 6. Contrast test

`utils/contrast.ts` gains `saturate()`, the CSS filter matrix. `utils/glassContrast.test.ts`:

- parses the four scoped v2 blocks and runs every existing assertion against them, with the filter
  chain applied in the order it is written: body and muted ink, the hover highlight, the category
  inks, and the pinned-dark equality;
- reads the muted and Grand Prix inks from the scoped overrides for light;
- checks the v1 light blocks against the stronger orbs.

**The v1 blocks keep the old model during the trial.** With `saturate()` modelled, v1's dark Clear
fails, as the 4.0:1 measurement shows. Fixing v1's values is the rollout, so until then the test
states the gap in a comment and does not assert it.

**Tuning order when a v2 assertion fails:** lower the saturation, then darken or lighten the ink,
then raise the tint. The model is checked against the screen once: the worst-case points on Home are
sampled from screenshots and must agree with the test to within 0.5.

## 7. Verification

- `npm run lint`, `npm test`, `npm run build -- --mode staging`.
- Screenshots of Home in all four combinations at 390 and 1440, with sampled contrast at the hero
  and the stat labels.
- One untouched page (Standings) before and after in dark, pixel-compared, to show the utility
  change did nothing outside the scope. In light it is compared for contrast only, since the field
  changes.
- The user reviews Home locally in `--mode staging` and on an iPhone, then signs it off or asks for
  changes. `lol-agents:change-verifier` runs before any merge into `staging`.

## Sequencing

1. Spike the bending tile (gate for section 5).
2. Contrast model: `saturate()`, v2 blocks, failing tests first.
3. Rim variables in the utilities; scoped dark values; Home takes the attribute.
4. Light field and scoped light values.
5. `lens` on `Tile` and `StatTile`, `glass-crystal`, the five Home tiles (as the spike allows).
6. Screenshots, measurements, user review of Home.
7. **Rollout, after sign-off, with its own plan:** promote the scoped values to the global blocks,
   delete the `border-box` rim layer, decide `glass-chrome`, `glass-dense` and `glass-raised`,
   move the two light inks into `theme.css`, remove the attribute, rewrite `DESIGN.md` Material.

## Risks

- **The v1 legibility gaps stay on every other page until the rollout.** If the rollout would land
  after the production release, the rim fix alone can be promoted first; that is a decision for the
  user at that point.
- **Stronger light orbs under v1 light pages.** The model puts v1's 46% tint at about 5:1 over
  them, but it does not model `saturate(200%)`. Standings is measured from a screenshot; if muted
  text falls under 4.5:1, the stronger orbs are switched on only while Home is mounted.
- **Red text on Home.** `text-primary-red` used as read text has the same red-on-red problem as the
  Grand Prix ink. The plan audits each use on Home: a glyph or large graphic needs 3:1, read text
  moves to the Grand Prix ink.
- **The spike may fail.** Then Clear ships as see-through CSS tiles with the Crystal look on the
  five, and nothing else changes.
- **Final values will differ from the mock.** The mock used hand-set values; the test decides the
  shipped ones. The user's review in step 6 is where the look is accepted.
