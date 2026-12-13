// Kept apart from Tile.tsx so node --test can import it: it cannot load JSX.

// Once the engine is ready it replaces the CSS tint with its own, drawn over an unblurred picture of
// the page. In light that is too thin to hold the muted ink at 4.5:1 over the orbs' peaks, so light
// glass takes a denser tint; dark keeps 0.18. Hoisted: `optics` is a dependency of the layer's redraw.
export const LENS_TINT = 0.36;
// mirror: 0 because the rim's picture of its surroundings is retaken at most every 400 ms, so while
// the page scrolls every lens tile's rim jumped about 2.5 times a second (GLASS-25).
export const LENS_OPTICS = { dark: { tint: 0.18 }, mirror: 0 };
