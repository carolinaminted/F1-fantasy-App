import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRgba, over, applyFilter, contrast, type Rgb } from './contrast.ts';
import { LENS_TINT } from '../components/ui/lens.ts';
import { GLOW_SHADOW, BANNER_TINT, BANNER_TINT_ALPHA, ALERT_TINT_ALPHA } from '../components/ui/tokens.ts';

/**
 * Worst case for legibility: text on a material over the bare canvas or over any orb's peak. The
 * backdrop goes through the material's whole filter chain (saturate() and brightness(); blur is
 * ignored because it only lowers a peak), then the tint, then the white highlight at rest or
 * hovered, then the top sheen. The inks are theme.css's tokens. Lens tiles are verified by
 * screenshot: once the WebGL layer is ready it replaces the CSS tint and filter, so this model does
 * not cover them; the one thing it can pin is LENS_TINT, below.
 */
const css = readFileSync(new URL('../styles/glass.css', import.meta.url), 'utf8');
const themeCss = readFileSync(new URL('../styles/theme.css', import.meta.url), 'utf8');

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
const themeBlock = (opener: string): string => {
  const start = themeCss.indexOf(opener);
  assert.notEqual(start, -1, `missing theme.css block ${opener}`);
  return themeCss.slice(start, themeCss.indexOf('}', start));
};
const hexRgb = (h: string): Rgb => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as Rgb;

type Theme = 'dark' | 'light';
type Glass = 'clear' | 'frosted';
const THEMES = ['dark', 'light'] as const;
const GLASSES = ['clear', 'frosted'] as const;

// The dark tokens are split across theme.css's two @theme blocks; the light ones are one block.
const INK_BLOCKS = { dark: '@theme {', darkStatic: '@theme static {', light: ':root[data-theme="light"] {', pinned: '\n[data-theme="dark"] {' };
const darkToken = (name: string): string =>
  new RegExp(`${name}:\\s*([^;]+);`).exec(themeBlock(INK_BLOCKS.dark))?.[1].trim() ?? prop(themeBlock(INK_BLOCKS.darkStatic), name);
const CANVAS: Record<Theme, Rgb> = { dark: hexRgb(darkToken('--color-carbon-black')), light: hexRgb(prop(themeBlock(INK_BLOCKS.light), '--color-carbon-black')) };
const CATEGORY_INKS = ['gp', 'quali', 'sprint', 'fl'].map(c => `--color-category-${c}-ink`);
// Light carries a darker shade of every coloured ink; dark tone and medal inks are oklch, so the
// Open model pins them by name (OPEN_DARK_EXTRA).
const LIGHT_INKS = [
  '--color-highlight-silver', ...CATEGORY_INKS,
  '--color-tone-success', '--color-tone-warning', '--color-tone-info', '--color-tone-danger',
  '--color-medal-gold', '--color-medal-silver', '--color-medal-bronze',
];
/** Every read ink a material must hold: body, muted, and the coloured inks that are literal hexes. */
const INKS: Record<Theme, [string, Rgb][]> = {
  dark: [['body', hexRgb(darkToken('--color-pure-white'))], ['muted', hexRgb(darkToken('--color-highlight-silver'))],
    ...CATEGORY_INKS.map((t): [string, Rgb] => [t, hexRgb(darkToken(t))]),
    ['--color-tone-danger', hexRgb(darkToken('--color-tone-danger'))]],
  light: [['body', hexRgb(prop(themeBlock(INK_BLOCKS.light), '--color-pure-white'))],
    ...LIGHT_INKS.map((t): [string, Rgb] => [t, hexRgb(prop(themeBlock(INK_BLOCKS.light), t))])],
};
const muted = (theme: Theme): Rgb => INKS[theme].find(([n]) => n === (theme === 'dark' ? 'muted' : '--color-highlight-silver'))![1];
const toneInk = (theme: Theme, tone: string): Rgb => theme === 'light' || tone === 'danger'
  ? INKS[theme].find(([n]) => n === `--color-tone-${tone}`)![1]
  : OPEN_DARK_EXTRA.find(([n]) => n.startsWith(`tone-${tone} `))![1];

