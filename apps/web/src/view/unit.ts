import type { UnitDef } from '@tyrants/sim';
import { UNITS } from '@tyrants/sim';
import { plainName } from './women.ts';

/** The tables' entry for a model, the same for a man and a woman. Villagers with a load are models without one. */
export const unitOf = (type: string): UnitDef | undefined =>
  (UNITS as Partial<Record<string, UnitDef>>)[plainName(type)];
