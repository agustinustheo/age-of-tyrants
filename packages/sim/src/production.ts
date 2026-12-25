// Training, research and trade.
import { shoot } from './combat.ts';
import { heightAt } from './damage.ts';
import type { TechId, UnitId } from './data/ids.ts';
import { DIFFICULTY } from './data/rules.ts';
import { unlockedUnits } from './data/select.ts';
import { TECHS } from './data/techs.ts';
import { UNITS } from './data/units.ts';
import { addUnit, domainIndex } from './entities.ts';
import { atan2, hypot } from './exact.ts';
import { exitSpot } from './garrison.ts';
import { findRes } from './gathering.ts';
import { reachable } from './movement.ts';
import { moveGroup } from './orders.ts';
import { applyTech, can, hasBuilding, pay, researching, tCost, techOk, unitOk } from './rules.ts';
import { sees } from './sight.ts';
import { smart, TOO_DEEP } from './smart.ts';
import { forNear } from './space.ts';
import { DT } from './time.ts';
import type { Building, TradeKey, Unit } from './types.ts';
import type { World } from './world.ts';

export function train(
  world: World,
  pid: number,
  bid: number,
  type: UnitId,
  dry = false,
): string | null {
  const b = world.getBuilding(bid);
  const p = world.players[pid];
  if (!b || b.owner !== pid || !b.done || !unlockedUnits(p.faction, b.type).includes(type)) {
    return 'Unavailable';
  }
  const why = unitOk(p, type);
  if (why) {
    return why;
  }
  const c = p.us[type].cost;
  if (!can(p, c)) {
    return 'Not enough resources';
  }
  if (b.q.length >= 15) {
    return 'Queue is full';
  }
  if (dry) {
    return null;
  }
  pay(p, c);
  b.q.push({ k: 'u', id: type, t: 0, c });
  return null;
}

export function research(
  world: World,
  pid: number,
  bid: number,
  id: TechId,
  dry = false,
): string | null {
  const b = world.getBuilding(bid);
  const p = world.players[pid];
  if (!b || b.owner !== pid || !b.done || TECHS[id].at !== b.type) {
    return 'Unavailable';
  }
  const why = techOk(world, p, id) || (researching(world, p, id) ? 'Already in progress' : null);
  if (why) {
    return why;
  }
  const c = tCost(p, id);
  if (!can(p, c)) {
    return 'Not enough resources';
  }
  if (dry) {
    return null;
  }
  pay(p, c);
  b.q.push({ k: 't', id, t: 0, c });
  return null;
}

export function cancel(world: World, pid: number, bid: number, i: number): void {
  const b = world.getBuilding(bid);
  if (!b || b.owner !== pid) {
    return;
  }
  const q = b.q.splice(i, 1)[0];
  if (q) {
    pay(world.players[pid], q.c, -1);
  }
}

export function trade(
  world: World,
  pid: number,
  k: TradeKey,
  buy: boolean,
  dry = false,
): string | null {
  const p = world.players[pid];
  if (!hasBuilding(world, p, 'market')) {
    return 'Needs a Market';
  }
  const pr = p.market[k];
  const fee = Math.max(0.05, p.m.fee);
  if (buy) {
    const c = Math.round(pr * (1 + fee));
    if (p.res.g < c) {
      return 'Not enough gold';
    }
    if (dry) {
      return null;
    }
    p.res.g -= c;
    p.res[k] += 100;
    p.market[k] = Math.min(900, pr + 3);
  } else {
    if (p.res[k] < 100) {
      return 'Not enough to sell';
    }
    if (dry) {
      return null;
    }
    p.res[k] -= 100;
    p.res.g += Math.round(pr * (1 - fee));
    p.market[k] = Math.max(20, pr - 3);
  }
  return null;
}

