// About half of the villagers and archers are women. It is the same unit with another picture, so the battle knows
// nothing about it: who is one follows from the unit's number, on every computer and after loading.
import type { UnitModel } from '@tyrants/models';
import { UNIT_MODELS } from '@tyrants/models';

/** The model of a woman has the name of the man's, with this behind it. */
const WOMAN = 'Woman';
const women = new Map(
  UNIT_MODELS.flatMap((t): [UnitModel, UnitModel][] => {
    const w = UNIT_MODELS.find((k) => k === t + WOMAN);
    return w ? [[t, w]] : [];
  }),
);

/** Mixes the number, so that people who were trained one after another do not take turns. */
export function isWoman(id: number): boolean {
  let h = Math.imul(id ^ 0x5bd1e995, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) & 1) === 1;
}

/** The model that shows this unit, for a unit or for what a villager does. */
export const modelFor = (t: UnitModel, id: number): UnitModel => (isWoman(id) && women.get(t)) || t;

/** The name without the ending: a unit of the tables, or what a villager does. */
export const plainName = (t: string): string => (t.endsWith(WOMAN) ? t.slice(0, -WOMAN.length) : t);
