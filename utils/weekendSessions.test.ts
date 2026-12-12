import test from 'node:test';
import assert from 'node:assert/strict';
import { weekendSessionDays } from './weekendSessions.ts';

const SPRINT_WEEKEND = {
  fp1: '2027-03-12T06:30',
  sprintQualifying: '2027-03-12T10:30',
  sprint: '2027-03-13T07:00',
  qualifying: '2027-03-13T11:00',
};

const withBrowserZone = (zone: string, fn: () => void) => {
  const prev = process.env.TZ;
  process.env.TZ = zone;
  try { fn(); } finally { process.env.TZ = prev; }
};

test('a sprint weekend groups into its three league days, in session order', () => {
  const { days, tba } = weekendSessionDays(SPRINT_WEEKEND, true, '2027-03-14T11:00');
  assert.deepEqual(days.map(d => d.heading), ['Friday, Mar 12', 'Saturday, Mar 13', 'Sunday, Mar 14']);
  assert.deepEqual(days.map(d => d.sessions.map(s => s.id)), [['fp1', 'sprintQualifying'], ['sprint', 'qualifying'], ['race']]);
  assert.deepEqual(days[2].sessions[0], { id: 'race', label: 'Grand Prix', time: '11:00 AM', zone: 'EDT' });
  assert.deepEqual(tba, []);
});

test('one zone name covers the weekend unless the clocks change during it', () => {
  // New York springs forward on Sun Mar 14 2027: Friday and Saturday are EST, the race is EDT.
  const split = weekendSessionDays(SPRINT_WEEKEND, true, '2027-03-14T11:00');
  assert.equal(split.zoneName, null);
  assert.deepEqual(split.days.map(d => d.sessions.map(s => s.zone)), [['EST', 'EST'], ['EST', 'EST'], ['EDT']]);

  const summer = weekendSessionDays({ fp1: '2027-07-02T07:30', qualifying: '2027-07-03T10:00' }, false, '2027-07-04T09:00');
  assert.equal(summer.zoneName, 'Eastern Daylight Time');
});

test('a standard weekend lists three practices and no sprint sessions', () => {
  const schedule = { ...SPRINT_WEEKEND, fp2: '2027-03-12T10:00', fp3: '2027-03-13T07:30' };
  const ids = weekendSessionDays(schedule, false, '2027-03-14T11:00').days.flatMap(d => d.sessions.map(s => s.id));
  assert.deepEqual(ids, ['fp1', 'fp2', 'fp3', 'qualifying', 'race']);
});

test('a session is filed under its league day, whatever zone the browser is in', () => {
  // A Saturday-night local race lands after midnight in New York: it belongs to Sunday there.
  for (const zone of ['America/Los_Angeles', 'Asia/Tokyo', 'UTC']) {
    withBrowserZone(zone, () => {
      const { days } = weekendSessionDays({ qualifying: '2027-11-20T23:00' }, false, '2027-11-21T01:00');
      assert.deepEqual(days.map(d => d.heading), ['Saturday, Nov 20', 'Sunday, Nov 21'], zone);
      assert.equal(days[1].sessions[0].time, '01:00 AM', zone);
    });
  }
});

test('sessions without a time are listed apart, in weekend order', () => {
  const { days, tba } = weekendSessionDays({ fp1: '2027-03-12T06:30' }, true, undefined);
  assert.deepEqual(days.map(d => d.sessions.map(s => s.id)), [['fp1']]);
  assert.deepEqual(tba.map(s => s.id), ['sprintQualifying', 'sprint', 'qualifying', 'race']);
});
