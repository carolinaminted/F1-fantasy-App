// Kept apart from Tile.tsx so utils/glassContrast.test.ts can import it: node --test cannot load JSX.

// Once the engine is ready it replaces the CSS tint with its own, drawn over an unblurred picture of
// the page. In light that is too thin to hold the muted ink at 4.5:1 over the orbs' peaks, so light
// glass takes a denser tint; dark keeps 0.18. Hoisted: `optics` is a dependency of the layer's redraw.
export const LENS_TINT = 0.36;
export const LENS_OPTICS = { dark: { tint: 0.18 } };

// Inline for the same reason as the accent borders: a shadow class would replace the material's
// whole box-shadow, rim included, and only win or lose on Tailwind's emit order. This restates
// `@utility glass`'s box-shadow, so --g-glow is the only difference, and it is set only inside the v2
// trial. Elsewhere this is the material's own shadow, as the old glow class lost to it.
export const GLOW_SHADOW = 'var(--g-rim-inset, 0 0 #0000), var(--g-crystal, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-glow, var(--g-lift))';
