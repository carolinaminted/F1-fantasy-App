import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapshotsForSave } from './resultSnapshots.ts';
import type { Driver, EventResult, PointsSystem } from '../types.ts';

const driver = (id: string, constructorId: string) => ({ id, constructorId }) as Driver;
const table = (p1: number) => ({ grandPrixFinish: [p1] }) as unknown as PointsSystem;

const TODAY = [driver('ver', 'ferrari'), driver('nor', 'mclaren')];
const ACTIVE = table(30);

const scored = (extra: Partial<EventResult> = {}): EventResult => ({
  grandPrixFinish: ['ver', 'nor'], gpQualifying: [], fastestLap: null, p22Driver: null, ...extra,
});

test('a race with no results yet is stamped with today\'s teams and the active points table', () => {
  assert.deepEqual(snapshotsForSave(undefined, TODAY, ACTIVE), {
    driverTeams: { ver: 'ferrari', nor: 'mclaren' },
    scoringSnapshot: ACTIVE,
  });
});

test('a scored race keeps the team a driver raced for, after he has moved', () => {
  const stored = scored({ driverTeams: { ver: 'red_bull', nor: 'mclaren' }, scoringSnapshot: table(25) });
  assert.equal(snapshotsForSave(stored, TODAY, ACTIVE).driverTeams.ver, 'red_bull');
});

test('a scored race keeps the points table it was scored under, after the active one changes', () => {
  const original = table(25);
  const stored = scored({ driverTeams: { ver: 'red_bull' }, scoringSnapshot: original });
  assert.equal(snapshotsForSave(stored, TODAY, ACTIVE).scoringSnapshot, original);
});

test('a driver the stored snapshot does not know gets today\'s team', () => {
  const stored = scored({ driverTeams: { ver: 'red_bull' }, scoringSnapshot: table(25) });
  assert.equal(snapshotsForSave(stored, TODAY, ACTIVE).driverTeams.nor, 'mclaren');
});

test('a race whose results were deleted is stamped afresh when it is entered again', () => {
  const deleted: EventResult = {
    grandPrixFinish: [null, null], gpQualifying: [null], fastestLap: null, p22Driver: null,
    driverTeams: { ver: 'red_bull' }, scoringSnapshot: table(25),
  };
  assert.deepEqual(snapshotsForSave(deleted, TODAY, ACTIVE), {
    driverTeams: { ver: 'ferrari', nor: 'mclaren' },
    scoringSnapshot: ACTIVE,
  });
});
