# Liquid glass UI redesign — design

Tracker: `[GLASS-00]` (children `GLASS-01`…`GLASS-09`) in 🏁 Lights Out League.
Branch: `feat/liquid-glass`, cut from `origin/staging` at `bcf26ec`.
Agreed 2026-12-09 in a brainstorming session with browser mockups.
Status: built 2026-12-09 (GLASS-01…09 on `feat/liquid-glass`); not merged to `staging`.

## Goal

Every surface of the app becomes liquid glass over an ambient light field. It is a production
redesign, held to production standards: iPhone Safari first, both themes, accessible, no
scroll jank. The broadcast identity stays.

Members get a new preference, **Glass: Clear or Frosted**. It is independent of Theme (Dark or
Light), so there are four combinations, and all four are first-class.

## Decisions

| Question | Decision |
|---|---|
| Purpose | Production redesign; ships through the normal gates |
| Rendering | Hybrid: a CSS material system on every surface; WebGL refraction on a few hero controls |
| Backdrop | Ambient light field: drifting Rosso, Quali-blue and FL-purple orbs, plus crisp detail (small glowing dots, race-number watermark) so the glass reads; desktop gets more of both orbs and dots |
| Themes | Glass replaces the look of both Dark and Light; the theme switch is unchanged |
| Glass style | Member preference, Clear (default) or Frosted; `prefers-reduced-transparency` forces Frosted |
| Where it is set | Profile → Appearance, beside Theme |
| Scope | Every member surface gets the full treatment; admin gets the materials but no WebGL and no layout changes |
| Identity | Kept: Exo 2 uppercase italic headings, Rosso Corsa as the one accent, the four category colors, tabular numerals. Reshaped: larger radii, capsule controls, floating header and tab bar, rim light |
| Approach | Material tokens first, then a surface-by-surface sweep (approach A) |

Out of scope: layouts, information architecture, routes, data flow, scoring, Firestore,
Functions and rules. Nothing outside the web bundle changes.

## 1. Material system (CSS, every surface)

**`styles/glass.css`**, imported after `theme.css`, defines four Tailwind v4 `@utility` materials:

| Utility | Use |
|---|---|
| `glass` | tiles, lists, cards |
| `glass-raised` | Modal, Sheet, Drawer: denser fill, stronger lift |
| `glass-chrome` | floating header, tab bar, desktop rail |
| `glass-pill` | chips, segmented controls, pick slots, small buttons |

Each material reads CSS variables and composes the same recipe the mockups proved:

- `backdrop-filter: var(--g-blur)` (with `-webkit-` prefix), meaning blur plus saturation (plus brightness for Clear)
- `background: var(--g-fill)`, a diagonal gradient fill
- a 1px **specular rim**: a `::before` with a masked 140° gradient, bright at top-left and bottom-right
- a **top sheen**: an `::after` with a soft white-to-transparent gradient over the upper part
- an inset top highlight plus a soft lift shadow

The variables are set once per combination on `:root[data-theme="dark|light"][data-glass="clear|frosted"]`.
Components never read the combination; they use a utility.

Starting values (from the approved mockup, tuned during implementation against the contrast check):

| Combination | Blur | Fill |
|---|---|---|
| Dark · Clear | `blur(5px) saturate(220%) brightness(1.1)` | white 12% → 2% → 8% |
| Dark · Frosted | `blur(40px) saturate(140%)` | `rgba(34,34,38,.86)` → `rgba(20,20,22,.8)` |
| Light · Clear | `blur(6px) saturate(200%) brightness(1.06)` | white 42% → 14% → 32% |
| Light · Frosted | `blur(36px) saturate(150%)` | white 86% → 78% |

Long data surfaces (DataTable bodies, standings lists) use a denser Clear variant, so text stays
readable over moving content.

**Contrast rule:** in every combination, body text on any material must reach WCAG AA (4.5:1)
measured over the brightest point of the light field, the Rosso orb centre. If a Clear fill fails,
its minimum tint goes up until it passes. `highlight-silver` stays the floor for read text.

**Tokens:** `TILE_BASE` and `TILE_INTERACTIVE` in `components/ui/tokens.ts` become compositions of
`glass` (plus a hover state that brightens the rim and fill). Tile radius goes from `rounded-xl` to
`rounded-3xl`; controls, chips and slots become full capsules (`rounded-full`).

**Glow** stays rare and keeps its rule (primary CTA, live countdown, champion row only), now drawn
as a red outer glow around a glass surface.

