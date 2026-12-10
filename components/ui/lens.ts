// Kept apart from Tile.tsx so node --test can import it: it cannot load JSX.

// Once the engine is ready it replaces the CSS tint with its own, drawn over an unblurred picture of
// the page. In light that is too thin to hold the muted ink at 4.5:1 over the orbs' peaks, so light
// glass takes a denser tint; dark keeps 0.18. Hoisted: `optics` is a dependency of the layer's redraw.
export const LENS_TINT = 0.36;
export const LENS_OPTICS = { dark: { tint: 0.18 } };

export type LensMode = 'off' | 'crystal' | 'bend';

// Without :has() the body:has([data-glass-v2]) rule in glass.css cannot give the engine a page to draw
// and the layer paints black, so those browsers (iOS 15.0–15.3) keep the Crystal look.
export const lensMode = (lens: boolean | undefined, inV2: boolean, hasSelector: boolean): LensMode =>
  !lens || !inV2 ? 'off' : hasSelector ? 'bend' : 'crystal';

export const supportsHas = (css: { supports(condition: string): boolean } | undefined): boolean =>
  css?.supports('selector(:has(*))') ?? false;
