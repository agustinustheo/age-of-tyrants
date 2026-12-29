// What each unit does in a tick, by its order.
import { updateAnimal } from './animals.ts';
import { acquire, fight, strike } from './combat.ts';
import { construct } from './construction.ts';
import { BUILDINGS } from './data/buildings.ts';
import type { UnitStats } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { kill } from './death.ts';
import { removeRes } from './entities.ts';
import { atan2, hypot, sin } from './exact.ts';
import { eject } from './garrison.ts';
import { gather, unloadRes } from './gathering.ts';
import { march } from './march.ts';
import { angLerp, dist, go, goTo, reachFor } from './movement.ts';
import { canHit, dropOrder, give, nextOrder } from './orders.ts';
import { comesTo, isAfloat, rank } from './shore.ts';
import { sees } from './sight.ts';
import { forNear } from './space.ts';
import { DT } from './time.ts';
import type { Fighter, Resource, Unit } from './types.ts';
import type { World } from './world.ts';

function fighter(world: World, u: Unit, id: number): Fighter | null {
  const e = world.target(u, id);
  return e && e.k !== 'r' ? e : null;
}

function resource(world: World, id: number): Resource | null {
  const e = world.get(id);
  return e?.k === 'r' ? e : null;
}

export function updateUnit(world: World, u: Unit): void {
  const d = world.S(u);
  u.busy = false;
  if (u.cd > 0) {
    u.cd -= DT;
  }
  if (u.inside) {
    if (u.hp < u.max) {
      u.hp = Math.min(u.max, u.hp + 0.6 * DT * 5);
    }
    return;
  }
  if (d.regen && u.hp < u.max) {
    u.hp = Math.min(u.max, u.hp + d.regen * DT);
  }
  if (u.life && (u.life -= DT) <= 0) {
    kill(world, u, null);
    return;
  }
  if (u.sw >= 0) {
    u.sw += DT;
    if (!u.hitDone && u.sw >= 0.32) {
      u.hitDone = true;
      strike(world, u, d);
    }
    if (u.sw > 0.75) {
      u.sw = -1;
    }
  }
  if (d.cat === 'animal') {
    updateAnimal(world, u, d);
    return;
  }
  const o = u.ord;
  if (!o) {
    idle(world, u, d);
    return;
  }
  switch (o.t) {
    case 'move': {
      const a = march(world, u, o, 0.15);
      if (a || (!o.way && u.sn > 1 && hypot(u.x - o.x, u.z - o.z) < 2.5)) {
        if (o.dir !== undefined && !u.q.length && d.domain !== 'air') {
          u.face = o.dir;
        }
        nextOrder(world, u);
        u.home = { x: u.x, z: u.z };
      }
      break;
    }
    case 'amove':
    case 'patrol': {
      let t = u.tgt ? fighter(world, u, u.tgt) : null;
      if (
        u.tgt &&
        (!t || t.dead || !canHit(u, t) || dist(u, t) > d.los + 3 || !sees(world, u.owner, t))
      ) {
        t = null;
        u.tgt = 0;
        u.path = null;
      }
      if (t) {
        t = turnTo(world, u, d, t);
        u.tgt = t?.id ?? 0;
      }
      if (!t && (world.tick + u.id) % 6 === 0) {
        t = acquire(world, u, d, d.los);
        if (t) {
          u.tgt = t.id;
          u.path = null;
        }
      }
      if (t && u.spot?.far) {
        t = instead(world, u, d, t);
        u.tgt = t.id;
      }
      if (t) {
        if (fight(world, u, d, t) < 0) {
          u.tgt = 0;
          u.path = null;
          u.skip = t.id;
        }
        break;
      }
      const a = march(world, u, o, 0.3);
      if (a || (!o.way && u.sn > 1 && hypot(u.x - o.x, u.z - o.z) < 3)) {
        if (o.t === 'patrol') {
          [o.x, o.z, o.ax, o.az] = [o.ax ?? o.x, o.az ?? o.z, o.x, o.z];
          u.path = null;
          u.sn = 0;
        } else {
          nextOrder(world, u);
          u.home = { x: u.x, z: u.z };
        }
      }
      break;
    }
    case 'attack': {
      const t = fighter(world, u, o.id);
      if (!t || t.dead || !canHit(u, t) || (!world.foe(u.owner, t.owner) && !o.force)) {
        nextOrder(world, u);
        if (!u.ord && !o.auto) {
          lookForFoe(world, u, d);
        }
        break;
      }
      if (o.auto) {
        if (!sees(world, u.owner, t)) {
          nextOrder(world, u);
          break;
        }
        if (u.stance === 'defensive' && u.home && hypot(u.x - u.home.x, u.z - u.home.z) > 7) {
          const h = u.home;
          give(world, u, { t: 'move', x: h.x, z: h.z });
          break;
        }
        if (u.stance === 'stand' && dist(u, t) > reachFor(world, u, t) - (t.r || 0) + 0.3) {
          nextOrder(world, u);
          break;
        }
        const next = turnTo(world, u, d, t);
        if (next !== t) {
          if (next) {
            o.id = next.id;
          } else {
            nextOrder(world, u);
          }
          break;
        }
        if ((world.tick + u.id) % 30 === 0 && t.k === 'b') {
          const n = acquire(world, u, d, d.los);
          if (n && n.k === 'u') {
            o.id = n.id;
            u.path = null;
          } else if (u.spot?.far) {
            o.id = instead(world, u, d, t).id;
          }
        }
      }
      if (fight(world, u, d, t) < 0) {
        u.skip = t.id;
        nextOrder(world, u);
      }
      break;
    }
    case 'gather':
      gather(world, u, o);
      break;
    case 'deposit': {
      const t = world.getBuilding(o.id);
      if (!t || t.dead || !t.done || !u.carry) {
        nextOrder(world, u);
        break;
      }
      const a = goTo(world, u, t, 0.9);
      if (a > 0) {
        unloadRes(world, u);
        nextOrder(world, u);
      } else if (a < 0) {
        nextOrder(world, u);
      }
      break;
    }
    case 'build':
    case 'repair':
      construct(world, u, o);
      break;
    case 'garrison': {
      const t = fighter(world, u, o.id);
      if (!t || t.dead || (t.k === 'b' && !t.done)) {
        nextOrder(world, u);
        break;
      }
      const cap = t.k === 'b' ? BUILDINGS[t.type].garrison || 0 : UNITS[t.type].cap || 0;
      const a = goTo(world, u, t, t.k === 'u' ? 2.2 : 0.95);
      if (a > 0) {
        if (u.relic && t.k === 'b' && t.type === 'shrine') {
          t.relics++;
          u.relic = 0;
          nextOrder(world, u);
          world.ev.push({ t: 'relic', p: u.owner, x: t.x, z: t.z });
        } else if ((t.gar ||= []).length < cap) {
          const pv = u.prev;
          dropOrder(world, u);
          u.ord = null;
          u.q = [];
          u.prev = pv;
          u.inside = t.id;
          t.gar.push(u.id);
          u.path = null;
          if (u.carry && t.k === 'b' && BUILDINGS[t.type].drop?.includes(u.carry.k)) {
            unloadRes(world, u);
          }
        } else {
          nextOrder(world, u);
        }
      } else if (a < 0) {
        nextOrder(world, u);
      }
      break;
    }
    case 'unload': {
      const a = go(world, u, { x0: o.x, z0: o.z, x1: o.x, z1: o.z }, 2.4);
      const near = world.nav.touches(
        { x0: u.x, z0: u.z, x1: u.x, z1: u.z },
        0,
        world.nav.compAt(o.x, o.z, 0),
        2,
      );
      if (a !== 0 || (near && u.sn > 0)) {
        if (near) {
          eject(world, u);
        }
        nextOrder(world, u);
      }
      break;
    }
    case 'heal': {
      const t = world.getUnit(o.id);
      if (!t || t.dead || t.inside || t.hp >= t.max) {
        nextOrder(world, u);
        break;
      }
      const a = goTo(world, u, t, 3.5);
      if (a > 0) {
        u.busy = true;
        u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.3);
        t.hp = Math.min(t.max, t.hp + 3 * DT);
        if (world.tick % 16 === 0) {
          u.sw = 0;
          u.hitDone = true;
          world.ev.push({ t: 'heal', x: t.x, z: t.z, id: t.id });
        }
      } else if (a < 0) {
        nextOrder(world, u);
      }
      break;
    }
    case 'convert': {
      const t = world.getUnit(o.id);
      if (!t || t.dead || t.inside || !world.foe(u.owner, t.owner)) {
        nextOrder(world, u);
        break;
      }
      const a = goTo(world, u, t, d.range);
      if (a > 0) {
        u.busy = true;
        u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.3);
        if (world.tick % 14 === 0) {
          u.sw = 0;
          u.hitDone = true;
          world.ev.push({ t: 'chant', x: t.x, z: t.z, id: t.id, from: u.id });
        }
        const tg = UNITS[t.type];
        o.p +=
          (DT * world.players[u.owner].m.convert) /
          (tg.tags.includes('heavy') ? 11 : tg.tags.includes('unique') ? 9 : 6.5);
        if (o.p >= 1) {
          convert(world, t, u.owner);
          nextOrder(world, u);
        }
      } else {
        o.p = Math.max(0, o.p - DT * 0.1);
        if (a < 0) {
          nextOrder(world, u);
        }
      }
      break;
    }
    case 'relic': {
      const t = resource(world, o.id);
      if (!t || t.dead) {
        nextOrder(world, u);
        break;
      }
      const a = goTo(world, u, t, 0.7);
      if (a > 0) {
        u.relic = 1;
        removeRes(world, t);
        nextOrder(world, u);
        const s = world.blds
          .filter((b) => b.owner === u.owner && b.type === 'shrine' && b.done)
          .sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z))[0];
        if (s && !u.ord) {
          give(world, u, { t: 'garrison', id: s.id });
        }
      } else if (a < 0) {
        nextOrder(world, u);
      }
      break;
    }
    default:
      nextOrder(world, u);
  }
}

