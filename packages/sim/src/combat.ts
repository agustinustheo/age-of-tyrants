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
import { forNear, rebuildBldGrid } from './space.ts';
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
  const d = v._s ?? UNITS[v.type];
  if (d.cat !== 'animal') {
    return false;
  }
  const prey = v.foe ? world.getUnit(v.foe) : undefined;
  return !d.hostile || !prey || prey.dead || world.foe(owner, prey.owner);
}

export function acquire(world: World, u: Unit, d: UnitStats, R: number): Fighter | null {
  let best = null as Fighter | null;
  let bs = 1e9;
  const siege = d.siegeDmg || d.id === 'breacher';
  const lookout = u.ord && d.domain === 'water' && !siege && R >= d.los ? LOOKOUT : 0;
  const rad = R + 1 + lookout;
  const rad2 = rad * rad;
  const { HC, head, cellTeam, nxt, units, blds, players, tick } = world;
  const { x: ux, z: uz, owner } = u;
  const myTeam = players[owner].team;
  const myCell = myTeam + 1;
  const skipId = tick % 100 < 80 ? (u.skip ?? 0) : 0;
  for (
    let gy = Math.max(0, ((uz - rad) / 2) | 0);
    gy <= Math.min(HC - 1, ((uz + rad) / 2) | 0);
    gy++
  ) {
    const row = gy * HC;
    for (
      let gx = Math.max(0, ((ux - rad) / 2) | 0);
      gx <= Math.min(HC - 1, ((ux + rad) / 2) | 0);
      gx++
    ) {
      const ct = cellTeam[row + gx];
      if (ct === 0 || ct === myCell) {
        continue;
      }
      for (let i = head[row + gx]; i >= 0; i = nxt[i]) {
        const v = units[i];
        if (v.dead || v.inside || v.owner === owner || players[v.owner].team === myTeam) {
          continue;
        }
        const dd = (v.x - ux) * (v.x - ux) + (v.z - uz) * (v.z - uz);
        if (dd > rad2 || v.id === skipId || !canHit(u, v)) {
          continue;
        }
        const e = v._s ?? UNITS[v.type];
        if ((e.cat === 'animal' && harmless(world, owner, v)) || !sees(world, owner, v)) {
          continue;
        }
        const D = Math.sqrt(dd);
        const later = rank(world, d, v);
        if (D < d.minRange || (D > R + 1 && later)) {
          continue;
        }
        const s =
          D +
          later * LATER +
          (e.cat === 'villager' ? 1.5 : 0) -
          (d.bonus[e.cat] || e.tags.some((t) => d.bonus[t]) ? 1.6 : 0) +
          (d.id === 'breacher' ? 30 : 0);
        if (s < bs && willFight(world, u, d, v)) {
          bs = s;
          best = v;
        }
      }
    }
  }
  if (best && !siege) {
    return best;
  }
  if (world.bGridVer !== world.bVer) {
    rebuildBldGrid(world);
  }
  const { BC, bHead, bCellTeam, bNxt } = world;
  const br = R + 3;
  for (
    let gy = Math.max(0, ((uz - br) | 0) >> 4);
    gy <= Math.min(BC - 1, ((uz + br) | 0) >> 4);
    gy++
  ) {
    const row = gy * BC;
    for (
      let gx = Math.max(0, ((ux - br) | 0) >> 4);
      gx <= Math.min(BC - 1, ((ux + br) | 0) >> 4);
      gx++
    ) {
      const ct = bCellTeam[row + gx];
      if (ct === 0 || ct === myCell) {
        continue;
      }
      for (let i = bHead[row + gx]; i >= 0; i = bNxt[i]) {
        const b = blds[i];
        if (b.dead || players[b.owner].team === myTeam) {
          continue;
        }
        const dx = b.tx > ux ? b.tx - ux : ux > b.tx + b.w ? ux - (b.tx + b.w) : 0;
        const dz = b.tz > uz ? b.tz - uz : uz > b.tz + b.d ? uz - (b.tz + b.d) : 0;
        const D = dx > R || dz > R ? R + 1 : hypot(dx, dz);
        if (D > R) {
          continue;
        }
        const bd = b._s ?? BUILDINGS[b.type];
        const s =
          D +
          (siege ? -4 : 12) +
          (bd.wall ? 12 : 0) -
          (d.domain === 'water' && b.type === 'dock' ? 6 : 0) -
          (bd.arrows ? 2 : 0) +
          (b.type === 'farm' ? 20 : 0);
        if (
          (s < bs || (s === bs && best?.k === 'b' && b.id < best.id)) &&
          b.id !== u.skip &&
          sees(world, owner, b) &&
          reachable(world, u, b)
        ) {
          bs = s;
          best = b;
        }
      }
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
