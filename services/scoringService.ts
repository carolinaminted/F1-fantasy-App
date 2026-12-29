import { EntityClass } from '../types.ts';
import type { PickSelection, RaceResults, EventResult, UsageRollup, ClassUsage, PointsSystem, Driver, Constructor, EventPointsBreakdown, User } from '../types.ts';
import type { ScoredEventIds } from './seasonConfig.ts';
import { hasEventResults } from '../utils/eventStatus.ts';
import { rankedPlace } from '../utils/rank.ts';

/**
 * Tally season selections per entity *and per class*.
 *
 * Which slot array an id sits in is the record of the class it was picked under, so a driver
 * promoted from B to A mid-season accrues against two independent budgets. Flattening the four
 * arrays into one count per id — as this used to — charged his Class A picks against his Class B
 * allowance the moment he was demoted again.
 *
 * `excludeEventId` drops one event from the tally. Pre-submit validation needs it: the lineup
 * being edited is already saved, so counting it would reject every re-save of an at-limit lineup,
 * including a no-op one. Display never passes it.
 */
export const calculateUsageRollup = (
    seasonPicks: { [eventId: string]: PickSelection },
    scoredEventIds: ScoredEventIds,
    cancelledEventIds: Set<string> = new Set(),
    excludeEventId?: string
): UsageRollup => {
    const teams: { [id: string]: ClassUsage } = {};
    const drivers: { [id: string]: ClassUsage } = {};

    const bump = (bucket: { [id: string]: ClassUsage }, id: string, cls: EntityClass) => {
        const entry = bucket[id] || (bucket[id] = { [EntityClass.A]: 0, [EntityClass.B]: 0 });
        entry[cls] += 1;
    };

    Object.entries(seasonPicks).forEach(([eventId, p]) => {
        // Only events the season config names count — picks outlive the calendar
        if (!scoredEventIds.has(eventId)) return;
        // Skip cancelled events — picks don't count against quotas
        if (cancelledEventIds.has(eventId)) return;
        // Skip the event under edit, when the caller is computing a pre-submit baseline
        if (excludeEventId && eventId === excludeEventId) return;

        p.aTeams.forEach(id => { if(id) bump(teams, id, EntityClass.A); });
        if (p.bTeam) bump(teams, p.bTeam, EntityClass.B);
        p.aDrivers.forEach(id => { if(id) bump(drivers, id, EntityClass.A); });
        p.bDrivers.forEach(id => { if(id) bump(drivers, id, EntityClass.B); });
    });
    
    return { teams, drivers };
};

const getDriverPoints = (driverId: string | null, results: (string | null)[] | undefined, points: number[]) => {
  if (!driverId || !results || !points) return 0;
  const pos = results.indexOf(driverId);
  return pos !== -1 ? (points[pos] || 0) : 0;
};

/** One entity's points in one event, by session. Fastest Lap is its own pick and not in here. */
export interface SessionPoints { gp: number; sprint: number; gpQuali: number; sprintQuali: number }
const ZERO_SESSIONS: SessionPoints = { gp: 0, sprint: 0, gpQuali: 0, sprintQuali: 0 };
export const sessionTotal = (p: SessionPoints) => p.gp + p.sprint + p.gpQuali + p.sprintQuali;

/**
 * One entity's points in a scoring category. Qualifying is both qualifying sessions, which is what
 * breakdown.quali and the Qualifying tile count; a breakdown that listed GP qualifying alone would
 * not add up to them on a sprint weekend.
 */
export const categoryPoints = (p: SessionPoints | undefined, category: 'gp' | 'sprint' | 'quali'): number => {
    if (!p) return 0;
    return category === 'quali' ? p.gpQuali + p.sprintQuali : p[category];
};

/**
 * Every constructor's points in one event. It scans the results, so each team gets the points of
 * whoever drove for it that weekend (the result's driverTeams snapshot, falling back to the current
 * driver list), scored by the result's own scoringSnapshot when it has one.
 */
export const teamSessionPoints = (results: EventResult, activeSystem: PointsSystem, driversList: Driver[]): Record<string, SessionPoints> => {
    const pointsSystem = results.scoringSnapshot || activeSystem;
    const teamScores: Record<string, SessionPoints> = {};
    const constructorFor = (driverId: string): string | undefined =>
        // || not ??: an empty snapshot entry falls back to the driver list, as it always has (and as functions/scoring.js does).
        results.driverTeams?.[driverId] || driversList.find(d => d.id === driverId)?.constructorId;
    const award = (driverId: string | null, posIndex: number, pointsArray: number[], type: keyof SessionPoints) => {
        if (!driverId) return;
        const constructorId = constructorFor(driverId);
        if (!constructorId) return;
        teamScores[constructorId] ??= { ...ZERO_SESSIONS };
        // Defensive check: ensure pointsArray exists before accessing index
        teamScores[constructorId][type] += (pointsArray && pointsArray[posIndex]) ? pointsArray[posIndex] : 0;
    };
    results.grandPrixFinish?.forEach((dId, idx) => award(dId, idx, pointsSystem.grandPrixFinish, 'gp'));
    results.sprintFinish?.forEach((dId, idx) => award(dId, idx, pointsSystem.sprintFinish, 'sprint'));
    results.gpQualifying?.forEach((dId, idx) => award(dId, idx, pointsSystem.gpQualifying, 'gpQuali'));
    results.sprintQualifying?.forEach((dId, idx) => award(dId, idx, pointsSystem.sprintQualifying, 'sprintQuali'));
    return teamScores;
};

