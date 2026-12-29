import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateUsageRollup, calculateScoreRollup, calculateSelectionYield, processLeaderboardStats } from './scoringService.ts';
import { toScoredEventIds, parseSeasonConfig, parseSeasonCalendar } from './seasonConfig.ts';
import { EntityClass, type User } from '../types.ts';

const pick = { aTeams: ['mcl', null], bTeam: 'hass', aDrivers: ['nor', null, null], bDrivers: ['oco', null, null], fastestLap: 'nor' } as any;
const system = { grandPrixFinish: [25, 18], sprintFinish: [8], fastestLap: 3, gpQualifying: [3], sprintQualifying: [3] } as any;
const results = { a_26: { grandPrixFinish: ['nor', 'oco'], fastestLap: 'nor' }, old_25: { grandPrixFinish: ['nor'] } } as any;
const drivers = [{ id: 'nor', constructorId: 'mcl' }, { id: 'oco', constructorId: 'hass' }] as any;

test('only events in the scored set count toward the score', () => {
  const picks = { a_26: pick, old_25: pick };
  const scored = calculateScoreRollup(picks, results, system, drivers, toScoredEventIds(['a_26']));
  const both = calculateScoreRollup(picks, results, system, drivers, toScoredEventIds(['a_26', 'old_25']));
  assert.ok(scored.totalPoints > 0);
  assert.ok(both.totalPoints > scored.totalPoints);
});

test('an empty scored set scores nothing', () => {
  assert.equal(calculateScoreRollup({ a_26: pick }, results, system, drivers, toScoredEventIds([])).totalPoints, 0);
});

test('usage only counts scored events', () => {
  const usage = calculateUsageRollup({ a_26: pick, old_25: pick }, toScoredEventIds(['a_26']));
  assert.equal(usage.drivers.nor[EntityClass.A], 1);
});

test('parseSeasonConfig returns ids, season id and label, and rejects anything incomplete', () => {
  const parsed = parseSeasonConfig({ activeSeasonId: '2026', label: '2026 Season', status: 'active', scoredEventIds: ['a_26'] })!;
  assert.deepEqual([...parsed.scoredEventIds], ['a_26']);
  assert.equal(parsed.seasonId, '2026');
  assert.equal(parsed.label, '2026 Season');
  assert.equal(parsed.status, 'active');
  assert.deepEqual(parsed.champions, []);
  assert.deepEqual(parseSeasonConfig({ activeSeasonId: '2026', label: 'x', status: 'concluded', champions: ['u1', 7], scoredEventIds: ['a_26'] })!.champions, ['u1']);
  assert.equal(parseSeasonConfig({ activeSeasonId: '2026', label: 'x', status: 'paused', scoredEventIds: ['a_26'] }), null);
  assert.equal(parseSeasonConfig({ activeSeasonId: '2026', label: 'x', scoredEventIds: ['a_26'] }), null);
  // Setup mode has no scored events yet; any other status must have some.
  assert.equal(parseSeasonConfig({ activeSeasonId: '2027', label: 'x', status: 'setup', scoredEventIds: [] })!.scoredEventIds.size, 0);
  assert.equal(parseSeasonConfig({ activeSeasonId: '2027', label: 'x', status: 'active', scoredEventIds: [] }), null);
  assert.equal(parseSeasonConfig(undefined), null);
  assert.equal(parseSeasonConfig({ activeSeasonId: '2026', label: '2026 Season', scoredEventIds: [] }), null);
  assert.equal(parseSeasonConfig({ activeSeasonId: '2026', scoredEventIds: ['a_26'] }), null);
  assert.equal(parseSeasonConfig({ label: 'x', scoredEventIds: ['a_26'] }), null);
});

test('parseSeasonCalendar restores the Event shape in round order and rejects bad input', () => {
  const ev = (id: string, round: number) => ({ id, round, name: 'N', country: 'C', location: 'L', circuit: 'K', hasSprint: false });
  const events = parseSeasonCalendar({ seasonId: '2026', events: [ev('b_26', 2), ev('a_26', 1)] })!;
  assert.deepEqual(events.map((e) => e.id), ['a_26', 'b_26']);
  assert.equal(events[0].lockAtUtc, '');
  assert.equal(events[0].softDeadlineUtc, '');
  assert.equal(parseSeasonCalendar(undefined), null);
  assert.equal(parseSeasonCalendar({ events: [] }), null);
  assert.equal(parseSeasonCalendar({ events: [{ id: 'a_26' }] }), null);
});

