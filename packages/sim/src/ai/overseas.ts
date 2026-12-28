// Computer players on islands, on maps with room to explore: when the wood or the gold at home is gone, a transport takes
// idle villagers to an island that still has some, and soldiers to the enemy.
import { BUILDINGS } from '../data/buildings.ts';
import { UNITS } from '../data/units.ts';
import { hypot } from '../exact.ts';
import { cargo } from '../garrison.ts';
import { findRes } from '../gathering.ts';
import { moveGroup } from '../orders.ts';
import { smart } from '../smart.ts';
import type { Ferry, Point, Spot, Unit } from '../types.ts';
import type { World } from '../world.ts';
import { hasFleet, seaIsClear } from './fleet.ts';
import { GUARDS, invades } from './invasion.ts';
import { act, due, SEND } from './hands.ts';
import { helpers } from './rescue.ts';
import type { Turn } from './turn.ts';
import { idsOf, isMilitary } from './turn.ts';

/** Fewest who are worth a trip, and most who go on one. */
const PARTY = { villager: 4, soldier: 9, most: 12 };
/** Seconds a party may take to get on board. */
const BOARDING = 45;
/** Tiles around an enemy building where no villagers land. */
const DANGER = 22;
/** Transports it keeps. */
const SHIPS = 2;

/** Whether it still needs a transport. */
export const wantsShips = (t: Turn): boolean =>
  t.world.limits.wide &&
  t.noLand &&
  t.naval &&
  t.villagers.length > 24 &&
  t.units.filter((u) => u.type === 'transport').length <
    SHIPS + (invades(t) && t.p.age > 2 ? 1 : 0);

const regionOf = (world: World, u: Point): number => world.nav.compAt(u.x, u.z, 0);

export function manageFerries(t: Turn): void {
  const { world, ai } = t;
  if (!world.limits.wide || !t.noLand || !t.naval) {
    return;
  }
  ai.ferries = (ai.ferries ?? []).filter((f) => carryOn(t, f));
  if (!due(t, 5)) {
    return;
  }
  const ships = t.units.filter((u) => u.type === 'transport');
  const busy = new Set([...ai.ferries.flatMap((f) => [f.ship, ...f.crew]), ...helpers(ai)]);
  const ship = ships.find((u) => !busy.has(u.id) && !u.ord);
  if (!ship) {
    return;
  }
  const trip = settlers(t, busy) ?? landing(t, busy);
  if (!trip) {
    return;
  }
  const [crew, to] = trip;
  const quay = world.nav.nearest(crew[0].x, crew[0].z, 1, world.nav.compAt(ship.x, ship.z, 1));
  if (!quay || !act(t, SEND)) {
    return;
  }
  moveGroup(world, [ship], quay[0], quay[1], 'move');
  ai.ferries.push({
    ship: ship.id,
    crew: idsOf(crew),
    x: to[0],
    z: to[1],
    step: 'call',
    t: world.time,
  });
}

/** Takes a trip further. False when it is over. */
function carryOn(t: Turn, f: Ferry): boolean {
  const { world, p } = t;
  const ship = world.getUnit(f.ship);
  if (!ship || ship.dead || ship.owner !== p.id) {
    return false;
  }
  const crew = f.crew
    .map((i) => world.getUnit(i))
    .filter((u) => u !== undefined)
    .filter((u) => !u.dead && u.owner === p.id);
  const late = world.time - f.t;
  const next = (step: Ferry['step']) => {
    f.step = step;
    f.t = world.time;
  };
  if (f.step === 'call') {
    if ((!ship.ord || late > BOARDING) && act(t, SEND)) {
      smart(world, p.id, idsOf(crew), ship.x, ship.z, ship.id);
      next('board');
    }
    return crew.length > 0;
  }
  const aboard = cargo(world, ship).length;
  if (f.step === 'board') {
    if (aboard >= crew.length || late > BOARDING) {
      if (!aboard) {
        return false;
      }
      if (!act(t, SEND)) {
        return true;
      }
      smart(world, p.id, [ship.id], f.x, f.z, 0);
      next('sail');
    } else if (t.ai.n % 4 === 0) {
      const slow = crew.filter((u) => !u.inside && u.ord?.t !== 'garrison');
      if (!slow.length || !act(t, SEND)) {
        return true;
      }
      smart(world, p.id, idsOf(slow), ship.x, ship.z, ship.id);
    }
    return true;
  }
  if (!aboard) {
    // landed. Soldiers go on to the enemy, and villagers find their own work
    const soldiers = crew.filter((u) => isMilitary(u) && !u.inside);
    if (soldiers.length && !act(t, SEND)) {
      return true;
    }
    moveGroup(world, soldiers, f.x, f.z, 'amove');
    return false;
  }
  if (!ship.ord && late <= world.limits.crossing && act(t, SEND)) {
    smart(world, p.id, [ship.id], f.x, f.z, 0);
  }
  if (late > world.limits.crossing && act(t, SEND)) {
    smart(world, p.id, [ship.id], t.home.x, t.home.z, 0);
    return false;
  }
  return true;
}

