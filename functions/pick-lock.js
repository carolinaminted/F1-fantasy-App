const { parseLeagueDate } = require('./league-date');

/**
 * The instant picks lock, with the app's precedence (App.tsx mergedEvents): customLockAt, else
 * sprint qualifying on a sprint weekend, else qualifying, else the calendar's lockAtUtc. The
 * schedule's hasSprint wins over the calendar's, as it does in the app.
 */
const lockInstant = (schedule, calendarEvent) => {
  const fallback = calendarEvent ? calendarEvent.lockAtUtc : undefined;
  if (!schedule) return parseLeagueDate(fallback);
  const hasSprint = schedule.hasSprint !== undefined ? schedule.hasSprint : !!(calendarEvent && calendarEvent.hasSprint);
  const raw = schedule.customLockAt
    || (hasSprint ? (schedule.sprintQualifying || schedule.qualifying) : schedule.qualifying)
    || fallback;
  return parseLeagueDate(raw);
};

/**
 * Whether a member may still submit their own picks for an event. Fails closed: the server cannot
 * tell a schedule that was never imported from one that is wrong, so no readable lock time means
 * locked.
 */
const resolveLockState = ({ eventId, schedule, calendarEvent, formLocks = {}, cancelledEventIds = new Set(), now }) => {
  if (cancelledEventIds.has(eventId)) return { locked: true, reason: 'cancelled' };
  if (formLocks && formLocks[eventId]) return { locked: true, reason: 'form_lock' };
  const lockAt = lockInstant(schedule, calendarEvent);
  if (!lockAt) return { locked: true, reason: 'no_deadline' };
  if (lockAt.getTime() <= now.getTime()) return { locked: true, reason: 'deadline' };
  return { locked: false, reason: null };
};

module.exports = { resolveLockState };
