// Which buildings a computer player wants, and where it puts them.
import { BUILDINGS } from '../data/buildings.ts';
import { FACTIONS } from '../data/factions.ts';
import type { BuildingId } from '../data/ids.ts';
import { hypot } from '../exact.ts';
import { reachable } from '../movement.ts';
import { sendBuilders } from '../orders.ts';
import { canPlace, place } from '../placement.ts';
import { bCost, bldOk, can } from '../rules.ts';
import type { Building, Player, Point, Spot, Unit } from '../types.ts';
import type { World } from '../world.ts';
import { hasFleet } from './fleet.ts';
import { outpost } from './outpost.ts';
import { act, free, SEND } from './hands.ts';
import type { Turn } from './turn.ts';
import { afford, count, idsOf, nearestVillagers } from './turn.ts';

/** Builders it calls to a new site, 2 when not listed. */
const CREW: Partial<Record<BuildingId, number>> = {
  castle: 7,
  wonder: 12,
  tc: 6,
  barracks: 3,
  house: 1,
};
/** Worth waiting for when the price is not there yet. */
const PATIENT: readonly BuildingId[] = ['barracks', 'castle', 'blacksmith', 'dock'];

/** What it would like to build now, most wanted first. */
function wishes(t: Turn): BuildingId[] {
  const { p, noLand } = t;
  const n = t.villagers.length;
  const has = (type: BuildingId) => count(t, type);
  const plan: BuildingId[] = [];
  if (n >= 9 && !has('lumber')) {
    plan.push('lumber');
  }
  if (t.naval && n >= 10 && !has('dock')) {
    plan.push('dock');
  }
  if (hasFleet(t) && noLand && p.age >= 2 && n > 30 && has('dock') === 1) {
    plan.push('dock');
  }
  if (n >= 12 && !has('mill')) {
    plan.push('mill');
  }
  if (n >= 14 && !has('barracks')) {
    plan.push('barracks');
  }
  if (n >= 16 && !has('mining')) {
    plan.push('mining');
  }
  if (p.age >= 1) {
    const taste = FACTIONS[p.faction].ai;
    const liked: [BuildingId, number][] = [
      ['stable', taste.cavalry],
      ['range', taste.archer],
      ['aerie', taste.air + (noLand ? 6 : 0)],
    ];
    const order = liked.sort((a, b) => b[1] - a[1]).map((a) => a[0]);
    plan.push(...order.slice(0, 1).filter((type) => !has(type)));
    if (!has('blacksmith')) {
      plan.push('blacksmith');
    }
    if (n > 20) {
      plan.push(...order.filter((type) => !has(type)));
    }
    if (n > 26 && !has('market')) {
      plan.push('market');
    }
    if (n > 30 && has('barracks') < 2 && !noLand) {
      plan.push('barracks');
    }
  }
  if (p.age >= 2) {
    if (!has('castle')) {
      plan.push('castle');
    }
    // walls on an island fall to what the transports bring
    if (!has('siege') && (!noLand || t.world.limits.vast)) {
      plan.push('siege');
    }
    if (!has('university')) {
      plan.push('university');
    }
    if (!has('shrine')) {
      plan.push('shrine');
    }
    if (noLand && has('aerie') < 3) {
      plan.push('aerie');
    }
    if (n > 34 && has('tc') < 2) {
      plan.push('tc');
    }
    if (n > 40) {
      for (const type of ['stable', 'range', 'aerie'] as const) {
        if (has(type) < 2) {
          plan.push(type);
        }
      }
    }
    if (has('castle') === 1 && p.age >= 3) {
      plan.push('castle');
    }
  }
  if (p.age >= 1 && has('tower') < p.age && p.res.s > 300) {
    plan.push('tower');
  }
  if (
    p.age === 3 &&
    p.res.w > 2200 &&
    p.res.g > 2200 &&
    p.res.s > 1200 &&
    t.world.time > 1800 &&
    !has('wonder')
  ) {
    plan.push('wonder');
  }
  if (!t.tc && !has('tc') && p.age >= 2) {
    plan.unshift('tc');
  }
  return plan;
}

