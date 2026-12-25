// What a faction is good at. A computer player puts its gold and food into that first, and buys the others with what is
// left, so that an army of Iron is not the same as one of Ivory.
import { amount, costKeys } from '../data/cost.ts';
import { FACTIONS } from '../data/factions.ts';
import type { UnitId } from '../data/ids.ts';
import { unlockedUnits } from '../data/select.ts';
import type { Cost } from '../data/types.ts';
import { UNITS } from '../data/units.ts';
import { unitOk } from '../rules.ts';
import type { Building, Unit } from '../types.ts';
import type { Turn } from './turn.ts';

/** Soldiers it wants first, whatever they are, and as many again for each age. */
const BASE = 5;
/** How likely a building that can train the favourite does. */
export const SURE = 0.8;

export interface Favourite {
  type: UnitId;
  /** Where it can train one now. */
  at: Building[];
}

/** The best its faction has that it could train now, or null while it needs anyone it can get. */
export function favourite(t: Turn, military: readonly Unit[]): Favourite | null {
  const { p } = t;
  if (t.threat || military.length < BASE * (1 + p.age)) {
    return null;
  }
  const n = (type: UnitId) => military.filter((u) => u.type === type).length;
  for (const [type, most, wet] of FACTIONS[p.faction].ai.best) {
    if (unitOk(p, type) || (wet && !t.naval) || n(type) >= most * military.length) {
      continue;
    }
    if (t.noLand && UNITS[type].domain === 'land') {
      continue; // it could not get to the enemy
    }
    const at = t.done.filter((b) => unlockedUnits(p.faction, b.type).includes(type));
    if (at.length) {
      return { type, at };
    }
  }
  return null;
}

/** Whether the price of the favourite is still there after buying this. */
export function leaves(t: Turn, cost: Cost, star: Favourite | null): boolean {
  if (!star) {
    return true;
  }
  const price = t.p.us[star.type].cost;
  return costKeys(cost).every(
    (k) =>
      !amount(price, k) || t.p.res[k] - amount(t.reserved, k) - amount(cost, k) >= amount(price, k),
  );
}
