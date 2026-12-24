import type { UnitDef } from '@tyrants/sim';
import { UNITS } from '@tyrants/sim';

/** The tables' entry for a model. Villagers with a load are models without one. */
export const unitOf = (type: string): UnitDef | undefined =>
  (UNITS as Partial<Record<string, UnitDef>>)[type];
