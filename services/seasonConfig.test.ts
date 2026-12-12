import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveP22Award } from './seasonConfig.ts';

const row = (id: string, displayName: string, rank: number, p22?: number) =>
  ({ id, displayName, rank, breakdown: p22 === undefined ? undefined : { gp: 0, sprint: 0, quali: 0, fl: 0, p22 } });

test('the member with the most P22 points holds the award', () => {
  assert.deepEqual(deriveP22Award([row('u1', 'Uno', 1, 2), row('u2', 'Dos', 2, 5)]), [
    { uid: 'u2', displayName: 'Dos', p22Count: 5, finalRank: 2 },
  ]);
});

test('ties share the award, sorted by name', () => {
  assert.deepEqual(deriveP22Award([row('u1', 'Uno', 1, 3), row('u2', 'Dos', 2, 3)]).map((a) => a.uid), ['u2', 'u1']);
});

test('nobody holds it when no one scored P22, or the breakdown is missing', () => {
  assert.deepEqual(deriveP22Award([row('u1', 'Uno', 1, 0), row('u2', 'Dos', 2)]), []);
  assert.deepEqual(deriveP22Award([]), []);
});
