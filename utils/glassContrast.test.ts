import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRgba, over, brighten, applyFilter, contrast, type Rgb } from './contrast.ts';
import { LENS_TINT } from '../components/ui/lens.ts';
import { GLOW_SHADOW, BANNER_TINT, BANNER_TINT_ALPHA, ALERT_TINT_ALPHA } from '../components/ui/tokens.ts';

/**
 * Worst case for legibility: text on a material over the bare canvas or over any orb's peak. The
 * model is canvas, then the orb at its peak opacity, then backdrop brightness(), then the tint, then
 * (optionally) the white highlight, at rest or hovered. Blur is ignored because it only lowers a
 * peak. Saturate() is ignored too, a simplification: the orbs are already saturated colours.
 * The ink values are the theme.css tokens.
 */
const css = readFileSync(new URL('../styles/glass.css', import.meta.url), 'utf8');

const block = (selector: string): string => {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `missing block ${selector}`);
  return css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
};
const prop = (body: string, name: string): string => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(body);
  assert.ok(m, `missing ${name}`);
  return m[1].trim();
};

const THEMES = {
  dark:  { canvas: [10, 10, 10] as Rgb,    inks: { body: [255, 255, 255] as Rgb, muted: [192, 192, 192] as Rgb } },
  light: { canvas: [247, 247, 245] as Rgb, inks: { body: [10, 10, 10] as Rgb,    muted: [86, 86, 90] as Rgb } },
};
const RED: Rgb = [218, 41, 28];

// Every orb, not only the red one: in dark Clear the blue orb under a hovered tile's highlight was
// the worst case for silver. The hover highlight (glass-interactive) counts as a resting state.
const ORB_RGB: Record<'dark' | 'light', Record<string, Rgb>> = {
  dark:  { red: RED, blue: [59, 130, 246], purple: [168, 85, 247], yellow: [234, 179, 8] },
  light: { red: RED, blue: [37, 99, 235],  purple: [147, 51, 234], yellow: [161, 98, 7] },
};

for (const theme of ['dark', 'light'] as const) {
  const orbs = block(`:root[data-theme="${theme}"] {`);
  const canvas = THEMES[theme].canvas;
  const backdrops: [string, Rgb][] = [['canvas', canvas], ...Object.entries(ORB_RGB[theme]).map(
    ([name, rgb]): [string, Rgb] => [`${name} orb`, over([...rgb, Number(prop(orbs, `--lf-orb-${name}`))], canvas)])];
  for (const glass of ['clear', 'frosted'] as const) {
    const body = block(`:root[data-theme="${theme}"][data-glass="${glass}"]`);
    const bright = Number(/brightness\(([\d.]+)\)/.exec(prop(body, '--g-blur'))?.[1] ?? 1);
    for (const layer of ['--g-tint', '--g-tint-dense', '--g-tint-raised']) {
      test(`${theme} · ${glass} · ${layer}: text reaches 4.5:1 anywhere on the light field, hover included`, () => {
        for (const [where, field] of backdrops) {
          const tinted = over(parseRgba(prop(body, layer)), brighten(field, bright));
          const surfaces = [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(prop(body, hi)), tinted))];
          for (const [name, ink] of Object.entries(THEMES[theme].inks)) {
            const worst = Math.min(...surfaces.map(s => contrast(ink, s)));
            assert.ok(worst >= 4.5, `${name} ink over the ${where} is ${worst.toFixed(2)}:1`);
          }
        }
      });
    }
  }
}

// Toasts are pinned dark in both themes, so their fill is fixed per tone rather than read from
// the theme blocks. White ink must hold over either canvas, under the CSS fill or the WebGL tint.
for (const tone of ['success', 'error', 'info'] as const) {
  const body = block(`[data-toast="${tone}"]`);
  for (const theme of ['dark', 'light'] as const) {
    const orb = Number(prop(block(`:root[data-theme="${theme}"] {`), '--lf-orb-red'));
    test(`toast ${tone} over ${theme}: white text reaches 4.5:1 over the red orb`, () => {
      for (const backdrop of [THEMES[theme].canvas, over([...RED, orb], THEMES[theme].canvas)]) {
        const fill = over(parseRgba(prop(body, '--g-fill')), backdrop);
        const ratio = contrast([255, 255, 255], fill);
        assert.ok(ratio >= 4.5, `${ratio.toFixed(2)}:1`);
      }
    });
  }
}