// Every orb, not only the red one: in dark Clear the blue orb under a hovered tile's highlight was
// once the worst case for silver.
const RED: Rgb = [218, 41, 28];
const ORB_RGB: Record<Theme, Record<string, Rgb>> = {
  dark:  { red: RED, blue: [59, 130, 246], purple: [168, 85, 247], yellow: [234, 179, 8] },
  light: { red: RED, blue: [37, 99, 235],  purple: [147, 51, 234], yellow: [161, 98, 7] },
};
const fieldBackdrops = (theme: Theme, field: string): [string, Rgb][] =>
  [['canvas', CANVAS[theme]], ...Object.entries(ORB_RGB[theme]).map(
    ([name, rgb]): [string, Rgb] => [`${name} orb`, over([...rgb, Number(prop(field, `--lf-orb-${name}`))], CANVAS[theme])])];
const backdrops = (theme: Theme) => fieldBackdrops(theme, block(`:root[data-theme="${theme}"] {`));

const glassBlock = (theme: Theme, glass: Glass) => block(`:root[data-theme="${theme}"][data-glass="${glass}"]`);
const g = (theme: Theme, glass: Glass, name: string) => prop(glassBlock(theme, glass), name);
/** A fill with what can lie over it: nothing, the highlight at rest or hovered, each with and without the top sheen. */
const lit = (theme: Theme, glass: Glass, fill: Rgb): Rgb[] =>
  [fill, ...['--g-hi', '--g-hi-hover'].map(hi => over(parseRgba(g(theme, glass, hi)), fill))]
    .flatMap(s => [s, over(parseRgba(g(theme, glass, '--g-sheen')), s)]);
type Layer = '--g-tint' | '--g-tint-dense' | '--g-tint-raised';
const LAYERS: Layer[] = ['--g-tint', '--g-tint-dense', '--g-tint-raised'];
/** Every surface text can sit on: a material's tint over each filtered backdrop, lit. */
const surfaces = (theme: Theme, glass: Glass, layer: Layer = '--g-tint'): [string, Rgb][] =>
  backdrops(theme).flatMap(([where, field]) =>
    lit(theme, glass, over(parseRgba(g(theme, glass, layer)), applyFilter(field, g(theme, glass, '--g-blur'))))
      .map((s): [string, Rgb] => [where, s]));
const holds = (ink: Rgb, list: [string, Rgb][], what: string) => {
  for (const [where, s] of list) {
    const ratio = contrast(ink, s);
    assert.ok(ratio >= 4.5, `${what} over the ${where} is ${ratio.toFixed(2)}:1`);
  }
};

for (const theme of THEMES) {
  for (const glass of GLASSES) {
    for (const layer of LAYERS) {
      test(`${theme} · ${glass} · ${layer}: every read ink reaches 4.5:1, highlight and sheen included`, () => {
        for (const [name, ink] of INKS[theme]) holds(ink, surfaces(theme, glass, layer), name);
      });
    }
  }
}

// The rim is drawn on the edge (--g-border, --g-rim-inset). The border-box layer still in every
// utility's recipe lies under the whole translucent fill, so anything it paints washes the tile.
const UNDER_THE_FILL = ['--g-rim', '--g-rim2', '--g-edge', '--g-pill-edge', '--g-spec'];
for (const theme of THEMES) {
  for (const glass of GLASSES) {
    test(`${theme} · ${glass}: nothing lies under the fill, and the rim is on the edge`, () => {
      for (const name of UNDER_THE_FILL) {
        assert.equal(parseRgba(g(theme, glass, name))[3], 0, `${name} must be fully transparent`);
      }
      assert.ok(g(theme, glass, '--g-rim-inset'), 'the rim is --g-rim-inset');
      assert.ok(parseRgba(g(theme, glass, '--g-border'))[3] > 0, 'the hairline is --g-border');
    });
  }
}

