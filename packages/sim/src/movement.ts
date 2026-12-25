// Walking, sailing and flying to a place.
import { UNITS } from './data/units.ts';
import { domainIndex, rectOf } from './entities.ts';
import { atan2, hypot } from './exact.ts';
import type { DomainIndex } from './path.ts';
import { rectDist } from './path.ts';
import { shift } from './space.ts';
import { DT } from './time.ts';
import type { Entity, Fighter, Rect, Unit } from './types.ts';
import { findWay } from './ways.ts';
import type { World } from './world.ts';

/** 1 arrived, 0 on the way, -1 cannot get there. */
export type Progress = 1 | 0 | -1;

/** Turns from angle a towards b, the short way round, by the share t. */
export function angLerp(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) {
    d -= Math.PI * 2;
  }
  if (d < -Math.PI) {
    d += Math.PI * 2;
  }
  return a + d * Math.min(1, t);
}

export function toward(world: World, u: Unit, x: number, z: number, sp: number): void {
  const dx = x - u.x;
  const dz = z - u.z;
  const L = hypot(dx, dz);
  if (L < 1e-3) {
    return;
  }
  const st = Math.min(L, sp * DT);
  u.dir = angLerp(u.dir, atan2(dx, dz), u.r > 0.7 ? 0.16 : 0.3);
  shift(world, u, (dx / L) * st, (dz / L) * st);
  u.want = st;
  u.mv = 1;
}

/** Where a unit has to stop on its way to a place it cannot get to, or null when it can get there. */
function shoreTowards(
  world: World,
  u: Unit,
  rect: Rect,
  reach: number,
  D: DomainIndex,
): Rect | null {
  const c = world.nav.compAt(u.x, u.z, D);
  if (!c) {
    return null;
  }
  for (let z = Math.floor(rect.z0 - reach); z <= rect.z1 + reach; z++) {
    for (let x = Math.floor(rect.x0 - reach); x <= rect.x1 + reach; x++) {
      if (world.nav.compAt(x, z, D) === c && rectDist(x + 0.5, z + 0.5, rect) <= reach) {
        return null;
      }
    }
  }
  const x = (rect.x0 + rect.x1) / 2;
  const z = (rect.z0 + rect.z1) / 2;
  const team = world.players[u.owner].team;
  const q = world.nav.nearest(x, z, D, c, team) ?? world.nav.closest(x, z, D, c, team);
  return q && { x0: q[0], z0: q[1], x1: q[0], z1: q[1] };
}

export function go(world: World, u: Unit, rect: Rect, reach: number): Progress {
  const d = world.S(u);
  const dist = rectDist(u.x, u.z, rect);
  if (dist <= reach) {
    u.path = null;
    return 1;
  }
  const sp = u.vcap ? Math.min(u.vcap, d.speed) : d.speed;
  const nx = Math.max(rect.x0, Math.min(rect.x1, u.x));
  const nz = Math.max(rect.z0, Math.min(rect.z1, u.z));
  const D = domainIndex(u.type);
  if (D === undefined) {
    toward(world, u, nx, nz, sp);
    return 0;
  }
  const team = world.players[u.owner].team;
  const cx = (rect.x0 + rect.x1) / 2;
  const cz = (rect.z0 + rect.z1) / 2;
  if (u.stuck > 0.7) {
    u.path = null;
    u.stuck = 0;
    u.sn++;
    u.rp = 0;
    if (u.sn > 4) {
      u.sn = 0;
      return -1;
    }
  }
  if (!u.path || hypot((u.gx ?? 0) - cx, (u.gz ?? 0) - cz) > (dist > 8 ? 1.5 : 0.5)) {
    if ((u.rp || 0) <= world.tick) {
      if (world.budget <= 0) {
        return 0;
      }
      u.gx = cx;
      u.gz = cz;
      u.pi = 0;
      if (
        dist < 16 &&
        world.nav.pass(nx, nz, D, team) &&
        world.nav.clear(u.x, u.z, nx, nz, D, team)
      ) {
        u.path = [[nx, nz]];
        u.part = false;
        world.budget -= 20;
      } else {
        const shore = world.limits.wide
          ? shoreTowards(world, u, rect, Math.max(reach, 0.72), D)
          : null;
        const way = findWay(world, u, shore ?? rect, shore ? 0.72 : Math.max(reach, 0.72), D, team);
        if (way === 'wait') {
          world.budget = 0;
          u.path = null;
          return 0;
        }
        u.path = way || [];
        u.part = world.nav.partial || !!shore;
        world.budget -= world.nav.exp + 40;
      }
      u.rp = world.tick + (u.part ? 30 : 7);
    } else if (!u.path) {
      return 0;
    }
  }
  const path = u.path ?? [];
  let i = u.pi ?? 0;
  while (
    i < path.length &&
    hypot(path[i][0] - u.x, path[i][1] - u.z) < (i === path.length - 1 ? 0.12 : 0.4)
  ) {
    i++;
  }
  u.pi = i;
  if (i >= path.length) {
    if (u.part) {
      u.path = null;
      return -1;
    }
    toward(world, u, nx, nz, sp);
    return 0;
  }
  toward(world, u, path[i][0], path[i][1], sp);
  return 0;
}

export function dist(u: Unit, t: Entity): number {
  return t.k === 'u' || t.type === 'carcass'
    ? hypot(u.x - t.x, u.z - t.z) - (t.r || 0)
    : rectDist(u.x, u.z, rectOf(t));
}

export function reachFor(world: World, u: Unit, t: Fighter): number {
  const d = world.S(u);
  return d.range && !(d.cat === 'villager')
    ? d.range + (t.k === 'u' ? t.r : 0)
    : t.k === 'u'
      ? u.r + t.r + 0.22
      : Math.max(0.82, u.r + 0.4);
}

export function goTo(world: World, u: Unit, t: Entity, reach: number): Progress {
  return go(world, u, rectOf(t), reach);
}

export function reachable(world: World, u: Unit, t: Entity): boolean {
  const D = domainIndex(u.type);
  if (D === undefined) {
    return true;
  }
  const c = world.nav.compAt(u.x, u.z, D);
  if (!c) {
    return true;
  }
  return world.nav.touches(
    t.k === 'u' ? { x0: t.x, z0: t.z, x1: t.x, z1: t.z } : rectOf(t),
    D,
    c,
    Math.max(1, Math.floor(UNITS[u.type].range)),
  );
}
