import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStoredGlass, resolveGlass, DEFAULT_GLASS, GLASS_STORAGE_KEY } from './glassPreference.ts';

test('the storage key and default are the ones index.html duplicates', () => {
  assert.equal(GLASS_STORAGE_KEY, 'lol_glass');
  assert.equal(DEFAULT_GLASS, 'clear');
});

test('parseStoredGlass accepts only the three styles', () => {
  assert.equal(parseStoredGlass('clear'), 'clear');
  assert.equal(parseStoredGlass('frosted'), 'frosted');
  assert.equal(parseStoredGlass('open'), 'open');
  assert.equal(parseStoredGlass(null), 'clear');
  assert.equal(parseStoredGlass('FROSTED'), 'clear');
  assert.equal(parseStoredGlass('OPEN'), 'clear');
  assert.equal(parseStoredGlass(''), 'clear');
});

test('reduced transparency forces frosted whatever was chosen', () => {
  assert.equal(resolveGlass('clear', true), 'frosted');
  assert.equal(resolveGlass('frosted', true), 'frosted');
  assert.equal(resolveGlass('clear', false), 'clear');
  assert.equal(resolveGlass('frosted', false), 'frosted');
  assert.equal(resolveGlass('open', true), 'frosted');
  assert.equal(resolveGlass('open', false), 'open');
});
