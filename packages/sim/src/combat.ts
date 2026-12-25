// Choosing targets, striking and shooting.
import { heightAt, hurt } from './damage.ts';
import { BUILDINGS } from './data/buildings.ts';
import type { Missile } from './data/ids.ts';
import type { UnitStats } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { rectOf } from './entities.ts';
import { atan2, cos, hypot, sin } from './exact.ts';
import type { Progress } from './movement.ts';
import { angLerp, dist, goTo, reachable, reachFor, toward } from './movement.ts';
import { canHit } from './orders.ts';
import { rectDist } from './path.ts';
import { LATER, LOOKOUT, rank, willFight } from './shore.ts';
import { sees } from './sight.ts';
import { forNear } from './space.ts';
import { takeStand } from './stand.ts';
import { DT } from './time.ts';
import type { Damage, Fighter, Unit } from './types.ts';
import type { World } from './world.ts';

/** Tiles a second. */
const PSPEED: Record<Missile, number> = {
  arrow: 10,
  javelin: 8,
  cannon: 13,
  rock: 6.5,
  bomb: 4,
  fire: 6,
};

/** Soldiers and towers leave animals alone by themselves, but for a hunter that is after one of their side. */
export function harmless(world: World, owner: number, v: Unit): boolean {
  if (UNITS[v.type].cat !== 'animal') {
    return false;
  }
  const prey = v.foe ? world.getUnit(v.foe) : undefined;
  return !UNITS[v.type].hostile || !prey || prey.dead || world.foe(owner, prey.owner);
}

export function acquire(world: World, u: Unit, d: UnitStats, R: number): Fighter | null {
  let best = null as Fighter | null;
  let bs = 1e9;
  const siege = d.siegeDmg || d.id === 'breacher';
  const lookout = u.ord && d.domain === 'water' && !siege && R >= d.los ? LOOKOUT : 0;
  forNear(world, u.x, u.z, R + 1 + lookout, (v) => {
    if (v.id === u.skip && world.tick % 100 < 80) {
      return;
    }
    if (v.owner === u.owner || !world.foe(u.owner, v.owner) || !canHit(u, v)) {
      return;
    }
    const e = UNITS[v.type];
    if (harmless(world, u.owner, v)) {
      return;
    }
    if (!sees(world, u.owner, v)) {
      return;
    }
    const D = hypot(v.x - u.x, v.z - u.z);
    const later = rank(world, d, v);
    if (D < d.minRange || (D > R + 1 && later)) {
      return;
    }
    let s =
      D +
      later * LATER +
      (e.cat === 'villager' ? 1.5 : 0) -
      (d.bonus[e.cat] || e.tags.some((t) => d.bonus[t]) ? 1.6 : 0);
    if (d.id === 'breacher') {
      s += 30;
    }
    if (s < bs && willFight(world, u, d, v)) {
      bs = s;
      best = v;
    }
  });
  if (best && !siege) {
    return best;
  }
  for (const b of world.blds) {
    if (!world.foe(u.owner, b.owner) || b.dead) {
      continue;
    }
    const D = rectDist(u.x, u.z, rectOf(b));
    if (D > R) {
      continue;
    }
    const s =
      D +
      (siege ? -4 : 12) +
      (BUILDINGS[b.type].wall ? 12 : 0) -
      (d.domain === 'water' && b.type === 'dock' ? 6 : 0) -
      (BUILDINGS[b.type].arrows ? 2 : 0) +
      (b.type === 'farm' ? 20 : 0);
    if (s < bs && b.id !== u.skip && sees(world, u.owner, b) && reachable(world, u, b)) {
      bs = s;
      best = b;
    }
  }
  return best;
}

export function fight(world: World, u: Unit, d: UnitStats, t: Fighter): Progress {
  const reach = reachFor(world, u, t);
  const D = hypot(u.x - t.x, u.z - t.z);
  if (u.pass) {
    toward(world, u, u.pass.x, u.pass.z, d.speed);
    if (hypot(u.x - u.pass.x, u.z - u.pass.z) < 0.4 || world.tick > u.pass.t) {
      u.pass = null;
    }
    return 0;
  }
  if (d.minRange && t.k === 'u' && D < d.minRange) {
    return -1;
  }
  const a =
    u.stance === 'stand' && u.ord?.t === 'attack' && u.ord.auto
      ? dist(u, t) + (t.k === 'u' ? t.r : 0) <= reach
        ? 1
        : 0
      : t.k === 'b' && d.domain !== 'air'
        ? takeStand(world, u, d, t, reach)
        : goTo(world, u, t, reach);
  if (a < 0) {
    return -1;
  }
  if (!a) {
    return 0;
  }
  u.busy = true;
  u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), u.r > 0.7 ? 0.2 : 0.35);
  if (u.cd <= 0 && u.sw < 0) {
    u.sw = 0;
    u.hitDone = false;
    u.cd = d.rate;
    u.aim = t.id;
    if (d.stealth) {
      u.lastAtk = world.tick;
    }
    if (d.rate < 0.7) {
      u.hitDone = true;
      u.sw = 0.3;
      strike(world, u, d);
    }
  }
  return 1;
}

