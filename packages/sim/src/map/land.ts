// Where everyone starts, and the land, water and hills between them.
import { cos, hypot, sin } from '../exact.ts';
import type { Draft } from './types.ts';
import { nearestStart, startDistance, TER } from './types.ts';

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

/** Tiles from one ford to the next on a map with room to explore. */
const FORDS = 27;

/** Whether shallows join the isles: they do for four players or more, on a map with room to explore. */
export const joined = (m: Draft): boolean => m.wide && m.kind === 'isles' && m.players > 3;

/** Tiles from the middle of such a shallow to its sides. */
const CAUSEWAY = 3.4;

/**
 * Whether a tile lies on the way from one isle to the next. The ways make a ring, so everyone has two neighbours to walk
 * to. The island in the middle and those outside the ring are for ships, which cross the shallows as they do a ford.
 */
function onCauseway(m: Draft, x: number, z: number, half: number): boolean {
  return m.starts.some((a, i) => {
    const b = m.starts[(i + 1) % m.starts.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    return hypot(a.x + dx * k - x, a.z + dz * k - z) < half;
  });
}

/** Keeps forests and deposits off the middle of the ways between isles, so that they are as short for everyone. */
export function keepWaysFree(m: Draft): void {
  if (!joined(m)) {
    return;
  }
  for (let z = 0; z < m.N; z++) {
    for (let x = 0; x < m.N; x++) {
      if (onCauseway(m, x, z, 1.5)) {
        m.used[z * m.N + x] = 1;
      }
    }
  }
}

/** How far the island someone starts on reaches. With room to explore, water always lies between two of them. */
function homeIsland(m: Draft): number {
  const r = m.N * 0.185;
  const half = m.N * 0.335 * sin(Math.PI / m.players);
  return m.wide && m.players > 1 ? Math.min(r, half - 6, m.N * 0.25 - 9) : r;
}

/** No middle of a pond within d tiles. */
const clearOfWater = (m: Draft, x: number, z: number, d: number): boolean =>
  [...m.oases, ...m.homes].every((o) => hypot(o.x - x, o.z - z) > d);

/** Islands, lakes and oases for a map with room to explore, spread so that everyone has as many. */
function placeWideLandmarks(m: Draft): void {
  const c = m.N / 2;
  const n = m.players;
  if (m.kind === 'isles') {
    m.extra.push({ x: c, z: c, r: m.N * 0.085 });
    const r = m.N * 0.053;
    /** An island in each of these directions, at the first of these distances where there is water for it. */
    const ring = (count: number, turn: number, distances: readonly number[]) => {
      for (let i = 0; i < count; i++) {
        const a = turn + (i / count) * Math.PI * 2;
        for (const d of distances) {
          const x = c + cos(a) * m.N * d;
          const z = c + sin(a) * m.N * d;
          if (
            Math.min(x, z, m.N - x, m.N - z) > r + 3 &&
            startDistance(m, x, z) > homeIsland(m) + r + 8 &&
            m.extra.every((e) => hypot(e.x - x, e.z - z) > e.r + r + 6)
          ) {
            m.extra.push({ x, z, r });
            break;
          }
        }
      }
    };
    ring(n, m.spin + Math.PI / n, [0.37, 0.4, 0.43]);
    ring(4, Math.PI / 4, [0.57]);
    return;
  }
  if (m.kind === 'fjord') {
    m.extra.push({ x: c, z: c, r: m.N * 0.052 });
  }
  if (m.kind === 'river') {
    return;
  }
  const dunes = m.kind === 'dunes';
  if (dunes) {
    m.oases.push({ x: c, z: c, r: 5.5 });
  }
  const rounds = dunes && n < 4 ? 2 : 1;
  const ring = m.N * 0.345;
  for (let i = 0; i < rounds; i++) {
    const d = 24 + m.R() * Math.max(4, ring * 0.9 - 24);
    const r = (dunes ? 3 : 2.6) + m.R() * 2.2;
    for (let p = 0; p < n; p++) {
      for (let k = 0; k < 160; k++) {
        const a = m.R() * Math.PI * 2;
        const e = Math.max(22, d + (m.R() - 0.5) * (3 + k * 0.1));
        const x = m.starts[p].x + cos(a) * e;
        const z = m.starts[p].z + sin(a) * e;
        if (
          Math.min(x, z, m.N - x, m.N - z) > 8 &&
          nearestStart(m, x, z).p === p &&
          clearOfWater(m, x, z, 17)
        ) {
          m.oases.push({ x, z, r });
          break;
        }
      }
    }
  }
  if (dunes) {
    // and some on the borders
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 400; k++) {
        const x = 9 + m.R() * (m.N - 18);
        const z = 9 + m.R() * (m.N - 18);
        const at = nearestStart(m, x, z);
        if (at.p === i && at.margin < 6 && at.d > 24 && clearOfWater(m, x, z, 18)) {
          m.oases.push({ x, z, r: 3 + m.R() * 2.4 });
          break;
        }
      }
    }
  }
}