## 2. Light field

`components/ui/LightField.tsx` is mounted once in the app shell, `position: fixed`, behind all
content (`z-index` below the page, `pointer-events: none`). It draws:

- four orbs: large blurred circles in Rosso, Quali blue and FL purple, plus a faint Sprint
  yellow, drifting on 16–31 s alternating keyframes using `transform` only (GPU composited)
- more on desktop (≥ 1024 px): three extra, dimmer orbs and six extra dots, so the wide canvas is
  not empty between the corners
- crisp detail: small glowing dots in the same colours (6 on mobile, 12 on desktop; never more
  opaque than the Rosso orb's peak), and a large outlined
  italic race-number watermark. Without crisp detail, Clear and Frosted look the same; this was
  established in the mockups. A circuit line was dropped after the GLASS-01 spike: it distracted
  from scrolling and read as overlapping the content
- per theme: light theme lowers orb opacity over the existing light canvas token (`#F7F7F5`)

It holds still under `prefers-reduced-motion`. It does not track scroll or route in this
release.

## 3. Glass preference

- `contexts/ThemeContext.tsx` gains `glass: 'clear' | 'frosted'`, `setGlass`, and
  `GLASS_STORAGE_KEY = 'lol_glass'` (localStorage, as Theme already is; no Firestore write).
- The resolved value is applied as `document.documentElement.dataset.glass`.
- `prefers-reduced-transparency: reduce` resolves to `frosted` whatever is stored. The Appearance
  section then shows the Glass switch disabled on Frosted, with the line "Your device asks for
  reduced transparency."
- The inline pre-paint script in `index.html` sets `data-glass` alongside `data-theme` (same
  default, same duplicated-key comment), so there is no flash on load.
- **Profile → Appearance:** a glass section on `ProfilePage` with two `SegmentedControl`s,
  Theme (Dark / Light) and Glass (Clear / Frosted), each with an icon and a one-line hint. The
  desktop header's `ThemeToggle` is unchanged; Glass appears only in Profile.

## 4. WebGL hero layer

Source: the MIT-licensed `bilalgursen/liquid-glass` engine, vendored verbatim into
`components/liquid-glass/` with `VENDORED.md` recording the upstream commit and license.

Only the engine files are vendored: `engine.ts`, `glass-layer.tsx`, `dom-snapshot.ts`,
`glass-lens.tsx`. Checked against upstream: these four import only each other and React.
The library's ready-made controls (`glass-tabs`, `glass-button`, `glass-button-group`, and others)
are **not** vendored, because they wrap `@ui-sdk/react@0.1.0-beta.13`. The app's own accessible
components host the lens instead, so no new runtime dependency is added.

| Control | File | Effect |
|---|---|---|
| Bottom tab bar | new `components/ui/TabBar.tsx` (extracted from `App.tsx`) | a lens springs to the active tab |
| Segmented control | `components/ui/SegmentedControl.tsx` (12 call sites) | a lens travels to the selection |
| Primary CTA | new `components/ui/GlassButton.tsx` | press swell and rim light; used for Make picks, Submit lineup, sign-in |
| Switches | `ThemeSwitch.tsx`, the Glass switch | the knob swells into a lens |
| Toast | `components/Toast.tsx` | a glass body that rises |

Every hero control keeps its current props and ARIA. A call site never changes.

**Loading and fallback:**
- The engine loads through `React.lazy` / dynamic `import()` behind a `useGlassEngine()` hook, after
  first paint.
- Until it loads, and permanently when WebGL2 is unavailable, each control draws the **CSS lens**:
  a gradient capsule with inset highlights and a spring `left` transition, as in the mockups. It
  must look finished on its own.
- `prefers-reduced-motion` uses the CSS lens with no spring.
- Admin routes never mount the engine.
- A new `scripts/check-glass-chunk.mjs` (run after a build) fails if engine code lands in an eagerly loaded chunk. `bundle-audit.sh` audits a deployed URL, so it is not the place for this.

**Gate: the spike (GLASS-01) comes first.** The engine snapshots the DOM behind a surface; it is
unproven that this handles the CSS-blurred, animated light field, or scrolling on iOS Safari. A
throwaway page proves `GlassLens` over `LightField` while scrolling, on a real iPhone (human check)
and desktop Chrome. If it fails or janks, the hero layer ships as the CSS lens only, and sections
1–3 and 5 are unaffected.

## 5. Surface sweep

Today 232 hand-rolled surface classes (`bg-accent-gray/*`, `bg-carbon-black/*`, `backdrop-blur`,
`bg-carbon-fiber`) sit outside `TILE_BASE`. The sweep replaces them with material utilities, in
waves; the app stays usable after every commit.

1. **Foundation (GLASS-02):** `glass.css`, `LightField`, the preference, Appearance.
2. **Primitives (GLASS-03):** Tile, StatTile, DataTable (glass sticky header that rows scroll
   under), Chip, Meter, Banner, EmptyState, PageHeader/SectionHeader, EventSelector; Modal, Sheet
   and Drawer become `glass-raised`, and `.bg-carbon-fiber` is retired from overlays.
3. **Shell (GLASS-04):** the header becomes a floating `glass-chrome` capsule; the desktop sidebar
   becomes a glass rail; the bottom nav becomes the floating `TabBar` (inset from the edges,
   safe-area aware, content padded so nothing hides under it).
4. **Hero controls (GLASS-05):** section 4, after the spike.
5. **Member surfaces (GLASS-06), most-seen first:** Home, Dashboard and ChampionHero; Picks
   (PicksForm, SlotCard, SlotGroup, OptionSheet, LineupReview); Race and SchedulePage; Standings
   (LeaderboardPage and the six standings views); League (HallOfFame, SeasonPodium); Profile and
   PointsTransparency; AuthScreen, which gets the full light field as the first impression.
6. **Feedback (GLASS-07):** Toast, SessionWarningModal, the announcement and maintenance banners.
   RedFlagScreen and EasterEgg stay pinned to `data-theme="dark"` and take the material.
7. **Admin (GLASS-08):** the remaining ~45 admin hand-rolled classes (ResultsForm,
   DatabaseManagerPage, ManageSchedulePage, ScoringSettingsPage, AdminUserProfileView and the
   rest) swap to material utilities. No WebGL, no new layouts.
8. **Docs (GLASS-09):** `DESIGN.md` is rewritten for the new system. Overview rule 2 and
   "Elevation & Depth" become "Material" (four materials, light field, Glass preference, the
   shadow rule replaced); "Shapes" gets capsule radii; "Textures" drops carbon fiber from overlays;
   "Don't" gains *never hand-roll a surface; use a material utility*. `DevUiGallery` shows every
   material in all four combinations.

A grep after the sweep must find no `bg-accent-gray/`, `bg-carbon-black/` or `backdrop-blur`
surface class outside `glass.css`, `tokens.ts` and the deliberate exceptions named in `DESIGN.md`.

## 6. Verification

There are no functional tests in this repo; verification is checks plus looking.

- **Every commit:** `npm run lint` (typecheck) and `npm run build -- --mode staging` pass.
- **Every wave:** a local run with `--mode staging`; a screenshot matrix of every touched page in
  all four combinations, at 390 px and desktop width. The user reviews it before the next wave.
- **Measured:**
  - contrast against the brightest orb (section 1 rule)
  - the chunk check (section 4)
  - scroll frame rate on Standings and SchedulePage in a Chrome performance trace, with no long
    frames caused by the light field
  - reduced motion and reduced transparency, each checked by emulation
- **Human:** a real iPhone Safari check at the spike and on the finished branch.
- **Before merging to `staging`:** the `lol-agents:change-verifier` agent; its full report is
  relayed to the user.
- **Release:** the normal pipeline. Each step needs the user's approval: merge to `staging`,
  `./deploy-staging.sh`, human-signed gates, `prod`, candidate, promote.
- **Rollback:** web only, the standing rollback revision. Portal, data plane and rules are
  untouched.

## Sequencing

The branch merges to `staging` only after the pending HO-40 SEC merges, so the security probe
results stay attributable. It must not delay `[ROLL-07]` (2027 season start, Jan–Feb): if the two
collide, ROLL-07 goes first.

## Risks

| Risk | Mitigation |
|---|---|
| The WebGL engine can't snapshot the light field, or janks on iOS | Spike first; the CSS lens is a complete fallback |
| Clear glass hurts table readability | Denser Clear variant for long data surfaces; AA contrast rule; Frosted is one tap away |
| `backdrop-filter` cost on long pages on older phones | Blur on containers, not rows; the light field animates `transform` only; frame-rate check |
| Missed hand-rolled surfaces leave a mixed look | Post-sweep grep (section 5) |
| Vendored engine drifts from upstream | Pinned commit in `VENDORED.md`; never edited in place |
