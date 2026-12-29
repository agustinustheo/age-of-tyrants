// Building and repairing.
import { BUILDINGS } from './data/buildings.ts';
import { amount, costKeys } from './data/cost.ts';
import type { BuildingId } from './data/ids.ts';
import { UNITS } from './data/units.ts';
import { atan2, hypot } from './exact.ts';
import { findRes } from './gathering.ts';
import { angLerp, goTo } from './movement.ts';
import { nextOrder } from './orders.ts';
import { DT } from './time.ts';
import type { Building, Entity, GatherType, TargetOrder, Unit } from './types.ts';
import type { World } from './world.ts';

/** What the builders of a camp turn to when it is finished. */
const NEARBY: Partial<Record<BuildingId, readonly GatherType[]>> = {
  lumber: ['tree'],
  mining: ['gold', 'stone'],
  mill: ['berry', 'carcass', 'fish'],
  dock: ['fish'],
};

export function construct(world: World, u: Unit, o: TargetOrder): void {
  const e = world.get(o.id);
  const t = e?.k === 'r' ? undefined : e;
  const p = world.players[u.owner];
  if (
    !t ||
    t.dead ||
    (o.t === 'build' && (t.k === 'u' || t.done)) ||
    (o.t === 'repair' && t.hp >= t.max)
  ) {
    if (o.t === 'build') {
      afterBuild(world, u, t);
      return;
    }
    nextOrder(world, u);
    return;
  }
  const walk = t.k === 'b' && BUILDINGS[t.type].walk;
  const a = goTo(world, u, t, walk ? 0.3 : t.k === 'u' ? 1.1 + t.r : 0.88);
  if (a < 0) {
    nextOrder(world, u);
    return;
  }
  if (!a) {
    return;
  }
  u.busy = true;
  u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.3);
  if (u.sw < 0 && (world.tick + u.id) % 18 === 0) {
    u.sw = 0;
    u.hitDone = true;
    world.ev.push({ t: 'work', k: 'build', x: u.x, z: u.z });
  }
  if (o.t === 'build' && t.k === 'b') {
    if (t.wt !== world.tick) {
      t.nb = t.wt === world.tick - 1 ? t.nb2 : 1;
      t.wt = world.tick;
      t.nb2 = 0;
    }
    t.nb2 = (t.nb2 ?? 0) + 1;
    const n = Math.max(1, t.nb ?? 1);
    const k = ((DT / BUILDINGS[t.type].time) * (n + 2)) / 3 / n;
    t.prog = Math.min(1, t.prog + k);
    t.hp = Math.min(t.max, t.hp + t.max * k * 0.97);
    if (t.prog >= 1) {
      t.done = true;
      world.bVer++;
      t.hp = Math.max(t.hp, t.max * 0.98);
      world.ev.push({ t: 'built', p: u.owner, type: t.type, x: t.x, z: t.z, id: t.id });
      afterBuild(world, u, t);
    }
  } else {
    const c = t.k === 'b' ? BUILDINGS[t.type].cost : UNITS[t.type].cost;
    const f = DT / 25;
    for (const k of costKeys(c)) {
      const x = amount(c, k) * 0.5 * f;
      if (p.res[k] < x) {
        nextOrder(world, u);
        return;
      }
      p.res[k] -= x;
    }
    t.hp = Math.min(t.max, t.hp + t.max * f);
  }
}

export function afterBuild(world: World, u: Unit, t: Entity | undefined): void {
  nextOrder(world, u);
  if (u.ord) {
    return;
  }
  let n: Building | null = null;
  let res: [Entity, GatherType] | null = null;
  if (t?.k === 'b' && t.type === 'farm' && !t.wk && !t.dead) {
    t.wk = u.id;
    u.ord = { t: 'gather', id: t.id, res: 'farm' };
    return;
  }
  const at = t ?? u;
  let m = 14;
  for (const b of world.blds) {
    if (b.owner === u.owner && !b.done) {
      const D = hypot(b.x - u.x, b.z - u.z);
      if (D < m) {
        m = D;
        n = b;
      }
    }
  }
  if (n) {
    u.ord = { t: 'build', id: n.id };
    return;
  }
  for (const r of t?.k === 'b' ? (NEARBY[t.type] ?? []) : []) {
    if (r === 'fish' && !world.limits.fish && world.players[u.owner].aiLevel) {
      continue; // computer players of older battles leave the fish to boats
    }
    const q = findRes(world, u, r, at.x, at.z, 9);
    if (q && (!res || hypot(q.x - u.x, q.z - u.z) < hypot(res[0].x - u.x, res[0].z - u.z))) {
      res = [q, r];
    }
  }
  if (res) {
    u.ord = { t: 'gather', id: res[0].id, res: res[1] };
  }
}