export function buildTown(t: Turn): void {
  const { world, p, building } = t;
  const plan = wishes(t);
  if (building.length >= 3 + p.age) {
    return;
  }
  for (const type of plan) {
    if (building.some((b) => b.type === type) || bldOk(world, p, type)) {
      continue;
    }
    if (!afford(t, bCost(p, type))) {
      if (PATIENT.includes(type) && !t.saving) {
        break;
      }
      continue;
    }
    const away = type === 'tc' && t.tc ? outpost(t) : null;
    if (away && startBuilding(t, type, away, 3, 11)) {
      break;
    }
    if (
      startBuilding(
        t,
        type,
        t.home,
        type === 'tower' ? 8 : 6,
        type === 'dock' ? (t.world.limits.vast ? 52 : 34) : 20,
      )
    ) {
      break;
    }
  }
}

/** Sites nobody works on get builders again. */
export function sendBuildersToSites(t: Turn): void {
  for (const b of t.building) {
    const near = t.abroad.length
      ? [...t.villagers, ...t.abroad].filter((v) => reachable(t.world, v, b))
      : t.villagers;
    const taken = near.some(
      (v) =>
        v.ord?.t === 'build' && (v.ord.id === b.id || v.q.some((q) => 'id' in q && q.id === b.id)),
    );
    if (!taken) {
      const v = nearestVillagers(near, b, b.type === 'castle' || b.type === 'wonder' ? 6 : 2);
      if (v.length && act(t, SEND)) {
        sendBuilders(t.world, t.p.id, idsOf(v), b.id);
      }
    }
  }
}

/** Finds a place between r0 and r1 tiles from `near` and puts builders to work there. */
export function startBuilding(
  t: Turn,
  type: BuildingId,
  near: Point,
  r0: number,
  r1: number,
  crew?: Unit[],
): Building | null {
  const { world, p, ai } = t;
  const k = `${type}T`;
  if (bldOk(world, p, type) || !can(p, bCost(p, type)) || (ai.cd[k] || 0) > world.time) {
    return null;
  }
  if (!free(t, SEND)) {
    return null;
  }
  const from = world.limits.wide && crew?.length ? crew[0] : undefined;
  let q = findPlace(world, p, type, near, r0, r1, type === 'farm' ? 0 : 1, from);
  if (!q && world.limits.wide && !from && t.noLand) {
    q = findPlace(world, p, type, near, r0, r1, 0); // a full island: walls may touch
  }
  if (!q) {
    ai.cd[k] = world.time + 12;
    return null;
  }
  const b = place(world, p.id, type, q[0], q[1]);
  if (!b) {
    return null;
  }
  act(t, SEND);
  const v = crew ?? nearestVillagers(t.villagers, b, CREW[type] ?? 2);
  sendBuilders(world, p.id, idsOf(v), b.id);
  return b;
}

/** The closest place with `pad` free tiles around it, or null. */
export function findPlace(
  world: World,
  p: Player,
  type: BuildingId,
  near: Point,
  r0: number,
  r1: number,
  pad = 1,
  /** A builder on another island. */
  crew?: Unit,
): Spot | null {
  const d = BUILDINGS[type];
  const S = d.w;
  const N = world.N;
  let best: Spot | null = null;
  let bs = 1e9;
  const from = p.ai ? p.ai.home : near;
  const c = world.nav.nearest(from.x, from.z + 3, 0, 0, -1, 10);
  const comp =
    (crew && world.nav.compAt(crew.x, crew.z, 0)) || (c ? world.nav.compAt(c[0], c[1], 0) : 0);
  const crowded = (x: number, z: number) => {
    for (let b = z - pad; b < z + S + pad; b++) {
      for (let a = x - pad; a < x + S + pad; a++) {
        if (a < 0 || b < 0 || a >= N || b >= N) {
          return true;
        }
        const id = world.occ[b * N + a];
        if (id && !(type === 'farm' && world.get(id)?.type === 'farm')) {
          return true;
        }
      }
    }
    return false;
  };
  for (let z = Math.floor(near.z - r1); z <= near.z + r1; z++) {
    for (let x = Math.floor(near.x - r1); x <= near.x + r1; x++) {
      const D = Math.max(Math.abs(x + S / 2 - near.x), Math.abs(z + S / 2 - near.z));
      if (D < r0 || D > r1) {
        continue;
      }
      const s = hypot(x + S / 2 - near.x, z + S / 2 - near.z) + ((x * 7 + z * 13) % 5) * 0.25;
      if (s >= bs || !canPlace(world, type, x, z, 0, p.id) || (!d.water && crowded(x, z))) {
        continue;
      }
      if (comp && !world.nav.touches({ x0: x, z0: z, x1: x + S, z1: z + S }, 0, comp)) {
        continue;
      }
      bs = s;
      best = [x, z];
    }
  }
  return best;
}
