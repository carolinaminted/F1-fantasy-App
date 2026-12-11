import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Apart from glassSweep.test.ts so a one-line node command can print the current hits.

export const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'liquid-glass' ? [] : walk(p);
    return /\.(tsx?|jsx?)$/.test(name) ? [p] : [];
  });

export const sweptFiles = (root: string): string[] =>
  [...walk(join(root, 'components')), join(root, 'App.tsx')].map(p => relative(root, p));

// The OS paints a native <option> popup; a `glass:solid` note marks a deliberate solid surface.
export const exemptLine = (lines: string[], i: number): boolean =>
  lines[i].includes('<option') || `${lines[i - 1] ?? ''}${lines[i]}`.includes('glass:solid');

// A fill from a class looks the same in Clear and Frosted, and on a glass element it loses to the
// material's background shorthand, which Tailwind emits later.
export const WIDE = /(?<![\w-])bg-(?:black\/|white\/|pure-white\/|elev-|\[#|\[(?:rgba?|hsla?|color-mix)\(|[a-z]+-900\/)/;

// Solid on purpose (DESIGN.md, Depth). These never leave.
export const PERMANENT_FILES: Readonly<Record<string, string>> = {
  'components/RedFlagScreen.tsx': 'pinned-dark stage',
  'components/EasterEgg.tsx': 'pinned-dark stage',
  'components/ui/LightField.tsx': 'the canvas',
  'components/Toast.tsx': 'pinned-dark tone fills',
};

// Documented tints (DESIGN.md, Semantic Tones). Team tints are inline withAlpha() styles and never match.
export const PERMANENT_LINES: readonly (readonly [file: string, substring: string])[] = [
  ['components/ui/tokens.ts', "neutral: { text: 'text-highlight-silver'"],
  ['components/ui/Meter.tsx', 'w-full rounded-full bg-pure-white/10 overflow-hidden'],
  // A badge on the solid red CTA, not on glass.
  ['components/ExecutiveDashboardView.tsx', 'rounded bg-black/40 px-1.5 py-0.5'],
  // The Gap Ladder's heat scale: the close-gap chip tone, the connector line and the legend dots are data.
  ['components/showcase/GapLadder.tsx', "? 'text-pure-white border-pure-white/25 bg-pure-white/5'"],
  ['components/showcase/GapLadder.tsx', "heat === 'battle' ? 'bg-primary-red/60' : 'bg-pure-white/15'"],
  ['components/showcase/GapLadder.tsx', 'w-2 h-2 rounded-full bg-pure-white/70'],
  ['components/showcase/GapLadder.tsx', 'w-2 h-2 rounded-full bg-pure-white/20'],
  // Meter tracks, as Meter.tsx's own, and the sign-in cover's progress track.
  ['components/showcase/CategoryBreakdown.tsx', 'w-full flex rounded-full overflow-hidden bg-pure-white/10'],
  ['components/standings/EntityPointsView.tsx', 'flex h-1.5 w-full rounded-full overflow-hidden bg-pure-white/10'],
  ['components/LoginTransition.tsx', 'h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-pure-white/10'],
];

export const wideHits = (root: string): [file: string, line: string][] =>
  sweptFiles(root).filter(f => !(f in PERMANENT_FILES)).flatMap(f => {
    const lines = readFileSync(join(root, f), 'utf8').split('\n');
    return lines.flatMap((line, i): [string, string][] =>
      WIDE.test(stripComments(line)) && !exemptLine(lines, i)
        && !PERMANENT_LINES.some(([pf, sub]) => pf === f && line.includes(sub))
        ? [[f, line.trim()]] : []);
  });
