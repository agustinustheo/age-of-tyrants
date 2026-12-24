// Where everyone starts, and the land, water and hills between them.
import { cos, hypot, sin } from '../exact.ts';
import type { Spot } from '../types.ts';
import type { Draft } from './types.ts';
import { inside, isLand, startDistance, TER } from './types.ts';

const WAYS: readonly Spot[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
];

/** Puts the players on a ring. */
export function placeStarts(m: Draft): void {
  const ring = m.N * (m.kind === 'isles' ? 0.335 : 0.345);
  for (let i = 0; i < m.players; i++) {
    let a = m.spin + (i / m.players) * Math.PI * 2;
    if (m.kind === 'river') {
      // keep starts off the river line, which runs along angle `spin`
      const side = i % 2 ? 1 : -1;
      const k = Math.floor(i / 2);
      const n = Math.ceil(m.players / 2);
      a = m.spin + (side * Math.PI) / 2 + (n > 1 ? (k / (n - 1) - 0.5) * 1.5 : (m.R() - 0.5) * 0.5);
    }
    m.starts.push({
      x: Math.round(m.N / 2 + cos(a) * ring),
      z: Math.round(m.N / 2 + sin(a) * ring),
    });
  }
}

/** Picks the places of islands and oases. */
export function placeLandmarks(m: Draft): void {
  const c = m.N / 2;
  if (m.kind === 'isles') {
    m.extra.push({ x: c, z: c, r: m.N * 0.1 });
    for (let i = 0; i < m.players; i++) {
      const a = m.spin + ((i + 0.5) / m.players) * Math.PI * 2;
      m.extra.push({ x: c + cos(a) * m.N * 0.36, z: c + sin(a) * m.N * 0.36, r: m.N * 0.06 });
    }
  }

  if (m.kind === 'dunes') {
    for (let i = 0; i < 3 + m.players; i++) {
      for (let k = 0; k < 30; k++) {
        const x = m.N * (0.12 + m.R() * 0.76);
        const z = m.N * (0.12 + m.R() * 0.76);
        if (startDistance(m, x, z) > 17 && m.oases.every((o) => hypot(o.x - x, o.z - z) > 18)) {
          m.oases.push({ x, z, r: 3 + m.R() * 2.4 });
          break;
        }
      }
    }
  }
}

/** Gives every tile its ground. */
export function layGround(m: Draft): void {
  const c = m.N / 2;
  for (let z = 0; z < m.N; z++) {
    for (let x = 0; x < m.N; x++) {
      const i = z * m.N + x;
      const n = m.F(x * 0.07, z * 0.07, 3) - 0.5;
      const sd = startDistance(m, x, z);
      const edge = Math.min(x, z, m.N - 1 - x, m.N - 1 - z);
      let w = 1; // signed distance-ish to water, in tiles: <0 water
      if (m.kind === 'isles') {
        w = m.N * 0.185 - sd + n * 11;
        for (const e of m.extra) {
          w = Math.max(w, e.r - hypot(x - e.x, z - e.z) + n * 8);
        }
        w = Math.min(w, edge - 3 + n * 4);
      } else if (m.kind === 'river') {
        const dx = x - c;
        const dz = z - c;
        const along = dx * cos(m.spin) + dz * sin(m.spin);
        const across = -dx * sin(m.spin) + dz * cos(m.spin);
        const bend = sin(along * 0.075 + m.seed) * 6;
        w = Math.abs(across - bend) - 5.4 + n * 3;
        if (w < 0) {
          const f = Math.abs(((along + m.N) % 34) - 17);
          if (f < 3.4) {
            m.ter[i] = TER.SHALLOW;
            continue;
          }
        }
      } else if (m.kind === 'fjord') {
        w = hypot(x - c, z - c) - m.N * 0.185 + n * 22;
        if (sd < 13) {
          w = Math.max(w, 3);
        }
      } else if (m.kind === 'dunes') {
        w = 9;
        for (const o of m.oases) {
          w = Math.min(w, hypot(x - o.x, z - o.z) - o.r + n * 3);
        }
      } else {
        // plains: two ponds at most
        w = 9;
        const p = m.F(x * 0.045 + 90, z * 0.045 + 12, 2);
        if (sd > 20) {
          w = (0.79 - p) * 40;
        }
      }
      if (w < -1.2) {
        m.ter[i] = TER.WATER;
      } else if (w < 0) {
        m.ter[i] = TER.SHALLOW;
      } else if (w < 1.3) {
        m.ter[i] = TER.SAND;
      } else {
        m.ter[i] = m.G(x * 0.09, z * 0.09, 3) > 0.62 ? TER.DIRT : TER.GRASS;
      }
    }
  }
}

/** Heights on the corners between tiles. */
export function raiseHills(m: Draft): Float32Array {
  const V = m.N + 1;
  const hgt = new Float32Array(V * V);
  for (let z = 0; z < V; z++) {
    for (let x = 0; x < V; x++) {
      let s = 0;
      let k = 0;
      let land = 1;
      const around: Spot[] = [
        [x - 1, z - 1],
        [x, z - 1],
        [x - 1, z],
        [x, z],
      ];
      for (const [a, b] of around) {
        if (inside(m, a, b)) {
          const t = m.ter[b * m.N + a];
          s += t === TER.WATER ? -1.15 : t === TER.SHALLOW ? -0.3 : 0;
          k++;
          if (t >= 2 && t <= 4) {
            land = 0;
          }
        }
      }
      let h = s / k;
      if (land) {
        const sd = startDistance(m, x, z);
        const flat = Math.min(1, Math.max(0, (sd - 9) / 9));
        let wd = 6;
        for (let r = 1; r < 6 && wd === 6; r++) {
          for (const [p, q] of WAYS) {
            const a = x + p * r;
            const b = z + q * r;
            if (inside(m, a, b) && !isLand(m, b * m.N + a)) {
              wd = r;
              break;
            }
          }
        }
        const e =
          Math.max(0, m.F(x * 0.055 + 40, z * 0.055 + 7, 3) - 0.5) * (m.kind === 'dunes' ? 9 : 7.5);
        h += Math.min(e, 2.4) * flat * Math.min(1, (wd - 1) / 5);
      }
      hgt[z * V + x] = h;
    }
  }

  return hgt;
}