/** Picks the places of islands and oases. */
export function placeLandmarks(m: Draft): void {
  if (m.wide) {
    placeWideLandmarks(m);
    return;
  }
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
        if (startDistance(m, x, z) > 17 && clearOfWater(m, x, z, 18)) {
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
  const home = homeIsland(m);
  for (let z = 0; z < m.N; z++) {
    for (let x = 0; x < m.N; x++) {
      const i = z * m.N + x;
      const n = m.F(x * 0.07, z * 0.07, 3) - 0.5;
      const sd = startDistance(m, x, z);
      const edge = Math.min(x, z, m.N - 1 - x, m.N - 1 - z);
      let w = 1; // signed distance-ish to water, in tiles: <0 water
      if (m.kind === 'isles') {
        w = home - sd + n * (m.wide ? 8 : 11);
        for (const e of m.extra) {
          w = Math.max(w, e.r - hypot(x - e.x, z - e.z) + n * 8);
        }
        w = Math.min(w, edge - 3 + n * 4);
        if (w < 0 && joined(m) && onCauseway(m, x, z, CAUSEWAY)) {
          m.ter[i] = TER.SHALLOW;
          continue;
        }
      } else if (m.kind === 'river') {
        const dx = x - c;
        const dz = z - c;
        const along = dx * cos(m.spin) + dz * sin(m.spin);
        const across = -dx * sin(m.spin) + dz * cos(m.spin);
        const bend = sin(along * 0.075 + m.seed) * 6;
        w = Math.abs(across - bend) - 5.4 + n * 3;
        if (w < 0) {
          const f = m.wide
            ? Math.abs(along - Math.round(along / FORDS) * FORDS)
            : Math.abs(((along + m.N) % 34) - 17);
          if (f < 3.4) {
            m.ter[i] = TER.SHALLOW;
            continue;
          }
        }
      } else if (m.kind === 'fjord') {
        w = hypot(x - c, z - c) - m.N * 0.185 + n * 22;
        for (const e of m.extra) {
          w = Math.max(w, e.r - hypot(x - e.x, z - e.z) + n * 4);
        }
        for (const o of m.oases) {
          w = Math.min(w, hypot(x - o.x, z - o.z) - o.r + n * 3);
        }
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
        for (const o of m.oases) {
          w = Math.min(w, hypot(x - o.x, z - o.z) - o.r + n * 3);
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
export function raiseHills(m: Draft, rise?: (x: number, z: number) => number): Float32Array {
  const { N, ter } = m;
  const V = N + 1;
  const hgt = new Float32Array(V * V);
  const scale = m.kind === 'dunes' ? 9 : 7.5;
  const wet = (a: number, b: number) => a >= 0 && b >= 0 && a < N && b < N && ter[b * N + a] >= 3;
  for (let z = 0; z < V; z++) {
    for (let x = 0; x < V; x++) {
      let s = 0;
      let k = 0;
      let land = 1;
      for (let b = Math.max(0, z - 1); b <= Math.min(N - 1, z); b++) {
        for (let a = Math.max(0, x - 1); a <= Math.min(N - 1, x); a++) {
          const t = ter[b * N + a];
          s += t === TER.WATER ? -1.15 : t === TER.SHALLOW ? -0.3 : 0;
          k++;
          if (t >= 2) land = 0;
        }
      }
      let h = s / k;
      if (land) {
        const sd = startDistance(m, x, z);
        if (sd > 9) {
          let wd = 6;
          for (let r = 1; r < 6; r++) {
            if (
              wet(x + r, z) ||
              wet(x - r, z) ||
              wet(x, z + r) ||
              wet(x, z - r) ||
              wet(x + r, z + r) ||
              wet(x - r, z - r) ||
              wet(x + r, z - r) ||
              wet(x - r, z + r)
            ) {
              wd = r;
              break;
            }
          }
          if (wd > 1) {
            const e = Math.max(0, m.F(x * 0.055 + 40, z * 0.055 + 7, 3) - 0.5) * scale;
            h +=
              Math.min(e + (rise?.(x, z) ?? 0), 2.4) *
              Math.min(1, (sd - 9) / 9) *
              Math.min(1, (wd - 1) / 5);
          }
        }
      }
      hgt[z * V + x] = h;
    }
  }

  return hgt;
}
