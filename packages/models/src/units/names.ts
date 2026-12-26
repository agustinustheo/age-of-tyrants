// What the name of a model says about the unit it shows.
import type { UnitDef } from '@tyrants/sim';
import { UNITS } from '@tyrants/sim';

/** The model of a woman has the name of the man's, with this behind it. */
export const WOMAN = 'Woman';

/** The name without the ending: a unit of the tables, or what a villager does. */
export const plainName = (t: string): string => (t.endsWith(WOMAN) ? t.slice(0, -WOMAN.length) : t);

/** The tables' entry for a model, the same for a man and a woman. Villagers with a load are models without one. */
export const unitOf = (type: string): UnitDef | undefined =>
  (UNITS as Partial<Record<string, UnitDef>>)[plainName(type)];
