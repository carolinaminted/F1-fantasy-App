# Open Glass Mode — Design

Date: 2026-12-10. Branch: `feat/liquid-glass-v2`. Tracker epic: `[GLASS-00]`.

Builds on the v2 rollout spec, `docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md`.
During the batch 0 iPhone check the user tried a diagnostic variant that hid the lens tiles while
scrolling and liked the tile-less look: content straight on the light field. They asked for it as
a third option beside Clear and Frosted.

## Goal

A third glass setting, **Open**, in which structural surfaces (tiles and the panels inside them)
disappear and content sits directly on a softened light field, while everything you touch or that
must stand out stays glass.

## Decisions the user made

| Question | Answer |
|---|---|
| Name | Open. Appearance reads Clear · Frosted · Open. |
| Keeping text readable | Dim the light field in Open so every ink holds 4.5:1 directly on it. |
| What stays glass | Controls and highlights: buttons, inputs, chips, the header and tab bar, modals and sheets, and lifted list rows (podium glow, your red outline). |
| Grouping without tiles | Section headers and spacing only. Nothing is drawn around a former tile. |
| Approach | A structural-surface role, marked page by page as the rollout converts pages. Open ships in batch 0 for Home. |

## 1. The setting

- `GlassStyle` gains `'open'`. It is stored, read and switched like `'clear'` and `'frosted'`
  (`utils/glassPreference.ts`, `contexts/ThemeContext.tsx`), and sets `data-glass="open"` on
  `<html>`. `GlassSwitch` and `AppearanceSettings` show three options: Clear, Frosted, Open.
- An OS reduced-transparency preference still forces Frosted, whatever was chosen.
- The glass that remains in Open takes the Clear values (tint, rim, blur) over the dimmed field,
  so it still reads as see-through glass. In CSS, every block scoped to `[data-glass="clear"]`
  must also apply under `[data-glass="open"]`. The plan chooses how (a selector list or
  duplicated blocks) within what `utils/glassContrast.test.ts`'s text parser can read.

## 2. What disappears

- **The role.** A structural surface carries a marker class, `g-surface` (a plain class, not a
  Tailwind utility). `TILE_BASE` and `TILE_DENSE` in `components/ui/tokens.ts` include it, so
  every `Tile` is a surface. Sub-panels get it in the batch that converts their page.
- **The rule.** Inside a converted page only:
  `:root[data-glass="open"] [data-glass-v2] .g-surface` drops the surface's fill, border, rim,
  blur, shadow and glow. Unlayered, so it beats the material utilities' shorthands.
- **What stays on a former tile:** a category or team accent edge (`accentEdge`) stays as a thin
  left bar, because it carries meaning; a whole-border accent and the hex tint fill go. Padding
  and layout are unchanged, so spacing and section headers carry the grouping.
- **What is never a surface:** controls (`glass-pill`, `glass-chrome`, `GlassButton`, inputs,
  chips), modals and sheets, lifted list rows (`standingsRow`), and loading placeholders
  (`Skeleton`). They carry no marker and stay glass.
- **Lists:** the list's `Tile` disappears; plain rows keep their hairlines; lifted rows stay glass
  on the field.
- **No bending.** `lensMode` returns `'off'` in Open: there is no surface to bend through. This
  also keeps the scroll flicker (fixed for Clear by the still layer) out of Open entirely.
- **Unconverted pages** keep their tiles in Open until their batch lands, because the rule is
  scoped to `[data-glass-v2]`. Like the v1/v2 split, this is a step, not a regression.

## 3. The dimmed field

- In Open, `LightField` runs softer: lower orb strength, darker in dark and paler in light,
  through variables set under `:root[data-glass="open"]` (no new colour values beyond the field's
  own; the amounts are tuning).
- Tuned until every read ink holds 4.5:1 directly on the brightest orb peak: body, muted, the four
  category inks, the medal inks, and the tone inks, in dark and light.
- The stronger light field the v2 scope uses in light (`body:has([data-glass-v2])`) is the starting
  point for light Open, then softened.

## 4. Checks

- `utils/glassContrast.test.ts` gains an Open model: each ink directly on the dimmed field over
  every orb peak, and each ink on a lifted row (`glass-dense` with Clear values) over that field.
- Every batch from 0 on shoots and samples Open as two more combinations (dark Open, light Open)
  beside the existing four, and runs the sweep and isolation checks unchanged.
- The preview gains `glass=open`.

## 5. Delivery

| Batch | Open work |
|---|---|
| 0 | The setting and switch, `g-surface` on `TILE_BASE`/`TILE_DENSE`, the scoped rule, the dimmed field, the contrast model, Home in Open (dark and light). |
| 1–5 | Each batch marks its page's sub-panels with `g-surface` and checks Open. |
| 6 (promotion) | The `[data-glass-v2]` scope on the Open rule goes with every other v2 scope. |

## Out of scope

- Bending in Open.
- A per-page Open choice; it is one global setting.
- Changing the shell's look in Open beyond the Clear values it already uses.
