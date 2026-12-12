import { CONSTRUCTORS } from '../../constants.ts';
import type { Constructor } from '../../types.ts';
import type { CSSProperties } from 'react';

/**
 * The four scoring categories already carry fixed colors across the app —
 * `getVariantTheme` in LeaderboardPage, the Scoring Rules cards, the Insights
 * superlatives, and the admin Scoring Settings page all agree on this mapping.
 * Naming it here is what makes it a system rather than a coincidence.
 *
 * These now go through the `--color-category-*` tokens rather than naming Tailwind steps
 * directly. Dark is unchanged — the tokens resolve to exactly blue-500 / yellow-500 /
 * purple-500 — but light mode needs blue and yellow a step darker to carry text on a
 * near-white canvas, and only a token can be overridden per theme. The hue mapping that
 * DESIGN.md protects (GP red, Quali blue, Sprint yellow, FL purple) is unchanged.
 *
 * `text` is the category's text ink (--color-category-*-ink), a shade of the same hue that
 * reads at 4.5:1 on glass over the light field. Everything that is not text or a glyph
 * (borders, fills, bars, charts) uses `css`, `border` or `bg`, which keep the exact colour.
 */
export type Category = 'gp' | 'quali' | 'sprint' | 'fl';

export const CATEGORY_THEME: Record<Category, {
  label: string; text: string; border: string; bg: string; ring: string; from: string;
  /**
   * The accent as a CSS value rather than a class. A border-color *class* ties with the one
   * TILE_BASE already sets, so whichever Tailwind happens to emit later wins — which silently
   * left the red and blue accents gray. Anything painting a border uses this instead.
   */
  css: string;
}> = {
  gp:     { label: 'Grand Prix',  text: 'text-category-gp-ink', border: 'border-category-gp',     bg: 'bg-category-gp',     ring: 'ring-category-gp',     from: 'from-category-gp/20',     css: 'var(--color-category-gp)' },
  quali:  { label: 'Qualifying',  text: 'text-category-quali-ink', border: 'border-category-quali',  bg: 'bg-category-quali',  ring: 'ring-category-quali',  from: 'from-category-quali/20',  css: 'var(--color-category-quali)' },
  sprint: { label: 'Sprint',      text: 'text-category-sprint-ink', border: 'border-category-sprint', bg: 'bg-category-sprint', ring: 'ring-category-sprint', from: 'from-category-sprint/20', css: 'var(--color-category-sprint)' },
  fl:     { label: 'Fastest Lap', text: 'text-category-fl-ink', border: 'border-category-fl',     bg: 'bg-category-fl',     ring: 'ring-category-fl',     from: 'from-category-fl/20',     css: 'var(--color-category-fl)' },
};

/**
 * Semantic tones. Green = paid/success, amber = warning, red = error/locked.
 *
 * The text colors are tokens so they can drop a step on light — green-400 and amber-400
 * were chosen against a near-black canvas and do not carry on near-white. Dark resolves
 * to exactly the steps they always were. The /40 borders and /10 fills stay as Tailwind
 * steps: at those opacities they are tints, and they read on either canvas.
 */
export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export const TONE_THEME: Record<Tone, { text: string; border: string; bg: string }> = {
  neutral: { text: 'text-highlight-silver', border: 'border-pure-white/10',  bg: 'bg-pure-white/5' },
  success: { text: 'text-tone-success',     border: 'border-green-500/40',   bg: 'bg-green-500/10' },
  warning: { text: 'text-tone-warning',     border: 'border-amber-500/40',   bg: 'bg-amber-500/10' },
  danger:  { text: 'text-tone-danger',      border: 'border-primary-red/40', bg: 'bg-primary-red/10' },
  info:    { text: 'text-tone-info',        border: 'border-indigo-500/40',  bg: 'bg-indigo-500/10' },
};

/**
 * A Banner tone inside the v2 glass scope: the hue as a tint beneath glass-raised and as its bottom
 * edge. Solid hues (indigo-500, green-500, amber-500, Rosso), not the text inks, which darken in light.
 */
