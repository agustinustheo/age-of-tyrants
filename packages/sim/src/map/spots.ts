// Finding places on a map for what there is to find.
import { cos, hypot, sin, sq } from '../exact.ts';
import type { Point, Spot } from '../types.ts';
import { free } from './things.ts';
import type { Draft } from './types.ts';
import { inside, nearestStart, TER } from './types.ts';

/** Tiles kept between two sites. */
const APART = 9;
const TRIES = 260;

/** Numbers the pieces of land that deep water keeps apart. */
export function pieces(m: Draft): Int32Array {
  const { N } = m;
  const c = new Int32Array(N * N);
  const open: number[] = [];
  let n = 0;
  for (let s = 0; s < N * N; s++) {
    if (c[s] || m.ter[s] === TER.WATER) {
      continue;
    }
    c[s] = ++n;
    open.push(s);
    for (let i = open.pop(); i !== undefined; i = open.pop()) {
      const x = i % N;
      for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
        if (j >= 0 && j < N * N && !c[j] && m.ter[j] !== TER.WATER) {
          c[j] = n;
          open.push(j);
        }
      }
    }
  }
  return c;
}

export interface Search {
  m: Draft;
  land: Int32Array;
  /** Where sites are, with the start each belongs to. */
  taken: (Point & { p: number })[];
}

const apart = (s: Search, x: number, z: number, d: number): boolean =>
  s.taken.every((t) => hypot(t.x - x, t.z - z) >= d);

function fits(s: Search, p: number, x: number, z: number, k: number, room = 2): boolean {
  const { m, land } = s;
  if (!inside(m, x - 3, z - 3) || !inside(m, x + 3, z + 3) || !free(m, x, z, k < 160 ? room : 1)) {
    return false;
  }
  const home = m.starts[p];
  return (
    land[z * m.N + x] === land[home.z * m.N + home.x] && apart(s, x, z, k < 180 ? APART : APART / 2)
  );
}

/** A place in the land of player p, about d tiles from home, with this many free tiles around it if there are any. */
export function ownPlace(s: Search, p: number, d: number, room?: number): Spot | null {
  const { m } = s;
  const home = m.starts[p];
  for (let k = 0; k < TRIES; k++) {
    const a = m.R() * Math.PI * 2;
    const r = Math.max(12, d + (m.R() - 0.5) * (3 + k * 0.14));
    const x = Math.round(home.x + cos(a) * r);
    const z = Math.round(home.z + sin(a) * r);
    if (fits(s, p, x, z, k, room) && nearestStart(m, x, z).p === p) {
      s.taken.push({ x, z, p });
      return [x, z];
    }
  }
  // chance has found nothing: look everywhere
  let best: Spot | null = null;
  let off = 1e9;
  for (let z = 3; z < m.N - 3; z++) {
    for (let x = 3; x < m.N - 3; x++) {
      const e = Math.abs(hypot(x - home.x, z - home.z) - d);
      if (e < off && nearestStart(m, x, z).p === p && fits(s, p, x, z, TRIES)) {
        off = e;
        best = [x, z];
      }
    }
  }
  if (best) {
    s.taken.push({ x: best[0], z: best[1], p });
  }
  return best;
}

/** A place that player p and a neighbour reach at about the same time. */
export function borderPlace(s: Search, p: number): Spot | null {
  const { m } = s;
  for (let k = 0; k < TRIES * 4; k++) {
    const x = 4 + Math.floor(m.R() * (m.N - 8));
    const z = 4 + Math.floor(m.R() * (m.N - 8));
    const at = nearestStart(m, x, z);
    if (
      at.p === p &&
      at.margin < 5 + k * 0.01 &&
      at.d > 22 &&
      at.d < m.N * 0.48 &&
      apart(s, x, z, k < TRIES * 2 ? 18 : APART) &&
      fits(s, p, x, z, 0)
    ) {
      s.taken.push({ x, z, p });
      return [x, z];
    }
  }
  return null;
}

type Animal = 'proto' | 'pachy' | 'dryo' | 'wildRaptor';

/** n animals side by side. */
export function herd(m: Draft, t: Animal, [x, z]: Spot, n: number): void {
  for (let k = 0; k < n; k++) {
    m.things.push({ t, x: x + (k % 2), z: z + (k >> 1) });
  }
}

/** Keeps trees off the ground around a site. */
export function clearing(m: Draft, [x, z]: Spot, r: number): void {
  for (let b = -r; b <= r; b++) {
    for (let a = -r; a <= r; a++) {
      if (inside(m, x + a, z + b) && sq(a) + sq(b) <= sq(r) + 1) {
        m.used[(z + b) * m.N + (x + a)] = 1;
      }
    }
  }
}
