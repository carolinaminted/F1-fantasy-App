import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRgba, over, brighten, contrast, type Rgb } from './contrast.ts';

/**
 * Worst case for legibility: text on a material sitting over the Rosso orb's peak. The model is
 * canvas, then the orb at its peak opacity, then backdrop brightness(), then the tint, then
 * (optionally) the white highlight. Saturate() and blur are ignored: blur only lowers the peak,
 * and saturating a near-pure red barely moves its luminance. The ink values are the theme.css tokens.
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

for (const theme of ['dark', 'light'] as const) {
  const orb = Number(prop(block(`:root[data-theme="${theme}"] {`), '--lf-orb-red'));
  for (const glass of ['clear', 'frosted'] as const) {
    const body = block(`:root[data-theme="${theme}"][data-glass="${glass}"]`);
    const bright = Number(/brightness\(([\d.]+)\)/.exec(prop(body, '--g-blur'))?.[1] ?? 1);
    for (const layer of ['--g-tint', '--g-tint-dense', '--g-tint-raised']) {
      test(`${theme} · ${glass} · ${layer}: text reaches 4.5:1 over the red orb`, () => {
        const backdrop = brighten(over([...RED, orb], THEMES[theme].canvas), bright);
        const tinted = over(parseRgba(prop(body, layer)), backdrop);
        const lit = over(parseRgba(prop(body, '--g-hi')), tinted);
        for (const [name, ink] of Object.entries(THEMES[theme].inks)) {
          const worst = Math.min(contrast(ink, tinted), contrast(ink, lit));
          assert.ok(worst >= 4.5, `${name} ink is ${worst.toFixed(2)}:1`);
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
// without the rim highlight (hover included). Orb colours are the category colours, which are
// Tailwind steps on dark and literals on light; they are copied here as hex.
const themeCss = readFileSync(new URL('../styles/theme.css', import.meta.url), 'utf8');
const themeBlock = (opener: string): string => {
  const start = themeCss.indexOf(opener);
  assert.notEqual(start, -1, `missing theme.css block ${opener}`);
  return themeCss.slice(start, themeCss.indexOf('}', start));
};
const INK_BLOCKS = { dark: '@theme {', light: ':root[data-theme="light"] {', pinned: '\n[data-theme="dark"] {' };
const ORB_COLOURS: Record<'dark' | 'light', Record<string, Rgb>> = {
  dark:  { red: RED, blue: [59, 130, 246], purple: [168, 85, 247], yellow: [234, 179, 8] },
  light: { red: RED, blue: [37, 99, 235],  purple: [147, 51, 234], yellow: [161, 98, 7] },
};
const hexRgb = (h: string): Rgb => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as Rgb;

for (const theme of ['dark', 'light'] as const) {
  const orbs = block(`:root[data-theme="${theme}"] {`);
  const canvas = THEMES[theme].canvas;
  const backdrops: Rgb[] = [canvas, ...Object.entries(ORB_COLOURS[theme]).map(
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
