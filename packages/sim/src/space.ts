// Who is near whom: a grid of two-tile cells, and units keeping out of each other's way.
import { UNITS } from './data/units.ts';
import { domainIndex } from './entities.ts';
import { cos, hypot, sin, sq } from './exact.ts';
import { DT } from './time.ts';
import type { Unit } from './types.ts';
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

export function separate(world: World): void {
  for (const u of world.units) {
    if (u.dead || u.inside) {
      continue;
    }
    const d = UNITS[u.type];
    const air = d.domain === 'air';
    const busy = u.busy;
    let px = 0;
    let pz = 0;
    if (busy && d.cat === 'villager') {
      continue;
    }
    forNear(world, u.x, u.z, u.r + 1.3, (v) => {
      if (v === u) {
        return;
      }
      const e = UNITS[v.type];
      if ((e.domain === 'air') !== air || (v.busy && e.cat === 'villager')) {
        return;
      }
      const dx = u.x - v.x;
      const dz = u.z - v.z;
      const m = (u.r + v.r) * (air ? 0.8 : 0.92);
      const D = hypot(dx, dz);
      if (D >= m) {
        return;
      }
      const w = (m - D) * 0.32 * Math.min(1.6, v.r / u.r) * (busy ? 0.25 : 1);
      if (D < 0.01) {
        px += sin(u.id) * 0.05;
        pz += cos(u.id) * 0.05;
      } else {
        px += (dx / D) * w;
        pz += (dz / D) * w;
      }
    });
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
