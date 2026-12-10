import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lensMode, supportsHas } from '../components/ui/lens.ts';

test('outside a v2 page a tile never bends and keeps its v1 look', () => {
  assert.equal(lensMode(true, false, true), 'off');
  assert.equal(lensMode(undefined, false, true), 'off');
});

test('inside a v2 page a lens tile bends where :has() works', () => {
  assert.equal(lensMode(true, true, true), 'bend');
});

test('without :has() a lens tile keeps the Crystal look, never a black layer', () => {
  assert.equal(lensMode(true, true, false), 'crystal');
});

test('a tile that does not ask for the lens stays plain', () => {
  assert.equal(lensMode(false, true, true), 'off');
  assert.equal(lensMode(undefined, true, true), 'off');
});

test('supportsHas asks for the :has() selector and survives a missing CSS object', () => {
  const asked: string[] = [];
  assert.equal(supportsHas({ supports: (condition: string) => { asked.push(condition); return true; } }), true);
  assert.deepEqual(asked, ['selector(:has(*))']);
  assert.equal(supportsHas({ supports: () => false }), false);
  assert.equal(supportsHas(undefined), false);
});
