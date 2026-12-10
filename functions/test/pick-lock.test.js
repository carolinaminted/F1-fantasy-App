const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveLockState } = require('../pick-lock');

// 12-13 March 2027 fall before New York springs forward on the 14th, so these are EST (UTC-5).
const CUSTOM = '2027-03-12T09:00';       // 14:00Z
const SPRINT_QUALI = '2027-03-12T10:30'; // 15:30Z
const QUALI = '2027-03-13T11:00';        // 16:00Z

const OPEN = { locked: false, reason: null };
const PASSED = { locked: true, reason: 'deadline' };
const NO_DEADLINE = { locked: true, reason: 'no_deadline' };
const at = (iso) => new Date(iso);

const lockFor = (overrides) => resolveLockState({
  eventId: 'bhr_27',
  schedule: undefined,
  calendarEvent: { id: 'bhr_27', hasSprint: false },
  formLocks: {},
  cancelledEventIds: new Set(),
  now: at('2027-03-01T00:00:00Z'),
  ...overrides,
});

test('customLockAt wins over both qualifying times', () => {
  const schedule = { hasSprint: true, customLockAt: CUSTOM, sprintQualifying: SPRINT_QUALI, qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T13:59:59.999Z') }), OPEN);
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T14:00:00Z') }), PASSED);
});

test('a sprint weekend locks at sprint qualifying, and the boundary instant is locked', () => {
  const schedule = { hasSprint: true, sprintQualifying: SPRINT_QUALI, qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T15:29:59.999Z') }), OPEN);
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T15:30:00Z') }), PASSED);
});

test('a sprint weekend with no sprint qualifying time falls back to qualifying', () => {
  const schedule = { hasSprint: true, qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-13T15:59:59.999Z') }), OPEN);
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-13T16:00:00Z') }), PASSED);
});

test('a normal weekend ignores sprint qualifying', () => {
  const schedule = { hasSprint: false, sprintQualifying: SPRINT_QUALI, qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, now: at('2027-03-12T16:00:00Z') }), OPEN);
});

test('hasSprint comes from the calendar only when the schedule does not say', () => {
  const schedule = { sprintQualifying: SPRINT_QUALI, qualifying: QUALI };
  const now = at('2027-03-12T16:00:00Z');
  assert.deepEqual(lockFor({ schedule, now, calendarEvent: { id: 'bhr_27', hasSprint: true } }), PASSED);
  assert.deepEqual(lockFor({ schedule, now, calendarEvent: { id: 'bhr_27', hasSprint: false } }), OPEN);
  assert.deepEqual(lockFor({ schedule: { ...schedule, hasSprint: false }, now, calendarEvent: { id: 'bhr_27', hasSprint: true } }), OPEN);
});

test('an empty customLockAt is skipped', () => {
  assert.deepEqual(lockFor({ schedule: { customLockAt: '', qualifying: QUALI }, now: at('2027-03-13T16:00:00Z') }), PASSED);
});

test("the calendar's lockAtUtc is the last fallback", () => {
  const calendarEvent = { id: 'bhr_27', hasSprint: false, lockAtUtc: '2027-03-13T16:00:00Z' };
  assert.deepEqual(lockFor({ calendarEvent }), OPEN);
  assert.deepEqual(lockFor({ calendarEvent, schedule: { hasSprint: false } }), OPEN);
  assert.deepEqual(lockFor({ calendarEvent, now: at('2027-03-13T16:00:00Z') }), PASSED);
});

test('a missing or unreadable lock time counts as locked', () => {
  assert.deepEqual(lockFor({}), NO_DEADLINE);
  assert.deepEqual(lockFor({ calendarEvent: undefined }), NO_DEADLINE);
  assert.deepEqual(lockFor({ schedule: { qualifying: 'TBA' } }), NO_DEADLINE);
  assert.deepEqual(lockFor({ schedule: { qualifying: '' } }), NO_DEADLINE);
});

test('a form lock closes an event before its deadline; an explicit false or another event does not', () => {
  const schedule = { qualifying: QUALI };
  assert.deepEqual(lockFor({ schedule, formLocks: { bhr_27: true } }), { locked: true, reason: 'form_lock' });
  assert.deepEqual(lockFor({ schedule, formLocks: { bhr_27: false } }), OPEN);
  assert.deepEqual(lockFor({ schedule, formLocks: { aus_27: true } }), OPEN);
});

test('a cancelled event is locked', () => {
  assert.deepEqual(lockFor({ schedule: { qualifying: QUALI }, cancelledEventIds: new Set(['bhr_27']) }), { locked: true, reason: 'cancelled' });
});
