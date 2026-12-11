/**
 * The member's glass style. Independent of the theme: six combinations, all first-class.
 * The key and default are duplicated by the pre-paint script in index.html, which cannot import.
 */
export type GlassStyle = 'clear' | 'frosted' | 'open';

export const GLASS_STORAGE_KEY = 'lol_glass';
export const DEFAULT_GLASS: GlassStyle = 'clear';
export const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)';

export const parseStoredGlass = (raw: string | null): GlassStyle =>
  raw === 'clear' || raw === 'frosted' || raw === 'open' ? raw : DEFAULT_GLASS;

/** An accessibility setting outranks taste: a device asking for less transparency gets Frosted. */
export const resolveGlass = (chosen: GlassStyle, reducedTransparency: boolean): GlassStyle =>
  reducedTransparency ? 'frosted' : chosen;
