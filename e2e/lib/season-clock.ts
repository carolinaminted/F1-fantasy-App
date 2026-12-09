import { getDoc } from './staging-admin.ts';

export const HALF_DAY = 12 * 60 * 60 * 1000;

export type Schedule = { name?: string; hasSprint?: boolean; customLockAt?: string; sprintQualifying?: string; qualifying?: string };
export type CalendarEvent = { id: string; name: string; round: number; hasSprint?: boolean };
export type SeasonEvent = { id: string; name: string; round: number; lockAt: number };

// The lock is chosen the way App.tsx chooses it. Schedule times are league-local (New York), and reading
// one as UTC puts it 4 or 5 hours early; HALF_DAY on each side of a lock absorbs that.
export function lockOf(event: CalendarEvent, sched: Schedule = {}): SeasonEvent {
  const hasSprint = sched.hasSprint ?? event.hasSprint;
  const local = sched.customLockAt || (hasSprint ? sched.sprintQualifying || sched.qualifying : sched.qualifying);
  const lockAt = local ? Date.parse(local.endsWith('Z') ? local : `${local}Z`) : Number.NaN;
  return { id: event.id, name: sched.name || event.name, round: event.round, lockAt };
}

export async function seasonEvents(): Promise<SeasonEvent[]> {
  const calendar = await getDoc('app_state/season_calendar');
  const schedules = (await getDoc('app_state/event_schedules')) ?? {};
  const events = (calendar?.events ?? []) as CalendarEvent[];
  return events.map((e) => lockOf(e, (schedules[e.id] ?? {}) as Schedule)).sort((a, b) => a.round - b.round);
}

// The first race, and the instants half a day before and after its lock.
export async function firstLock(): Promise<{ first: SeasonEvent; events: SeasonEvent[]; before: number; after: number }> {
  const events = await seasonEvents();
  const first = events[0];
  if (!first || !Number.isFinite(first.lockAt)) throw new Error('the first race has no lock time in app_state/event_schedules');
  return { first, events, before: first.lockAt - HALF_DAY, after: first.lockAt + HALF_DAY };
}