// A pinned-dark subtree under the light theme repeats the dark blocks; if the copies drift, its
// glass stops matching the dark-theme glass the contrast cases above measured.
for (const glass of ['clear', 'frosted'] as const) {
  test(`pinned-dark subtree under light · ${glass} repeats the dark block exactly`, () => {
    const decls = (body: string) => body.split(';').map(d => d.trim()).filter(Boolean);
    assert.deepEqual(
      decls(block(`:root[data-theme="light"][data-glass="${glass}"] [data-theme="dark"]`)),
      decls(block(`:root[data-theme="dark"][data-glass="${glass}"]`)),
    );
  });
}

// Category text ink (theme.css, --color-category-*-ink) must read on glass anywhere on the light
// field: over the bare canvas and over each orb at its peak, under every material, with and
// without the rim highlight (hover included). Orb colours come from ORB_RGB above.
const themeCss = readFileSync(new URL('../styles/theme.css', import.meta.url), 'utf8');
const themeBlock = (opener: string): string => {
  const start = themeCss.indexOf(opener);
  assert.notEqual(start, -1, `missing theme.css block ${opener}`);
  return themeCss.slice(start, themeCss.indexOf('}', start));
};
const INK_BLOCKS = { dark: '@theme {', light: ':root[data-theme="light"] {', pinned: '\n[data-theme="dark"] {' };
const hexRgb = (h: string): Rgb => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as Rgb;

for (const theme of ['dark', 'light'] as const) {
  const orbs = block(`:root[data-theme="${theme}"] {`);
  const canvas = THEMES[theme].canvas;
  const backdrops: Rgb[] = [canvas, ...Object.entries(ORB_RGB[theme]).map(
    ([name, rgb]) => over([...rgb, Number(prop(orbs, `--lf-orb-${name}`))], canvas))];
  for (const category of ['gp', 'quali', 'sprint', 'fl'] as const) {
    test(`${theme} · category ${category} ink reaches 4.5:1 on glass anywhere on the light field`, () => {
      const ink = hexRgb(prop(themeBlock(INK_BLOCKS[theme]), `--color-category-${category}-ink`));
      for (const glass of ['clear', 'frosted'] as const) {
        const body = block(`:root[data-theme="${theme}"][data-glass="${glass}"]`);
        const bright = Number(/brightness\(([\d.]+)\)/.exec(prop(body, '--g-blur'))?.[1] ?? 1);
        for (const backdrop of backdrops) {
          for (const layer of ['--g-tint', '--g-tint-dense', '--g-tint-raised']) {
            const tinted = over(parseRgba(prop(body, layer)), brighten(backdrop, bright));
            for (const surface of [tinted, over(parseRgba(prop(body, '--g-hi')), tinted), over(parseRgba(prop(body, '--g-hi-hover')), tinted)]) {
              const ratio = contrast(ink, surface);
              assert.ok(ratio >= 4.5, `${glass} · ${layer}: ${ratio.toFixed(2)}:1`);
            }
          }
        }
      }
    });
  }
}

test('a pinned-dark subtree repeats the dark category inks', () => {
  for (const category of ['gp', 'quali', 'sprint', 'fl']) {
    const name = `--color-category-${category}-ink`;
    assert.equal(prop(themeBlock(INK_BLOCKS.pinned), name), prop(themeBlock(INK_BLOCKS.dark), name));
  }
});

