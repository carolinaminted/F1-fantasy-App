const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeFirestore } = require('./helpers/fake-firestore');
const { submitPicks } = require('../submit-picks');
const fixture = require('./fixtures/pick-rules-parity.json');

const NOW = new Date('2027-03-01T12:00:00Z');
const FieldValue = { serverTimestamp: () => 'SERVER_TIMESTAMP' };
const MEMBER = { uid: 'm1', token: {} };
const ADMIN = { uid: 'm1', token: { admin: true } };
const VALID = { aTeams: ['mclaren', 'ferrari'], bTeam: 'haas', aDrivers: ['nor', 'pia', 'lec'], bDrivers: ['oco', 'bea'], fastestLap: 'nor' };
const ONLY_HAAS = { aTeams: [null, null], bTeam: 'haas', aDrivers: [null, null, null], bDrivers: [null, null], fastestLap: null };
const activeSeason = (scoredEventIds = ['aus_27', 'bhr_27']) => (
  { activeSeasonId: '2027', label: '2027 Season', status: 'active', scoredEventIds }
);

// aus_27 locked on 27 Feb; bhr_27 is a sprint weekend that locks at sprint qualifying, 12 Mar 15:30Z.
const league = (overrides = {}) => fakeFirestore({
  'users/m1': { displayName: 'M' },
  'season_config/current': activeSeason(),
  'app_state/season_calendar': { events: [{ id: 'aus_27', round: 1, hasSprint: false }, { id: 'bhr_27', round: 2, hasSprint: true }] },
  'app_state/event_schedules': {
    aus_27: { qualifying: '2027-02-27T01:00' },
    bhr_27: { hasSprint: true, sprintQualifying: '2027-03-12T10:30', qualifying: '2027-03-13T11:00' },
  },
  'app_state/form_locks': {},
  'app_state/cancelled_events': { events: {} },
  'app_state/entities': { drivers: fixture.drivers, constructors: fixture.constructors },
  ...overrides,
});

const submit = (db, data, auth = MEMBER) => submitPicks(db, { auth, data, now: NOW, FieldValue });
const storedPicks = (db) => db.docs.get('userPicks/m1');
const refusedWith = (code, reason) => (error) => {
  assert.equal(error.code, code);
  assert.deepEqual(error.details, { reason });
  return true;
};

test('a valid early submission saves only that event, stamped by the server', async () => {
  const db = league({ 'userPicks/m1': { aus_27: { ...VALID, submittedAt: 'earlier' } } });
  const result = await submit(db, { eventId: 'bhr_27', picks: { ...VALID, submittedAt: { seconds: 1 } } });
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(storedPicks(db), {
    aus_27: { ...VALID, submittedAt: 'earlier' },
    bhr_27: { ...VALID, submittedAt: 'SERVER_TIMESTAMP', submittedBy: 'm1' },
  });
});

test('a first submission creates the picks document', async () => {
  const db = league();
  await submit(db, { eventId: 'bhr_27', picks: VALID });
  assert.deepEqual(storedPicks(db), { bhr_27: { ...VALID, submittedAt: 'SERVER_TIMESTAMP', submittedBy: 'm1' } });
});

test('refuses a login with no users document, admin claim or not, and writes nothing ([SEC-24])', async () => {
  for (const auth of [{ uid: 'orphan', token: {} }, { uid: 'orphan', token: { admin: true } }]) {
    const db = league();
    await assert.rejects(submit(db, { eventId: 'bhr_27', picks: VALID }, auth), refusedWith('permission-denied', 'not_member'));
    assert.equal(db.docs.has('userPicks/orphan'), false);
  }
});

// A read before the transaction would miss this: purgeMember deletes the profile and picks together.
test('refuses a member purged while their submission is in flight', async () => {
  const db = league({ 'userPicks/m1': { aus_27: VALID } });
  const { runTransaction } = db;
  db.runTransaction = async (...args) => {
    db.docs.delete('users/m1');
    db.docs.delete('userPicks/m1');
    return runTransaction.apply(db, args);
  };
  await assert.rejects(submit(db, { eventId: 'bhr_27', picks: VALID }), refusedWith('permission-denied', 'not_member'));
  assert.equal(storedPicks(db), undefined);
});

test('a resubmission keeps the penalty an admin set, whatever the payload says', async () => {
  const db = league({ 'userPicks/m1': { bhr_27: { ...VALID, penalty: 0.2, penaltyReason: 'Late', submittedAt: 'earlier' } } });
  await submit(db, { eventId: 'bhr_27', picks: { ...VALID, bTeam: 'alpine', penalty: 0, penaltyReason: '' } });
  assert.deepEqual(storedPicks(db).bhr_27, {
    ...VALID, bTeam: 'alpine', submittedAt: 'SERVER_TIMESTAMP', submittedBy: 'm1', penalty: 0.2, penaltyReason: 'Late',
  });
});

