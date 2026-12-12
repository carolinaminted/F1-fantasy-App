import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alphaOf, pickOption, withAlpha } from '../components/ui/tokens.ts';

const BLUE = '#2563EB';
const LIFTED = `var(--g-rim-inset, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-lift), 0 0 0 2px ${alphaOf('var(--color-pure-white)', 0.4)}`;

test('a team option is tinted beneath the material, its edge in the team colour', () => {
  assert.deepEqual(pickOption(BLUE, false), {
    lit: false, style: { borderColor: withAlpha(BLUE, 0.6), backgroundColor: withAlpha(BLUE, 0.12) },
  });
});

test('the option already in the slot is lifted, its outline over the restated material layers, rim first', () => {
  assert.deepEqual(pickOption(BLUE, true), {
    lit: true, style: { borderColor: withAlpha(BLUE, 0.6), backgroundColor: withAlpha(BLUE, 0.12), boxShadow: LIFTED },
  });
  assert.ok(LIFTED.startsWith('var(--g-rim-inset, 0 0 #0000), '));
});

test('an option with no colour (unavailable, or no team) keeps the material untouched', () => {
  assert.deepEqual(pickOption(undefined, false), { lit: false });
});

test('the current option is lifted even with no team colour', () => {
  assert.deepEqual(pickOption(undefined, true), { lit: true, style: { boxShadow: LIFTED } });
});
