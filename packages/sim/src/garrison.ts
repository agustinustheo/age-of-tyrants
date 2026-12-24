// Going in and out of buildings and boats.
import { BUILDINGS } from './data/buildings.ts';
import { domainIndex, rectOf } from './entities.ts';
import { hypot } from './exact.ts';
import { give } from './orders.ts';
import type { DomainIndex } from './path.ts';
import type { Fighter, Point, Spot, Unit } from './types.ts';
import type { World } from './world.ts';

export function cargo(world: World, e: Fighter): Unit[] {
  return (e.gar ?? []).map((i) => world.getUnit(i)).filter((u) => u !== undefined);
}

export function eject(world: World, e: Fighter): Unit[] {
  const out = cargo(world, e);
  e.gar = [];
  for (const u of out) {
    u.inside = 0;
    const D = domainIndex(u.type);
    const q = exitSpot(world, e, D, e.k === 'b' ? e.rally : null) || [e.x, e.z];
    [u.x, u.z] = q;
    u.px = u.x;
    u.pz = u.z;
    u.path = null;
    u.ord = null;
    if (u.prev) {
      u.ord = u.prev;
      u.prev = null;
    }
  }
  return out;
}

export function ringBell(world: World, pid: number): boolean {
  const v = world.units.filter((u) => u.owner === pid && u.type === 'villager');
  const inn = v.filter((u) => u.inside);
  if (inn.length) {
    for (const b of world.blds) {
      if (b.owner === pid && b.gar.length) {
        const mil = b.gar.filter((i) => world.get(i)?.type !== 'villager');
        b.gar = b.gar.filter((i) => world.get(i)?.type === 'villager');
        eject(world, b);
        b.gar = mil;
      }
    }
    return false;
  }
  const homes = world.blds.filter((b) => b.owner === pid && b.done && BUILDINGS[b.type].garrison);
  for (const u of v) {
    const h = homes
      .filter((b) => world.nav.touches(rectOf(b), 0, world.nav.compAt(u.x, u.z, 0)))
      .sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z))[0];
    if (h) {
      const o = u.ord;
      give(world, u, { t: 'garrison', id: h.id });
      u.prev = o;
    }
  }
  return true;
}

export function exitSpot(
  world: World,
  e: Fighter,
  D: DomainIndex | undefined,
  to: Point | null | undefined,
): Spot | null {
  const r = rectOf(e);
  const c: Spot[] = [];
  const m = e.k === 'u' ? 2 : 1;
  for (let z = Math.floor(r.z0) - m; z < Math.ceil(r.z1) + m; z++) {
    for (let x = Math.floor(r.x0) - m; x < Math.ceil(r.x1) + m; x++) {
      if (D === undefined || world.nav.pass(x, z, D, world.players[e.owner].team)) {
        c.push([x + 0.3 + world.R() * 0.4, z + 0.3 + world.R() * 0.4]);
      }
    }
  }
  if (D !== undefined) {
    const open = c.filter((q) => !world.nav.pocket(q[0], q[1], D));
    if (open.length) {
      c.splice(0, c.length, ...open);
    }
  }
  if (!c.length) {
    return world.nav.nearest(e.x, e.z, D ?? 0, 0, -1, 14);
  }
  const g = to || { x: e.x + 1, z: e.z + 9 };
  c.sort((a, b) => hypot(a[0] - g.x, a[1] - g.z) - hypot(b[0] - g.x, b[1] - g.z));
  return c[Math.floor(world.R() * Math.min(3, c.length))];
}