test('refuses after the lock, for an admin too, and writes nothing', async () => {
  for (const auth of [MEMBER, ADMIN]) {
    const db = league();
    await assert.rejects(submit(db, { eventId: 'aus_27', picks: VALID }, auth), refusedWith('failed-precondition', 'locked'));
    assert.equal(db.docs.has('userPicks/m1'), false);
  }
});

test('a form lock or a cancellation locks an event before its deadline', async () => {
  const formLocked = league({ 'app_state/form_locks': { bhr_27: true } });
  await assert.rejects(submit(formLocked, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'locked'));
  const cancelled = league({ 'app_state/cancelled_events': { events: { bhr_27: { cancelledBy: 'a1' } } } });
  await assert.rejects(submit(cancelled, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'locked'));
});

test('refuses while the season is not active', async () => {
  const concluded = league({ 'season_config/current': { ...activeSeason(), status: 'concluded' } });
  await assert.rejects(submit(concluded, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'season_closed'));
  const setup = league({ 'season_config/current': { activeSeasonId: '2028', label: '2028 Season', status: 'setup', scoredEventIds: [] } });
  await assert.rejects(submit(setup, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'season_closed'));
  const missing = league();
  missing.docs.delete('season_config/current');
  await assert.rejects(submit(missing, { eventId: 'bhr_27', picks: VALID }), refusedWith('failed-precondition', 'season_closed'));
});

test('refuses an event the season does not score', async () => {
  await assert.rejects(submit(league(), { eventId: 'aus_26', picks: VALID }), refusedWith('failed-precondition', 'not_scored'));
});

test('refuses a malformed payload and writes nothing', async () => {
  const db = league();
  await assert.rejects(submit(db, { eventId: 'bhr_27', picks: { ...VALID, bonus: 1 } }), refusedWith('invalid-argument', 'bad_shape'));
  await assert.rejects(submit(db, { eventId: 42, picks: VALID }), refusedWith('invalid-argument', 'bad_shape'));
  await assert.rejects(submit(db, undefined), refusedWith('invalid-argument', 'bad_shape'));
  assert.equal(db.docs.has('userPicks/m1'), false);
});

test('refuses when app_state/entities is missing, and writes nothing', async () => {
  const db = league();
  db.docs.delete('app_state/entities');
  await assert.rejects(submit(db, { eventId: 'bhr_27', picks: VALID }), refusedWith('invalid-argument', 'lineup'));
  assert.equal(db.docs.has('userPicks/m1'), false);
});

test('refuses an eventId longer than 64 characters, and writes nothing', async () => {
  const db = league();
  await assert.rejects(submit(db, { eventId: 'a'.repeat(65), picks: VALID }), refusedWith('invalid-argument', 'bad_shape'));
  assert.equal(db.docs.has('userPicks/m1'), false);
});

test('refuses null or non-object data, and writes nothing', async () => {
  const db = league();
  await assert.rejects(submit(db, null), refusedWith('invalid-argument', 'bad_shape'));
  await assert.rejects(submit(db, 'not an object'), refusedWith('invalid-argument', 'bad_shape'));
  assert.equal(db.docs.has('userPicks/m1'), false);
});

test('refuses a lineup the rules forbid with the first issue only, and writes nothing', async () => {
  const db = league({ 'userPicks/m1': { aus_27: { ...VALID, aDrivers: ['ham', 'pia', 'lec'] } } });
  await assert.rejects(submit(db, { eventId: 'bhr_27', picks: { ...VALID, fastestLap: 'zzz' } }), (error) => {
    assert.equal(error.code, 'invalid-argument');
    assert.deepEqual(error.details, { reason: 'lineup' });
    assert.equal(error.message, "zzz is no longer on the grid and can't be your Fastest Lap pick.");
    return true;
  });
  assert.deepEqual(Object.keys(storedPicks(db)), ['aus_27']);
});

test('counts the budget from the stored picks', async () => {
  const db = league({
    'season_config/current': activeSeason(['e1', 'e2', 'e3', 'e4', 'e5', 'bhr_27']),
    'userPicks/m1': { e1: ONLY_HAAS, e2: ONLY_HAAS, e3: ONLY_HAAS, e4: ONLY_HAAS, e5: ONLY_HAAS },
  });
  await assert.rejects(submit(db, { eventId: 'bhr_27', picks: VALID }), (error) => {
    assert.deepEqual(error.details, { reason: 'lineup' });
    assert.equal(error.message, 'Haas F1 Team has no Class B selections left (5 of 5 used).');
    return true;
  });
});

test('an unpaid member can submit', async () => {
  const db = league({ 'users/m1': { displayName: 'Member', duesPaidStatus: 'Unpaid' } });
  assert.deepEqual(await submit(db, { eventId: 'bhr_27', picks: VALID }), { ok: true });
});

test('a malformed stored entry for another event does not block a submission', async () => {
  const db = league({ 'userPicks/m1': { aus_27: { aTeams: 'garbage' } } });
  assert.deepEqual(await submit(db, { eventId: 'bhr_27', picks: VALID }), { ok: true });
  assert.deepEqual(storedPicks(db).aus_27, { aTeams: 'garbage' });
});
