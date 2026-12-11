# Liquid Glass v2 Rollout — Design

Date: 2026-12-10. Branch: `feat/liquid-glass-v2`. Tracker epic: `[GLASS-00]`.

Builds on `docs/superpowers/specs/2026-12-10-liquid-glass-v2-design.md` (the Home trial) and its
plan, `docs/superpowers/plans/2026-12-10-liquid-glass-v2.md`. The user signed Home off on
2026-12-10 ("I love the home page now") and asked for v2 to become the standard across the whole
app, with every tile and list responding to the Clear and Frosted setting.

## Goal

Every member and admin surface uses the v2 material: see-through Clear, the vivid light theme,
glass inside glass for sub-panels and cards, glass highlighted rows in lists, and bending (WebGL
lens) on every stat tile and each page's top tile. When every page is signed off, v2 becomes the
only glass and v1 is deleted.

## Decisions the user made

| Question | Answer |
|---|---|
| Scope | Members and admin. Admin keeps no WebGL. |
| Inner pieces inside a tile | Full glass: every sub-panel and card is its own glass surface. |
| List rows | One glass list. Plain rows are clear with hairlines, dropped above a lifted row. In standings lists P1–P3 are lifted with a gold, silver or bronze glow and your row with a red outline at any position (2026-12-10, after the iPhone check); selected and hovered rows are lifted too. Driver result lists keep team colours. |
| Bending | Every `StatTile`, plus each page's top tile. Budgeted per page. |
| Delivery | Page by page, each batch reviewed locally; one merge to `staging` after every batch is signed off. |
| Approach | Widen the Home scope page by page, then promote v2 to the default and delete v1. |

## Where things stand (inventory, 2026-12-10)

Most surfaces already use a material utility. The gaps are pieces inside glass that paint their
own fixed fill and so look the same in Clear and Frosted:

- **Standings:** `standings/RaceChart.tsx:51` rows (hover and your-row fills), `:77` tooltip
  (`bg-black/80`); `standings/ConstructorPodium.tsx:80-81`; `standings/InsightsView.tsx:141`;
  `standings/TrendsView.tsx:134-158` (the Popularity list sits on the canvas with no surface);
  `showcase/CategoryBreakdown.tsx:64`; `PointsTransparency.tsx:26, 54-55`;
  `LeaderboardPage.tsx:586`.
- **Race and Schedule:** `SchedulePage.tsx:1170-1177` (`EventGridCard`), `:856` (results body,
  `bg-black/20`), `:800` (cancelled panel), `:835` (results tabs), `:993` (row hover), `:1037`
  (fastest-lap panel).
- **Picks:** `PicksForm.tsx:476, 484, 505, 529`; `picks/OptionSheet.tsx:85-93`;
  `picks/LineupReview.tsx:153, 161, 172`.
- **Home:** `Dashboard.tsx:276` (preview your-row), `:331` (top-finisher rows), skeleton bars.
- **Profile, League, Auth:** `ProfilePage.tsx:328, 348`; `profile/HistoryList.tsx:142, 176, 228`;
  `profile/PenaltyManager.tsx:46`; `AuthScreen.tsx:353`; small button fills in `LeagueLinks.tsx`.
- **Admin (about 33):** `AdminUserProfileView.tsx` (seven sub-panels and the danger zone),
  `ResultsForm.tsx` (nine section panels, accordion headers), `PicksForm.tsx:751`
  (`SelectorCard`), `ResultsManagerPage.tsx`, `ManageSchedulePage.tsx`, `ScoringSettingsPage.tsx`,
  `AdminAnnouncementsPage.tsx`, `AdminInvitationPage.tsx`, `DatabaseManagerPage.tsx:554, 617`.
- **Shared:** `ui/Banner.tsx` (four of five tones are solid fills), `ui/DataTable.tsx:75-76`
  (row hover and highlight), `ui/EventSelector.tsx:151` (option rows),
  `LoadingSkeleton.tsx` (flat placeholders).
- **Highlights that never render** because `.glass` is emitted after `bg-*`, `ring-*` and
  `border-*` and its shorthand wins: `P22View.tsx:72`, `showcase/GapLadder.tsx:249-252`,
  `showcase/BattleRadar.tsx:106`.
- **Why CI let them through:** `utils/glassSweep.test.ts` blocks only `bg-accent-gray/N`,
  `bg-carbon-black`, `backdrop-blur` and `bg-carbon-fiber`.
- **Solid on purpose (unchanged):** `ui/LightField.tsx` (the canvas), `RedFlagScreen.tsx` and
  `EasterEgg.tsx` (pinned-dark stages), `Toast.tsx` (pinned-dark tone fills), and native
  `<option>` popups.

## 1. How v2 spreads

- `PageShell` gains a `glassV2` prop that sets `data-glass-v2` on the page root. Converting a page
  is that prop plus the page's own fixes. Home's hand-written wrapper in `Dashboard.tsx` moves to
  the prop.