/** Villagers without work, and an island with something to dig or cut. */
function settlers(t: Turn, busy: ReadonlySet<number>): [Unit[], Spot] | null {
  const { world, p } = t;
  const idle = [...t.villagers, ...t.abroad].filter((v) => !v.ord && !busy.has(v.id));
  const lands = new Map<number, Unit[]>();
  for (const v of idle) {
    const c = regionOf(world, v);
    lands.set(c, [...(lands.get(c) ?? []), v]);
  }
  for (const [land, crew] of lands) {
    if (!land || crew.length < PARTY.villager) {
      continue;
    }
    const wanted = [
      ['gold', p.res.g],
      ['tree', p.res.w],
      ['stone', p.res.s + 400],
    ] as const;
    for (const [type] of [...wanted].sort((a, b) => a[1] - b[1])) {
      if (findRes(world, crew[0], type, crew[0].x, crew[0].z, world.N)) {
        continue;
      }
      const to = depositAbroad(t, type, land, crew[0]);
      if (to) {
        return [crew.slice(0, PARTY.most), to];
      }
    }
  }
  return null;
}

/** Open ground beside the nearest deposit on another island that no enemy lives on. */
function depositAbroad(
  t: Turn,
  type: 'gold' | 'tree' | 'stone',
  land: number,
  from: Point,
): Spot | null {
  const { world, p } = t;
  const foes = world.blds.filter((b) => world.foe(b.owner, p.id));
  let best: Spot | null = null;
  let m = 1e9;
  for (const r of world.ress) {
    if (r.type !== type || !p.exp[(r.z | 0) * world.N + (r.x | 0)]) {
      continue;
    }
    const d = hypot(r.x - from.x, r.z - from.z);
    if (d >= m || foes.some((b) => hypot(b.x - r.x, b.z - r.z) < DANGER)) {
      continue;
    }
    const q = world.nav.nearest(r.x, r.z, 0, 0, p.team, 3);
    if (q && !world.nav.pocket(q[0], q[1], 0) && world.nav.compAt(q[0], q[1], 0) !== land) {
      m = d;
      best = q;
    }
  }
  return best;
}

/** Soldiers who cannot walk to the enemy, and the enemy's island. */
function landing(t: Turn, busy: ReadonlySet<number>): [Unit[], Spot] | null {
  const { world, p, ai } = t;
  if (t.threat || p.age < 2 || !(ai.attack || ai.muster)) {
    return null;
  }
  const home = t.tc && world.nav.nearest(t.tc.x, t.tc.z + 3, 0, 0, -1, 10);
  const land = home ? world.nav.compAt(home[0], home[1], 0) : 0;
  const crew = t.units.filter(
    (u) =>
      isMilitary(u) &&
      UNITS[u.type].domain === 'land' &&
      !u.inside &&
      !u.ord &&
      !busy.has(u.id) &&
      regionOf(world, u) === land,
  );
  if (!land || crew.length < PARTY.soldier + GUARDS) {
    return null;
  }
  // rams and powder first: they bring the walls down
  crew.sort(
    (a, b) => Number(UNITS[b.type].cat === 'siege') - Number(UNITS[a.type].cat === 'siege'),
  );
  const at = world.blds.find((b) => b.owner === ai.foe && !BUILDINGS[b.type].wall);
  const q = at && world.nav.nearest(at.x, at.z + 3, 0, 0, p.team, 9);
  // nobody sails into an enemy fleet
  return q && (!hasFleet(t) || seaIsClear(t, { x: q[0], z: q[1] }))
    ? [crew.slice(0, Math.min(PARTY.most, crew.length - GUARDS)), q]
    : null;
}
