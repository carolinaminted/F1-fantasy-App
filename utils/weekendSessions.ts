import { parseLeagueDate, LEAGUE_TIMEZONE, leagueZoneName } from './dateUtils.ts';
import type { EventSchedule } from '../types.ts';

export type WeekendSessionId = 'fp1' | 'fp2' | 'fp3' | 'sprintQualifying' | 'sprint' | 'qualifying' | 'race';

/** `zone` is the short name (EST or EDT) in force at that session. */
export interface WeekendSession { id: WeekendSessionId; label: string; time: string; zone: string }
export interface WeekendDay { heading: string; sessions: WeekendSession[] }

const STANDARD: [WeekendSessionId, string][] = [['fp1', 'Practice 1'], ['fp2', 'Practice 2'], ['fp3', 'Practice 3'], ['qualifying', 'Qualifying'], ['race', 'Grand Prix']];
const SPRINT: [WeekendSessionId, string][] = [['fp1', 'Practice 1'], ['sprintQualifying', 'Sprint Quali'], ['sprint', 'Sprint'], ['qualifying', 'Qualifying'], ['race', 'Grand Prix']];

// Days are the league's (New York) days, not the browser's: a session after midnight in New York
// is filed under the next day for every member, matching the times shown beside it.
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: LEAGUE_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const dayHeading = new Intl.DateTimeFormat('en-US', { timeZone: LEAGUE_TIMEZONE, weekday: 'long', month: 'short', day: 'numeric' });
const clock = new Intl.DateTimeFormat('en-US', { timeZone: LEAGUE_TIMEZONE, hour: '2-digit', minute: '2-digit' });

/**
 * The weekend's sessions grouped by league day in time order; sessions with no time go in `tba`.
 * `zoneName` is the long zone name when one covers every session, and null when New York changes
 * its clocks during the weekend, so each time has to carry its own zone.
 */
export const weekendSessionDays = (
  schedule: Pick<EventSchedule, WeekendSessionId> | undefined,
  hasSprint: boolean,
  raceTime: string | undefined,
): { days: WeekendDay[]; tba: Omit<WeekendSession, 'time' | 'zone'>[]; zoneName: string | null } => {
  const timed: { session: WeekendSession; at: Date; raw?: string }[] = [];
  const tba: Omit<WeekendSession, 'time' | 'zone'>[] = [];
  for (const [id, label] of hasSprint ? SPRINT : STANDARD) {
    const raw = id === 'race' ? raceTime : schedule?.[id];
    const at = parseLeagueDate(raw);
    if (at) timed.push({ session: { id, label, time: clock.format(at), zone: leagueZoneName(raw, 'short') ?? '' }, at, raw });
    else tba.push({ id, label });
  }
  timed.sort((a, b) => a.at.getTime() - b.at.getTime());

  const days = new Map<string, WeekendDay>();
  for (const { session, at } of timed) {
    const key = dayKey.format(at);
    if (!days.has(key)) days.set(key, { heading: dayHeading.format(at), sessions: [] });
    days.get(key)!.sessions.push(session);
  }
  const zones = new Set(timed.map(t => leagueZoneName(t.raw)));
  const zoneName = zones.size === 1 ? [...zones][0] : null;
  return { days: [...days.values()], tba, zoneName };
};