- Modals, sheets and drawers render inside their page (no portal), so they follow the page's
  scope. The one portal, in admin `ResultsForm.tsx`, sets the attribute on its portal root in the
  admin batch.
- The header, side menu, tab bar, toast and the three announcement banners App renders in the
  shell (maintenance, results, general) are outside every page and stay v1 until the promotion
  batch. Until then they sit over the stronger light field, as they do beside Home today.
- The rules already written against a mounted `[data-glass-v2]` (the stronger light field, and
  `body` / `#root` `min-height: 100dvh`) apply to every converted page with no change.
- Converted pages use the existing v2 blocks, inks and contrast tests. No new colour values are
  introduced by the rollout itself. One filter value is new: a material nested in another in dark
  Clear uses `saturate(100%)`, because the parent's and the child's `saturate(150%)` compound to
  about 3.8:1 for muted ink (4.78:1 without the second boost).
- The three dead highlights are fixed in their own batches by moving each highlight onto its own
  glass layer instead of a `bg-*` class on the glass element.

## 2. Glass inside glass, and lists

- **Sub-panels and cards** inside a tile use `glass`, one radius step smaller than the parent,
  with their own rim and lift. A nested `backdrop-filter` samples its parent (the backdrop root),
  not the page, so in Clear a nested panel reads as a lighter, edged panel rather than a second
  window. Batch 0 shows this on the iPhone before any page converts.
