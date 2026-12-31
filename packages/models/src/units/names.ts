// What the name of a model says about the unit it shows, and which model a unit has after an upgrade of its line.
import type { TechDef, TechId, UnitDef, UnitId } from '@tyrants/sim';
import { TECHS, UNITS } from '@tyrants/sim';

/** The model of a woman has the name of the man's, with this behind it. */
export const WOMAN = 'Woman';

/** The name without the ending: a unit of the tables, or what a villager does. Every stage of a line is the same unit. */
export const plainName = (t: string): string => t.replace(/\d*(Woman)?$/, '');

/** The tables' entry for a model, the same for a man and a woman. Villagers with a load are models without one. */
export const unitOf = (type: string): UnitDef | undefined =>
  (UNITS as Partial<Record<string, UnitDef>>)[plainName(type)];

/** The upgrades of each line of units, first to last. */
const LINES = new Map<UnitId, TechDef[]>();
for (const t of Object.values(TECHS)) {
  if (t.line) {
    const [unit] = t.line;
    LINES.set(unit, [...(LINES.get(unit) ?? []), t]);
  }
}
export const upgradesOf = (unit: UnitId): readonly TechDef[] => LINES.get(unit) ?? [];

/** How many of its upgrades a unit has when these technologies are known. */
export function stageOf(
  unit: UnitId,
  known: Iterable<TechId> & { has(t: TechId): boolean },
): number {
  let n = 0;
  for (const t of LINES.get(unit) ?? []) {
    n += Number(known.has(t.id));
  }
  return n;
}
/** The model of a unit after that many upgrades: `flanker`, `flanker2`, `flanker3`. */
export const stageName = (unit: UnitId, stage: number): string =>
  stage ? `${unit}${stage + 1}` : unit;
