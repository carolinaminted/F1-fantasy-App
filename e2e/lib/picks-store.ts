import { getDoc, patchDoc } from './staging-admin.ts';

export type Lineup = Record<string, unknown>;

// Events in userPicks/{uid} that carry a submittedAt, keyed by event id.
export async function submittedPicks(uid: string): Promise<Record<string, Lineup>> {
  const doc = (await getDoc(`userPicks/${uid}`)) ?? {};
  return Object.fromEntries(Object.entries(doc).filter(([, v]) => !!v && typeof v === 'object' && 'submittedAt' in (v as object))) as Record<string, Lineup>;
}

// Keys are sorted: Firestore returns a map's keys in no fixed order, so plain JSON can differ for equal lineups.
export const withoutTime = ({ submittedAt: _t, ...rest }: Lineup): string => JSON.stringify(Object.fromEntries(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1))));

// Mirrors constants.ts USAGE_LIMITS[EntityClass.B].teams; lib/picks-store.test.ts fails if it drifts.
export const B_TEAM_LIMIT = 5;
// An empty lineup, shaped as PicksForm.tsx getInitialPicks builds it.
const EMPTY_LINEUP = { aTeams: [null, null], bTeam: null, aDrivers: [null, null, null], bDrivers: [null, null], fastestLap: null };

export async function activeBTeam(): Promise<{ id: string; name: string }> {
  const entities = await getDoc('app_state/entities');
  const teams = (entities?.constructors ?? []) as { id: string; name: string; class: string; isActive: boolean }[];
  const team = teams.find((c) => c.class === 'B' && c.isActive);
  if (!team) throw new Error('app_state/entities has no active Class B team');
  return { id: team.id, name: team.name };
}

// Spends a Class B team's whole budget on scored races other than `keep`. The caller snapshots
// userPicks/{uid} first (the restoring fixture), because this overwrites those races' entries.
export async function spendBTeam(uid: string, teamId: string, keep: string): Promise<string[]> {
  const season = await getDoc('season_config/current');
  // Picks for a cancelled race do not count against the limit.
  const cancelled = Object.keys(((await getDoc('app_state/cancelled_events'))?.events ?? {}) as object);
  const races = ((season?.scoredEventIds ?? []) as string[]).filter((id) => id !== keep && !cancelled.includes(id)).slice(0, B_TEAM_LIMIT);
  if (races.length < B_TEAM_LIMIT) throw new Error(`season_config/current.scoredEventIds has ${races.length} races that count besides ${keep}; ${B_TEAM_LIMIT} are needed`);
  await patchDoc(`userPicks/${uid}`, Object.fromEntries(races.map((id) => [id, { ...EMPTY_LINEUP, bTeam: teamId }])));
  return races;
}
