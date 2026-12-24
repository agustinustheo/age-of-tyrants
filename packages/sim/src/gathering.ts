// Gathering resources and bringing them home.
import { BUILDINGS } from './data/buildings.ts';
import type { ResourceKey } from './data/ids.ts';
import { DIFFICULTY } from './data/rules.ts';
import { UNITS } from './data/units.ts';
import { kill } from './death.ts';
import { rectOf, removeRes } from './entities.ts';
import { atan2, hypot } from './exact.ts';
import type { Progress } from './movement.ts';
import { angLerp, go, goTo } from './movement.ts';
import { nextOrder } from './orders.ts';
import { rectDist } from './path.ts';
import { bCost, can, pay } from './rules.ts';
import { DT } from './time.ts';
import type { Building, Entity, GatherOrder, GatherType, Player, Unit } from './types.ts';
import type { World } from './world.ts';

/** Taken in a second. */
const GATHER: Record<GatherType, number> = {
  tree: 0.6,
  berry: 0.58,
  carcass: 0.68,
  farm: 0.6,
  gold: 0.55,
  stone: 0.54,
  fish: 0.7,
};
const RESKEY: Record<GatherType, ResourceKey> = {
  tree: 'w',
  berry: 'f',
  carcass: 'f',
  farm: 'f',
  fish: 'f',
  gold: 'g',
  stone: 's',
};

function skill(p: Player, type: GatherType): number {
  return {
    tree: p.m.gw,
    gold: p.m.gg,
    stone: p.m.gs,
    farm: p.m.gfarm,
    fish: p.m.gfish,
    carcass: p.m.ghunt,
    berry: p.m.gberry,
  }[type];
}

export function unloadRes(world: World, u: Unit): void {
  if (!u.carry) {
    return;
  }
  const p = world.players[u.owner];
  const n = u.carry.n * (p.aiLevel ? DIFFICULTY[p.aiLevel].eco : 1);
  p.res[u.carry.k] += n;
  p.stat.gathered += n;
  u.carry = null;
}

export function dropSite(world: World, u: Unit, k: ResourceKey): Building | null {
  let b: Building | null = null;
  let m = 1e9;
  const water = u.type === 'fishingShip';
  const c = world.nav.compAt(u.x, u.z, water ? 1 : 0);
  for (const x of world.blds) {
    if (
      x.owner === u.owner &&
      x.done &&
      BUILDINGS[x.type].drop?.includes(k) &&
      (!water || x.type === 'dock')
    ) {
      const D = rectDist(u.x, u.z, rectOf(x));
      if (D < m && world.nav.touches(rectOf(x), water ? 1 : 0, c)) {
        m = D;
        b = x;
      }
    }
  }
  return b;
}

export function findRes(
  world: World,
  u: Unit,
  type: GatherType,
  x: number,
  z: number,
  R = 12,
): Entity | null {
  let b: Entity | null = null;
  let m = 1e9;
  const water = type === 'fish';
  const c = world.nav.compAt(u.x, u.z, water ? 1 : 0);
  const N = world.N;
  const ex = world.players[u.owner].exp;
  if (type === 'farm') {
    for (const f of world.blds) {
      if (f.owner === u.owner && f.type === 'farm' && f.done && !f.wk) {
        const D = hypot(f.x - x, f.z - z);
        if (D < m && D < R + 6) {
          m = D;
          b = f;
        }
      }
    }
    return b;
  }
  for (const r of world.ress) {
    if (r.type !== type) {
      continue;
    }
    const D = hypot(r.x - x, r.z - z) + (world.tick - (r.wt || -99) < 30 ? 1.4 * (r.wk || 0) : 0);
    if (
      D < m &&
      D < R &&
      ex[(r.z | 0) * N + (r.x | 0)] &&
      world.nav.touches(rectOf(r), water ? 1 : 0, c)
    ) {
      m = D;
      b = r;
    }
  }
  if (type === 'carcass') {
    for (const v of world.units) {
      if (UNITS[v.type].food && ((v.owner === 0 && !UNITS[v.type].atk) || v.owner === u.owner)) {
        const D = hypot(v.x - x, v.z - z) + 2;
        if (D < m && D < R) {
          m = D;
          b = v;
        }
      }
    }
  }
  return b;
}

