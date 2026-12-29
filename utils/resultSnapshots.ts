import type { Driver, EventResult, PointsSystem } from '../types.ts';
import { hasEventResults } from './eventStatus.ts';

/**
 * The team and points-table snapshots to store with a results save. A race that already has
 * results keeps the ones it was scored under: both engines score from them, so stamping today's
 * on a later correction would re-score the race under a transfer or a table that came after it.
 * Deleting the results and entering them again is how a race gets stamped afresh.
 */
export const snapshotsForSave = (stored: EventResult | undefined, drivers: Driver[], activeSystem: PointsSystem) => {
  const today: { [driverId: string]: string } = Object.fromEntries(drivers.map(d => [d.id, d.constructorId]));
  if (!stored || !hasEventResults(stored)) return { driverTeams: today, scoringSnapshot: activeSystem };
  return {
    driverTeams: { ...today, ...stored.driverTeams },
    scoringSnapshot: stored.scoringSnapshot ?? activeSystem,
  };
};
