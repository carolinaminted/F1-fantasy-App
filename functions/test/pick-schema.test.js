const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePickShape, normalizePickRecord } = require('../pick-schema');

const VALID = { aTeams: ['mclaren', 'ferrari'], bTeam: 'haas', aDrivers: ['nor', 'pia', 'lec'], bDrivers: ['oco', 'bea'], fastestLap: 'nor' };

const badShape = (error) => {
  assert.equal(error.code, 'invalid-argument');
  assert.deepEqual(error.details, { reason: 'bad_shape' });
  return true;
};

test('accepts a full lineup and returns only the five lineup fields', () => {
  assert.deepEqual(validatePickShape(VALID), VALID);
});

test('accepts a partial lineup', () => {
  const partial = { aTeams: ['mclaren', null], bTeam: null, aDrivers: ['nor', null, null], bDrivers: [null, null], fastestLap: 'nor' };
  assert.deepEqual(validatePickShape(partial), partial);
});

test('drops the fields only the server or an admin may write', () => {
  const echoed = { ...VALID, submittedAt: { seconds: 1, nanoseconds: 0 }, submittedBy: 'someone', penalty: 0, penaltyReason: '' };
  assert.deepEqual(validatePickShape(echoed), VALID);
});

test('refuses anything that is not a lineup', () => {
  [null, undefined, 'mclaren', 7, [], [VALID]].forEach((picks) => assert.throws(() => validatePickShape(picks), badShape));
});

test('refuses unknown keys', () => {
  assert.throws(() => validatePickShape({ ...VALID, bonus: 1 }), badShape);
});

test('refuses slots of the wrong type or length', () => {
  [
    { aTeams: 'mclaren' },
    { aTeams: ['mclaren', 'ferrari', 'williams'] },
    { aDrivers: ['nor', 'pia'] },
    { bDrivers: ['oco', 'bea', 'gas'] },
    { aDrivers: [1, null, null] },
    { aDrivers: ['', null, null] },
    { aDrivers: ['x'.repeat(65), null, null] },
    { bTeam: ['haas'] },
    { fastestLap: 44 },
    { fastestLap: undefined },
  ].forEach((override) => assert.throws(() => validatePickShape({ ...VALID, ...override }), badShape, JSON.stringify(override)));
});

test('refuses the same team or driver twice', () => {
  assert.throws(() => validatePickShape({ ...VALID, aTeams: ['mclaren', 'mclaren'] }), badShape);
  assert.throws(() => validatePickShape({ ...VALID, bDrivers: ['nor', 'bea'] }), badShape);
});

test('normalizePickRecord keeps a stored lineup and its penalty, and drops every other field', () => {
  const stored = { ...VALID, penalty: 0.2, penaltyReason: 'Late', submittedAt: { seconds: 1 }, submittedBy: 'm1', note: 'legacy' };
  assert.deepEqual(normalizePickRecord(stored), { ...VALID, penalty: 0.2 });
});

test('normalizePickRecord reads missing slots as empty, as the scorer always has', () => {
  assert.deepEqual(normalizePickRecord({ aTeams: ['mclaren', null] }), {
    aTeams: ['mclaren', null], bTeam: null, aDrivers: [], bDrivers: [], fastestLap: null,
  });
});

test('normalizePickRecord refuses an entry it cannot read safely', () => {
  [null, 'x', 7, [VALID]].forEach((raw) => assert.equal(normalizePickRecord(raw), null));
  [
    { aDrivers: 5 },
    { aTeams: 'mclaren' },
    { bDrivers: [3, null] },
    { bTeam: ['haas'] },
    { fastestLap: 44 },
    { penalty: '0.2' },
    { penalty: Number.NaN },
  ].forEach((override) => assert.equal(normalizePickRecord({ ...VALID, ...override }), null, JSON.stringify(override)));
});
