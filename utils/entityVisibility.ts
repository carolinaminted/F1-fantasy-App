interface Retirable { id: string; isActive: boolean }

/**
 * Member-facing lists show retired drivers and teams only where this season already used them,
 * so a mid-season retirement keeps its history while a retired entity nobody picked disappears.
 */
export const listedEntities = <T extends Retirable>(entities: T[], used: (id: string) => boolean): T[] =>
  entities.filter(e => e.isActive || used(e.id));

/** Selections still available across a group. A retired entity's unspent allowance can never be spent. */
export const remainingBudget = (entities: Retirable[], usage: { [id: string]: number }, limit: number): number =>
  entities.reduce((n, e) => (e.isActive ? n + Math.max(0, limit - (usage[e.id] || 0)) : n), 0);
