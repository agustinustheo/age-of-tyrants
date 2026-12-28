// How units die and buildings fall.
import { UNITS } from './data/units.ts';
import { addRes, addUnit, markFootprint } from './entities.ts';
import { eject } from './garrison.ts';
import { dropOrder } from './orders.ts';
import { bCost, pay } from './rules.ts';
import type { Building, Damage, Player, Unit } from './types.ts';
import type { World } from './world.ts';

export function defeat(world: World, p: Player, why?: 'town'): void {
  p.dead = true;
  world.ev.push({ t: 'defeat', p: p.id, ...(why && { why }) });
  for (const x of [...world.blds]) {
    if (x.owner === p.id) {
      removeBuilding(world, x);
    }
  }
  for (const x of world.units) {
    if (x.owner === p.id && !x.dead) {
      kill(world, x, null);
    }
  }
}

export function destroy(world: World, pid: number, ids: readonly number[]): void {
  for (const i of ids) {
    const e = world.get(i);
    if (!e || e.k === 'r' || e.owner !== pid) {
      continue;
    }
    if (e.k === 'b') {
      if (!e.done) {
        pay(world.players[pid], bCost(world.players[pid], e.type), -(1 - e.prog));
      }
      removeBuilding(world, e);
    } else {
      kill(world, e, null);
    }
  }
}

export function kill(world: World, u: Unit, m: Damage | null): void {
  if (u.dead) {
    return;
  }
  dropOrder(world, u);
  u.dead = true;
  u.hp = 0;
  world.ents.delete(u.id);
  const d = UNITS[u.type];
  const p = world.players[u.owner];
  world.ev.push({ t: 'die', type: u.type, x: u.x, z: u.z, dir: u.dir, owner: u.owner, id: u.id });
  if (u.inside) {
    const h = world.get(u.inside);
    if (h && h.k !== 'r') {
      h.gar = h.gar?.filter((i) => i !== u.id);
    }
  }
  for (const c of u.gar || []) {
    const v = world.getUnit(c);
    if (v) {
      kill(world, v, m);
    }
  }
  if (u.relic) {
    addRes(world, 'relic', u.x | 0, u.z | 0, 0, u.x, u.z);
  }
  if (d.food) {
    const c = addRes(world, 'carcass', 0, 0, d.food, u.x, u.z);
    c.a = u.type;
    c.dir = u.dir;
    c.r = u.r;
    world.remap.set(u.id, c.id);
  }
  if (p.stat && d.cat !== 'animal') {
    p.stat.lost++;
  }
  if (m && m.owner && u.owner && d.cat !== 'animal') {
    const q = world.players[m.owner];
    q.stat.kills++;
    if (
      q.m.raise &&
      ['villager', 'infantry', 'archer', 'cavalry', 'monk'].includes(d.cat) &&
      u.type !== 'skeleton' &&
      d.domain === 'land' &&
      world.R() < q.m.raise &&
      world.units.filter((v) => v.owner === q.id && v.type === 'skeleton').length < 25
    ) {
      const s = addUnit(world, 'skeleton', q.id, u.x, u.z);
      if (q.techs.has('ut_pale')) {
        s.life = 90;
      }
      world.ev.push({ t: 'raise', x: u.x, z: u.z });
    }
  }
}

export function removeBuilding(world: World, b: Building, silent = false, by = 0): void {
  if (b.dead) {
    return;
  }
  b.dead = true;
  world.ents.delete(b.id);
  world.blds.splice(world.blds.indexOf(b), 1);
  world.bVer++;
  markFootprint(world, b, false);
  const p = world.players[b.owner];
  if (!silent) {
    for (const q of b.q) {
      pay(p, q.c, -1);
    }
  }
  eject(world, b);
  for (let i = 0; i < b.relics; i++) {
    addRes(world, 'relic', 0, 0, 0, b.x + (i - 1) * 0.8, b.z);
  }
  if (by) {
    world.players[by].stat.razed = (world.players[by].stat.razed || 0) + 1;
  }
  if (!silent) {
    world.ev.push({
      t: 'ruin',
      type: b.type,
      x: b.x,
      z: b.z,
      w: b.w,
      d: b.d,
      owner: b.owner,
      done: b.done,
    });
  }
}
