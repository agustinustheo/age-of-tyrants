// Soldiers fight on land and ships fight at sea. This says which enemies across the shore a unit goes for by itself, which
// kind it looks for first, and how it gets away from a ship it cannot strike. Orders of a player never pass through here.
import type { UnitStats } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { domainIndex } from './entities.ts';
import { atan2, cos, hypot, sin } from './exact.ts';
import { reachable, reachFor } from './movement.ts';
import type { Fighter, Unit } from './types.ts';
import type { World } from './world.ts';

/** Tiles a soldier walks to get at a ship: a couple of steps. */
const STEPS = 2.5;
/** Added for each kind that comes after another, more than any distance in sight. */
export const LATER = 30;
/** Tiles a warship on its way or in a fight looks for others beyond its own sight: friends see them too. */
export const LOOKOUT = 3;
/** Tiles it keeps outside the range of a ship it cannot strike. */
const SPARE = 1.5;
const DEEP = 4;

/** At sea: ships, and swimmers in water nobody can stand in. */
export function isAfloat(world: World, t: Fighter): boolean {
  if (t.k !== 'u') {
    return false;
  }
  const { domain } = UNITS[t.type];
  return (
    domain === 'water' ||
    (domain === 'amph' && world.map.ter[(t.z | 0) * world.N + (t.x | 0)] === DEEP)
  );
}

const isBoat = (t: Unit): boolean => UNITS[t.type].domain === 'water' && !UNITS[t.type].atk;

/** The galleon that shells the shore. Others look after the ships for it. */
const shells = (d: UnitStats): boolean => !!d.siegeDmg;

/** Which enemies come first, 0 before all others. Within one kind the closest counts. */
export function rank(world: World, d: UnitStats, t: Fighter): number {
  if (d.domain === 'land') {
    return isAfloat(world, t) ? 1 : 0;
  }
  if (d.domain !== 'water' || shells(d)) {
    return 0;
  }
  if (t.k === 'b') {
    return 4;
  }
  if (UNITS[t.type].domain === 'water') {
    return isBoat(t) ? 2 : 0;
  }
  return isAfloat(world, t) || UNITS[t.type].domain === 'air' ? 1 : 3;
}

/** Whether a unit goes for this enemy by itself, or would only stand at the water and look at it. */
export function comesTo(world: World, u: Unit, t: Fighter): boolean {
  const d = UNITS[u.type];
  if (d.domain === 'land' && isAfloat(world, t)) {
    return d.cat !== 'villager' && isBeside(world, u, t);
  }
  if (d.domain === 'water' && t.k === 'u' && UNITS[t.type].domain !== 'air') {
    return sailsTo(world, u, t);
  }
  return reachable(world, u, t);
}

/** The same, for those who shoot: over land they leave it to the search for a way. */
export const willFight = (world: World, u: Unit, d: UnitStats, t: Fighter): boolean =>
  (d.range > 1.5 && d.domain !== 'water' && !isAfloat(world, t)) || comesTo(world, u, t);

/** Its weapon reaches the ship from where it stands, or from ground a couple of steps away. */
function isBeside(world: World, u: Unit, t: Fighter): boolean {
  const reach = reachFor(world, u, t);
  const far = hypot(t.x - u.x, t.z - u.z);
  if (far <= reach) {
    return true;
  }
  if (far > reach + STEPS) {
    return false;
  }
  const land = world.nav.compAt(u.x, u.z, 0);
  for (let z = Math.floor(u.z - STEPS); z <= u.z + STEPS; z++) {
    for (let x = Math.floor(u.x - STEPS); x <= u.x + STEPS; x++) {
      const [a, b] = [x + 0.5, z + 0.5];
      if (
        hypot(a - u.x, b - u.z) <= STEPS &&
        hypot(a - t.x, b - t.z) <= reach &&
        world.nav.compAt(x, z, 0) === land
      ) {
        return true;
      }
    }
  }
  return false;
}

/** There is water of its own sea from which it can strike. */
function sailsTo(world: World, u: Unit, t: Unit): boolean {
  const { nav } = world;
  const sea = nav.compAt(u.x, u.z, 1);
  const reach = reachFor(world, u, t);
  if (!sea || nav.compAt(t.x, t.z, 1) === sea || hypot(t.x - u.x, t.z - u.z) <= reach) {
    return true;
  }
  for (let z = Math.floor(t.z - reach); z <= t.z + reach; z++) {
    for (let x = Math.floor(t.x - reach); x <= t.x + reach; x++) {
      if (nav.compAt(x, z, 1) === sea && hypot(x + 0.5 - t.x, z + 0.5 - t.z) <= reach) {
        return true;
      }
    }
  }
  return false;
}

/** Whoever stands idle under the fire of a ship it cannot strike walks out of its range, if there is somewhere to go. */
export function stepBack(world: World, u: Unit, by: Unit): void {
  const { nav } = world;
  const D = domainIndex(u.type);
  if (D === undefined) {
    return;
  }
  const team = world.players[u.owner].team;
  const land = nav.compAt(u.x, u.z, D);
  const away = world.S(by).range + u.r + SPARE;
  const dir = atan2(u.x - by.x, u.z - by.z);
  // straight away from it, or else more and more to one side
  for (let i = 0; i < 9; i++) {
    const a = dir + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35;
    const x = by.x + sin(a) * away;
    const z = by.z + cos(a) * away;
    if (nav.pass(x, z, D, team) && nav.compAt(x, z, D) === land) {
      u.ord = { t: 'move', x, z };
      u.path = null;
      return;
    }
  }
}
