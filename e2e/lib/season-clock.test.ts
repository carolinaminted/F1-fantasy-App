import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockOf } from './season-clock.ts';

const race = { id: 'bahrain', name: 'Bahrain Grand Prix', round: 1, hasSprint: false };

test('a race locks at qualifying, read as UTC', () => {
  assert.equal(lockOf(race, { qualifying: '2027-03-13T15:00:00' }).lockAt, Date.parse('2027-03-13T15:00:00Z'));
});

test('a sprint weekend locks at sprint qualifying', () => {
  const e = lockOf({ ...race, hasSprint: true }, { sprintQualifying: '2027-03-12T16:30:00', qualifying: '2027-03-13T15:00:00' });
  assert.equal(e.lockAt, Date.parse('2027-03-12T16:30:00Z'));
});

test('the schedule hasSprint overrides the calendar', () => {
  const e = lockOf({ ...race, hasSprint: true }, { hasSprint: false, sprintQualifying: '2027-03-12T16:30:00', qualifying: '2027-03-13T15:00:00' });
  assert.equal(e.lockAt, Date.parse('2027-03-13T15:00:00Z'));
});

test('a custom lock wins, and the schedule name overrides the calendar name', () => {
  const e = lockOf(race, { customLockAt: '2027-03-12T10:00:00Z', qualifying: '2027-03-13T15:00:00', name: 'Gulf Air Bahrain GP' });
  assert.equal(e.lockAt, Date.parse('2027-03-12T10:00:00Z'));
  assert.equal(e.name, 'Gulf Air Bahrain GP');
});

test('a race with no lock time has a NaN lock', () => {
  assert.ok(Number.isNaN(lockOf(race).lockAt));
});