export const BANNER_TINT: Record<Exclude<Tone, 'neutral'>, string> = {
  info: '#6366F1', success: '#22C55E', warning: '#F59E0B', danger: '#DA291C',
};
export const BANNER_TINT_ALPHA = 0.24;

/** One tile spec, so page-local variants stop drifting apart. Glass: see styles/glass.css. g-surface marks it structural: Open hides it. */
export const TILE_BASE = 'rounded-3xl glass g-surface transition-all duration-200';
/** Long lists and tables: the same glass with more tint, so rows read over a moving backdrop. */
export const TILE_DENSE = 'rounded-3xl glass-dense g-surface transition-all duration-200';
export const TILE_INTERACTIVE = 'glass-interactive';

// Inline for the same reason as the accent borders: a shadow class would replace the material's
// whole box-shadow, rim included, and only win or lose on Tailwind's emit order. This restates
// `@utility glass`'s box-shadow, so --g-glow is the only difference, and it is set only inside the v2
// scope. Elsewhere this is the material's own shadow, as the old glow class lost to it.
export const GLOW_SHADOW = 'var(--g-rim-inset, 0 0 #0000), var(--g-crystal, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-glow, var(--g-lift))';

/** Tabular numerals for anything that is a number the reader compares vertically. */
export const NUMERIC = 'font-mono tabular-nums';

/** P1–P3 ink. Literal class strings so Tailwind's scanner sees them. */
export const MEDAL_TEXT: Readonly<Record<number, string>> = {
  1: 'text-medal-gold', 2: 'text-medal-silver', 3: 'text-medal-bronze',
};

/** Glow hues for a lifted podium row. The dark medal steps (yellow-400, gray-300, orange-400): hues for light, not inks, which darken in the light theme. */
export const MEDAL_GLOW: Readonly<Record<1 | 2 | 3, string>> = { 1: '#FACC15', 2: '#D1D5DB', 3: '#FB923C' };
export const YOU_OUTLINE = '#DA291C';

/**
 * A row in a standings list. Lifted rows (P1–P3 and yours) are their own glass-dense element; their
 * accents are inline because a class loses to the material's border and box-shadow shorthands.
 * The shadow restates glass-dense's own, with the medal ring and glow in place of --g-lift.
 * The outline stays 1px, glass-dense's own border width: every row in the list, plain rows included
 * (they carry a 1px transparent border), has the same box, so the figures column lines up.
 */
export const standingsRow = (place: number, isYou: boolean): { lit: boolean; style?: CSSProperties } => {
  const podium = place >= 1 && place <= 3;
  if (!podium && !isYou) return { lit: false };
  const style: CSSProperties = {};
  if (podium) {
    const hue = MEDAL_GLOW[place as 1 | 2 | 3];
    style.boxShadow = `var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), 0 0 0 1px ${withAlpha(hue, 0.55)}, 0 0 18px -4px ${withAlpha(hue, 0.6)}`;
  }
  if (isYou) {
    style.borderColor = YOU_OUTLINE;
    style.borderWidth = 1;
  }
  return { lit: true, style };
};

/**
 * The podium place of row i in a list sorted high to low: ties share the first of their places, and
 * a score of zero has none (0). A category nobody has scored in must not glow gold, silver and bronze
 * for whoever happens to come first.
 */
export const scorePlace = (scores: readonly number[], i: number): number =>
  scores[i] > 0 ? scores.indexOf(scores[i]) + 1 : 0;

/**
 * The box of row i in a glass list. A lifted row is its own glass-dense element; a plain row is clear,
 * with a hairline only above another plain row, since a lifted row's rim is its own divider. Every row
 * has a 1px border, so the figures column lines up.
 */
export const listRowClass = (rows: readonly { lit: boolean }[], i: number): string =>
  rows[i].lit ? 'rounded-xl glass-dense'
    : rows[i + 1] !== undefined && !rows[i + 1].lit ? 'border border-transparent border-b-pure-white/10'
    : 'border border-transparent';