/** A soldier lets a ship go that has left, and whoever fights across the shore turns to its own kind when there is one. */
function turnTo(world: World, u: Unit, d: UnitStats, t: Fighter): Fighter | null {
  const across =
    d.domain === 'land' ? isAfloat(world, t) : d.domain === 'water' && !isAfloat(world, t);
  const later = rank(world, d, t);
  if ((!across && !later) || (world.tick + u.id) % 10) {
    return t;
  }
  const n = later
    ? acquire(world, u, d, u.ord?.t === 'attack' ? lookOf(world, u, d) : d.los)
    : null;
  if (n && rank(world, d, n) < later) {
    u.path = null;
    return n;
  }
  if (across && !comesTo(world, u, t)) {
    u.path = null;
    return null;
  }
  return t;
}

/** For a unit that waits behind others: something else to fight in the meantime, or the same as before. */
function instead(world: World, u: Unit, d: UnitStats, t: Fighter): Fighter {
  if ((world.tick + u.id) % 30) {
    return t;
  }
  const { skip } = u;
  u.skip = t.id;
  const n = acquire(world, u, d, d.los);
  if (n) {
    u.path = null;
    return n;
  }
  u.skip = skip;
  return t;
}

export function convert(world: World, t: Unit, owner: number): void {
  const old = t.owner;
  dropOrder(world, t);
  t.owner = owner;
  t._s = world.players[owner].us[t.type];
  world.cellTeam[
    Math.min(world.HC - 1, (t.pz / 2) | 0) * world.HC + Math.min(world.HC - 1, (t.px / 2) | 0)
  ] = -1;
  t.ord = null;
  t.q = [];
  t.path = null;
  t.tgt = 0;
  const d = world.S(t);
  const f = t.hp / t.max;
  t.max = d.hp;
  t.hp = Math.max(1, d.hp * f);
  world.players[owner].stat.converted++;
  world.ev.push({ t: 'converted', x: t.x, z: t.z, p: owner, old, id: t.id });
}