/** One driver's points in one event, scored by the result's own scoringSnapshot when it has one. */
export const driverSessionPoints = (driverId: string, results: EventResult, activeSystem: PointsSystem): SessionPoints => {
    const pointsSystem = results.scoringSnapshot || activeSystem;
    return {
        gp: getDriverPoints(driverId, results.grandPrixFinish, pointsSystem.grandPrixFinish),
        sprint: getDriverPoints(driverId, results.sprintFinish, pointsSystem.sprintFinish),
        gpQuali: getDriverPoints(driverId, results.gpQualifying, pointsSystem.gpQualifying),
        sprintQuali: getDriverPoints(driverId, results.sprintQualifying, pointsSystem.sprintQualifying),
    };
};

export const calculatePointsForEvent = (
  picks: PickSelection,
  results: EventResult,
  activeSystem: PointsSystem,
  driversList: Driver[]
): EventPointsBreakdown => {
    // --- SCORING SNAPSHOT LOGIC ---
    // If the result has a specific scoring snapshot saved, use it.
    // Otherwise, fallback to the currently active system passed in.
    const pointsSystem = results.scoringSnapshot || activeSystem;

    const teamScores = teamSessionPoints(results, activeSystem, driversList);

    // --- 2. CALCULATE USER TOTALS FROM PICKS ---

    let teamGrandPrixPoints = 0;
    let teamSprintPoints = 0;
    let teamGpQualifyingPoints = 0;
    let teamSprintQualifyingPoints = 0;

    // Sum Team Points
    // A team counts once however many slots hold it, as in functions/scoring.js.
    const pickedTeams = new Set([...(picks.aTeams || []), picks.bTeam].filter(Boolean) as string[]);
    pickedTeams.forEach(teamId => {
        const scores = teamScores[teamId];
        if (scores) {
            teamGrandPrixPoints += scores.gp;
            teamSprintPoints += scores.sprint;
            teamGpQualifyingPoints += scores.gpQuali;
            teamSprintQualifyingPoints += scores.sprintQuali;
        }
    });

    // Sum Driver Points
    let driverGrandPrixPoints = 0;
    let driverSprintPoints = 0;
    let driverGpQualifyingPoints = 0;
    let driverSprintQualifyingPoints = 0;

    const allPickedDrivers = [...(picks.aDrivers || []), ...(picks.bDrivers || [])].filter(Boolean) as string[];
    allPickedDrivers.forEach(driverId => {
        const p = driverSessionPoints(driverId, results, activeSystem);
        driverGrandPrixPoints += p.gp;
        driverSprintPoints += p.sprint;
        driverGpQualifyingPoints += p.gpQuali;
        driverSprintQualifyingPoints += p.sprintQuali;
    });

    // Fastest Lap
    let fastestLapPoints = 0;
    if (picks.fastestLap && picks.fastestLap === results.fastestLap) {
        fastestLapPoints = pointsSystem.fastestLap || 0;
    }

    // P22 Tracker (No Points, Just Count)
    let p22Count = 0;
    if (results.p22Driver && allPickedDrivers.includes(results.p22Driver)) {
        p22Count = 1;
    }

    const grandPrixPoints = teamGrandPrixPoints + driverGrandPrixPoints;
    const sprintPoints = teamSprintPoints + driverSprintPoints;
    const gpQualifyingPoints = teamGpQualifyingPoints + driverGpQualifyingPoints;
    const sprintQualifyingPoints = teamSprintQualifyingPoints + driverSprintQualifyingPoints;

    const rawTotal = grandPrixPoints + sprintPoints + gpQualifyingPoints + sprintQualifyingPoints + fastestLapPoints;

    // --- 3. APPLY PENALTIES ---
    // If penalty exists (0.2 for 20%), deduct from total
    let penaltyPoints = 0;
    let totalPoints = rawTotal;

    if (picks.penalty && picks.penalty > 0) {
        // Rounded up to be strict, but from six places: 25 * 0.28 is 7.000000000000001, and
        // rounding that up took 8. Must match functions/scoring.js.
        penaltyPoints = Math.ceil(Math.round(rawTotal * picks.penalty * 1e6) / 1e6);
        totalPoints = rawTotal - penaltyPoints;
    }

    return { totalPoints, grandPrixPoints, sprintPoints, fastestLapPoints, gpQualifyingPoints, sprintQualifyingPoints, penaltyPoints, p22Count };
};

