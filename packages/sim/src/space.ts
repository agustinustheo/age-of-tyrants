// Who is near whom: a grid of two-tile cells, and units keeping out of each other's way.
import { UNITS } from './data/units.ts';
import { domainIndex } from './entities.ts';
import { cos, hypot, sin, sq } from './exact.ts';
import { DT } from './time.ts';
import type { Point, Unit } from './types.ts';
import type { World } from './world.ts';

export function rebuildGrid(world: World): void {
  const { HC, head } = world;
  head.fill(-1);
  world.nxt.length = world.units.length;
  for (let i = 0; i < world.units.length; i++) {
    const u = world.units[i];
    if (u.dead || u.inside) {
      continue;
    }
    const c = Math.min(HC - 1, (u.z / 2) | 0) * HC + Math.min(HC - 1, (u.x / 2) | 0);
    world.nxt[i] = head[c];
    head[c] = i;
  }
}

export function forNear(world: World, x: number, z: number, r: number, f: (u: Unit) => void): void {
  const { HC, head, nxt, units } = world;
  const a0 = Math.max(0, ((x - r) / 2) | 0);
  const a1 = Math.min(HC - 1, ((x + r) / 2) | 0);
  const b0 = Math.max(0, ((z - r) / 2) | 0);
  const b1 = Math.min(HC - 1, ((z + r) / 2) | 0);
  const r2 = r * r;
  for (let b = b0; b <= b1; b++) {
    for (let a = a0; a <= a1; a++) {
      for (let i = head[b * HC + a]; i >= 0; i = nxt[i]) {
        const u = units[i];
        if (!u.dead && !u.inside && sq(u.x - x) + sq(u.z - z) <= r2) {
          f(u);
        }
      }
    }
  }
}

/** The point a unit walks to in the end, or null when it goes after something. */
function goalOf(u: Unit): Point | null {
  const o = u.ord;
  if (u.spot) {
    return u.spot;
  }
  return o && (o.t === 'move' || o.t === 'amove' || o.t === 'patrol') && !u.tgt ? o : null;
}

/**
 * Whether u walks past its friend v and does not push it out of the way. Friends who stand or come the other way make
 * room, so an army gets through its own lines: soldiers between and under the large beasts, and the beasts around
 * each other. Only whoever goes for an enemy keeps its place behind those who fight it already.
 */
function slips(world: World, u: Unit, v: Unit): boolean {
  if (!u.mv || !u.owner || !v.owner || world.foe(u.owner, v.owner)) {
    return false;
  }
  if (v.mv && (u.x - u.px) * (v.x - v.px) + (u.z - u.pz) * (v.z - v.pz) > 0) {
    return false; // the same way: they keep apart
  }
  const e = UNITS[v.type];
  const goal = goalOf(u);
  if (goal) {
    return hypot(goal.x - v.x, goal.z - v.z) > (u.r + v.r) * 0.8;
  }
  const fights = u.tgt || u.ord?.t === 'attack';
  return !fights || e.cat === 'siege' || (e.range > 1.5 && UNITS[u.type].range <= 1.5);
}