// Toasts are pinned dark in both themes, so their fill is fixed per tone rather than read from
// the theme blocks. White ink must hold over either canvas, under the CSS fill or the WebGL tint.
for (const tone of ['success', 'error', 'info'] as const) {
  const body = block(`[data-toast="${tone}"]`);
  for (const theme of THEMES) {
    test(`toast ${tone} over ${theme}: white text reaches 4.5:1 over the red orb`, () => {
      const orb = Number(prop(block(`:root[data-theme="${theme}"] {`), '--lf-orb-red'));
      for (const backdrop of [CANVAS[theme], over([...RED, orb], CANVAS[theme])]) {
        const ratio = contrast([255, 255, 255], over(parseRgba(prop(body, '--g-fill')), backdrop));
        assert.ok(ratio >= 4.5, `${ratio.toFixed(2)}:1`);
      }
    });
  }
}

// The carbon card (AuthScreen) is opaque and pinned dark, so the page behind it never reaches its
// text: the worst case is the lightest tow under both coat layers, and a field's fill over that tow.
test('carbon card: every dark read ink and the tone inks reach 4.5:1 on the lightest tow, and in its fields', () => {
  const body = block('@utility glass-carbon {');
  const tows = ['--carbon-base', '--carbon-tow-lo', '--carbon-tow-hi', '--carbon-weft', '--carbon-warp-a', '--carbon-warp-b', '--carbon-warp-hi']
    .map(name => hexRgb(prop(body, name)));
  const lightest = tows.reduce((a, b) => (contrast(b, [0, 0, 0]) > contrast(a, [0, 0, 0]) ? b : a));
  const face = over(parseRgba(prop(body, '--carbon-gloss')), over(parseRgba(prop(body, '--carbon-band')), lightest));
  const field = over(parseRgba(prop(block('.glass-carbon .glass-pill {'), '--g-fill')), lightest);
  const inks: [string, Rgb][] = [...INKS.dark, ...(['success', 'warning'] as const).map((t): [string, Rgb] => [`tone-${t}`, toneInk('dark', t)])];
  for (const [name, ink] of inks) holds(ink, [['carbon face', face], ['carbon field', field]], name);
});