export interface SelectionYield { picks: number; points: number; average: number }

/**
 * For every driver and team this member picked: the selections that counted, the slot points they
 * earned (GP, Sprint, Qualifying, Sprint Quali; no Fastest Lap, no penalty) and the average per pick.
 * A selection counts once its race is scored, as in calculateScoreRollup. Uses the same per-entity
 * maths as calculatePointsForEvent, so a race's yields add up to its total. Client-side over data
 * the Profile already holds: no reads or writes of its own.
 */
export const calculateSelectionYield = (
  seasonPicks: { [eventId: string]: PickSelection },
  raceResults: RaceResults,
  activeSystem: PointsSystem,
  driversList: Driver[],
  scoredEventIds: ScoredEventIds,
  cancelledEventIds: Set<string> = new Set()
): { drivers: Record<string, SelectionYield>; teams: Record<string, SelectionYield> } => {
    const drivers: Record<string, SelectionYield> = {};
    const teams: Record<string, SelectionYield> = {};
    const add = (map: Record<string, SelectionYield>, id: string, points: number) => {
        map[id] ??= { picks: 0, points: 0, average: 0 };
        map[id].picks += 1;
        map[id].points += points;
    };

    Object.entries(seasonPicks).forEach(([eventId, picks]) => {
        if (!scoredEventIds.has(eventId) || cancelledEventIds.has(eventId)) return;
        const results: EventResult | undefined = raceResults[eventId];
        if (!hasEventResults(results)) return;
        const teamScores = teamSessionPoints(results!, activeSystem, driversList);
        // A team counts once however many slots hold it, as in calculatePointsForEvent.
        new Set([...(picks.aTeams || []), picks.bTeam].filter(Boolean) as string[])
            .forEach(id => add(teams, id, sessionTotal(teamScores[id] ?? ZERO_SESSIONS)));
        ([...(picks.aDrivers || []), ...(picks.bDrivers || [])].filter(Boolean) as string[])
            .forEach(id => add(drivers, id, sessionTotal(driverSessionPoints(id, results!, activeSystem))));
    });

    for (const map of [drivers, teams]) {
        for (const y of Object.values(map)) y.average = y.points / y.picks;
    }
    return { drivers, teams };
};

export const calculateScoreRollup = (
  seasonPicks: { [eventId: string]: PickSelection },
  raceResults: RaceResults,
  pointsSystem: PointsSystem,
  driversList: Driver[],
  scoredEventIds: ScoredEventIds,
  cancelledEventIds: Set<string> = new Set()
) => {
    let grandPrixPoints = 0;
    let sprintPoints = 0;
    let fastestLapPoints = 0;
    let gpQualifyingPoints = 0;
    let sprintQualifyingPoints = 0;
    let penaltyPoints = 0;
    let totalPoints = 0;
    let p22Count = 0;

    Object.entries(seasonPicks).forEach(([eventId, picks]) => {
      // Only events the season config names count — picks outlive the calendar
      if (!scoredEventIds.has(eventId)) return;
      // Skip cancelled events — no points awarded
      if (cancelledEventIds.has(eventId)) return;

      const results: EventResult | undefined = raceResults[eventId];
      if (!results) return; // No results for this event yet

      const eventPoints = calculatePointsForEvent(picks, results, pointsSystem, driversList);
      
      grandPrixPoints += eventPoints.grandPrixPoints;
      sprintPoints += eventPoints.sprintPoints;
      fastestLapPoints += eventPoints.fastestLapPoints;
      gpQualifyingPoints += eventPoints.gpQualifyingPoints;
      sprintQualifyingPoints += eventPoints.sprintQualifyingPoints;
      penaltyPoints += eventPoints.penaltyPoints;
      totalPoints += eventPoints.totalPoints;
      p22Count += eventPoints.p22Count;
    });

    return { totalPoints, grandPrixPoints, sprintPoints, fastestLapPoints, gpQualifyingPoints, sprintQualifyingPoints, penaltyPoints, p22Count };
};

/**
 * Shapes public_users rows for the leaderboard views. Points, breakdown and rank are all
 * server-calculated (recalculateEntireLeague) and shown as stored: the client never scores or
 * ranks the league, so Standings and the Dashboard cannot disagree. Rows arrive already ordered
 * by totalPoints from the query.
 */
export const processLeaderboardStats = (users: User[], currentUser: User | null): User[] =>
    users.map(user => ({
        ...user,
        // Show a just-edited name before the next recalc repairs public_users.
        displayName: currentUser && user.id === currentUser.id ? currentUser.displayName : user.displayName,
        totalPoints: user.totalPoints ?? 0,
        breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0, ...user.breakdown },
        rank: rankedPlace(user.rank),
        displayRank: rankedPlace(user.rank),
    }));