export function updateBuilding(world: World, b: Building): void {
  if (b.dead || !b.done) {
    return;
  }
  const d = world.S(b);
  const p = world.players[b.owner];
  if (d.arrows) {
    if (b.cd > 0) {
      b.cd -= DT;
    } else if ((world.tick + b.id) % 4 === 0) {
      let t = null as Unit | null;
      let m = 1e9;
      const rg = (d.range ?? 0) + b.w / 2;
      forNear(world, b.x, b.z, rg, (v) => {
        if (
          (!v.owner && !UNITS[v.type].hostile) ||
          !world.foe(b.owner, v.owner) ||
          (UNITS[v.type].cat === 'animal' && !UNITS[v.type].hostile) ||
          !sees(world, b.owner, v)
        ) {
          return;
        }
        const D = hypot(v.x - b.x, v.z - b.z);
        if (D < m) {
          m = D;
          t = v;
        }
      });
      if (t) {
        const g = Math.min(12, b.gar.length);
        const n = b.type === 'tc' ? (g ? Math.ceil(g * 0.7) : 1) : d.arrows + Math.ceil(g * 0.7);
        b.cd = 2;
        for (let i = 0; i < n; i++) {
          shoot(
            world,
            b,
            t,
            'arrow',
            {
              atk: d.atk ?? 0,
              bonus: { ship: 3, air: d.air },
              pierce: 1,
              owner: b.owner,
              by: b.id,
              h: heightAt(world, b.x, b.z) + 1,
            },
            0,
            i * 0.09,
          );
        }
      }
    }
  }
  const q = b.q[0];
  if (!q) {
    return;
  }
  const cheat = p.aiLevel ? Math.max(1, DIFFICULTY[p.aiLevel].eco) : 1;
  if (q.k === 'u') {
    const u = UNITS[q.id];
    const mil = u.cat !== 'villager' && u.id !== 'fishingShip';
    if (q.t >= (u.time ?? 0)) {
      if (p.pop + u.pop > p.cap) {
        if (!b.held) {
          b.held = 1;
          world.ev.push({ t: 'housed', p: p.id });
        }
        return;
      }
      b.held = 0;
      b.q.shift();
      spawn(world, b, q.id);
      return;
    }
    q.t +=
      DT *
      cheat *
      (mil ? p.m.trainMil : 1) *
      (b.type === 'barracks'
        ? p.m.trainBarracks
        : b.type === 'stable'
          ? p.m.trainStable
          : b.type === 'aerie'
            ? p.m.trainAerie
            : 1);
  } else {
    q.t += DT * cheat;
    if (q.t >= TECHS[q.id].time) {
      b.q.shift();
      applyTech(world, p, q.id);
    }
  }
}

export function spawn(world: World, b: Building, type: UnitId): Unit {
  const d = UNITS[type];
  const p = world.players[b.owner];
  const s = exitSpot(world, b, domainIndex(type), b.rally) || [b.x, b.z];
  const u = addUnit(world, type, b.owner, s[0], s[1]);
  p.pop += d.pop;
  p.stat.trained++;
  u.dir = atan2(u.x - b.x, u.z - b.z);
  world.ev.push({ t: 'trained', p: b.owner, type, x: u.x, z: u.z, id: u.id });
  if (b.rally) {
    const t = world.get(b.rally.id);
    const r = b.rally;
    const deep = d.cat === 'villager' && t?.type === 'fish' && !reachable(world, u, t);
    if (t && !t.dead && !deep) {
      smart(world, b.owner, [u.id], r.x, r.z, t.id);
    } else if (r.res && r.res !== 'relic' && d.cat === 'villager') {
      const n = findRes(world, u, r.res, r.x, r.z, 14);
      if (n) {
        u.ord = { t: 'gather', id: n.id, res: r.res };
      } else if (deep) {
        world.ev.push({ t: 'refused', p: b.owner, why: TOO_DEEP });
      } else {
        moveGroup(world, [u], r.x, r.z, 'move');
      }
    } else {
      moveGroup(world, [u], r.x + world.R() - 0.5, r.z + world.R() - 0.5, 'move');
    }
  }
  return u;
}

export function setRally(
  world: World,
  pid: number,
  bid: number,
  x: number,
  z: number,
  tid: number | null,
): void {
  const b = world.getBuilding(bid);
  if (!b || b.owner !== pid) {
    return;
  }
  const t = tid ? world.get(tid) : undefined;
  if (t === b) {
    b.rally = null;
    return;
  }
  const res = t?.k === 'r' ? t.type : t?.type === 'farm' ? 'farm' : null;
  b.rally = { x, z, id: t ? t.id : 0, res };
}
