// public_users.rank is 999 until recalculateEntireLeague ranks a member, which it never does for a
// member with no picks. Every reader goes through rankedPlace so that placeholder never shows.
const UNRANKED = 999;

export const rankedPlace = (rank: unknown): number | undefined =>
  typeof rank === 'number' && rank !== UNRANKED ? rank : undefined;

export const placeLabel = (rank: number | undefined): string => (rank ? `P${rank}` : '—');

export const rankOrDash = (rank: number | undefined): number | string => rank ?? '—';
