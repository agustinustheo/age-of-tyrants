// Who is near whom: a grid of two-tile cells, and units keeping out of each other's way.
import { UNITS } from './data/units.ts';
import { cos, hypot, sin, sq } from './exact.ts';
import { DT } from './time.ts';
import type { Point, Unit } from './types.ts';
import type { World } from './world.ts';

export function rebuildGrid(world: World, reset = false): void {
  const { HC, head, cellTeam, units, players } = world;
  const prevUsed = world.usedCells;
  for (let i = 0; i < world.usedCount; i++) {
    const c = prevUsed[i];
    head[c] = -1;
    cellTeam[c] = 0;
  }
  const n = units.length;
  if (world.nxt.length < n) {
    const cap = Math.max(256, n * 2);
    world.nxt = new Int32Array(cap);
    world.usedCells = new Int32Array(cap);
  }
  const { nxt, usedCells } = world;
  const maxC = HC - 1;
  let uc = 0;
  for (let i = 0; i < n; i++) {
    const u = units[i];
    if (reset) {
      u.px = u.x;
      u.pz = u.z;
      u.mv = 0;
    }
    if (u.dead || u.inside) {
      continue;
    }
    const c = Math.min(maxC, (u.z / 2) | 0) * HC + Math.min(maxC, (u.x / 2) | 0);
    if (head[c] < 0) {
      usedCells[uc++] = c;
    }
    nxt[i] = head[c];
    head[c] = i;
    const t = players[u.owner].team + 1;
    cellTeam[c] = cellTeam[c] === 0 || cellTeam[c] === t ? t : -1;
  }
  world.usedCount = uc;
}

export function rebuildBldGrid(world: World): void {
  const { BC, bHead, bCellTeam, blds, players } = world;
  bHead.fill(-1);
  bCellTeam.fill(0);
  world.bGridVer = world.bVer;
  if (world.bNxt.length < blds.length) {
    world.bNxt = new Int32Array(Math.max(256, blds.length * 2));
  }
  const { bNxt } = world;
  for (let i = 0; i < blds.length; i++) {
    const b = blds[i];
    if (b.dead) {
      continue;
    }
    const c = Math.min(BC - 1, (b.z | 0) >> 4) * BC + Math.min(BC - 1, (b.x | 0) >> 4);
    bNxt[i] = bHead[c];
    bHead[c] = i;
    const t = players[b.owner].team + 1;
    bCellTeam[c] = bCellTeam[c] === 0 || bCellTeam[c] === t ? t : -1;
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
function slips(u: Unit, v: Unit): boolean {
  if (v.mv && (u.x - u.px) * (v.x - v.px) + (u.z - u.pz) * (v.z - v.pz) > 0) {
    return false; // the same way: they keep apart
  }
  const e = v._s ?? UNITS[v.type];
  const goal = goalOf(u);
  if (goal) {
    return hypot(goal.x - v.x, goal.z - v.z) > (u.r + v.r) * 0.8;
  }
  const fights = u.tgt || u.ord?.t === 'attack';
  return !fights || e.cat === 'siege' || (e.range > 1.5 && (u._s ?? UNITS[u.type]).range <= 1.5);
}

/** Units keep out of each other. */
export function separate(world: World): void {
  const { HC, head, nxt, units, players, N } = world;
  const n = units.length;
  const maxC = HC - 1;
  const maxX = N - 0.3;
  for (let ui = 0; ui < n; ui++) {
    const u = units[ui];
    if (u.dead || u.inside) {
      continue;
    }
    const d = u._s ?? world.S(u);
    const air = d.dom === undefined;
    const room = air ? 0.8 : 0.92;
    const busy = u.busy;
    let px = 0;
    let pz = 0;
    u.still = u.mv ? 0 : Math.min(9, (u.still ?? 0) + 1);
    if (busy && d.cat === 'villager') {
      continue;
    }
    const { x, z, r: ur } = u;
    const hx = x - u.px;
    const hz = z - u.pz;
    let step = -1;
    let side = 0;
    const r = ur + 1.3;
    const uTeam = players[u.owner].team;
    for (let b = Math.max(0, ((z - r) / 2) | 0); b <= Math.min(maxC, ((z + r) / 2) | 0); b++) {
      const row = b * HC;
      for (let a = Math.max(0, ((x - r) / 2) | 0); a <= Math.min(maxC, ((x + r) / 2) | 0); a++) {
        for (let i = head[row + a]; i >= 0; i = nxt[i]) {
          if (i === ui) {
            continue;
          }
          const v = units[i];
          const dx = x - v.x;
          const dz = z - v.z;
          const m = (ur + v.r) * room;
          const dd = dx * dx + dz * dz;
          if (dd > m * m * 1.001 || v.dead || v.inside) {
            continue;
          }
          const e = v._s ?? world.S(v);
          if ((e.dom === undefined) !== air || (v.busy && e.cat === 'villager')) {
            continue;
          }
          const D = Math.sqrt(dd);
          if (D >= m) {
            continue;
          }
          const friends =
            u.owner > 0 &&
            (u.owner === v.owner || (v.owner > 0 && uTeam === players[v.owner].team));
          if (!air && friends) {
            if (u.mv && (hx || hz) && slips(u, v)) {
              if (step < 0) {
                step = hypot(hx, hz);
              }
              if (dx * hx + dz * hz < 0) {
                const s = (dz * hx - dx * hz) / step;
                side += (Math.abs(s) > 0.02 ? Math.sign(s) : u.id % 2 ? 1 : -1) * (m - D) * 0.3;
              }
              continue;
            }
            if (v.mv && slips(v, u)) {
              continue;
            }
          }
          let k = busy ? 0.08 : 0.32;
          if (friends) {
            k = busy && !v.busy && !v.mv ? 0.016 : k;
          } else if (u.owner && v.owner && u.mv !== v.mv) {
            k = u.mv ? 1.1 : 0;
          }
          const w = (m - D) * k * Math.min(1.6, v.r / ur);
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
      side = Math.max(-0.7, Math.min(0.7, side / step));
      const to = Math.sign(side) * (ur + 0.3);
      if (world.nav.pass(u.x - (hz / step) * to, u.z + (hx / step) * to, d.dom ?? 0, uTeam)) {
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
    u.x = Math.max(0.3, Math.min(maxX, u.x));
    u.z = Math.max(0.3, Math.min(maxX, u.z));
  }
}

export function shift(world: World, u: Unit, dx: number, dz: number): void {
  const D = (u._s ?? world.S(u)).dom;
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