export function gather(world: World, u: Unit, o: GatherOrder): void {
  const p = world.players[u.owner];
  const carcass = world.remap.get(o.id);
  if (carcass !== undefined) {
    o.id = carcass;
    u.path = null;
  }
  const t = world.get(o.id);
  const key = RESKEY[o.res];
  const cap = (u.type === 'fishingShip' ? 20 : 10) * p.m.carry;
  if (u.carry && u.carry.k !== key) {
    u.carry = null;
  }
  const full = u.carry && u.carry.n >= cap - 0.01;
  if (o.ph === 'drop' || full) {
    if (o.ph !== 'drop') {
      o.ph = 'drop';
      u.path = null;
      const s = dropSite(world, u, key);
      o.site = s ? s.id : 0;
      if (t) {
        o.lx = t.x;
        o.lz = t.z;
      }
    }
    const s = world.getBuilding(o.site ?? 0);
    if (!s || s.dead) {
      const n = dropSite(world, u, key);
      if (!n) {
        u.ord = null;
        return;
      }
      o.site = n.id;
      u.path = null;
      return;
    }
    const a = goTo(world, u, s, 0.92);
    if (a > 0) {
      unloadRes(world, u);
      o.ph = 0;
      u.path = null;
      if (u.q.length) {
        nextOrder(world, u);
      }
    } else if (a < 0) {
      u.path = null;
      if ((o.fl = (o.fl || 0) + 1) > 4) {
        nextOrder(world, u);
      }
    }
    return;
  }
  if (!t || t.dead || (t.k === 'b' && (t.owner !== u.owner || (t.wk && t.wk !== u.id)))) {
    const n = findRes(world, u, o.res, o.lx ?? u.x, o.lz ?? u.z, o.res === 'tree' ? 18 : 11);
    if (n) {
      o.id = n.id;
      u.path = null;
      return;
    }
    if (u.carry && u.carry.n > 0) {
      o.ph = 'drop';
      const s = dropSite(world, u, key);
      o.site = s ? s.id : 0;
      o.fl = (o.fl || 0) + 1;
      if (!s || o.fl > 2) {
        nextOrder(world, u);
      }
    } else {
      nextOrder(world, u);
    }
    return;
  }
  if (t.k === 'u') {
    // hunting or slaughter
    if (t.owner && t.owner !== u.owner && !UNITS[t.type].herd) {
      nextOrder(world, u);
      return;
    }
    if (UNITS[t.type].herd) {
      t.owner = u.owner;
      const a = goTo(world, u, t, 0.7);
      if (a > 0) {
        u.sw = 0;
        u.hitDone = true;
        kill(world, t, null);
      } else if (a < 0) {
        nextOrder(world, u);
      }
      return;
    }
    const a = goTo(world, u, t, 3.2);
    if (a > 0) {
      u.busy = true;
      u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.35);
      if (u.cd <= 0 && u.sw < 0) {
        u.sw = 0;
        u.hitDone = false;
        u.cd = 1.6;
        u.aim = t.id;
      }
    } else if (a < 0) {
      nextOrder(world, u);
    }
    o.lx = t.x;
    o.lz = t.z;
    return;
  }
  o.lx = t.x;
  o.lz = t.z;
  const kind = t.type as GatherType; // orders to gather only ever name a farm among buildings
  let a: Progress | 2;
  if (t.k === 'b') {
    if (!t.done) {
      nextOrder(world, u);
      return;
    }
    t.wk = u.id;
    if (!o.fx || world.tick % 160 === u.id % 160) {
      o.fx = t.tx + 0.5 + world.R() * 2;
      o.fz = t.tz + 0.5 + world.R() * 2;
    }
    const fx = o.fx;
    const fz = o.fz ?? 0;
    a = go(world, u, { x0: fx, z0: fz, x1: fx, z1: fz }, 0.3);
    if (!a && rectDist(u.x, u.z, rectOf(t)) <= 0) {
      a = 2;
    }
  } else {
    a = goTo(world, u, t, t.type === 'carcass' ? 0.75 : t.type === 'fish' ? 1.3 : 0.8);
  }
  if (a < 0) {
    o.fl = (o.fl || 0) + 1;
    const n = findRes(world, u, o.res, u.x, u.z, 12);
    if (n && n !== t && o.fl < 4) {
      o.id = n.id;
      u.path = null;
    } else {
      nextOrder(world, u);
    }
    return;
  }
  if (!a) {
    return;
  }
  if (a !== 2) {
    u.busy = true;
    if (t.k !== 'b') {
      u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.3);
    }
  }
  if (t.wt !== world.tick) {
    t.wt = world.tick;
    t.wk2 = 0;
  }
  if (t.k === 'r') {
    t.wk2 = (t.wk2 ?? 0) + 1;
    t.wk = t.wk2;
  }
  if (u.sw < 0 && a !== 2 && (world.tick + u.id) % 22 === 0) {
    u.sw = 0;
    u.hitDone = true;
    world.ev.push({ t: 'work', k: kind, x: u.x, z: u.z });
  }
  const n = Math.min(GATHER[kind] * skill(p, kind) * DT, t.k === 'b' ? t.food : t.amt);
  u.carry ||= { k: key, n: 0 };
  u.carry.n += n;
  u.carry.r = kind;
  if (t.k === 'b') {
    t.food -= n;
    if (t.food <= 0.001) {
      const c = bCost(p, 'farm');
      if (can(p, c)) {
        pay(p, c);
        t.food = (BUILDINGS.farm.food ?? 0) + p.m.farmFood;
      } else {
        t.food = 0;
        if (!t.told) {
          t.told = 1;
          world.ev.push({ t: 'fallow', p: p.id, x: t.x, z: t.z });
        }
      }
    } else {
      t.told = 0;
    }
  } else {
    t.amt -= n;
    if (t.amt <= 0.001) {
      removeRes(world, t);
    }
  }
}
