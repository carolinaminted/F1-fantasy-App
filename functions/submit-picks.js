const { HttpsError } = require('firebase-functions/v2/https');
const { parseScoredEventIds } = require('./season-config');
const { resolveLockState } = require('./pick-lock');
const { validatePickShape, normalizePickRecord, BAD_SHAPE_MESSAGE } = require('./pick-schema');
const { validateLineup } = require('./pick-rules');

const MAX_EVENT_ID_LENGTH = 64;

const refuse = (code, reason, message) => new HttpsError(code, message, { reason });

/** The scored set while the season is active, else null. A malformed config counts as closed. */
const activeScoredEventIds = (seasonSnap) => {
  let ids;
  try {
    ids = parseScoredEventIds(seasonSnap);
  } catch {
    return null;
  }
  return seasonSnap.data().status === 'active' ? ids : null;
};

const readCalendarEvent = (snap, eventId) => {
  const events = snap.exists ? snap.data().events : undefined;
  return Array.isArray(events) ? events.find((e) => e && e.id === eventId) : undefined;
};

/**
 * A member's own lineup for one event, checked before it is written ([C-1]).
 *
 * The uid is always the caller's and there is no on-behalf parameter, so an admin gets no lock
 * bypass here; Admin > Users keeps its own direct write for editing another member. Refusals carry
 * a stable details.reason and never include stored picks.
 */
const submitPicks = async (db, { auth, data, now, FieldValue }) => {
  const { uid } = auth;
  const { eventId, picks } = data || {};
  if (typeof eventId !== 'string' || !eventId || eventId.length > MAX_EVENT_ID_LENGTH) {
    throw refuse('invalid-argument', 'bad_shape', BAD_SHAPE_MESSAGE);
  }

  const [seasonSnap, schedulesSnap, calendarSnap, locksSnap, cancelledSnap] = await Promise.all([
    db.doc('season_config/current').get(),
    db.doc('app_state/event_schedules').get(),
    db.doc('app_state/season_calendar').get(),
    db.doc('app_state/form_locks').get(),
    db.doc('app_state/cancelled_events').get(),
  ]);

  const scoredEventIds = activeScoredEventIds(seasonSnap);
  if (!scoredEventIds) {
    throw refuse('failed-precondition', 'season_closed', 'Picks are closed until the new season opens.');
  }
  if (!scoredEventIds.has(eventId)) {
    throw refuse('failed-precondition', 'not_scored', "This race isn't open for picks.");
  }

  const cancelledEventIds = new Set(Object.keys((cancelledSnap.exists && cancelledSnap.data().events) || {}));
  const lock = resolveLockState({
    eventId,
    schedule: schedulesSnap.exists ? schedulesSnap.data()[eventId] : undefined,
    calendarEvent: readCalendarEvent(calendarSnap, eventId),
    formLocks: locksSnap.exists ? locksSnap.data() : {},
    cancelledEventIds,
    now,
  });
  if (lock.locked) {
    throw refuse('failed-precondition', 'locked', 'Picks for this race are locked.');
  }

  const lineup = validatePickShape(picks);
  const profileRef = db.doc(`users/${uid}`);
  const picksRef = db.doc(`userPicks/${uid}`);
  const entitiesRef = db.doc('app_state/entities');

  await db.runTransaction(async (t) => {
    // A login alone is not membership, as in isMember() in firestore.rules: a purged member's token
    // works until it expires, and scoring would put their picks back on the leaderboard ([SEC-24]).
    // Read here, not earlier, so a purge that lands mid-submission still refuses it.
    if (!(await t.get(profileRef)).exists) {
      throw refuse('permission-denied', 'not_member', 'Only league members can submit picks.');
    }
    const picksSnap = await t.get(picksRef);
    const entitiesSnap = await t.get(entitiesRef);
    const stored = picksSnap.exists ? picksSnap.data() : {};

    const seasonPicks = {};
    Object.entries(stored).forEach(([id, raw]) => {
      const record = normalizePickRecord(raw);
      if (record) seasonPicks[id] = record;
    });
    const entities = entitiesSnap.exists ? entitiesSnap.data() : {};
    const issues = validateLineup({
      picks: lineup,
      eventId,
      seasonPicks,
      scoredEventIds,
      cancelledEventIds,
      allDrivers: Array.isArray(entities.drivers) ? entities.drivers : [],
      allConstructors: Array.isArray(entities.constructors) ? entities.constructors : [],
    });
    if (issues.length > 0) throw refuse('invalid-argument', 'lineup', issues[0].message);

    const previous = stored[eventId] && typeof stored[eventId] === 'object' ? stored[eventId] : {};
    const entry = { ...lineup, submittedAt: FieldValue.serverTimestamp(), submittedBy: uid };
    // Penalties are an admin's; a resubmission must not clear one. Firestore refuses undefined.
    if (previous.penalty !== undefined) entry.penalty = previous.penalty;
    if (previous.penaltyReason !== undefined) entry.penaltyReason = previous.penaltyReason;
    t.set(picksRef, { [eventId]: entry }, { mergeFields: [eventId] });
  });

  return { ok: true };
};

module.exports = { submitPicks };
