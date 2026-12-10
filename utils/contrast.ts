/** Just enough colour maths to hold the glass materials to WCAG contrast. */
export type Rgb = [number, number, number];
export type Rgba = [number, number, number, number];

export function parseRgba(s: string): Rgba {
  const t = s.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(t);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const fn = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(t);
  if (!fn) throw new Error(`Unparseable colour: ${s}`);
  return [Number(fn[1]), Number(fn[2]), Number(fn[3]), fn[4] === undefined ? 1 : Number(fn[4])];
}

export const over = ([r, g, b, a]: Rgba, [R, G, B]: Rgb): Rgb =>
  [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)];

export const brighten = ([r, g, b]: Rgb, k: number): Rgb =>
  [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)];

const clamp = (v: number) => Math.max(0, Math.min(255, v));

/** CSS saturate(): the filter's own matrix, applied to sRGB values as a browser does. */
export const saturate = ([r, g, b]: Rgb, s: number): Rgb => [
  clamp((0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b),
  clamp((0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b),
  clamp((0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b),
];

/** A backdrop-filter value, applied in the order it is written. blur() is skipped: it only lowers a peak. */
export const applyFilter = (rgb: Rgb, filter: string): Rgb => {
  let out = rgb;
  for (const [, fn, arg] of filter.matchAll(/(saturate|brightness)\(([\d.]+%?)\)/g)) {
    const k = arg.endsWith('%') ? Number(arg.slice(0, -1)) / 100 : Number(arg);
    out = fn === 'saturate' ? saturate(out, k) : brighten(out, k);
  }
  return out;
};

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export const luminance = ([r, g, b]: Rgb): number =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

export const contrast = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