/** Resolve a constructor's brand color, falling back to the static grid if the DB row is stale. */
export const teamColor = (
  constructorId: string | undefined,
  allConstructors: Constructor[] = []
): string | undefined => {
  if (!constructorId) return undefined;
  return allConstructors.find(c => c.id === constructorId)?.color
      ?? CONSTRUCTORS.find(c => c.id === constructorId)?.color;
};

/**
 * Alpha for *any* CSS color — a hex from the data, or a `var(--color-*)` token.
 *
 * Use this instead of `withAlpha` whenever the input might be a token, and never append hex
 * alpha to a token by hand: `var(--color-pure-white)33` is not a color. It parses as garbage
 * and the declaration is dropped, which is how the category radar ended up filled with SVG's
 * default opaque black and the next-event card lost its glow.
 */
export const alphaOf = (color: string, alpha: number): string =>
  `color-mix(in oklab, ${color} ${Math.round(alpha * 100)}%, transparent)`;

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

/** Hex -> rgba, for tinted backgrounds built from a team color. Hex only — see `alphaOf`. */
export const withAlpha = (hex: string, alpha: number): string => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/**
 * An option card in the pick sheet. A team colour is a tint beneath the material and its edge; the option already in
 * the slot is lifted, as a selected row is: its own glass-dense with an outline over the restated material layers,
 * because a ring class loses to the material's box-shadow. An unavailable option passes no colour.
 * `color` must be `#RRGGBB` hex or `undefined`: `withAlpha` parses only hex, and a `var()` or `rgb()` value yields `rgba(NaN…)`.
 */
export const pickOption = (color: string | undefined, current: boolean): { lit: boolean; style?: CSSProperties } => {
  if (!color && !current) return { lit: false };
  const style: CSSProperties = {};
  if (color) {
    style.borderColor = withAlpha(color, 0.6);
    style.backgroundColor = withAlpha(color, 0.12);
  }
  if (current) {
    style.boxShadow = `var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-lift), 0 0 0 2px ${alphaOf('var(--color-pure-white)', 0.4)}`;
  }
  return { lit: current, style };
};

/**
 * An alert: a callout that must stand out (a save error, a penalty, a danger zone). Not a surface, so Open keeps it.
 * The tone's hue is its edge and a tint beneath the material, inline because a class loses to the material's
 * shorthands. Nested in a tile, a modal or a sheet an alert is `glass` at ALERT_TINT_ALPHA, the alpha pickOption tints a
 * team with; on the page it is `glass-raised` at BANNER_TINT_ALPHA, as a Banner is. glassContrast.test.ts holds body,
 * muted and the tone's ink over both (the nested tint is the largest step that holds: 0.16 fails light Clear).
 * The default is nested; an alert placed directly on the page must pass `onPage`: `glass` at 0.12 straight on the v2
 * field measures 4.33:1 in light Clear (danger ink), under the floor.
 */
export const ALERT_TINT_ALPHA = 0.12;
export const alertTone = (tone: Exclude<Tone, 'neutral'>, onPage = false): CSSProperties => ({
  borderColor: withAlpha(BANNER_TINT[tone], 0.5),
  backgroundColor: withAlpha(BANNER_TINT[tone], onPage ? BANNER_TINT_ALPHA : ALERT_TINT_ALPHA),
});

/** A secondary action beside a solid one: a glass pill in the muted ink, which brightens on hover. */
export const SECONDARY_PILL =
  'rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill glass-interactive text-highlight-silver hover:text-pure-white';

/**
 * The hover cue of a clickable row that is no glass element (a table row, a list row, a row header inside a tile):
 * a hairline outline, never a fill. Your own row's red outline is inline, so it wins over this.
 */
export const ROW_HOVER = 'hover:outline hover:-outline-offset-1 hover:outline-pure-white/20';

/** A pill that holds a bare input shows the input's keyboard focus round the whole pill. */
export const PILL_FOCUS_WITHIN = 'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary-red';