// ── v2: the Home trial. Spec: docs/superpowers/specs/2026-12-10-liquid-glass-v2-design.md ──
// Blocks scoped to [data-glass-v2]. Unlike the v1 cases above, the backdrop goes through the whole
// filter chain, saturate() included. The v1 blocks keep the old model until the rollout: with
// saturate() modelled, v1 dark Clear fails (muted text over the red orb measures 4.0:1 on screen),
// and fixing v1's values is the rollout itself. Lens tiles (Tile `lens`) are verified by screenshot
// only: once the WebGL layer is ready it replaces the CSS tint and filter, so this model does not
// cover them; the one thing it can pin is LENS_TINT, below.
type Theme = 'dark' | 'light';
type Glass = 'clear' | 'frosted';
const v1Block = (theme: Theme, glass: Glass) => block(`:root[data-theme="${theme}"][data-glass="${glass}"]`);
const v2Block = (theme: Theme, glass: Glass) => block(`:root[data-theme="${theme}"][data-glass="${glass}"] [data-glass-v2] {`);
const maybe = (body: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(body)?.[1].trim();
/** A v2 value, or the v1 value for anything the v2 block leaves alone. */
const v2 = (theme: Theme, glass: Glass, name: string) =>
  maybe(v2Block(theme, glass), name) ?? prop(v1Block(theme, glass), name);
const V2_ORBS: Record<Theme, string> = {
  dark: ':root[data-theme="dark"] {',
  light: ':root[data-theme="light"]:has([data-glass-v2]) {',
};
const v2Backdrops = (theme: Theme): [string, Rgb][] => {
  const orbs = block(V2_ORBS[theme]);
  const canvas = THEMES[theme].canvas;
  return [['canvas', canvas], ...Object.entries(ORB_RGB[theme]).map(
    ([name, rgb]): [string, Rgb] => [`${name} orb`, over([...rgb, Number(prop(orbs, `--lf-orb-${name}`))], canvas)])];
};
/** Every surface text can sit on: the tint over each filtered backdrop, at rest, lit and hovered. */
const v2Surfaces = (theme: Theme, glass: Glass): [string, Rgb][] =>
  v2Backdrops(theme).flatMap(([where, field]) => {
    const tinted = over(parseRgba(v2(theme, glass, '--g-tint')), applyFilter(field, v2(theme, glass, '--g-blur')));
    return [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(v2(theme, glass, hi)), tinted))]
      .map((surface): [string, Rgb] => [where, surface]);
  });
const v2Holds = (ink: Rgb, theme: Theme, glass: Glass, what: string) => {
  for (const [where, surface] of v2Surfaces(theme, glass)) {
    const ratio = contrast(ink, surface);
    assert.ok(ratio >= 4.5, `${what} over the ${where} is ${ratio.toFixed(2)}:1`);
  }
};
const UNDER_THE_FILL = ['--g-rim', '--g-rim2', '--g-edge', '--g-pill-edge'];

for (const glass of ['clear', 'frosted'] as const) {
  test(`v2 dark · ${glass}: body, muted and category inks reach 4.5:1 with the filter chain modelled`, () => {
    v2Holds(THEMES.dark.inks.body, 'dark', glass, 'body ink');
    v2Holds(THEMES.dark.inks.muted, 'dark', glass, 'muted ink');
    for (const category of ['gp', 'quali', 'sprint', 'fl']) {
      const ink = hexRgb(prop(themeBlock(INK_BLOCKS.dark), `--color-category-${category}-ink`));
      v2Holds(ink, 'dark', glass, `${category} ink`);
    }
  });
  // The v1 rim is a border-box background layer: it lies under the whole translucent fill and
  // washes the tile white from two corners. v2 empties that layer and draws the rim as inset shadows.
  test(`v2 dark · ${glass}: nothing lies under the fill`, () => {
    for (const name of UNDER_THE_FILL) {
      assert.equal(parseRgba(v2('dark', glass, name))[3], 0, `${name} must be fully transparent`);
    }
    assert.ok(maybe(v2Block('dark', glass), '--g-rim-inset'), 'the rim moves to --g-rim-inset');
    assert.ok(parseRgba(v2('dark', glass, '--g-border'))[3] > 0, 'the hairline is --g-border');
  });
}

