/**
 * Lineup rules, ported from services/pickValidation.ts validateLineup with the usage tally from
 * services/scoringService.ts calculateUsageRollup. Same checks, order and messages:
 * test/fixtures/pick-rules-parity.json runs against both, so a change to one fails a test until
 * the other matches.
 *
 * The slot array is the only record of a pick's class. Usage is counted from the array an id sits
 * in, never from the entity's current class, so a driver who changed class keeps two budgets.
 */
const USAGE_LIMITS = Object.freeze({
  A: Object.freeze({ teams: 10, drivers: 8 }),
  B: Object.freeze({ teams: 5, drivers: 5 }),
});

/** Most severe first: a structurally invalid lineup matters more than an over-spent budget. */
const SEVERITY = Object.freeze({ 'wrong-class': 0, inactive: 1, duplicate: 2, 'over-limit': 3 });

const calculateUsageRollup = (seasonPicks, scoredEventIds, cancelledEventIds = new Set(), excludeEventId) => {
  const teams = {};
  const drivers = {};
  const bump = (bucket, id, cls) => {
    const entry = bucket[id] || (bucket[id] = { A: 0, B: 0 });
    entry[cls] += 1;
  };
  Object.entries(seasonPicks).forEach(([eventId, p]) => {
    if (!scoredEventIds.has(eventId)) return;
    if (cancelledEventIds.has(eventId)) return;
    // The lineup under edit is already saved; counting it would refuse every re-save at the limit.
    if (excludeEventId && eventId === excludeEventId) return;
    p.aTeams.forEach((id) => { if (id) bump(teams, id, 'A'); });
    if (p.bTeam) bump(teams, p.bTeam, 'B');
    p.aDrivers.forEach((id) => { if (id) bump(drivers, id, 'A'); });
    p.bDrivers.forEach((id) => { if (id) bump(drivers, id, 'B'); });
  });
  return { teams, drivers };
};

const validateLineup = ({
  picks,
  eventId,
  seasonPicks,
  scoredEventIds,
  cancelledEventIds = new Set(),
  allDrivers,
  allConstructors,
  existingPicks,
}) => {
  const issues = [];

  const storedBucket = (type, entityClass) => {
    if (!existingPicks) return [];
    if (type === 'teams') return entityClass === 'A' ? existingPicks.aTeams : [existingPicks.bTeam];
    return entityClass === 'A' ? existingPicks.aDrivers : existingPicks.bDrivers;
  };

  const buckets = [
    { ids: picks.aTeams, type: 'teams', entityClass: 'A', label: 'Class A team' },
    { ids: [picks.bTeam], type: 'teams', entityClass: 'B', label: 'Class B team' },
    { ids: picks.aDrivers, type: 'drivers', entityClass: 'A', label: 'Class A driver' },
    { ids: picks.bDrivers, type: 'drivers', entityClass: 'B', label: 'Class B driver' },
  ];

  const find = (id, type) => (type === 'teams' ? allConstructors : allDrivers).find((e) => e.id === id);
  const nameOf = (id, type) => find(id, type)?.name ?? id;

  // 1. Wrong class / inactive
  buckets.forEach(({ ids, type, entityClass, label }) => {
    ids.forEach((id) => {
      if (!id) return;
      if (storedBucket(type, entityClass).includes(id)) return;
      const entity = find(id, type);
      if (!entity) {
        issues.push({ code: 'wrong-class', entityId: id, message: `${id} is no longer on the grid and can't fill a ${label} slot.` });
        return;
      }
      if (entity.class !== entityClass) {
        issues.push({
          code: 'wrong-class',
          entityId: id,
          message: `${entity.name} is now Class ${entity.class} and can't fill a ${label} slot. Pick someone else for that slot.`,
        });
        return;
      }
      if (!entity.isActive) {
        issues.push({ code: 'inactive', entityId: id, message: `${entity.name} is not active this season and can't be picked.` });
      }
    });
  });

  if (picks.fastestLap) {
    const fl = find(picks.fastestLap, 'drivers');
    if (!fl) {
      issues.push({ code: 'wrong-class', entityId: picks.fastestLap, message: `${picks.fastestLap} is no longer on the grid and can't be your Fastest Lap pick.` });
    } else if (!fl.isActive) {
      issues.push({ code: 'inactive', entityId: fl.id, message: `${fl.name} is not active this season and can't be your Fastest Lap pick.` });
    }
  }

  // 2. Duplicates across the class pair. Fastest Lap is exempt: it spends no budget.
  ['teams', 'drivers'].forEach((type) => {
    const seen = new Set();
    buckets
      .filter((b) => b.type === type)
      .flatMap((b) => b.ids)
      .forEach((id) => {
        if (!id) return;
        if (seen.has(id)) {
          issues.push({
            code: 'duplicate',
            entityId: id,
            message: `${nameOf(id, type)} is in this lineup twice. One selection per ${type === 'teams' ? 'team' : 'driver'} per race.`,
          });
        }
        seen.add(id);
      });
  });

  // 3. Over budget. Picks for a cancelled event don't count, so there is nothing to enforce.
  if (!cancelledEventIds.has(eventId)) {
    const baseline = calculateUsageRollup(seasonPicks, scoredEventIds, cancelledEventIds, eventId);
    buckets.forEach(({ ids, type, entityClass }) => {
      const counted = new Set();
      ids.forEach((id) => {
        if (!id || counted.has(id)) return;
        counted.add(id);
        const spent = baseline[type][id]?.[entityClass] ?? 0;
        const limit = USAGE_LIMITS[entityClass][type];
        if (spent + 1 > limit) {
          issues.push({
            code: 'over-limit',
            entityId: id,
            message: `${nameOf(id, type)} has no Class ${entityClass} selections left (${spent} of ${limit} used).`,
          });
        }
      });
    });
  }

  return issues.sort((a, b) => SEVERITY[a.code] - SEVERITY[b.code]);
};

module.exports = { USAGE_LIMITS, calculateUsageRollup, validateLineup };
