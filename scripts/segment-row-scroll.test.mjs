import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = readFileSync(fileURLToPath(new URL('../components/ui/SegmentedControl.tsx', import.meta.url)), 'utf8');
const scrollers = source.split('\n').filter((line) => line.includes('overflow-x-auto'));

// `overflow-x: auto` alone makes the wrapper scroll vertically as well. The glass lens draws on a
// canvas taller than the row, so a wheel over the row slid the tabs out of view.
test('a scrollable segment row scrolls sideways only', () => {
  assert.equal(scrollers.length, 1, 'expected one scrolling wrapper');
  assert.match(scrollers[0], /\boverflow-y-hidden\b/);
});
