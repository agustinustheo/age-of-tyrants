// How much a blow takes off, and what the one who is hit does about it.
import { alarm } from './ai/mind.ts';
import { BUILDINGS } from './data/buildings.ts';
import { UNITS } from './data/units.ts';
import { kill, removeBuilding } from './death.ts';
import { atan2, cos, sin } from './exact.ts';
import { canHit } from './orders.ts';
import { rememberBlow } from './raid.ts';
import { comesTo, isAfloat, stepBack } from './shore.ts';
import { forNear } from './space.ts';
import { noteDanger } from './steady.ts';
import type { Damage, Fighter } from './types.ts';
import type { World } from './world.ts';

export function heightAt(world: World, x: number, z: number): number {
  const V = world.N + 1;
  const h = world.map.hgt;
  const X = Math.max(0, Math.min(world.N - 0.001, x));
  const Z = Math.max(0, Math.min(world.N - 0.001, z));
  const i = X | 0;
  const j = Z | 0;
  const u = X - i;
  const v = Z - j;
  return (
    (h[j * V + i] * (1 - u) + h[j * V + i + 1] * u) * (1 - v) +
    (h[(j + 1) * V + i] * (1 - u) + h[(j + 1) * V + i + 1] * u) * v
  );
}

export function damageTo(world: World, t: Fighter, m: Damage): number {
  const d = world.S(t);
  const isB = t.k === 'b';
  let a = Math.max(0, m.atk - (m.pierce ? d.pAr : d.mAr));
  let b = 0;
  if (isB) {
    b += m.bonus.building || 0;
    if (BUILDINGS[t.type].wall) {
      b += m.bonus.wall || 0;
      if (m.siege) {
        a *= 0.7;
      }
    }
  } else {
    const def = UNITS[t.type];
    b += m.bonus[def.cat] || 0;
    for (const g of def.tags) {
      b += m.bonus[g] || 0;
    }
  }
  let x = Math.max(1, a + b);
  const dh = m.h - heightAt(world, t.x, t.z);
  if (!isB && dh > 0.45) {
    x *= 1.25;
  } else if (!isB && dh < -0.45) {
    x *= 0.8;
  }
  return x;
}

export function hurt(world: World, t: Fighter, m: Damage): void {
  if (t.dead) {
    return;
  }
  const by = world.get(m.by);
  t.hp -= damageTo(world, t, m);
  t.lastHit = world.tick;
  const p = world.players[t.owner];
  if (t.owner && t.owner !== m.owner && world.tick > p.alarm) {
    p.alarm = world.tick + 160;
    world.ev.push({ t: 'alarm', p: t.owner, x: t.x, z: t.z, b: t.k === 'b' });
  }
  if (t.owner && m.owner && !p.ai && world.foe(t.owner, m.owner)) {
    rememberBlow(world, p, t);
  }
  if (t.owner && by && p.ai && world.foe(t.owner, m.owner)) {
    alarm(p.ai, t, world.tick, by.id, m.owner);
  }
  if (p.plan && t.owner !== m.owner) {
    noteDanger(world, p, t);
  }
  if (t.hp <= 0) {
    if (t.k === 'b') {
      removeBuilding(world, t, false, m.owner);
    } else {
      kill(world, t, m);
    }
    return;
  }
  if (t.k !== 'u') {
    return;
  }
  const d = UNITS[t.type];
  if (d.stealth) {
    t.lastAtk = world.tick;
  }
  if (d.cat === 'animal') {
    // prey runs, and so does a hunter that is struck from the air
    if (by && (d.flee || (d.atk && !canHit(t, by)))) {
      const a = atan2(t.x - by.x, t.z - by.z) + (world.R() - 0.5);
      t.run = { x: t.x + sin(a) * 6, z: t.z + cos(a) * 6, t: world.tick + 70 };
    } else if (by && by.k === 'u' && d.atk) {
      t.foe = by.id;
      forNear(world, t.x, t.z, 4, (v) => {
        if (v.type === t.type && !v.foe) {
          v.foe = by.id;
        }
      });
    }
    return;
  }
  if (by?.k !== 'u' || by.dead || t.ord) {
    return;
  }
  const worker = d.cat === 'villager' || d.cat === 'monk';
  const fights = t.stance !== 'passive' && t.stance !== 'stand';
  const able = canHit(t, by) && comesTo(world, t, by);
  if (able && fights) {
    t.home ||= { x: t.x, z: t.z };
    t.ord = { t: 'attack', id: by.id, auto: true };
    t.path = null;
  } else if (able && d.cat === 'villager') {
    t.ord = { t: 'attack', id: by.id, auto: true };
  } else if ((fights || worker) && d.domain === 'land' && isAfloat(world, by)) {
    stepBack(world, t, by);
  }
}
