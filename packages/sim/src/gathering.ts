// Gathering resources and bringing them home.
import { BUILDINGS } from './data/buildings.ts';
import type { ResourceKey } from './data/ids.ts';
import { DIFFICULTY } from './data/rules.ts';
import type { Economy } from './data/types.ts';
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
import type {
  Building,
  Entity,
  GatherOrder,
  GatherType,
  Player,
  Resource,
  Spot,
  Unit,
} from './types.ts';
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
/** The same for a villager who fishes from the bank. Boats are for the open water, and faster. */
const FROM_BANK = 0.6;
/** Tiles from a shoal at which it can be fished. */
const CAST = 1.3;
const RESKEY: Record<GatherType, ResourceKey> = {
  tree: 'w',
  berry: 'f',
  carcass: 'f',
  farm: 'f',
  fish: 'f',
  gold: 'g',
  stone: 's',
};

const SKILL: Record<GatherType, keyof Economy> = {
  tree: 'gw',
  gold: 'gg',
  stone: 'gs',
  farm: 'gfarm',
  fish: 'gfish',
  carcass: 'ghunt',
  berry: 'gberry',
};

const onFoot = (u: Unit): boolean => u.type === 'villager';

/** How much this unit takes in a second. What makes fishing faster is for boats. */
function speedOf(p: Player, u: Unit, type: GatherType): number {
  return type === 'fish' && onFoot(u) ? FROM_BANK : GATHER[type] * p.m[SKILL[type]];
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
  // boats look for fish from the water, villagers from the land
  const dom = type === 'fish' && !onFoot(u) ? 1 : 0;
  const c = world.nav.compAt(u.x, u.z, dom);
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
  b = world.finds.nearest(x, z, R, (r, best) => {
    if (r.type !== type) {
      return Infinity;
    }
    const D = hypot(r.x - x, r.z - z) + (world.tick - (r.wt || -99) < 30 ? 1.4 * (r.wk || 0) : 0);
    if (D <= best && ex[(r.z | 0) * N + (r.x | 0)] && world.nav.touches(rectOf(r), dom, c)) {
      m = D;
      return D;
    }
    return Infinity;
  });
  if (type === 'carcass') {
    for (const v of world.units) {
      if (UNITS[v.type].food && ((v.owner === 0 && !UNITS[v.type].atk) || v.owner === u.owner)) {
        const D = hypot(v.x - x, v.z - z) + 2;
        // an animal between trees that have closed in on it is out of reach
        const reach = !world.limits.fish || world.nav.compAt(v.x, v.z, 0) === c;
        if (D < m && D < R && reach) {
          m = D;
          b = v;
        }
      }
    }
  }
  return b;
}

/** How close they come to gather it. */
function reachOf(world: World, t: Resource): number {
  if (t.type === 'carcass') {
    // an animal that fell between trees is taken from the next tile
    return world.limits.fish && !world.nav.compAt(t.x, t.z, 0) ? 1.5 : 0.75;
  }
  return t.type === 'fish' ? CAST : 0.8;
}

/** Where a villager stands to fish this shoal: close by, near the water, and not where someone else fishes. */
function bankSpot(world: World, u: Unit, t: Resource): Spot | null {
  const { nav } = world;
  const team = world.players[u.owner].team;
  const c = nav.compAt(u.x, u.z, 0);
  const water = rectOf(t);
  const taken: Spot[] = [];
  for (const v of world.units) {
    if (v !== u && onFoot(v) && v.ord?.t === 'gather' && v.ord.res === 'fish') {
      const { fx, fz } = v.ord;
      if (fx !== undefined && fz !== undefined && rectDist(fx, fz, water) < 2) {
        taken.push([fx, fz]);
      }
    }
  }
  let best: Spot | null = null;
  let m = 1e9;
  for (let z = Math.floor(water.z0) - 0.75; z < water.z1 + 1; z += 0.5) {
    for (let x = Math.floor(water.x0) - 0.75; x < water.x1 + 1; x += 0.5) {
      const off = rectDist(x, z, water);
      if (off > CAST - 0.2 || nav.compAt(x, z, 0) !== c || !nav.pass(x, z, 0, team)) {
        continue;
      }
      let D = hypot(x - u.x, z - u.z) + off;
      for (const [a, b] of taken) {
        D += 6 * Math.max(0, 0.7 - hypot(a - x, b - z));
      }
      if (D < m) {
        m = D;
        best = [x, z];
      }
    }
  }
  return best;
}

/** Goes to a place on the bank from which it can fish. */
function goToBank(world: World, u: Unit, o: GatherOrder, t: Resource): Progress {
  const water = rectOf(t);
  const team = world.players[u.owner].team;
  if (
    o.fx === undefined ||
    o.fz === undefined ||
    rectDist(o.fx, o.fz, water) > CAST ||
    !world.nav.pass(o.fx, o.fz, 0, team)
  ) {
    const q = bankSpot(world, u, t);
    if (!q) {
      return -1;
    }
    [o.fx, o.fz] = q;
    u.path = null;
  } else if (u.sn > 1 && rectDist(u.x, u.z, water) <= CAST) {
    // someone is in the way: here will do
    o.fx = u.x;
    o.fz = u.z;
    u.sn = 0;
  }
  return go(world, u, { x0: o.fx, z0: o.fz, x1: o.fx, z1: o.fz }, 0.2);
}

export function gather(world: World, u: Unit, o: GatherOrder): void {
  const p = world.players[u.owner];
  if (o.res === 'carcass' && world.remap.size) {
    const carcass = world.remap.get(o.id);
    if (carcass !== undefined) {
      o.id = carcass;
      u.path = null;
    }
  }
  const t = world.target(u, o.id);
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
      if (o.res === 'fish') {
        o.fx = o.fz = undefined; // when it is back it looks again where there is room
      }
    }
    const s = world.target(u, o.site ?? 0);
    if (!s || s.k !== 'b' || s.dead) {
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
      t._s = world.players[u.owner].us[t.type];
      world.cellTeam[
        Math.min(world.HC - 1, (t.pz / 2) | 0) * world.HC + Math.min(world.HC - 1, (t.px / 2) | 0)
      ] = -1;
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
    if (!a && u.x >= t.tx && u.x <= t.tx + t.w && u.z >= t.tz && u.z <= t.tz + t.d) {
      a = 2;
    }
  } else if (t.type === 'fish' && onFoot(u)) {
    a = goToBank(world, u, o, t);
  } else {
    const rx = t.x - 0.5 > u.x ? t.x - 0.5 - u.x : u.x > t.x + 0.5 ? u.x - (t.x + 0.5) : 0;
    const rz = t.z - 0.5 > u.z ? t.z - 0.5 - u.z : u.z > t.z + 0.5 ? u.z - (t.z + 0.5) : 0;
    a =
      t.type !== 'fish' && t.type !== 'carcass' && t.type !== 'relic' && hypot(rx, rz) <= 0.8
        ? ((u.path = null), 1)
        : goTo(world, u, t, reachOf(world, t));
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
  const n = Math.min(speedOf(p, u, kind) * DT, t.k === 'b' ? t.food : t.amt);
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