test('parseSeasonConfig exposes a well-formed final podium, sorted, and drops bad entries', () => {
  const base = { activeSeasonId: '2026', label: '2026 Season', status: 'concluded', scoredEventIds: ['a_26'] };
  const parsed = parseSeasonConfig({ ...base, finalPodium: [
    { uid: 'u3', displayName: 'Tres', totalPoints: 50, finalRank: 3 },
    { uid: 'u1', displayName: 'Uno', totalPoints: 90, finalRank: 1 },
    { displayName: 'No uid', totalPoints: 10, finalRank: 2 },
    { uid: 'u9', displayName: 'Bad rank', totalPoints: 10, finalRank: 'two' },
    { uid: 'u2', displayName: 'Dos', totalPoints: 90, finalRank: 1 },
  ] })!;
  assert.deepEqual(parsed.finalPodium.map((p) => p.uid), ['u2', 'u1', 'u3']);
  assert.deepEqual(parseSeasonConfig(base)!.finalPodium, []);
});

test('parseSeasonConfig exposes the P22 Award, drops bad entries, and defaults to none', () => {
  const base = { activeSeasonId: '2026', label: '2026 Season', status: 'concluded', scoredEventIds: ['a_26'] };
  const parsed = parseSeasonConfig({ ...base, p22Award: [
    { uid: 'u2', displayName: 'Zed', p22Count: 4, finalRank: 9 },
    { uid: 'u1', displayName: 'Abe', p22Count: 4, finalRank: 2 },
    { uid: 'u3', displayName: 'Zero', p22Count: 0, finalRank: 5 },
    { displayName: 'No uid', p22Count: 4, finalRank: 1 },
  ] })!;
  assert.deepEqual(parsed.p22Award.map((p) => p.uid), ['u1', 'u2']);
  assert.deepEqual(parseSeasonConfig(base)!.p22Award, []);
});

// --- Selection yield: average points per pick, per driver and per team ----------------------

const yieldPick = (over: object = {}) =>
  ({ aTeams: ['mcl', null], bTeam: 'hass', aDrivers: ['nor', null, null], bDrivers: ['oco', null, null], fastestLap: 'nor', ...over }) as any;

test('a driver\'s yield is the slot points summed over his scored picks, divided by the picks', () => {
  const res = { r1: { grandPrixFinish: ['nor', 'oco'], gpQualifying: ['nor'] }, r2: { grandPrixFinish: ['oco', 'nor'] } } as any;
  const y = calculateSelectionYield({ r1: yieldPick(), r2: yieldPick() }, res, system, drivers, toScoredEventIds(['r1', 'r2']));
  // nor: r1 25 + quali 3 = 28, r2 18 -> 46 over 2 picks. Fastest Lap is its own slot and stays out.
  assert.deepEqual(y.drivers.nor, { picks: 2, points: 46, average: 23 });
  assert.deepEqual(y.drivers.oco, { picks: 2, points: 43, average: 21.5 });
});

test('a team earns its drivers\' points that race, by the result\'s own team snapshot', () => {
  const res = { r1: { grandPrixFinish: ['nor', 'oco'], driverTeams: { nor: 'mcl', oco: 'mcl' } } } as any;
  const y = calculateSelectionYield({ r1: yieldPick() }, res, system, drivers, toScoredEventIds(['r1']));
  assert.deepEqual(y.teams.mcl, { picks: 1, points: 43, average: 43 });
  assert.deepEqual(y.teams.hass, { picks: 1, points: 0, average: 0 });
});

