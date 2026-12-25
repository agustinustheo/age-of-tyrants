// Giving units their orders.
import { BUILDINGS } from './data/buildings.ts';
import type { Domain, FormationId } from './data/ids.ts';
import { UNITS } from './data/units.ts';
import { domainIndex } from './entities.ts';
import { atan2, hypot } from './exact.ts';
import type { Slot } from './formation.ts';
import { formationSlots } from './formation.ts';
import { endOf, settle, ways } from './march.ts';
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
  u.spot = undefined;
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
  const layers = new Map<Domain, Unit[]>();
  for (const u of us) {
    const dom = UNITS[u.type].domain;
    layers.set(dom, [...(layers.get(dom) ?? []), u]);
  }
  for (const layer of layers.values()) {
    const at = (u: Unit): Spot => (queue ? endOf(u) : [u.x, u.z]);
    let cx = 0;
    let cz = 0;
    for (const u of layer) {
      const [a, b] = at(u);
      cx += a / layer.length;
      cz += b / layer.length;
    }
    const dir = hypot(x - cx, z - cz) > 0.5 ? atan2(x - cx, z - cz) : layer[0].dir;
    const v = Math.min(...layer.map((u) => world.S(u).speed));
    const slots: Slot[] =
      layer.length > 1 ? formationSlots(layer, x, z, form, dir, at) : [[layer[0], x, z]];
    for (const [u] of slots) {
      u.loose = form === 'stagger' ? 1 : undefined;
    }
    for (const g of standable(world, slots, x, z, form)) {
      const way = g.length > 1 && t !== 'patrol' ? ways(world, g, at, v) : null;
      for (const [u, a, b] of g) {
        const o: Order = { t, x: a, z: b, dir };
        if (t === 'patrol') {
          [o.ax, o.az] = [u.x, u.z];
        }
        if (layer.length > 1) {
          Object.assign(o, { v }, way?.get(u));
        }
        give(world, u, o, queue);
      }
    }
  }
}

/** The places of a formation moved to where its units can get to, by the land they are on. */
function standable(world: World, slots: Slot[], x: number, z: number, form: FormationId): Slot[][] {
  const first = slots[0][0];
  const D = domainIndex(first.type);
  const max = world.N - 0.5;
  const inside = (v: number) => Math.max(0.5, Math.min(max, v));
  if (D === undefined) {
    return [slots.map(([u, a, b]) => [u, inside(a), inside(b)])];
  }
  const { nav } = world;
  const team = world.players[first.owner].team;
  const lands = new Map<number, Slot[]>();
  for (const s of slots) {
    const c = nav.compAt(s[0].x, s[0].z, D);
    lands.set(c, [...(lands.get(c) ?? []), s]);
  }
  const out: Slot[][] = [];
  for (const [c, g] of lands) {
    let to = nav.nearest(inside(x), inside(z), D, c, team);
    let shift: Spot = [0, 0];
    if (!to && world.limits.wide) {
      // the goal is far across the water: the end of the land towards it
      to = nav.closest(x, z, D, c, team);
      shift = to ? [to[0] - x, to[1] - z] : shift;
    }
    if (to) {
      const moved = g.map(([u, a, b]): Slot => [u, inside(a + shift[0]), inside(b + shift[1])]);
      out.push(settle(world, moved, to[0], to[1], D, form));
    }
  }
  return out;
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
