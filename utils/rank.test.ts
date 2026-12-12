import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankedPlace, placeLabel, rankOrDash } from './rank.ts';

test('a stored rank counts only when it is a real place, not the 999 placeholder', () => {
  assert.equal(rankedPlace(1), 1);
  assert.equal(rankedPlace(41), 41);
  assert.equal(rankedPlace(999), undefined);
  assert.equal(rankedPlace(undefined), undefined);
  assert.equal(rankedPlace(null), undefined);
  assert.equal(rankedPlace('3'), undefined);
});

test('an unranked member reads as a dash, never P999 or a bare P', () => {
  assert.equal(placeLabel(4), 'P4');
  assert.equal(placeLabel(undefined), '—');
  assert.equal(rankOrDash(4), 4);
  assert.equal(rankOrDash(undefined), '—');
});
