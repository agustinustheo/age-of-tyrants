// Putting things on the map and taking resources off it.
import { BUILDINGS } from './data/buildings.ts';
import type { BuildingId, UnitId } from './data/ids.ts';
import { UNITS } from './data/units.ts';
import type { DomainIndex } from './path.ts';
import { DOM } from './path.ts';
import type { Building, Entity, Rect, Resource, ResourceType, Unit } from './types.ts';
import type { World } from './world.ts';

/** Which grid a unit walks or swims on. Flyers have none. */
export function domainIndex(type: UnitId): DomainIndex | undefined {
  const d = UNITS[type].domain;
  return d === 'air' ? undefined : DOM[d];
}

const UnitBox = function (this: Record<string, unknown>) {
  this.k = this.type = this.stance = '';
  this.id = this.owner = this.x = this.z = this.px = this.pz = this.r = this.dir = 0;
  this.hp = this.max = this.cd = this.sw = this.inside = this.stuck = this.sn = 0;
  this.born = this.vx = this.vz = 0;
  this.ord = this.path = this.q = null;
  this.dead = this.busy = this.mv = this.want = this.still = this._s = this._t = undefined;
  this.life = this.vcap = this.tgt = this.spot = this.skip = this.carry = this.relic = undefined;
  this.prev = this.gar = this.pass = this.wander = this.run = this.foe = this.hid = undefined;
  this.lastAtk = this.lastHit = this.home = this.face = this.hitDone = this.aim = undefined;
  this.gx = this.gz = this.pi = this.part = this.rp = this.auto = this.stay = undefined;
} as unknown as new () => Unit;

const BldBox = function (this: Record<string, unknown>) {
  this.k = this.type = '';
  this.id = this.owner = this.tx = this.tz = this.w = this.d = this.rot = 0;
  this.x = this.z = this.r = this.max = this.hp = this.prog = this.cd = 0;
  this.food = this.wk = this.relics = this.born = this.fire = 0;
  this.done = false;
  this.q = this.rally = this.gar = null;
  this.dead = this._s = this.known = this.held = this.nb = this.nb2 = undefined;
  this.wt = this.wk2 = this.told = this.rep = this.due = this.lastHit = undefined;
} as unknown as new () => Building;

export function unitShape(world: World, src: Omit<Unit, 'path'>): Unit {
  return Object.assign(new UnitBox(), src, {
    path: null,
    _s: world.players[src.owner].us[src.type],
  });
}

export function buildingShape(world: World, src: Building): Building {
  return Object.assign(new BldBox(), src, { _s: world.players[src.owner].bs[src.type] });
}

export function addUnit(world: World, type: UnitId, owner: number, x: number, z: number): Unit {
  const d = world.players[owner].us[type];
  const u = Object.assign(new UnitBox(), {
    id: world.nid++,
    k: 'u' as const,
    type,
    owner,
    x,
    z,
    px: x,
    pz: z,
    dir: world.R() * 6.28,
    r: d.r,
    hp: d.hp,
    max: d.hp,
    q: [],
    sw: -1,
    stance:
      d.cat === 'villager' || d.cat === 'monk' ? ('passive' as const) : ('aggressive' as const),
    born: world.tick,
    life: type === 'skeleton' ? 45 : undefined,
    _s: d,
  });
  world.ents.set(u.id, u);
  world.units.push(u);
  return u;
}

export function rectOf(e: Entity): Rect {
  return e.k === 'b'
    ? { x0: e.tx, z0: e.tz, x1: e.tx + e.w, z1: e.tz + e.d }
    : e.k === 'r' && e.type !== 'carcass' && e.type !== 'relic'
      ? { x0: e.x - 0.5, z0: e.z - 0.5, x1: e.x + 0.5, z1: e.z + 0.5 }
      : { x0: e.x, z0: e.z, x1: e.x, z1: e.z };
}

