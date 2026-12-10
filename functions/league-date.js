/**
 * League wall-clock strings to instants, ported from utils/dateUtils.ts as corrected on
 * fix/dst-lock-times (6d31107). The schedule stores New York times with no zone, and the server
 * must read a lock time exactly as the app does, whatever zone the server runs in.
 */
const LEAGUE_TIMEZONE = 'America/New_York';

const LEAGUE_WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

const leagueParts = new Intl.DateTimeFormat('en-US', {
  timeZone: LEAGUE_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});

/** The league zone's offset from UTC at an instant, in ms (EDT is -4h). */
const leagueOffsetAt = (instant) => {
  const p = {};
  leagueParts.formatToParts(new Date(instant)).forEach(({ type, value }) => { p[type] = Number(value); });
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - (instant - (instant % 1000));
};

/**
 * The offset must be the one in force at the answer, not at the input read as some other zone's
 * time: measuring it at the latter put any lock near a clock change an hour out.
 */
const parseLeagueDate = (value) => {
  if (typeof value !== 'string' || !value) return null;

  const m = LEAGUE_WALL_CLOCK.exec(value.trim());
  if (!m) {
    const absolute = new Date(value);
    return Number.isNaN(absolute.getTime()) ? null : absolute;
  }

  const [, y, mo, d, h, mi, s = '0'] = m;
  const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  const before = leagueOffsetAt(wall);
  const first = wall - before;
  const after = leagueOffsetAt(first);
  if (after === before) return new Date(first);
  // A clock change sits between the two guesses. If the post-change offset holds, that is the
  // answer; if not, the wall time fell in the spring-forward gap and never happened, and `first`
  // reads it on the pre-change offset — 02:30 becomes 03:30 EDT.
  const second = wall - after;
  return new Date(leagueOffsetAt(second) === after ? second : first);
};

module.exports = { LEAGUE_TIMEZONE, parseLeagueDate };
