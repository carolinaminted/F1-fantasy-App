const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseLeagueDate, LEAGUE_TIMEZONE } = require('../league-date');

// Copied from utils/dateUtils.test.ts on fix/dst-lock-times (6d31107), so the server reads every
// lock time exactly as the corrected app does. Cloud Run runs in UTC, but the answer must not
// depend on the process zone, so each case runs from every zone the app test uses.
const ZONES = [
  'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Phoenix',
  'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney', 'UTC',
];

const inZone = (zone, fn) => {
  const prev = process.env.TZ;
  process.env.TZ = zone;
  try {
    // Proves the switch took, so a passing run is not just the machine's own zone ten times.
    const resolve = (timeZone) => new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone;
    assert.equal(resolve(), resolve(zone), `TZ switch to ${zone} did not take`);
    fn();
  } finally {
    if (prev === undefined) delete process.env.TZ;
    else process.env.TZ = prev;
  }
};

const iso = (s) => parseLeagueDate(s)?.toISOString() ?? null;

// 2027: New York springs forward Sun Mar 14 at 02:00 EST (07:00Z), falls back Sun Nov 7 at 02:00 EDT (06:00Z).
const CASES = [
  ['2027-01-15T12:00', '2027-01-15T17:00:00.000Z', 'winter, EST'],
  ['2027-07-15T12:00', '2027-07-15T16:00:00.000Z', 'summer, EDT'],
  ['2027-03-12T10:30', '2027-03-12T15:30:00.000Z', 'Bahrain sprint qualifying, the 2027 round 1 lock'],
  ['2027-03-14T01:30', '2027-03-14T06:30:00.000Z', 'just before spring forward'],
  ['2027-03-14T03:30', '2027-03-14T07:30:00.000Z', 'just after spring forward'],
  ['2027-03-14T11:00', '2027-03-14T15:00:00.000Z', 'Bahrain race, the morning clocks change'],
  ['2027-03-14T02:30', '2027-03-14T07:30:00.000Z', 'never happened (spring gap): read as 03:30 EDT'],
  ['2027-11-07T01:30', '2027-11-07T05:30:00.000Z', 'happens twice (fall overlap): the first, EDT'],
  ['2027-11-07T03:00', '2027-11-07T08:00:00.000Z', 'after fall back'],
  ['2027-03-28T02:30', '2027-03-28T06:30:00.000Z', 'Europe springs forward; New York does not move'],
  ['2027-10-31T01:30', '2027-10-31T05:30:00.000Z', 'Europe falls back; New York does not move'],
  ['2027-04-04T02:30', '2027-04-04T06:30:00.000Z', 'Sydney falls back'],
  ['2027-03-14 03:30', '2027-03-14T07:30:00.000Z', 'space separator'],
  ['2027-03-14T03:30:15', '2027-03-14T07:30:15.000Z', 'with seconds'],
  ['2027-03-14T07:00:00Z', '2027-03-14T07:00:00.000Z', 'already absolute'],
];

for (const zone of ZONES) {
  test(`league wall-clock strings resolve to the same instant from a server in ${zone}`, () => {
    inZone(zone, () => {
      for (const [input, utc, why] of CASES) assert.equal(iso(input), utc, `${input} (${why})`);
    });
  });
}

test('every 2027 session time reads back as the same New York wall clock, from every zone', () => {
  const file = path.join(__dirname, '..', 'scripts', 'data', 'schedule-2027.json');
  const schedule = JSON.parse(fs.readFileSync(file, 'utf8'));
  const times = Object.values(schedule).flatMap((ev) =>
    Object.values(ev).filter((v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)));
  assert.ok(times.length > 100, 'schedule fixture went missing');

  const wallClock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: LEAGUE_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  for (const zone of ZONES) {
    inZone(zone, () => {
      for (const t of times) assert.equal(wallClock.format(parseLeagueDate(t)).replace(' ', 'T'), t, `${t} from ${zone}`);
    });
  }
});

test('missing, unreadable or non-string input is null', () => {
  assert.equal(parseLeagueDate(undefined), null);
  assert.equal(parseLeagueDate(null), null);
  assert.equal(parseLeagueDate(''), null);
  assert.equal(parseLeagueDate('TBA'), null);
  assert.equal(parseLeagueDate(42), null);
  assert.equal(parseLeagueDate({ seconds: 1 }), null);
});