// Light v2. Dark text loses contrast over a stronger orb, so the scope carries its own darker
// shade of every coloured ink, and the stronger field applies only while a v2 surface is mounted.
const LIGHT_V2_INKS = [
  '--color-highlight-silver',
  '--color-category-gp-ink', '--color-category-quali-ink', '--color-category-sprint-ink', '--color-category-fl-ink',
  '--color-tone-success', '--color-tone-warning', '--color-tone-info', '--color-tone-danger',
  '--color-medal-gold', '--color-medal-silver', '--color-medal-bronze',
];
for (const glass of ['clear', 'frosted'] as const) {
  test(`v2 light · ${glass}: body and every scoped ink reach 4.5:1 with the filter chain modelled`, () => {
    v2Holds(THEMES.light.inks.body, 'light', glass, 'body ink');
    for (const token of LIGHT_V2_INKS) {
      v2Holds(hexRgb(prop(v2Block('light', glass), token)), 'light', glass, token);
    }
  });
  test(`v2 light · ${glass}: nothing lies under the fill`, () => {
    for (const name of UNDER_THE_FILL) {
      assert.equal(parseRgba(v2('light', glass, name))[3], 0, `${name} must be fully transparent`);
    }
    assert.ok(maybe(v2Block('light', glass), '--g-rim-inset'), 'the rim moves to --g-rim-inset');
  });
  // Home holds a pinned-dark stage (EasterEggOverlay). Under the light theme it must get the dark
  // v2 values, not the light ones it would inherit from the scope.
  test(`v2 pinned-dark subtree under light · ${glass} repeats the dark v2 block exactly`, () => {
    const decls = (body: string) => body.split(';').map(d => d.trim()).filter(Boolean);
    assert.deepEqual(
      decls(block(`:root[data-theme="light"][data-glass="${glass}"] [data-glass-v2] [data-theme="dark"]:not([data-toast]) {`)),
      decls(v2Block('dark', glass)),
    );
  });
  test(`v2 dark · ${glass}: red read text reaches 4.5:1`, () => {
    v2Holds(hexRgb(prop(v2Block('dark', glass), '--color-tone-danger')), 'dark', glass, '--color-tone-danger');
  });
}
test('the stronger light field is scoped to a mounted v2 surface, and v1 keeps its orbs', () => {
  assert.equal(prop(block(':root[data-theme="light"] {'), '--lf-orb-red'), '0.33');
  assert.equal(prop(block(V2_ORBS.light), '--lf-orb-red'), '0.50');
});

// The light screen measured medal gold #653E04 on a lens tile at 4.54:1 at a 0.36 tint and 4.47:1 at 0.35.
test('lens tiles keep the light tint the screen measured at 4.5:1', () => {
  assert.ok(LENS_TINT >= 0.36, `LENS_TINT is ${LENS_TINT}`);
});

// A pinned-dark subtree inside Home under the light theme inherits every custom property the light v2
// block sets and nothing overrides. Each one must be declared again by a pinned-dark block, or it leaks.
// --color-* is covered by theme.css's pinned [data-theme="dark"] block, which applies everywhere.
const declared = (body: string) =>
  body.replace(/\/\*[\s\S]*?\*\//g, '').split(';').map(d => d.slice(0, d.indexOf(':')).trim()).filter(Boolean);
for (const glass of ['clear', 'frosted'] as const) {
  test(`v2 light · ${glass}: a pinned-dark subtree redeclares every property the scope sets`, () => {
    const pinned = `:root[data-theme="light"][data-glass="${glass}"]`;
    const covered = new Set([
      ...declared(block(`${pinned} [data-glass-v2] [data-theme="dark"]:not([data-toast]) {`)),
      ...declared(block(`${pinned} [data-theme="dark"]:not([data-toast]) {`)),
      ...declared(themeBlock(INK_BLOCKS.pinned).slice(INK_BLOCKS.pinned.length)),
    ]);
    const leaks = declared(v2Block('light', glass)).filter(name => !covered.has(name));
    assert.deepEqual(leaks, [], `inherited by a pinned-dark subtree: ${leaks.join(', ')}`);
  });
}

// Tile's glow restates @utility glass's box-shadow inline. Outside the trial --g-glow is unset, so the
// two must be equal once the tail falls back; that equality is what keeps every glow tile v1 there.
test('Tile glow shadow is the glass utility box-shadow with --g-glow in front of --g-lift', () => {
  const tail = 'var(--g-glow, var(--g-lift))';
  assert.ok(GLOW_SHADOW.endsWith(tail), 'the glow replaces only the last layer');
  assert.equal(GLOW_SHADOW.replace(tail, 'var(--g-lift)'), prop(block('@utility glass {'), 'box-shadow'));
});

// The v2 rim and hairline reach a material only through these two reads. A utility that drops one
// would render v1 inside the scope and no contrast case would notice.
for (const [utility, border] of Object.entries({
  glass: 'var(--g-border',
  'glass-dense': 'var(--g-border',
  'glass-raised': 'var(--g-border',
  'glass-chrome': 'var(--g-border',
  'glass-pill': 'var(--g-pill-border',
})) {
  test(`@utility ${utility} reads the v2 hairline and rim`, () => {
    const body = block(`@utility ${utility} {`);
    assert.ok(prop(body, 'border').startsWith(`1px solid ${border}`), `border is ${prop(body, 'border')}`);
    assert.ok(prop(body, 'box-shadow').startsWith('var(--g-rim-inset, 0 0 #0000)'), `box-shadow is ${prop(body, 'box-shadow')}`);
  });
}

// ── Rollout batch 0. Spec: docs/superpowers/specs/2026-12-10-liquid-glass-v2-rollout-design.md ──
// Nested glass: a material inside a material samples its parent's painted surface (the backdrop
// root), not the page, so the inner filter chain runs on the parent surface. Sub-panels are `glass`;
// highlighted list rows are `glass-dense`.
// Inner: a sub-panel (glass), a lifted row (glass-dense), a tooltip (glass-raised), a pill or a chrome control.
const NESTED = (theme: Theme, glass: Glass | 'open') =>
  `:root[data-theme="${theme}"][data-glass="${glass}"] [data-glass-v2] :is(.glass, .glass-dense, .glass-raised) :is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome) {`;
const nestedBlur = (theme: Theme, glass: Glass) =>
  css.includes(NESTED(theme, glass)) ? prop(block(NESTED(theme, glass)), '--g-blur') : v2(theme, glass, '--g-blur');
// Pills and chrome take --g-tint, as glass does; a tooltip takes --g-tint-raised.
const v2NestedSurfaces = (theme: Theme, glass: Glass, inner: '--g-tint' | '--g-tint-dense' | '--g-tint-raised'): [string, Rgb][] =>
  v2Surfaces(theme, glass).flatMap(([where, parent]) => {
    const tinted = over(parseRgba(v2(theme, glass, inner)), applyFilter(parent, nestedBlur(theme, glass)));
    return [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(v2(theme, glass, hi)), tinted))]
      .map((surface): [string, Rgb] => [`${where}, inside a tile`, surface]);
  });
