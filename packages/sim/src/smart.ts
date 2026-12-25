// Context command, like a right-click.
// Entering a town center, tower or castle needs `into`: a plain click beside one must not make people vanish inside.
import { BUILDINGS } from './data/buildings.ts';
import type { FormationId } from './data/ids.ts';
import { UNITS } from './data/units.ts';
import { cargo } from './garrison.ts';
import { reachable } from './movement.ts';
import { canHit, give, moveGroup, ownUnits } from './orders.ts';
import type { Order, Unit } from './types.ts';
import type { World } from './world.ts';

/** Answer to an order nobody can carry out. The event of the same name says why. */
const REFUSED = 'refused';
export const TOO_DEEP = 'Villagers cannot reach that shoal from land. It needs a fishing boat.';

export function smart(
  world: World,
  pid: number,
  ids: readonly number[],
  x: number,
  z: number,
  tid: number | null,
  form?: FormationId,
  queue = false,
  dry = false,
  into = false,
): string | null {
  const us = ownUnits(world, pid, ids);
  const t = tid ? world.get(tid) : undefined;
  if (!us.length) {
    return null;
  }
  const movers: Unit[] = [];
  let kind: Order['t'] = 'move';
  let ashore = 0;
  let sent = 0;
  for (const u of us) {
    const d = UNITS[u.type];
    const v = d.cat === 'villager';
    let o: Order | null = null;
    if (t && !t.dead) {
      if (t.k === 'r') {
        if (t.type === 'relic') {
          if (d.cat === 'monk' && !u.relic) {
            o = { t: 'relic', id: t.id };
          }
        } else if (t.type === 'fish' && v && !reachable(world, u, t)) {
          ashore++; // it goes on with what it was doing
          continue;
        } else if (v || (t.type === 'fish' && u.type === 'fishingShip')) {
          o = { t: 'gather', id: t.id, res: t.type };
        }
      } else if (t.k === 'u' && (t.owner === 0 || UNITS[t.type].cat === 'animal')) {
        o =
          v && UNITS[t.type].food
            ? { t: 'gather', id: t.id, res: 'carcass' }
            : canHit(u, t) && t.owner !== pid
              ? { t: 'attack', id: t.id }
              : null;
      } else if (world.foe(pid, t.owner)) {
        o =
          d.cat === 'monk' && t.k === 'u'
            ? { t: 'convert', id: t.id, p: 0 }
            : canHit(u, t)
              ? { t: 'attack', id: t.id }
              : null;
      } else if (t.k === 'b') {
        const bd = BUILDINGS[t.type];
        if (v && !t.done) {
          o = { t: 'build', id: t.id };
        } else if (v && t.type === 'farm' && t.owner === pid) {
          o = { t: 'gather', id: t.id, res: 'farm' };
        } else if (v && u.carry?.n && bd.drop?.includes(u.carry.k)) {
          o = { t: 'deposit', id: t.id };
        } else if (u.type === 'fishingShip' && t.type === 'dock' && u.carry?.n) {
          o = { t: 'deposit', id: t.id };
        } else if (u.relic && t.type === 'shrine') {
          o = { t: 'garrison', id: t.id };
        } else if (v && t.hp < t.max) {
          o = { t: 'repair', id: t.id };
        } else if (
          into &&
          bd.garrison &&
          d.cat !== 'siege' &&
          d.domain !== 'air' &&
          d.domain !== 'water'
        ) {
          o = { t: 'garrison', id: t.id };
        }
      } else if (t.k === 'u') {
        if (UNITS[t.type].cap && t !== u && d.domain !== 'water' && d.domain !== 'air') {
          o = { t: 'garrison', id: t.id };
        } else if (d.cat === 'monk' && t.hp < t.max) {
          o = { t: 'heal', id: t.id };
        } else if (
          v &&
          (UNITS[t.type].cat === 'ship' || UNITS[t.type].cat === 'siege') &&
          t.hp < t.max
        ) {
          o = { t: 'repair', id: t.id };
        }
      }
    }
    if (o) {
      sent++;
      kind = o.t;
      if (!dry) {
        u.loose = form === 'stagger' ? 1 : undefined;
        give(world, u, o, queue);
      }
    } else {
      movers.push(u);
    }
  }
  if (dry) {
    return ashore && !sent && !movers.length ? REFUSED : kind;
  }
  if (ashore && !sent) {
    world.ev.push({ t: 'refused', p: pid, why: TOO_DEEP });
    if (!movers.length) {
      return REFUSED;
    }
  }
  if (movers.length && t && t.k === 'b' && !t.dead && !BUILDINGS[t.type].walk) {
    // nothing to do at this building: walk up to its near side, unless the ground clicked on is on this side of it already
    let cx = 0;
    let cz = 0;
    let cross = false;
    for (const u of movers) {
      cx += u.x / movers.length;
      cz += u.z / movers.length;
    }
    for (let i = 0; i <= 32 && !cross; i++) {
      const X = cx + ((x - cx) * i) / 32;
      const Z = cz + ((z - cz) * i) / 32;
      cross = X > t.tx - 0.3 && X < t.tx + t.w + 0.3 && Z > t.tz - 0.3 && Z < t.tz + t.d + 0.3;
    }
    if (cross) {
      x = Math.max(t.tx - 0.7, Math.min(t.tx + t.w + 0.7, cx));
      z = Math.max(t.tz - 0.7, Math.min(t.tz + t.d + 0.7, cz));
    }
  }
  if (movers.length) {
    moveGroup(world, movers, x, z, 'move', form, queue);
  }
  // landing: a loaded transport ordered onto land unloads there
  for (const u of movers) {
    if (
      UNITS[u.type].cap &&
      cargo(world, u).length &&
      world.nav.pass(x, z, 0, -1) &&
      !world.nav.pass(x, z, 1, -1)
    ) {
      give(world, u, { t: 'unload', x, z }, queue);
    }
  }
  return kind;
}
