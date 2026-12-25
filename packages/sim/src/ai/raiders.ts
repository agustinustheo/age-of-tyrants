// Who attacks the town of a computer player: from the sea, which is a matter for its fleet and for archers at the shore,
// or on land, where its army goes.
import { BUILDINGS } from '../data/buildings.ts';
import { UNITS } from '../data/units.ts';
import { rectOf } from '../entities.ts';
import { hypot } from '../exact.ts';
import { moveGroup } from '../orders.ts';
import { isAfloat } from '../shore.ts';
import { sees } from '../sight.ts';
import type { Point, Unit } from '../types.ts';
import type { World } from '../world.ts';
import { act, due, SEND } from './hands.ts';
import type { Turn } from './turn.ts';
import { isMilitary } from './turn.ts';

/** Tiles around whoever was struck in which an enemy belongs to the raid: a little more than the longest shot. */
const NEAR = 14;
/** Tiles that archers walk to a ship, at which they are there already, and how many of them go for each ship. */
const WALK = 24;
const THERE = 3;
const EACH = 2;
/** Tiles from the water at which an archer hits a ship, and a ship hits someone on land. */
const SHOT = 4;

export interface Raiders {
  /** Where the army goes, or null when nobody attacks on land. */
  land: Point | null;
  sea: Unit[];
}

const off = (a: Point, b: Point): number => hypot(a.x - b.x, a.z - b.z);

/** The land its town stands on. */
function homeLand(t: Turn): number {
  const { nav } = t.world;
  const q = nav.nearest(t.home.x, t.home.z + 3, 0, 0, -1, 10);
  return q ? nav.compAt(q[0], q[1], 0) : 0;
}

export function raidersOf(t: Turn): Raiders {
  const { world, p, threat } = t;
  if (!threat) {
    return { land: null, sea: [] };
  }
  const near = world.units.filter(
    (u) =>
      u.owner &&
      world.foe(p.id, u.owner) &&
      isMilitary(u) &&
      !u.inside &&
      off(u, threat) < NEAR &&
      sees(world, p.id, u),
  );
  const sea = near.filter((u) => isAfloat(world, u));
  const land = homeLand(t);
  const ashore = near
    .filter((u) => !sea.includes(u))
    .filter((u) => UNITS[u.type].domain === 'air' || world.nav.compAt(u.x, u.z, 0) === land);
  const by = world.get(threat.id);
  const onLand = !land || world.nav.touches(around(threat), 0, land, 2);
  if (ashore.length) {
    ashore.sort((a, b) => off(a, threat) - off(b, threat));
    return { land: onLand ? { x: threat.x, z: threat.z } : ashore[0], sea };
  }
  // nobody is in sight on land: whoever struck is at sea, or hides, or fell
  const fromSea = sea.length > 0 || (by?.k === 'u' && isAfloat(world, by));
  return { land: onLand && !fromSea ? { x: threat.x, z: threat.z } : null, sea };
}

const around = (at: Point) => ({ x0: at.x, z0: at.z, x1: at.x, z1: at.z });

/** Those who fly and swim go for ships that attack, and enough archers go to the shore. Nobody else can do anything. */
export function guardShore(t: Turn, force: readonly Unit[], ships: readonly Unit[]): void {
  const { world, p, home } = t;
  if (!ships.length || !due(t, 4)) {
    return;
  }
  const [first] = [...ships].sort((a, b) => off(a, home) - off(b, home));
  const free = force.filter((u) => !u.ord && off(u, first) < WALK * 1.5);
  const crossing = free.filter((u) => UNITS[u.type].domain !== 'land' && off(u, first) > THERE * 2);
  if (crossing.length >= ships.length && act(t, SEND)) {
    moveGroup(world, crossing, first.x, first.z, 'amove');
  }
  const shore = world.nav.nearest(first.x, first.z, 0, homeLand(t), p.team, SHOT + 1);
  if (!shore) {
    return;
  }
  const at = { x: shore[0], z: shore[1] };
  const archers = force.filter(
    (u) => UNITS[u.type].domain === 'land' && UNITS[u.type].cat === 'archer' && off(u, at) < WALK,
  );
  const late = archers.filter((u) => !u.ord && off(u, at) > THERE);
  if (archers.length >= ships.length * EACH && late.length && act(t, SEND)) {
    moveGroup(world, late, at.x, at.z, 'amove');
  }
}

/** Where its ships can help against the raid: at the raiders at sea, or in the water beside those on land. */
export function raidFromWater(t: Turn, sea: number, port: Point, most: number): Point | null {
  const { world, threat } = t;
  if (!threat) {
    return null;
  }
  const { land, sea: ships } = raidersOf(t);
  const [first] = ships
    .filter((u) => world.nav.compAt(u.x, u.z, 1) === sea && off(u, port) < most)
    .sort((a, b) => off(a, port) - off(b, port));
  if (first) {
    return { x: first.x, z: first.z };
  }
  const at =
    land && off(land, port) < most ? world.nav.nearest(land.x, land.z, 1, sea, -1, SHOT + 1) : null;
  return at && { x: at[0], z: at[1] };
}

/** An enemy that soldiers on this land can get at, or whom a flyer or a swimmer finds: the closest to them. */
export function lastOf(world: World, foe: number, band: readonly Unit[]): Point | null {
  const [first] = band;
  if (!first) {
    return null;
  }
  const crosses = band.some((u) => UNITS[u.type].domain !== 'land');
  const land = world.nav.compAt(first.x, first.z, 0);
  let best: Unit | null = null;
  let m = 1e9;
  for (const u of world.units) {
    if (u.owner !== foe || u.inside || UNITS[u.type].cat === 'animal') {
      continue;
    }
    const there =
      !isAfloat(world, u) &&
      (UNITS[u.type].domain === 'air' || world.nav.compAt(u.x, u.z, 0) === land);
    if (!there && !crosses) {
      continue;
    }
    const d = off(u, first) + (there ? 0 : 1000);
    if (d < m) {
      m = d;
      best = u;
    }
  }
  return best;
}

/** Where ships strike that go with the army: other ships, then what stands at the water. */
export function goalAtSea(t: Turn, fleet: readonly Unit[]): Point | null {
  const { world, p, ai } = t;
  const [first] = fleet;
  if (!first) {
    return null;
  }
  const sea = world.nav.compAt(first.x, first.z, 1);
  const ships = world.units.filter(
    (u) =>
      u.owner &&
      world.foe(p.id, u.owner) &&
      UNITS[u.type].domain === 'water' &&
      sees(world, p.id, u) &&
      world.nav.compAt(u.x, u.z, 1) === sea,
  );
  const fighters = ships.filter(isMilitary);
  const shore = world.blds.filter(
    (b) =>
      b.owner === ai.foe && !BUILDINGS[b.type].wall && world.nav.touches(rectOf(b), 1, sea, SHOT),
  );
  const docks = shore.filter((b) => b.type === 'dock');
  const goals: readonly Point[] = [fighters, ships, docks, shore].find((g) => g.length > 0) ?? [];
  return [...goals].sort((a, b) => off(a, first) - off(b, first))[0] ?? null;
}