const v2NestedHolds = (ink: Rgb, theme: Theme, glass: Glass, what: string) => {
  for (const inner of ['--g-tint', '--g-tint-dense', '--g-tint-raised'] as const) {
    for (const [where, surface] of v2NestedSurfaces(theme, glass, inner)) {
      const ratio = contrast(ink, surface);
      assert.ok(ratio >= 4.5, `${what} on ${inner} over the ${where} is ${ratio.toFixed(2)}:1`);
    }
  }
};
for (const glass of ['clear', 'frosted'] as const) {
  test(`v2 dark · ${glass}: nested glass holds body, muted, category and red inks`, () => {
    v2NestedHolds(THEMES.dark.inks.body, 'dark', glass, 'body ink');
    v2NestedHolds(THEMES.dark.inks.muted, 'dark', glass, 'muted ink');
    for (const category of ['gp', 'quali', 'sprint', 'fl']) {
      v2NestedHolds(hexRgb(prop(themeBlock(INK_BLOCKS.dark), `--color-category-${category}-ink`)), 'dark', glass, `${category} ink`);
    }
    v2NestedHolds(hexRgb(prop(v2Block('dark', glass), '--color-tone-danger')), 'dark', glass, '--color-tone-danger');
  });
  test(`v2 light · ${glass}: nested glass holds body and every scoped ink`, () => {
    v2NestedHolds(THEMES.light.inks.body, 'light', glass, 'body ink');
    for (const token of LIGHT_V2_INKS) {
      v2NestedHolds(hexRgb(prop(v2Block('light', glass), token)), 'light', glass, token);
    }
  });
  // Dark pills share the tile hairline. Only light gives pills their own darker edge, because a pill
  // there sits on a card of the same white.
  test(`v2 dark · ${glass}: the pill hairline is the tile hairline`, () => {
    assert.equal(v2('dark', glass, '--g-pill-border'), v2('dark', glass, '--g-border'));
  });
}

