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

test('a stored pick stays in its dropdown after it is retired or re-classed', async () => {
  const { optionsWithStored } = await import('./entityVisibility.ts') as unknown as {
    optionsWithStored: <T extends { id: string }>(options: T[], storedId: string | null | undefined, everyone: T[]) => T[];
  };
  const everyone = [racing, retiredUsed, retiredUnused];
  // tsu is retired, so today's list does not offer him, but the lineup on screen holds him.
  assert.deepEqual(optionsWithStored([racing], 'tsu', everyone), [racing, retiredUsed]);
  // Nothing stored, or stored and already offered: the list is unchanged.
  assert.deepEqual(optionsWithStored([racing], null, everyone), [racing]);
  assert.deepEqual(optionsWithStored([racing], 'ver', everyone), [racing]);
});

test('a new driver or team cannot take a code that is already in the list, retired entries included', async () => {
  const { entityIdFrom, entityUsingCode } = await import('./entityVisibility.ts') as unknown as {
    entityIdFrom: (code: string) => string;
    entityUsingCode: <T extends { id: string }>(entities: T[], code: string) => T | undefined;
  };
  assert.equal(entityIdFrom('VER'), 'ver');
  assert.equal(entityIdFrom('Racing Bulls'), 'racing_bulls');
  // The id is what the typed code becomes, so 'TSU' collides with the retired 'tsu'.
  assert.equal(entityUsingCode([racing, retiredUsed], 'TSU'), retiredUsed);
  assert.equal(entityUsingCode([racing, retiredUsed], 'col'), undefined);
});
