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

/**
 * A dropdown's options plus the entity already stored in its slot, when today's list no longer
 * offers it (retired, or moved to the other class). Without its option a select shows its
 * placeholder, and a slot holding a real, scored pick reads as empty.
 */
export const optionsWithStored = <T extends { id: string }>(options: T[], storedId: string | null | undefined, everyone: T[]): T[] => {
  if (!storedId || options.some(o => o.id === storedId)) return options;
  const stored = everyone.find(e => e.id === storedId);
  return stored ? [...options, stored] : options;
};

/** The id a new driver or team gets from the code an admin types. */
export const entityIdFrom = (code: string): string => code.toLowerCase().replace(/\s+/g, '_');

/**
 * The entity already holding the id a typed code would become. Two entries with one id cannot be
 * told apart afterwards: editing either rewrites both, and picks and results for that id are ambiguous.
 */
export const entityUsingCode = <T extends { id: string }>(entities: T[], code: string): T | undefined => {
  const id = entityIdFrom(code);
  return entities.find(e => e.id === id);
};
