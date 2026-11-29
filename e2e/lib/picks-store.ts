import { getDoc } from './staging-admin.ts';

export type Lineup = Record<string, unknown>;

// Events in userPicks/{uid} that carry a submittedAt, keyed by event id.
export async function submittedPicks(uid: string): Promise<Record<string, Lineup>> {
  const doc = (await getDoc(`userPicks/${uid}`)) ?? {};
  return Object.fromEntries(Object.entries(doc).filter(([, v]) => !!v && typeof v === 'object' && 'submittedAt' in (v as object))) as Record<string, Lineup>;
}

export const withoutTime = ({ submittedAt: _t, ...rest }: Lineup): string => JSON.stringify(rest);