export function markFootprint(world: World, e: Building, on: boolean): void {
  // write building footprint into nav + occupancy
  const d = BUILDINGS[e.type];
  const N = world.N;
  for (let z = e.tz; z < e.tz + e.d; z++) {
    for (let x = e.tx; x < e.tx + e.w; x++) {
      const i = z * N + x;
      world.occ[i] = on ? e.id : 0;
      if (!d.walk) {
        world.nav.block[i] = on ? 1 : 0;
      }
      world.nav.gate[i] = on && d.gate ? world.players[e.owner].team + 1 : 0;
    }
  }
  if (on) {
    world.nav.shut++;
  }
  if (!d.walk) {
    world.nav.change();
  }
}

export function addBuilding(
  world: World,
  type: BuildingId,
  owner: number,
  tx: number,
  tz: number,
  done: boolean,
  rot: 0 | 1 = 0,
): Building {
  const d = world.players[owner].bs[type];
  const w = rot ? d.d : d.w;
  const h = rot ? d.w : d.d;
  const b = Object.assign(new BldBox(), {
    id: world.nid++,
    k: 'b' as const,
    type,
    owner,
    tx,
    tz,
    w,
    d: h,
    rot,
    x: tx + w / 2,
    z: tz + h / 2,
    r: Math.max(w, h) / 2,
    max: d.hp,
    hp: done ? d.hp : Math.max(1, d.hp * 0.03),
    done: !!done,
    prog: done ? 1 : 0,
    q: [],
    gar: [],
    food: type === 'farm' ? (d.food ?? 0) + world.players[owner].m.farmFood : 0,
    born: world.tick,
    _s: d,
  });
  world.ents.set(b.id, b);
  world.blds.push(b);
  world.bVer++;
  markFootprint(world, b, true);
  if (!d.walk) {
    const r = rectOf(b);
    for (const u of world.units) {
      if (
        !u.inside &&
        domainIndex(u.type) !== undefined &&
        u.x > r.x0 &&
        u.x < r.x1 &&
        u.z > r.z0 &&
        u.z < r.z1
      ) {
        const D = domainIndex(u.type) ?? 0;
        const T = world.players[u.owner].team;
        const q = world.nav.roomy(u.x, u.z, D, T, 6) || world.nav.nearest(u.x, u.z, D, 0, T, 12);
        if (q) {
          [u.x, u.z] = q;
          u.path = null;
        }
      }
    }
  }
  return b;
}

const ResBox = function (this: Record<string, unknown>) {
  this.k = this.type = '';
  this.id = this.owner = this.x = this.z = this.amt = this.max = this.r = this.wk = this.v = 0;
  this.wk2 = this.wt = this.a = this.dir = this.dead = undefined;
} as unknown as new () => Resource;

export function addRes(
  world: World,
  type: ResourceType,
  tx: number,
  tz: number,
  amt: number,
  x?: number,
  z?: number,
): Resource {
  const solid = type === 'tree' || type === 'berry' || type === 'gold' || type === 'stone';
  const r = new ResBox();
  r.id = world.nid++;
  r.k = 'r';
  r.type = type;
  r.x = x ?? tx + 0.5;
  r.z = z ?? tz + 0.5;
  r.amt = r.max = amt;
  r.r = 0.4;
  r.v = world.R();
  world.ents.set(r.id, r);
  world.ress.push(r);
  world.finds.add(r);
  if (type !== 'carcass' && type !== 'relic') {
    const i = tz * world.N + tx;
    world.occ[i] = r.id;
    if (solid) {
      world.nav.block[i] = 1;
      world.nav.change();
    }
  }
  return r;
}

export function removeRes(world: World, r: Resource): void {
  if (r.dead) {
    return;
  }
  r.dead = true;
  world.ents.delete(r.id);
  world.ress.splice(world.ress.indexOf(r), 1);
  world.finds.remove(r);
  if (r.type !== 'carcass' && r.type !== 'relic') {
    const i = (r.z | 0) * world.N + (r.x | 0);
    if (world.occ[i] === r.id) {
      world.occ[i] = 0;
      world.nav.open(i);
    }
  }
  world.ev.push({ t: 'gone', e: r });
}
