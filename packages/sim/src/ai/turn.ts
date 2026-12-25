// One decision of a computer player: everything it looks at, gathered once.
import { amount, costKeys } from '../data/cost.ts';
import type { BuildingId } from '../data/ids.ts';
import type { Cost, DifficultyDef } from '../data/types.ts';
import { UNITS } from '../data/units.ts';
import { hypot } from '../exact.ts';
import type { Building, Mind, Player, Point, Unit } from '../types.ts';
import type { World } from '../world.ts';
import type { Hands } from './hands.ts';

export interface Turn {
  world: World;
  p: Player;
  ai: Mind;
  /** How good it is. */
  D: DifficultyDef;
  hands: Hands;
  units: Unit[];
  /** Finished or not. */
  blds: Building[];
  done: Building[];
  building: Building[];
  /** Outdoors, and at home. */
  villagers: Unit[];
  /** Outdoors, on another island. */
  abroad: Unit[];
  fishers: Unit[];
  /** The middle of its town. */
  home: Point;
  tc: Building | undefined;
  /** An enemy who came close lately. */
  threat: Mind['threat'];
  /** The next age is within reach, so nothing else may use up its price. */
  saving: boolean;
  reserved: Cost;
  /** It cannot walk to its enemy. */
  noLand: boolean;
  /** The map has open water. */
  naval: boolean;
}

/** Fighters: no villagers, shamans, animals or boats that carry and fish. */
export function isMilitary(u: Unit): boolean {
  const c = UNITS[u.type].cat;
  return (
    c !== 'villager' &&
    c !== 'monk' &&
    c !== 'animal' &&
    u.type !== 'fishingShip' &&
    u.type !== 'transport'
  );
}

export const count = (t: Turn, type: BuildingId): number =>
  t.blds.filter((b) => b.type === type).length;

/** Can it pay without touching what it saves for the next age? */
export function afford(t: Turn, cost: Cost, times = 1): boolean {
  return costKeys(cost).every(
    (k) => !(t.p.res[k] - amount(t.reserved, k) < amount(cost, k) * times),
  );
}

export function nearestVillagers(villagers: readonly Unit[], to: Point, n: number): Unit[] {
  return villagers
    .filter((v) => !v.ord || v.ord.t === 'gather')
    .sort((a, b) => hypot(a.x - to.x, a.z - to.z) - hypot(b.x - to.x, b.z - to.z))
    .slice(0, n);
}

export const idsOf = (us: readonly Unit[]): number[] => us.map((u) => u.id);
