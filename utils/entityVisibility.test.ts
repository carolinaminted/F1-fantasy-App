import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listedEntities, remainingBudget } from './entityVisibility.ts';

const racing = { id: 'ver', isActive: true };
const retiredUsed = { id: 'tsu', isActive: false };
const retiredUnused = { id: 'ric', isActive: false };

test('a retired entity is listed only when the season already used it', () => {
  const used = new Set(['tsu']);
  assert.deepEqual(
    listedEntities([racing, retiredUsed, retiredUnused], id => used.has(id)),
    [racing, retiredUsed],
  );
});

test('an active entity is listed even when nobody used it', () => {
  assert.deepEqual(listedEntities([racing], () => false), [racing]);
});

test('the remaining budget counts active entities only', () => {
  const usage = { ver: 2, tsu: 3 };
  assert.equal(remainingBudget([racing, retiredUsed, retiredUnused], usage, 5), 3);
});

test('an entity over its limit does not eat into another entity budget', () => {
  assert.equal(remainingBudget([racing, { id: 'lec', isActive: true }], { ver: 7 }, 5), 5);
});