/** Units keep out of each other. */
export function separate(world: World): void {
  const { HC, head, nxt, units } = world;
  for (const u of world.units) {
    if (u.dead || u.inside) {
      continue;
    }
    const d = UNITS[u.type];
    const air = d.domain === 'air';
    const room = air ? 0.8 : 0.92;
    const busy = u.busy;
    let px = 0;
    let pz = 0;
    u.still = u.mv ? 0 : Math.min(9, (u.still ?? 0) + 1);
    if (busy && d.cat === 'villager') {
      continue;
    }
    // where it goes, for stepping aside
    const hx = u.x - u.px;
    const hz = u.z - u.pz;
    const step = hypot(hx, hz);
    let side = 0;
    // the loop of forNear, written out: it runs for every pair of neighbors at every step
    const r = u.r + 1.3;
    const a0 = Math.max(0, ((u.x - r) / 2) | 0);
    const a1 = Math.min(HC - 1, ((u.x + r) / 2) | 0);
    const b0 = Math.max(0, ((u.z - r) / 2) | 0);
    const b1 = Math.min(HC - 1, ((u.z + r) / 2) | 0);
    const { x, z } = u;
    for (let b = b0; b <= b1; b++) {
      for (let a = a0; a <= a1; a++) {
        for (let i = head[b * HC + a]; i >= 0; i = nxt[i]) {
          const v = units[i];
          const dx = x - v.x;
          const dz = z - v.z;
          const m = (u.r + v.r) * room;
          const dd = dx * dx + dz * dz;
          if (dd > m * m * 1.001 || dd > r * r || v === u || v.dead || v.inside) {
            continue;
          }
          const e = UNITS[v.type];
          if ((e.domain === 'air') !== air || (v.busy && e.cat === 'villager')) {
            continue;
          }
          const D = hypot(dx, dz);
          if (D >= m) {
            continue;
          }
          if (!air && step > 0 && slips(world, u, v)) {
            if (dx * hx + dz * hz < 0) {
              const s = (dz * hx - dx * hz) / step;
              side += (Math.abs(s) > 0.02 ? Math.sign(s) : u.id % 2 ? 1 : -1) * (m - D) * 0.3;
            }
            continue;
          }
          if (!air && slips(world, v, u)) {
            continue;
          }
          const friends = u.owner && v.owner && !world.foe(u.owner, v.owner);
          let k = busy ? 0.08 : 0.32;
          if (friends) {
            // a friend who stops among those who fight is the one who moves
            k = busy && !v.busy && !v.mv ? 0.016 : k;
          } else if (u.owner && v.owner && u.mv !== v.mv) {
            // a line of enemies holds: whoever walks into it stops, and does not shove it aside
            k = u.mv ? 1.1 : 0;
          }
          const w = (m - D) * k * Math.min(1.6, v.r / u.r);
          if (D < 0.01) {
            px += sin(u.id) * 0.05;
            pz += cos(u.id) * 0.05;
          } else {
            px += (dx / D) * w;
            pz += (dz / D) * w;
          }
        }
      }
    }
    if (side) {
      // never as fast aside as ahead, and in a narrow place straight on
      side = Math.max(-0.7, Math.min(0.7, side / step));
      const to = Math.sign(side) * (u.r + 0.3);
      const D = domainIndex(u.type) ?? 0;
      const team = world.players[u.owner].team;
      if (world.nav.pass(u.x - (hz / step) * to, u.z + (hx / step) * to, D, team)) {
        px -= hz * side;
        pz += hx * side;
      }
    }
    if (px || pz) {
      const L = hypot(px, pz);
      const m = Math.min(1, 0.09 / L);
      shift(world, u, px * m, pz * m);
    }
    if (u.want) {
      const mv = hypot(u.x - u.px, u.z - u.pz);
      if (mv < u.want * 0.3) {
        u.stuck += DT;
      } else {
        u.stuck = Math.max(0, u.stuck - DT * 2);
        if (mv > u.want * 0.7 && u.stuck === 0) {
          u.sn = Math.max(0, u.sn - 0.02);
        }
      }
      u.want = 0;
    }
    u.x = Math.max(0.3, Math.min(world.N - 0.3, u.x));
    u.z = Math.max(0.3, Math.min(world.N - 0.3, u.z));
  }
}

export function shift(world: World, u: Unit, dx: number, dz: number): void {
  const D = domainIndex(u.type);
  if (D === undefined) {
    u.x += dx;
    u.z += dz;
    return;
  }
  const t = world.players[u.owner].team;
  const n = world.nav;
  if (!n.pass(u.x, u.z, D, t)) {
    const q = n.nearest(u.x, u.z, D, 0, t, 12);
    if (q) {
      const a = q[0] - u.x;
      const b = q[1] - u.z;
      const L = hypot(a, b) || 1;
      u.x += (a / L) * Math.min(L, 0.15);
      u.z += (b / L) * Math.min(L, 0.15);
    }
    return;
  }
  if (n.pass(u.x + dx, u.z + dz, D, t)) {
    u.x += dx;
    u.z += dz;
  } else if (n.pass(u.x + dx, u.z, D, t)) {
    u.x += dx;
  } else if (n.pass(u.x, u.z + dz, D, t)) {
    u.z += dz;
  }
}