export function idle(world: World, u: Unit, d: UnitStats): void {
  if (u.face !== undefined) {
    u.dir = angLerp(u.dir, u.face, 0.12);
    if (Math.abs(sin(u.face - u.dir)) < 0.05) {
      u.face = undefined;
    }
  }
  if (d.cat === 'monk') {
    if ((world.tick + u.id) % 12 === 0) {
      let b = null as Unit | null;
      let m = 1;
      forNear(world, u.x, u.z, 7, (v) => {
        if (
          v !== u &&
          v.owner &&
          !world.foe(u.owner, v.owner) &&
          UNITS[v.type].cat !== 'ship' &&
          UNITS[v.type].cat !== 'siege' &&
          v.hp / v.max < m - 0.02
        ) {
          m = v.hp / v.max;
          b = v;
        }
      });
      if (b) {
        u.ord = { t: 'heal', id: b.id };
      }
    }
    return;
  }
  if (d.atk && u.stance !== 'passive' && (world.tick + u.id) % 7 === 0) {
    lookForFoe(world, u, d);
  }
}

/** Tiles in which an idle unit looks for enemies. */
function lookOf(world: World, u: Unit, d: UnitStats): number {
  if (u.stance === 'stand') {
    return reachFor(world, u, u);
  }
  return u.stance === 'defensive' ? Math.min(d.los, 6) : d.los;
}

export function lookForFoe(world: World, u: Unit, d: UnitStats): void {
  if (d.cat === 'villager' || !d.atk || u.stance === 'passive') {
    return;
  }
  const t = acquire(world, u, d, lookOf(world, u, d));
  if (t) {
    u.home ||= { x: u.x, z: u.z };
    u.ord = { t: 'attack', id: t.id, auto: true };
    u.path = null;
    u.sn = 0;
  }
}