// A pinned-dark subtree (RedFlagScreen, EasterEgg) under the light theme repeats the dark blocks;
// if a copy drifts, its glass stops matching what the dark cases above measured.
const decls = (body: string) => body.split(';').map(d => d.trim()).filter(Boolean);
const declared = (body: string) =>
  body.replace(/\/\*[\s\S]*?\*\//g, '').split(';').map(d => d.slice(0, d.indexOf(':')).trim()).filter(Boolean);
for (const glass of GLASSES) {
  const pinned = `:root[data-theme="light"][data-glass="${glass}"] [data-theme="dark"]:not([data-toast]) {`;
  test(`pinned-dark subtree under light · ${glass} repeats the dark block exactly`, () => {
    assert.deepEqual(decls(block(pinned)), decls(glassBlock('dark', glass)));
  });
  // Every custom property the light block sets reaches a pinned-dark subtree unless a pinned block
  // declares it again. --color-* is theme.css's pinned block's.
  test(`light · ${glass}: a pinned-dark subtree redeclares every property the light block sets`, () => {
    const covered = new Set([...declared(block(pinned)), ...declared(themeBlock(INK_BLOCKS.pinned).slice(INK_BLOCKS.pinned.length))]);
    const leaks = declared(glassBlock('light', glass)).filter(name => !covered.has(name));
    assert.deepEqual(leaks, [], `inherited by a pinned-dark subtree: ${leaks.join(', ')}`);
  });
}
test('a pinned-dark subtree repeats the dark read inks', () => {
  for (const name of ['--color-highlight-silver', ...CATEGORY_INKS, '--color-tone-danger']) {
    assert.equal(prop(themeBlock(INK_BLOCKS.pinned), name), darkToken(name), name);
  }
});
test('declared() reads property names past a comment', () => {
  assert.deepEqual(declared('\n  /* why; with: punctuation */ --g-a: 1;\n  --g-b: rgba(0, 0, 0, 0);\n'), ['--g-a', '--g-b']);
});

// The light screen measured medal gold #653E04 on a lens tile at 4.54:1 at a 0.36 tint and 4.47:1 at 0.35.
test('lens tiles keep the light tint the screen measured at 4.5:1', () => {
  assert.ok(LENS_TINT >= 0.36, `LENS_TINT is ${LENS_TINT}`);
});

// Tile's glow restates @utility glass's box-shadow inline, with --g-glow where the lift would be.
test('Tile glow shadow is the glass utility box-shadow with --g-glow in front of --g-lift', () => {
  const tail = 'var(--g-glow, var(--g-lift))';
  assert.ok(GLOW_SHADOW.endsWith(tail), 'the glow replaces only the last layer');
  assert.equal(GLOW_SHADOW.replace(tail, 'var(--g-lift)'), prop(block('@utility glass {'), 'box-shadow'));
  assert.match(css, /^:root \{\n {2}--g-glow: /m, '--g-glow is declared on :root, so every glow tile renders it');
});

// The rim and hairline reach a material only through these two reads.
for (const [utility, border] of Object.entries({
  glass: 'var(--g-border',
  'glass-dense': 'var(--g-border',
  'glass-raised': 'var(--g-border',
  'glass-chrome': 'var(--g-border',
  'glass-pill': 'var(--g-pill-border',
})) {
  test(`@utility ${utility} reads the hairline and rim`, () => {
    const body = block(`@utility ${utility} {`);
    assert.ok(prop(body, 'border').startsWith(`1px solid ${border}`), `border is ${prop(body, 'border')}`);
    assert.ok(prop(body, 'box-shadow').startsWith('var(--g-rim-inset, 0 0 #0000)'), `box-shadow is ${prop(body, 'box-shadow')}`);
  });
}

// Nested glass: a material inside a material samples its parent's painted surface (the backdrop
// root), not the page, so the inner filter chain runs on the parent surface. Inner: a sub-panel
// (glass), a lifted row (glass-dense), a tooltip (glass-raised), a pill or a chrome control.
const NESTED = (glass: 'clear' | 'open') =>
  `:root[data-theme="dark"][data-glass="${glass}"] :is(.glass, .glass-dense, .glass-raised, .glass-chrome) :is(.glass, .glass-dense, .glass-raised, .glass-pill, .glass-chrome) {`;
const nestedBlur = (theme: Theme, glass: Glass) =>
  theme === 'dark' && glass === 'clear' ? prop(block(NESTED('clear')), '--g-blur') : g(theme, glass, '--g-blur');
// The parent is any of the three tints at the same filter: glass-chrome and glass-pill take --g-tint.
const nestedSurfaces = (theme: Theme, glass: Glass, inner: Layer): [string, Rgb][] =>
  surfaces(theme, glass).flatMap(([where, parent]) =>
    lit(theme, glass, over(parseRgba(g(theme, glass, inner)), applyFilter(parent, nestedBlur(theme, glass))))
      .map((s): [string, Rgb] => [`${where}, inside a tile`, s]));
for (const theme of THEMES) {
  for (const glass of GLASSES) {
    test(`${theme} · ${glass}: nested glass holds every read ink`, () => {
      for (const inner of LAYERS) {
        for (const [name, ink] of INKS[theme]) holds(ink, nestedSurfaces(theme, glass, inner), `${name} on ${inner}`);
      }
    });
  }
}
for (const glass of GLASSES) {
  // Dark pills share the tile hairline. Only light gives pills their own darker edge, because a pill
  // there sits on a card of the same white.
  test(`dark · ${glass}: the pill hairline is the tile hairline`, () => {
    assert.equal(g('dark', glass, '--g-pill-border'), g('dark', glass, '--g-border'));
  });
}
// The chrome is fixed over the page, so where a tile scrolls under it, it samples that tile's painted surface: the tile's
// saturate() once, then the chrome's own. The header over a tile on the red orb measured 4.33:1 for muted ink at 150%.
const CHROME = (glass: 'clear' | 'open') => `:root[data-theme="dark"][data-glass="${glass}"] .glass-chrome`;
const chromeBlur = (theme: Theme, glass: Glass) =>
  theme === 'dark' && glass === 'clear' ? prop(block(`${CHROME('clear')} {`), '--g-blur') : g(theme, glass, '--g-blur');
for (const theme of THEMES) {
  for (const glass of GLASSES) {
    test(`${theme} · ${glass}: the chrome over a tile holds every read ink`, () => {
      for (const tile of LAYERS) {
        const list = surfaces(theme, glass, tile).flatMap(([where, under]) =>
          lit(theme, glass, over(parseRgba(g(theme, glass, '--g-tint')), applyFilter(under, chromeBlur(theme, glass))))
            .map((s): [string, Rgb] => [`${where}, under a ${tile} tile`, s]));
        for (const [name, ink] of INKS[theme]) holds(ink, list, `${name} on the chrome`);
      }
    });
  }
}
test('the dark nested rule, Clear and its Open twin, takes the chrome as a parent and covers every inner material', () => {
  // The Open twin heads the selector list, so a comma follows it where Clear has the brace.
  assert.ok(css.includes(NESTED('open').replace(/ \{$/, ',')), 'the dark Open nested rule was renamed or narrowed');
  assert.ok(css.includes(NESTED('clear')), 'the dark Clear nested rule was renamed or narrowed');
});

// Banner tones: glass-raised with the tone's hue as a tint beneath the material, the way Tile
// paints a team accent. Title and message must hold over every orb.
for (const [tone, hue] of Object.entries(BANNER_TINT)) {
  for (const theme of THEMES) {
    for (const glass of GLASSES) {
      test(`${theme} · ${glass}: ${tone} banner text reaches 4.5:1`, () => {
        for (const [where, field] of backdrops(theme)) {
          const toned = over([...hexRgb(hue), BANNER_TINT_ALPHA], applyFilter(field, g(theme, glass, '--g-blur')));
          const list = lit(theme, glass, over(parseRgba(g(theme, glass, '--g-tint-raised')), toned)).map((s): [string, Rgb] => [where, s]);
          holds(INKS[theme][0][1], list, 'body ink');
          holds(muted(theme), list, 'muted ink');
        }
      });
    }
  }
}

// Alerts (alertTone in tokens.ts): the tone's hue as the edge and as a tint beneath the material.
// Nested in a tile, a modal or a sheet an alert is glass at ALERT_TINT_ALPHA over its parent's surface; on the page it
// is glass-raised at BANNER_TINT_ALPHA, as a Banner is, and a Banner keeps that tint inside a tile or a modal. Alert
// text is body, muted or the tone's own ink.
for (const [tone, hue] of Object.entries(BANNER_TINT)) {
  for (const theme of THEMES) {
    for (const glass of GLASSES) {
      test(`${theme} · ${glass}: a ${tone} alert holds body, muted and its tone ink, nested and on the page`, () => {
        const inks: [string, Rgb][] = [['body', INKS[theme][0][1]], ['muted', muted(theme)], [`tone-${tone}`, toneInk(theme, tone)]];
        const check = (fill: Rgb, where: string) => {
          for (const [name, ink] of inks) holds(ink, lit(theme, glass, fill).map((s): [string, Rgb] => [where, s]), `${name} ink`);
        };
        for (const [where, field] of backdrops(theme)) {
          for (const parent of ['--g-tint', '--g-tint-raised'] as const) {
            const under = applyFilter(over(parseRgba(g(theme, glass, parent)), applyFilter(field, g(theme, glass, '--g-blur'))),
              nestedBlur(theme, glass));
            check(over(parseRgba(g(theme, glass, '--g-tint')), over([...hexRgb(hue), ALERT_TINT_ALPHA], under)),
              `an alert nested in ${parent} over the ${where}`);
            check(over(parseRgba(g(theme, glass, '--g-tint-raised')), over([...hexRgb(hue), BANNER_TINT_ALPHA], under)),
              `a Banner nested in ${parent} over the ${where}`);
          }
          const onPage = over([...hexRgb(hue), BANNER_TINT_ALPHA], applyFilter(field, g(theme, glass, '--g-blur')));
          check(over(parseRgba(g(theme, glass, '--g-tint-raised')), onPage), `an alert on the page over the ${where}`);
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
  assert.ok(clear.length >= 4, `found ${clear.length} Clear selectors`);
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
const openBackdrops = (theme: Theme) => fieldBackdrops(theme, block(`:root[data-theme="${theme}"][data-glass="open"] {`));
const openInks = (theme: Theme): [string, Rgb][] => theme === 'dark' ? [...INKS.dark, ...OPEN_DARK_EXTRA] : INKS.light;
for (const theme of THEMES) {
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
      const fill = over(parseRgba(g(theme, 'clear', '--g-tint-dense')), applyFilter(field, g(theme, 'clear', '--g-blur')));
      for (const [name, ink] of openInks(theme)) {
        holds(ink, lit(theme, 'clear', fill).map((s): [string, Rgb] => [where, s]), `${name} on a lifted row`);
      }
    }
  });
  // The LightField's position and year are a 2px outline that text crosses once the tiles are gone.
  test(`open ${theme}: every ink reaches 4.5:1 where text crosses the watermark stroke`, () => {
    const stroke = parseRgba(prop(block(`:root[data-theme="${theme}"][data-glass="open"] .light-watermark {`), 'color'));
    for (const [where, field] of openBackdrops(theme)) {
      for (const [name, ink] of openInks(theme)) {
        const ratio = contrast(ink, over(stroke, field));
        assert.ok(ratio >= 4.5, `${name} on the watermark stroke over the ${where} is ${ratio.toFixed(2)}:1`);
      }
    }
  });
}

// The year line is the one tested above only because it inherits the watermark's outline colour.
test('the watermark year inherits the outline colour the Open-mode alphas are tuned for', () => {
  for (const rule of css.match(/[^{}]*\.light-watermark-[^{]*\{[^}]*\}/g) ?? []) {
    assert.doesNotMatch(rule, /stroke|color/, `a watermark line sets its own ink: ${rule.trim()}`);
  }
});

test('open: a structural surface is stripped, keeping only an accent edge', () => {
  const body = block(':root[data-glass="open"] .g-surface {');
  for (const decl of ['background: none !important', 'box-shadow: none !important', 'backdrop-filter: none !important',
    'border-top-color: transparent !important', 'border-right-color: transparent !important', 'border-bottom-color: transparent !important']) {
    assert.ok(body.includes(decl), `missing ${decl}`);
  }
  assert.ok(block(':root[data-glass="open"] .g-surface:not(.border-l-4) {').includes('border-left-color: transparent !important'));
});

// The banner, nested and alert models measure glass over the theme's field only. Open reuses them
// because its field is nowhere stronger.
test('open: the softened field is no stronger than the theme field, orb by orb', () => {
  for (const theme of THEMES) {
    const open = block(`:root[data-theme="${theme}"][data-glass="open"] {`);
    const field = block(`:root[data-theme="${theme}"] {`);
    for (const v of ['--lf-orb-red', '--lf-orb-blue', '--lf-orb-purple', '--lf-orb-yellow', '--lf-dot']) {
      assert.ok(Number(prop(open, v)) <= Number(prop(field, v)), `${theme} ${v}: Open ${prop(open, v)} over ${prop(field, v)}`);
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