test('the dark nested rule, Clear and its Open twin, covers every inner material', () => {
  for (const glass of ['clear', 'open'] as const) {
    // The Open twin heads the selector list, so a comma follows it where Clear has the brace.
    const selector = NESTED('dark', glass);
    assert.ok(css.includes(glass === 'open' ? selector.replace(/ \{$/, ',') : selector), `the dark ${glass} nested rule was renamed or narrowed`);
  }
});

test('declared() reads property names past a comment', () => {
  assert.deepEqual(declared('\n  /* why; with: punctuation */ --g-a: 1;\n  --g-b: rgba(0, 0, 0, 0);\n'), ['--g-a', '--g-b']);
});

// Banner tones inside the v2 scope: glass-raised with the tone's hue as a tint beneath the material,
// the way Tile paints a team accent. Title and message must hold over every orb.
for (const [tone, hue] of Object.entries(BANNER_TINT)) {
  for (const theme of ['dark', 'light'] as const) {
    for (const glass of ['clear', 'frosted'] as const) {
      test(`v2 ${theme} · ${glass}: ${tone} banner text reaches 4.5:1`, () => {
        const inks: [string, Rgb][] = theme === 'dark'
          ? [['body', THEMES.dark.inks.body], ['muted', THEMES.dark.inks.muted]]
          : [['body', THEMES.light.inks.body], ['muted', hexRgb(prop(v2Block('light', glass), '--color-highlight-silver'))]];
        for (const [where, field] of v2Backdrops(theme)) {
          const toned = over([...hexRgb(hue), BANNER_TINT_ALPHA], applyFilter(field, v2(theme, glass, '--g-blur')));
          const tinted = over(parseRgba(v2(theme, glass, '--g-tint-raised')), toned);
          for (const surface of [tinted, over(parseRgba(v2(theme, glass, '--g-hi')), tinted)]) {
            for (const [name, ink] of inks) {
              const ratio = contrast(ink, surface);
              assert.ok(ratio >= 4.5, `${name} ink over the ${where} is ${ratio.toFixed(2)}:1`);
            }
          }
        }
      });
    }
  }
}

// ── Open (spec: docs/superpowers/specs/2026-12-10-open-glass-mode-design.md) ──
// The glass that remains in Open takes the Clear values: every Clear-scoped selector lists its Open
// twin directly before it, so no colour is duplicated and the Clear selector reads as it always did.
test('every Clear-scoped selector has its Open twin in the same list', () => {
  // Up to the block's brace: the nested-glass selector has commas of its own inside :is().
  const clear = [...css.matchAll(/:root\[data-theme="(dark|light)"\]\[data-glass="clear"\][^{]*?(?=\s*\{)/g)].map(m => m[0]);
  assert.ok(clear.length >= 7, `found ${clear.length} Clear selectors`);
  for (const sel of clear) {
    const twin = sel.replace('[data-glass="clear"]', '[data-glass="open"]');
    assert.ok(css.includes(`${twin},\n${sel}`) || css.includes(`${twin}, ${sel}`), `missing Open twin before ${sel}`);
  }
});

// Inks read directly on the field in Open, so the field itself is held to 4.5:1 at every orb's peak.
// Dark tone and medal inks are oklch in theme.css; these are the exact Tailwind steps they name.
const OPEN_DARK_EXTRA: [string, Rgb][] = [
  ['tone-success (green-400)', hexRgb('#4ADE80')], ['tone-warning (amber-400)', hexRgb('#FBBF24')],
  ['tone-info (indigo-300)', hexRgb('#A5B4FC')], ['medal-gold (yellow-400)', hexRgb('#FACC15')],
  ['medal-silver (gray-300)', hexRgb('#D1D5DB')], ['medal-bronze (orange-400)', hexRgb('#FB923C')],
];
const openBackdrops = (theme: Theme): [string, Rgb][] => {
  const field = block(`:root[data-theme="${theme}"][data-glass="open"] {`);
  const canvas = THEMES[theme].canvas;
  return [['canvas', canvas], ...Object.entries(ORB_RGB[theme]).map(
    ([name, rgb]): [string, Rgb] => [`${name} orb`, over([...rgb, Number(prop(field, `--lf-orb-${name}`))], canvas)])];
};
const openInks = (theme: Theme): [string, Rgb][] => theme === 'dark'
  ? [['body', THEMES.dark.inks.body], ['muted', THEMES.dark.inks.muted],
     ...['gp', 'quali', 'sprint', 'fl'].map((c): [string, Rgb] => [`${c} ink`, hexRgb(prop(themeBlock(INK_BLOCKS.dark), `--color-category-${c}-ink`))]),
     ['tone-danger', hexRgb(prop(v2Block('dark', 'clear'), '--color-tone-danger'))], ...OPEN_DARK_EXTRA]
  : [['body', THEMES.light.inks.body], ...LIGHT_V2_INKS.map((t): [string, Rgb] => [t, hexRgb(prop(v2Block('light', 'clear'), t))])];
for (const theme of ['dark', 'light'] as const) {
  test(`open ${theme}: every ink reaches 4.5:1 directly on the softened field`, () => {
    for (const [where, field] of openBackdrops(theme)) {
      for (const [name, ink] of openInks(theme)) {
        const ratio = contrast(ink, field);
        assert.ok(ratio >= 4.5, `${name} on the ${where} is ${ratio.toFixed(2)}:1`);
      }
    }
  });
  test(`open ${theme}: the remaining glass (Clear values) holds every ink over the softened field`, () => {
    for (const [where, field] of openBackdrops(theme)) {
      // A lifted row inside a stripped tile gets the nested saturate(100%), but a lifted card on the page
      // itself (the P22 wall, the Gap Ladder) keeps 150%, the darker case, so the model keeps 150%.
      const tinted = over(parseRgba(v2(theme, 'clear', '--g-tint-dense')), applyFilter(field, v2(theme, 'clear', '--g-blur')));
      for (const surface of [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(v2(theme, 'clear', hi)), tinted))]) {
        for (const [name, ink] of openInks(theme)) {
          const ratio = contrast(ink, surface);
          assert.ok(ratio >= 4.5, `${name} on a lifted row over the ${where} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  });
  // The "01" in the LightField is a 2px stroke that text crosses once the tiles are gone.
  test(`open ${theme}: every ink reaches 4.5:1 where text crosses the watermark stroke`, () => {
    const stroke = parseRgba(prop(block(`:root[data-theme="${theme}"][data-glass="open"] .light-watermark {`), '-webkit-text-stroke-color'));
    for (const [where, field] of openBackdrops(theme)) {
      const drawn = over(stroke, field);
      for (const [name, ink] of openInks(theme)) {
        const ratio = contrast(ink, drawn);
        assert.ok(ratio >= 4.5, `${name} on the watermark stroke over the ${where} is ${ratio.toFixed(2)}:1`);
      }
    }
  });
}

test('open: a structural surface is stripped inside a converted page, keeping only an accent edge', () => {
  const body = block(':root[data-glass="open"] [data-glass-v2] .g-surface {');
  for (const decl of ['background: none !important', 'box-shadow: none !important', 'backdrop-filter: none !important',
    'border-top-color: transparent !important', 'border-right-color: transparent !important', 'border-bottom-color: transparent !important']) {
    assert.ok(body.includes(decl), `missing ${decl}`);
  }
  assert.ok(block(':root[data-glass="open"] [data-glass-v2] .g-surface:not(.border-l-4) {').includes('border-left-color: transparent !important'));
});

test('cascade guard: the light Open field stays after the v2 light field, which it ties with on specificity', () => {
  const open = css.indexOf(':root[data-theme="light"][data-glass="open"] {');
  const v2Light = css.indexOf(':root[data-theme="light"]:has([data-glass-v2]) {');
  assert.ok(open >= 0 && v2Light >= 0, 'a field selector was renamed, so this guard checks nothing');
  assert.ok(open > v2Light, 'the light Open field block moved above the v2 light field and no longer wins');
});

// The banner, nested and skeleton models measure v2 glass over the v2 field only. Open reuses them
// because its field is nowhere stronger than the v2 field.
test('open: the softened field is no stronger than the v2 field, orb by orb', () => {
  for (const theme of ['dark', 'light'] as const) {
    const open = block(`:root[data-theme="${theme}"][data-glass="open"] {`);
    const v2Field = block(V2_ORBS[theme]);
    for (const v of ['--lf-orb-red', '--lf-orb-blue', '--lf-orb-purple', '--lf-orb-yellow', '--lf-dot']) {
      assert.ok(Number(prop(open, v)) <= Number(prop(v2Field, v)), `${theme} ${v}: Open ${prop(open, v)} over v2 ${prop(v2Field, v)}`);
    }
  }
});

// OPEN_DARK_EXTRA hard-codes these dark inks because theme.css writes them in oklch. Pin each to the
// Tailwind step theme.css says it is, so a change there fails here instead of slipping past the model.
test('the dark inks the Open model hard-codes are still the steps theme.css names', () => {
  for (const [token, step] of [['tone-success', 'green-400'], ['tone-warning', 'amber-400'], ['tone-info', 'indigo-300'],
    ['medal-gold', 'yellow-400'], ['medal-silver', 'gray-300'], ['medal-bronze', 'orange-400']]) {
    assert.match(themeCss, new RegExp(`--color-${token}:[^\\n]*exactly ${step}\\b`), `--color-${token} no longer names ${step}`);
  }
});

// An unconverted page in Open keeps its v1 tiles, which take the Clear values, over the global Open
// field. In light that field is stronger than the v1 field it replaces (blue 0.34 against 0.26).
test('open light: v1 Clear glass on an unconverted page holds every v1 ink over the Open field', () => {
  const body = block(':root[data-theme="light"][data-glass="clear"]');
  const bright = Number(/brightness\(([\d.]+)\)/.exec(prop(body, '--g-blur'))?.[1] ?? 1);
  const inks: [string, Rgb][] = [...Object.entries(THEMES.light.inks),
    ...['gp', 'quali', 'sprint', 'fl'].map((c): [string, Rgb] => [`${c} ink`, hexRgb(prop(themeBlock(INK_BLOCKS.light), `--color-category-${c}-ink`))])];
  for (const [where, field] of openBackdrops('light')) {
    for (const layer of ['--g-tint', '--g-tint-dense', '--g-tint-raised']) {
      const tinted = over(parseRgba(prop(body, layer)), brighten(field, bright));
      for (const surface of [tinted, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(prop(body, hi)), tinted))]) {
        for (const [name, ink] of inks) {
          const ratio = contrast(ink, surface);
          assert.ok(ratio >= 4.5, `${name} on v1 ${layer} over the Open ${where} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  }
});

// Alerts (rollout batch 5, alertTone in tokens.ts): the tone's hue as the edge and as a tint beneath the material.
// Nested in a tile, a modal or a sheet an alert is glass at ALERT_TINT_ALPHA over its parent's surface; on the page it
// is glass-raised at BANNER_TINT_ALPHA, as a Banner is, and a Banner keeps that tint inside a tile or a modal. Alert
// text is body, muted or the tone's own ink. Dark tone inks other than danger are the steps OPEN_DARK_EXTRA pins.
const alertInks = (theme: Theme, glass: Glass, tone: string): [string, Rgb][] => theme === 'dark'
  ? [['body', THEMES.dark.inks.body], ['muted', THEMES.dark.inks.muted],
     [`tone-${tone}`, tone === 'danger' ? hexRgb(prop(v2Block('dark', glass), '--color-tone-danger'))
       : OPEN_DARK_EXTRA.find(([name]) => name.startsWith(`tone-${tone} `))![1]]]
  : [['body', THEMES.light.inks.body], ['muted', hexRgb(prop(v2Block('light', glass), '--color-highlight-silver'))],
     [`tone-${tone}`, hexRgb(prop(v2Block('light', glass), `--color-tone-${tone}`))]];
for (const [tone, hue] of Object.entries(BANNER_TINT)) {
  for (const theme of ['dark', 'light'] as const) {
    for (const glass of ['clear', 'frosted'] as const) {
      test(`v2 ${theme} · ${glass}: a ${tone} alert holds body, muted and its tone ink, nested and on the page`, () => {
        const inks = alertInks(theme, glass, tone);
        const holds = (surface: Rgb, where: string) => {
          for (const s of [surface, over(parseRgba(v2(theme, glass, '--g-hi')), surface)]) {
            for (const [name, ink] of inks) {
              const ratio = contrast(ink, s);
              assert.ok(ratio >= 4.5, `${name} ink on ${where} is ${ratio.toFixed(2)}:1`);
            }
          }
        };
        for (const [where, field] of v2Backdrops(theme)) {
          for (const parent of ['--g-tint', '--g-tint-raised'] as const) {
            const under = applyFilter(over(parseRgba(v2(theme, glass, parent)), applyFilter(field, v2(theme, glass, '--g-blur'))),
              nestedBlur(theme, glass));
            holds(over(parseRgba(v2(theme, glass, '--g-tint')), over([...hexRgb(hue), ALERT_TINT_ALPHA], under)),
              `an alert nested in ${parent} over the ${where}`);
            holds(over(parseRgba(v2(theme, glass, '--g-tint-raised')), over([...hexRgb(hue), BANNER_TINT_ALPHA], under)),
              `a Banner nested in ${parent} over the ${where}`);
          }
          const onPage = over([...hexRgb(hue), BANNER_TINT_ALPHA], applyFilter(field, v2(theme, glass, '--g-blur')));
          holds(over(parseRgba(v2(theme, glass, '--g-tint-raised')), onPage), `an alert on the page over the ${where}`);
        }
      });
    }
  }
}
