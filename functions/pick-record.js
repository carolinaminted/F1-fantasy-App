const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const storedList = (v) => {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) && v.every((id) => id === null || typeof id === 'string') ? [...v] : undefined;
};
const storedSingle = (v) => {
  if (v === undefined || v === null) return null;
  return typeof v === 'string' ? v : undefined;
};

/**
 * A stored entry in the shape the scorer and the budget expect, or null when it cannot be read
 * safely. Unknown fields are dropped rather than refused: Database Manager edits can leave them on
 * lineups that have always scored, and skipping those would change a valid score.
 */
const normalizePickRecord = (raw) => {
  if (!isPlainObject(raw)) return null;
  const record = {
    aTeams: storedList(raw.aTeams),
    bTeam: storedSingle(raw.bTeam),
    aDrivers: storedList(raw.aDrivers),
    bDrivers: storedList(raw.bDrivers),
    fastestLap: storedSingle(raw.fastestLap),
  };
  if (Object.values(record).includes(undefined)) return null;
  if (raw.penalty !== undefined && raw.penalty !== null) {
    if (typeof raw.penalty !== 'number' || !Number.isFinite(raw.penalty)) return null;
    record.penalty = raw.penalty;
  }
  return record;
};

module.exports = { isPlainObject, normalizePickRecord };
