// Giving units their orders.
import { BUILDINGS } from './data/buildings.ts';
import type { Domain, FormationId } from './data/ids.ts';
import { UNITS } from './data/units.ts';
import { domainIndex } from './entities.ts';
import { atan2, hypot } from './exact.ts';
import type { Slot } from './formation.ts';
import { formationSlots } from './formation.ts';
import type { Entity, MoveKind, Order, Spot, Unit } from './types.ts';
import type { World } from './world.ts';

export function ownUnits(world: World, pid: number, ids: readonly number[]): Unit[] {
  return ids
    .map((i) => world.getUnit(i))
    .filter((u) => u !== undefined)
    .filter((u) => u.owner === pid && !u.dead && !u.inside);
}

export function give(world: World, u: Unit, o: Order | null, queue = false): void {
  if (queue && u.ord && o) {
    u.q.push(o);
    return;
  }
  dropOrder(world, u);
  u.q = [];
  u.ord = o;
  u.path = null;
  u.stuck = u.sn = 0;
  u.vcap = 0;
  if (u.sw >= 0 && !u.hitDone) {
    u.sw = -1;
    u.cd = Math.min(u.cd, 0.4);
  }
}

export function dropOrder(world: World, u: Unit): void {
  const o = u.ord;
  if (!o) {
    return;
  }
  if (o.t === 'gather') {
    const t = world.getBuilding(o.id);
    if (t && t.type === 'farm' && t.wk === u.id) {
      t.wk = 0;
    }
  }
  u.tgt = 0;
}

export function nextOrder(world: World, u: Unit): void {
  dropOrder(world, u);
  u.ord = u.q.shift() || null;
  u.path = null;
  u.vcap = 0;
  u.stuck = u.sn = 0;
  u.tgt = 0;
}

export function moveGroup(
  world: World,
  us: Unit[],
  x: number,
  z: number,
  t: MoveKind,
  form: FormationId = 'line',
  queue = false,
): void {
  if (!us.length) {
    return;
  }
  const layers = new Map<Domain, Unit[]>();
  for (const u of us) {
    const dom = UNITS[u.type].domain;
    layers.set(dom, [...(layers.get(dom) ?? []), u]);
  }
  for (const g of layers.values()) {
    const D = domainIndex(g[0].type);
    let cx = 0;
    let cz = 0;
    for (const u of g) {
      cx += u.x;
      cz += u.z;
    }
    cx /= g.length;
    cz /= g.length;
    const dir = hypot(x - cx, z - cz) > 0.5 ? atan2(x - cx, z - cz) : g[0].dir;
    const sp = Math.min(...g.map((u) => world.S(u).speed));
    const team = world.players[g[0].owner].team;
    /** The end of the land towards a goal that is far across the water, by region. */
    const ends = new Map<number, Spot | null>();
    const S: Slot[] = g.length > 1 ? formationSlots(g, x, z, form, dir) : [[g[0], x, z]];
    for (let [u, a, b] of S) {
      a = Math.max(0.5, Math.min(world.N - 0.5, a));
      b = Math.max(0.5, Math.min(world.N - 0.5, b));
      if (D !== undefined) {
        const c = world.nav.compAt(u.x, u.z, D);
        let q = ends.has(c) ? null : world.nav.nearest(a, b, D, c, team);
        if (!q && world.limits.wide) {
          const end = ends.get(c) ?? world.nav.closest(x, z, D, c, team);
          ends.set(c, end);
          q = end && (world.nav.nearest(end[0] + a - x, end[1] + b - z, D, c, team, 12) ?? end);
        }
        if (!q) {
          continue;
        }
        [a, b] = q;
      }
      give(
        world,
        u,
        { t, x: a, z: b, dir, ...(t === 'patrol' ? { ax: u.x, az: u.z } : {}) },
        queue,
      );
      if (g.length > 1) {
        u.vcap = sp;
      }
    }
  }
}

/** Can this unit harm that? */
export function canHit(u: Unit, t: Entity): boolean {
  const d = UNITS[u.type];
  if (!d.atk || t.dead || (t.k === 'u' && t.inside)) {
    return false;
  }
  return !(t.k === 'u' && UNITS[t.type].domain === 'air') || !!d.aa;
}

// Someone shut in between houses and trees squeezes out when given an order. Walls, gates, water and other people's buildings still hold.
export function unpen(world: World, pid: number, ids: readonly number[]): void {
  const n = world.nav;
  const team = world.players[pid].team;
  for (const u of ownUnits(world, pid, ids)) {
    const D = domainIndex(u.type);
    if (D === undefined || !n.pocket(u.x, u.z, D)) {
      continue;
    }
    const q = n.roomy(u.x, u.z, D, team, 5);
    if (!q) {
      continue;
    }
    let ok = true;
    for (let i = 0; i <= 24 && ok; i++) {
      const x = u.x + ((q[0] - u.x) * i) / 24;
      const z = u.z + ((q[1] - u.z) * i) / 24;
      if (n.pass(x, z, D, team)) {
        continue;
      }
      const o = world.get(world.occ[(z | 0) * world.N + (x | 0)]);
      ok =
        !!o &&
        (o.k === 'r' ||
          (o.k === 'b' && o.owner === pid && !BUILDINGS[o.type].wall && !BUILDINGS[o.type].gate));
    }
    if (ok) {
      [u.x, u.z] = q;
      u.path = null;
    }
  }
}

export function stopUnits(world: World, pid: number, ids: readonly number[]): void {
  for (const u of ownUnits(world, pid, ids)) {
    give(world, u, null);
    u.ord = null;
  }
}

export function sendBuilders(
  world: World,
  pid: number,
  ids: readonly number[],
  bid: number,
  queue = false,
): void {
  for (const u of ownUnits(world, pid, ids)) {
    if (u.type === 'villager') {
      give(world, u, { t: 'build', id: bid }, queue);
    }
  }
}
