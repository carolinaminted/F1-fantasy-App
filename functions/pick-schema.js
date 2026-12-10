const { HttpsError } = require('firebase-functions/v2/https');
const { isPlainObject, normalizePickRecord } = require('./pick-record');

/** The lineup PicksForm builds (getInitialPicks): fixed slot counts per category. */
const SLOT_LENGTHS = Object.freeze({ aTeams: 2, aDrivers: 3, bDrivers: 2 });
const SINGLE_SLOTS = Object.freeze(['bTeam', 'fastestLap']);
/** Written by the server or an admin. The form re-sends them from the stored entry; they are dropped. */
const SERVER_FIELDS = Object.freeze(['submittedAt', 'submittedBy', 'penalty', 'penaltyReason']);
const MAX_ID_LENGTH = 64;

const BAD_SHAPE_MESSAGE = 'Your picks could not be read. Reload the page and try again.';
const DUPLICATE_MESSAGE = 'A team or driver is in this lineup twice. One selection each per race.';

const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LENGTH;
const isSlot = (v) => v === null || isId(v);
const hasDuplicate = (ids) => {
  const present = ids.filter(Boolean);
  return new Set(present).size !== present.length;
};
const badShape = (message = BAD_SHAPE_MESSAGE) => new HttpsError('invalid-argument', message, { reason: 'bad_shape' });

const validatePickShape = (picks) => {
  if (!isPlainObject(picks)) throw badShape();
  const allowed = new Set([...Object.keys(SLOT_LENGTHS), ...SINGLE_SLOTS, ...SERVER_FIELDS]);
  if (Object.keys(picks).some((key) => !allowed.has(key))) throw badShape();
  Object.entries(SLOT_LENGTHS).forEach(([field, length]) => {
    const slots = picks[field];
    if (!Array.isArray(slots) || slots.length !== length || !slots.every(isSlot)) throw badShape();
  });
  if (!SINGLE_SLOTS.every((field) => isSlot(picks[field]))) throw badShape();
  if (hasDuplicate([...picks.aTeams, picks.bTeam]) || hasDuplicate([...picks.aDrivers, ...picks.bDrivers])) {
    throw badShape(DUPLICATE_MESSAGE);
  }
  return {
    aTeams: [...picks.aTeams],
    bTeam: picks.bTeam,
    aDrivers: [...picks.aDrivers],
    bDrivers: [...picks.bDrivers],
    fastestLap: picks.fastestLap,
  };
};

module.exports = { validatePickShape, normalizePickRecord, BAD_SHAPE_MESSAGE };