- **Lists** are one glass surface. Plain rows have no fill and a hairline divider, dropped when
  the row below is lifted, since that row's rim is the divider. Lifted rows are their own
  `glass-dense` element with a 4px gap between them. In a standings list P1–P3 are lifted with a
  gold, silver or bronze ring and glow, and your row with a red outline at any position, keeping
  its medal glow on the podium (decided 2026-12-10, after the iPhone check). `standingsRow` in
  `components/ui/tokens.ts` is the one place that pattern lives. It covers the standings,
  constructor, Insights and Home preview rows; the selected and hovered row of the admin
  `DataTable` and `EventSelector` are lifted the same way, without a medal. Driver result lists
  (Home's Last Grand Prix) keep the winner's plain `glass-dense` row with its team edge.
- **Tone panels** (cancelled, usage-limit, danger zone, announcements, blocked access) are glass
  with a tone tint and edge layered on the material, as `DESIGN.md` already allows for tone
  tints. `Banner`'s four solid tones move to `glass-raised` with the same tint treatment.
- **Loose pieces:** loading placeholders become `glass-dense` blocks; the Popularity list gets a
  glass tile; the schedule results body and the database editor body become glass.
- **Contrast:** `utils/glassContrast.test.ts` gains a nested case: the inner tint over the parent
  tint over each orb peak, in all four combinations, held to 4.5:1. A failure is tuned in the
  trial's order (lower `saturate()`, then the ink, then the tint).
- **Guard:** `utils/glassSweep.test.ts` widens to `bg-black/`, `bg-white/`, `bg-pure-white/`,
  `bg-elev-`, `bg-[#` and the `-900/` fills. Known offenders start on an allowlist keyed by file
  and line content; each batch removes its own entries. At the end only documented tints (chip
  and meter tones, team tints) and the solid-on-purpose screens remain.

## 3. Bending on every stat tile

- `StatTile` bends by default, and each page's top tile opts in with `lens`: the Picks event
  header, the Race next-event card, the Standings summary, and the League and Profile headers.
- Bending runs only inside the v2 scope (a context set by `PageShell glassV2`), so unconverted
  pages never bend. Admin keeps the engine off (`GlassEngineProvider`), so its stat tiles show the
  Crystal look.
- Settings match Home (`components/ui/lens.ts`): live, `slack.y` 256, `LENS_TINT` 0.36 in light,
  `LENS_OPTICS.dark.tint` 0.18; off in Frosted and under reduced transparency. Once the engine is
  ready the CSS rim, hairline and glow on a lens tile give way to the engine's own rim.
- **While the page scrolls** a lens tile shows its Crystal look and bends again 150 ms after
  scrolling stops. On iPhone the engine redraws from a scroll position that trails the compositor,
  so the bent picture flickered (2026-12-10 iPhone check); hiding it during scroll was the only
  clean variant.
- **Budget per page:** every converted page with lens tiles runs the trial's frame-rate check
  (390x844, 4x CPU throttle, a 5-second touch scroll, at most 3 frames over 50 ms). A page that
  fails keeps its top tile and as many stat tiles as pass; the rest fall back to the Crystal look.
  The cap is written in that page's code beside its measurement.
- **Contrast per page:** each converted page is shot in a real browser in all four combinations
  and sampled at its own points over the brightest orbs. A page that fails raises its own lens
  tint, never Home's.
- **Older iPhones:** the lens mounts only when the browser supports `:has()` (the full-height rule
  depends on it). iOS 15.0–15.3 gets the Crystal look, never black tiles.

## 4. Batches and checks

| Batch | Contents |
|---|---|
| 0. Foundation | `PageShell glassV2` (Home moves to it); the v2 lens context and `StatTile` default; the `:has()` lens guard; nested contrast test; widened sweep guard and allowlist; glass `Banner` tones; glass loading placeholders; Home's preview and top-finisher rows (Home is already in scope); a nested-glass spike for the user's iPhone check; proving the signed-in screenshot route. |
| 1. Standings | Leaderboard and `RaceChart` rows and tooltip, constructors, Insights, Popularity, P22, gap ladder, Battle Radar, category breakdown, points tiles, team inspection modal. |
| 2. Race and Schedule | Grid cards, results body and tabs, fastest-lap and cancelled panels, row hover. |
| 3. Picks | `PicksForm`, `OptionSheet`, `LineupReview`. |
| 4. Profile, League, Auth | History and usage lists, penalty and blocked panels, league links. |
| 5. Admin | Every admin page, `DataTable`, the `ResultsForm` portal, `SelectorCard`, database manager. |
| 6. Promotion | Section 5. |

Every batch, before the user sees it: `npm run lint`, `npm test`, `npm run build -- --mode
staging`, `node scripts/check-glass-chunk.mjs`; screenshots of each converted page in all four
combinations with contrast sampled; the frame-rate check on each page with lens tiles; screenshots
of unconverted pages unchanged; a task review per task and a batch review. Then the user reviews
the batch locally on desktop and iPhone.

**Signed-in screenshots.** The trial's preview mock cannot show real pages. Batch 0 tries the E2E
harness's staging test account (feature branch `feat/e2e-harness`, not yet merged) against the app
running locally with `--mode staging`, never production. If that route does not work from this
branch, each batch builds a preview mock per page, as Home's was, and the user's sign-in review
carries the real-app check.

**Tracker:** one item per batch, `[GLASS-18]` onward, created when the plan is written.

**Release:** nothing merges to `staging` until every batch is signed off. Then the change-verifier
and `/release-staging`.

## 5. Promotion

- The v2 values become the global glass and theme values: the stronger light field and darker
  light inks become the light theme's own; `--color-tone-danger` takes `#F4BFBB` in dark and
  `#8B150D` in light; `body` and `#root` `min-height: 100dvh` applies everywhere; `--g-glow` is
  global.
- Deleted: the v1 glass blocks, every `[data-glass-v2]` selector and `:has([data-glass-v2])` rule,
  the v2 pinned-dark copies (the pinned-dark blocks carry the v2 dark values), the `glassV2` prop
  and context gate, and the orb fade transition.
- The shell (header, side menu, tab bar) takes the v2 values. The toast keeps its pinned-dark tone
  fills.
- With `--g-glow` global, `Tile glow` renders everywhere: the champion tile and the Season Control
  step get the same ring as Home. This closes `[GLASS-17]`.
- Tests: the v1 cases go; the v2, nested and pinned-dark cases become the model. The sweep
  allowlist shrinks to documented tints and solid-on-purpose screens.
- `DESIGN.md` Material is rewritten: see-through Clear, the vivid light theme, glass inside glass,
  lists with glass highlighted rows, lens tiles with their per-page budgets and the engine's rim.
- A final whole-branch review on the most capable model, the user's review of the whole app, then
  the release route in section 4.

## Carried from the Home trial

Parked during the trial and owned by this rollout:

- `ChampionHero`'s 3% checkered overlay spans the content box inside the lens wrapper; resolve
  when the champion tile is touched (promotion, or batch 0 if the wrapper is reworked).
- `slack` does nothing while `live` is set; keep it as the spike's setting or drop it with a
  comment.
- `--g-sheen` is not in the contrast model; a hovered interactive tile's corner measured 4.41:1
  over the red orb. Model it before interactive tiles bend or go see-through on other pages.
- The stronger light field sits behind the v1 header and tab bar with no test (modelled 4.91:1);
  resolved by promotion.
- `StatTile`'s positive delta uses raw `text-green-400`; move it to a tone token in batch 0.
- No test ties dark `--g-pill-border` to `--g-border`; `GLOW_SHADOW` lives in `lens.ts`; the
  test's `declared()` splits on `;`. Tidy in batch 0.
- The background-light fade snaps when leaving Home; it goes away at promotion.

## Dependency on the production release

Glass v1 is on `staging` and is due to reach production with the security release after the pen
test (HO-61). If that release is cut before this rollout merges, production takes v1 first and v2
follows in a later release. The user decides the order when the pen-test freeze date is set.

## Out of scope

- New colour values beyond what the trial established, except per-page lens tint raises needed
  for AA.
- WebGL on admin pages.
- Changing what the solid-on-purpose screens look like.
