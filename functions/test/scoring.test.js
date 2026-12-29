const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateEventScore, scoreUserSeason, scoreLeague } = require('../scoring');

const SYSTEM = { grandPrixFinish: [25, 18, 15], sprintFinish: [8, 7], fastestLap: 3, gpQualifying: [3, 2, 1], sprintQualifying: [3, 2, 1] };
const DRIVERS = [{ id: 'nor', constructorId: 'mclaren' }, { id: 'oco', constructorId: 'haas' }, { id: 'lec', constructorId: 'ferrari' }];
const RESULT = { grandPrixFinish: ['nor', 'oco', 'lec'], gpQualifying: ['lec', 'nor'], fastestLap: 'nor', p22Driver: 'oco' };
const PICKS = { aTeams: ['mclaren', null], bTeam: 'haas', aDrivers: ['nor', null, null], bDrivers: ['oco', null], fastestLap: 'nor' };
// Teams: McLaren 25 + Haas 18 (GP), McLaren 2 (quali). Drivers: Norris 25 + Ocon 18 (GP), Norris 2
// (quali). Fastest lap 3. Ocon is the P22 driver.
const BREAKDOWN = { gp: 86, sprint: 0, quali: 4, fl: 3, p22: 1 };

const SEASON = {
  raceResults: { e1: RESULT, e2: RESULT },
  pointsSystem: SYSTEM,
  driversList: DRIVERS,
  scoredEventIds: new Set(['e1', 'e2', 'e3']),
  cancelledEventIds: new Set(),
};

const recordingLogger = () => {
  const lines = [];
  return {
    lines,
    warn: (message, fields) => lines.push({ level: 'warn', message, fields }),
    error: (message, fields) => lines.push({ level: 'error', message, fields }),
  };
};
const pickDoc = (id, data) => ({ id, data: () => data });

test('a valid entry scores exactly as before', () => {
  assert.deepEqual(calculateEventScore(PICKS, RESULT, SYSTEM, DRIVERS), { total: 93, breakdown: BREAKDOWN });
  assert.deepEqual(calculateEventScore({ ...PICKS, penalty: 0.5 }, RESULT, SYSTEM, DRIVERS), { total: 46, breakdown: BREAKDOWN });
  const { raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds } = SEASON;
  assert.deepEqual(
    scoreUserSeason({ e1: PICKS }, raceResults, pointsSystem, driversList, scoredEventIds, cancelledEventIds),
    { totalPoints: 93, breakdown: BREAKDOWN },
  );
});

test('an entry with a field the scorer does not know still scores', () => {
  const logger = recordingLogger();
  const rows = scoreLeague([pickDoc('m1', { e1: { ...PICKS, note: 'legacy', submittedBy: 'm1' } })], SEASON, logger);
  assert.deepEqual(rows, [{ userId: 'm1', totalPoints: 93, breakdown: BREAKDOWN }]);
  assert.deepEqual(logger.lines, []);
});

test('a malformed entry is skipped and logged with uid and eventId while everyone else scores', () => {
  const malformed = { ...PICKS, aDrivers: 5 };
  // The unguarded engine throws on it, which used to abort the whole recalculation.
  assert.throws(() => calculateEventScore(malformed, RESULT, SYSTEM, DRIVERS), TypeError);

  const logger = recordingLogger();
  const rows = scoreLeague([pickDoc('m1', { e1: PICKS, e2: malformed }), pickDoc('m2', { e1: PICKS })], SEASON, logger);
  assert.deepEqual(rows, [
    { userId: 'm1', totalPoints: 93, breakdown: BREAKDOWN },
    { userId: 'm2', totalPoints: 93, breakdown: BREAKDOWN },
  ]);
  assert.deepEqual(logger.lines, [
    { level: 'warn', message: 'scorer_skipped_entry', fields: { event: 'scorer_skipped_entry', uid: 'm1', eventId: 'e2' } },
  ]);
});

test('a member whose picks still throw aborts the recalculation, logged with a stack', () => {
  const unreadable = {};
  Object.defineProperty(unreadable, 'e1', { enumerable: true, get() { throw new Error('unreadable'); } });
  const logger = recordingLogger();
  assert.throws(
    () => scoreLeague([pickDoc('m1', unreadable), pickDoc('m2', { e1: PICKS })], SEASON, logger),
    /scoreLeague: 1 member\(s\) failed to score; aborting the recalculation/,
  );
  assert.equal(logger.lines.length, 1);
  const [line] = logger.lines;
  assert.equal(line.level, 'error');
  assert.equal(line.message, 'scorer_skipped_user');
  assert.equal(line.fields.event, 'scorer_skipped_user');
  assert.equal(line.fields.uid, 'm1');
  assert.equal(line.fields.error, 'unreadable');
  assert.equal(typeof line.fields.stack, 'string');
});

test('entries that would not score are neither read nor logged', () => {
  const logger = recordingLogger();
  const rows = scoreLeague(
    [pickDoc('m1', { e1: PICKS, e2: { aDrivers: 5 }, e3: 'no result yet', old_25: 5 })],
    { ...SEASON, cancelledEventIds: new Set(['e2']) },
    logger,
  );
  assert.deepEqual(rows, [{ userId: 'm1', totalPoints: 93, breakdown: BREAKDOWN }]);
  assert.deepEqual(logger.lines, []);
});

test('a penalty that comes to a whole number of points is not rounded up past it', () => {
  // 25 * 0.28 is 7.000000000000001 in floating point; rounding that up took 8.
  const picks = { aTeams: [], bTeam: null, aDrivers: ['d1'], bDrivers: [], fastestLap: null, penalty: 0.28 };
  const system = { grandPrixFinish: [25], sprintFinish: [], gpQualifying: [], sprintQualifying: [], fastestLap: 0 };
  assert.equal(calculateEventScore(picks, { grandPrixFinish: ['d1'] }, system, []).total, 18);
  // A penalty with a fraction of a point still rounds up, as before.
  assert.equal(calculateEventScore({ ...picks, penalty: 0.1 }, { grandPrixFinish: ['d1'] }, system, []).total, 22);
});
