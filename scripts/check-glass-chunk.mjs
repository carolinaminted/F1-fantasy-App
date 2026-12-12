#!/usr/bin/env node
// Fails if the WebGL glass engine is in a chunk the page loads up front. Run after a build.
import { readFileSync, readdirSync } from 'node:fs';

const MARKER = '#version 300 es'; // GLSL source in engine.ts survives minification
const html = readFileSync('dist/index.html', 'utf8');
const eager = [
  ...html.matchAll(/<script[^>]+src="\/?([^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/?([^"]+\.js)"/g),
].map(m => m[1]);
const has = f => readFileSync(`dist/${f}`, 'utf8').includes(MARKER);
const eagerHits = eager.filter(has);
const lazyHits = readdirSync('dist/assets').filter(f => f.endsWith('.js')).map(f => `assets/${f}`).filter(has);

if (eagerHits.length) {
  console.error(`check-glass-chunk: engine is in an eager chunk: ${eagerHits.join(', ')}`);
  process.exit(1);
}
if (!lazyHits.length) {
  console.error('check-glass-chunk: engine not found in any chunk (is GlassLensSlot used?)');
  process.exit(1);
}
console.log(`check-glass-chunk: ok — engine only in lazy chunk(s): ${lazyHits.join(', ')}`);