test('cancelled, unscored and resultless races add no picks', () => {
  const res = { r1: { grandPrixFinish: ['nor'] }, r2: { grandPrixFinish: ['nor'] }, r3: { grandPrixFinish: [null] } } as any;
  const picks = { r1: yieldPick(), r2: yieldPick(), r3: yieldPick(), r4: yieldPick(), old: yieldPick() };
  const y = calculateSelectionYield(picks, res, system, drivers, toScoredEventIds(['r1', 'r2', 'r3', 'r4']), new Set(['r2']));
  assert.equal(y.drivers.nor.picks, 1);
});

test('each race scores with its own saved points system', () => {
  const res = { r1: { grandPrixFinish: ['nor'], scoringSnapshot: { ...system, grandPrixFinish: [10] } } } as any;
  const y = calculateSelectionYield({ r1: yieldPick() }, res, system, drivers, toScoredEventIds(['r1']));
  assert.equal(y.drivers.nor.points, 10);
});

test('the yield and the race total come from the same per-entity maths', () => {
  const res = { r1: { grandPrixFinish: ['nor', 'oco'], sprintFinish: ['oco'], gpQualifying: ['nor'], sprintQualifying: ['oco'] } } as any;
  const picks = yieldPick({ fastestLap: null });
  const y = calculateSelectionYield({ r1: picks }, res, system, drivers, toScoredEventIds(['r1']));
  const sum = Object.values(y.drivers).concat(Object.values(y.teams)).reduce((n, e) => n + e.points, 0);
  assert.equal(sum, calculateScoreRollup({ r1: picks }, res, system, drivers, toScoredEventIds(['r1'])).totalPoints);
});

test('an empty driverTeams entry falls back to the driver list, as functions/scoring.js does', () => {
  const res = { r1: { grandPrixFinish: ['nor'], driverTeams: { nor: '' } } } as any;
  const y = calculateSelectionYield({ r1: yieldPick() }, res, system, drivers, toScoredEventIds(['r1']));
  assert.equal(y.teams.mcl.points, 25);
});

test('processLeaderboardStats: the 999 placeholder becomes no rank, a real rank is kept', () => {
  const rows = processLeaderboardStats([
    { id: 'a', displayName: 'Abe', email: '', totalPoints: 100, rank: 1 } as User,
    { id: 'n', displayName: 'New', email: '', totalPoints: 0, rank: 999 } as User,
  ], null);
  assert.deepEqual(rows.map((r) => [r.id, r.rank, r.displayRank]), [['a', 1, 1], ['n', undefined, undefined]]);
});

test('the Qualifying category counts both qualifying sessions, as the standings breakdown does', async () => {
  const { categoryPoints } = await import('./scoringService.ts') as unknown as {
    categoryPoints: (p: { gp: number; sprint: number; gpQuali: number; sprintQuali: number } | undefined, c: 'gp' | 'sprint' | 'quali') => number;
  };
  const points = { gp: 25, sprint: 8, gpQuali: 3, sprintQuali: 2 };
  assert.equal(categoryPoints(points, 'quali'), 5);
  assert.equal(categoryPoints(points, 'gp'), 25);
  assert.equal(categoryPoints(points, 'sprint'), 8);
  assert.equal(categoryPoints(undefined, 'quali'), 0);
});

test('a penalty that comes to a whole number of points is not rounded up past it', async () => {
  const { calculatePointsForEvent } = await import('./scoringService.ts');
  // 25 * 0.28 is 7.000000000000001 in floating point; rounding that up took 8.
  const picks = { aTeams: [], bTeam: null, aDrivers: ['d1'], bDrivers: [], fastestLap: null, penalty: 0.28 } as any;
  const table = { grandPrixFinish: [25], sprintFinish: [], gpQualifying: [], sprintQualifying: [], fastestLap: 0 } as any;
  const scored = calculatePointsForEvent(picks, { grandPrixFinish: ['d1'], fastestLap: null, p22Driver: null }, table, []);
  assert.equal(scored.penaltyPoints, 7);
  assert.equal(scored.totalPoints, 18);
  const tenth = calculatePointsForEvent({ ...picks, penalty: 0.1 }, { grandPrixFinish: ['d1'], fastestLap: null, p22Driver: null }, table, []);
  assert.equal(tenth.penaltyPoints, 3);
});