export function strike(world: World, u: Unit, d: UnitStats): void {
  const t = world.get(u.aim ?? 0);
  if (!t || t.k === 'r' || t.dead || (t.k === 'u' && t.inside)) {
    return;
  }
  const dmg: Damage = {
    atk: d.atk,
    bonus: d.bonus,
    pierce: d.pierce,
    siege: d.siegeDmg,
    owner: u.owner,
    by: u.id,
    h: heightAt(world, u.x, u.z),
  };
  if (d.cat === 'villager' && t.k === 'u' && UNITS[t.type].cat === 'animal') {
    shoot(world, u, t, 'javelin', { ...dmg, atk: 6 }, 0);
    return;
  }
  if (d.proj) {
    const n = d.volley || 1;
    for (let i = 0; i < n; i++) {
      shoot(world, u, t, d.proj, dmg, d.splash || 0, i * 0.07);
    }
    if (d.bomber) {
      const L = hypot(sin(u.dir), cos(u.dir));
      u.pass = {
        x: u.x + (sin(u.dir) / L) * 4.5,
        z: u.z + (cos(u.dir) / L) * 4.5,
        t: world.tick + 70,
      };
      u.pass.x = Math.max(1, Math.min(world.N - 1, u.pass.x));
      u.pass.z = Math.max(1, Math.min(world.N - 1, u.pass.z));
    }
    return;
  }
  if (dist(u, t) + (t.k === 'u' ? t.r : 0) > reachFor(world, u, t) * 1.5 + 0.5) {
    return;
  }
  world.ev.push({
    t: 'clash',
    x: (u.x + t.x) / 2,
    z: (u.z + t.z) / 2,
    big: d.r > 0.75,
    b: t.k === 'b',
  });
  hurt(world, t, dmg);
  if (d.splash) {
    forNear(world, t.x, t.z, d.splash + 0.4, (v) => {
      if (v !== t && v.owner !== u.owner && world.foe(u.owner, v.owner) && canHit(u, v)) {
        hurt(world, v, { ...dmg, atk: d.atk * 0.5 });
      }
    });
  }
}

export function shoot(
  world: World,
  u: Fighter,
  t: Fighter,
  kind: Missile,
  dmg: Damage,
  splash: number,
  delay = 0,
): void {
  const D = hypot(t.x - u.x, t.z - u.z);
  const T = kind === 'bomb' ? 0.7 : Math.max(0.12, D / PSPEED[kind]);
  let x = t.x;
  let z = t.z;
  if (t.k === 'u' && t.mv && world.players[u.owner].m.ballistics) {
    x += ((t.x - t.px) / DT) * T;
    z += ((t.z - t.pz) / DT) * T;
  }
  if (t.k === 'b') {
    x += (world.R() - 0.5) * t.w * 0.6;
    z += (world.R() - 0.5) * t.d * 0.6;
  }
  world.projs.push({
    kind,
    sx: u.x,
    sz: u.z,
    x,
    z,
    t: -delay,
    T,
    id: t.id,
    dmg,
    splash,
    from: u.id,
    fb: u.k === 'b',
    air: t.k === 'u' && UNITS[t.type].domain === 'air',
    fa: u.k === 'u' && UNITS[u.type].domain === 'air',
    n: world.nid++,
  });
  world.ev.push({ t: 'shot', kind, x: u.x, z: u.z, d: delay });
}

export function updateProjectiles(world: World): void {
  let k = 0;
  for (const p of world.projs) {
    p.t += DT;
    if (p.t < p.T) {
      world.projs[k++] = p;
      continue;
    }
    const t = world.get(p.id);
    if (p.splash) {
      world.ev.push({ t: 'boom', kind: p.kind, x: p.x, z: p.z, r: p.splash });
      const b = t && t.k === 'b' && !t.dead ? t : null;
      if (b) {
        hurt(world, b, p.dmg);
      } else {
        for (const c of world.blds) {
          if (world.foe(p.dmg.owner, c.owner) && rectDist(p.x, p.z, rectOf(c)) < 0.2) {
            hurt(world, c, p.dmg);
            break;
          }
        }
      }
      const hits: Unit[] = [];
      forNear(world, p.x, p.z, p.splash + 0.8, (v) => {
        if (
          world.foe(p.dmg.owner, v.owner) &&
          UNITS[v.type].domain !== 'air' &&
          hypot(v.x - p.x, v.z - p.z) < p.splash + v.r
        ) {
          hits.push(v);
        }
      });
      for (const v of hits) {
        hurt(
          world,
          v,
          hypot(v.x - p.x, v.z - p.z) > p.splash * 0.6 + v.r
            ? { ...p.dmg, atk: p.dmg.atk * 0.55 }
            : p.dmg,
        );
      }
    } else if (
      t &&
      t.k !== 'r' &&
      !t.dead &&
      (t.k === 'b' || (!t.inside && hypot(t.x - p.x, t.z - p.z) < t.r + 0.75))
    ) {
      hurt(world, t, p.dmg);
    }
  }
  world.projs.length = k;
}
