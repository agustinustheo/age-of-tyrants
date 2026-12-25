// How far it is over a map in the making, measured on squares of a few tiles so that it takes no time worth speaking of.
import type { Draft } from '../types.ts';
import { TER } from '../types.ts';

/** Further than any way. */
export const NEVER = 1e9;
/** Steps cost 5 straight and 7 aslant, which is close to the square root of two. */
const STRAIGHT = 5;
const ASLANT = 7;

/** The map in squares of `step` tiles, with what one can walk on. */
export interface Grid {
  step: number;
  /** Squares along one side. */
  n: number;
  open: Uint8Array;
  /** The same with a closed square all around, once a walk has needed it. */
  rimmed?: Uint8Array;
}

/** A square is open when at least half of it is, so that a ford stays one and a river does not leak. */
export function gridOf(N: number, step: number, open: (i: number) => boolean): Grid {
  const n = Math.floor(N / step);
  const out = new Uint8Array(n * n);
  for (let b = 0; b < n; b++) {
    for (let a = 0; a < n; a++) {
      let k = 0;
      for (let z = b * step; z < (b + 1) * step; z++) {
        for (let x = a * step; x < (a + 1) * step; x++) {
          k += open(z * N + x) ? 1 : 0;
        }
      }
      out[b * n + a] = k * 2 >= step * step ? 1 : 0;
    }
  }
  return { step, n, open: out };
}

export const walkable = (m: Pick<Draft, 'N' | 'ter'>, step: number): Grid =>
  gridOf(m.N, step, (i) => m.ter[i] !== TER.WATER);

/** The square a tile is in. */
export function squareAt(g: Grid, x: number, z: number): number {
  const at = (v: number) => Math.max(0, Math.min(g.n - 1, Math.floor(v / g.step)));
  return at(z) * g.n + at(x);
}

/** Tiles from here to every square, or NEVER. */
export function walk(g: Grid, x: number, z: number): Float32Array {
  const { n, step } = g;
  // with a closed square all around, nobody has to look out for the edge
  const w = n + 2;
  const open = rimmed(g);
  const cost = new Int32Array(w * w).fill(NEVER);
  const first = squareAt(g, x, z);
  // squares to look at by what they cost, going around: no step costs more than the last row here
  const rows: number[][] = Array.from({ length: ASLANT + 1 }, () => []);
  const start = (((first / n) | 0) + 1) * w + (first % n) + 1;
  cost[start] = 0;
  rows[0].push(start);
  let waiting = 1;
  for (let level = 0; waiting; level++) {
    const row = rows[level % rows.length];
    const straight = rows[(level + STRAIGHT) % rows.length];
    const aslant = rows[(level + ASLANT) % rows.length];
    for (let i = row.pop(); i !== undefined; i = row.pop()) {
      waiting--;
      if (cost[i] !== level) {
        continue; // reached by a shorter way since
      }
      const c = level + STRAIGHT;
      const east = open[i + 1];
      const west = open[i - 1];
      const south = open[i + w];
      const north = open[i - w];
      if (east && cost[i + 1] > c) {
        cost[i + 1] = c;
        straight.push(i + 1);
        waiting++;
      }
      if (west && cost[i - 1] > c) {
        cost[i - 1] = c;
        straight.push(i - 1);
        waiting++;
      }
      if (south && cost[i + w] > c) {
        cost[i + w] = c;
        straight.push(i + w);
        waiting++;
      }
      if (north && cost[i - w] > c) {
        cost[i - w] = c;
        straight.push(i - w);
        waiting++;
      }
      // aslant only where both squares beside the corner are open
      const d = level + ASLANT;
      if (east && south && open[i + w + 1] && cost[i + w + 1] > d) {
        cost[i + w + 1] = d;
        aslant.push(i + w + 1);
        waiting++;
      }
      if (east && north && open[i - w + 1] && cost[i - w + 1] > d) {
        cost[i - w + 1] = d;
        aslant.push(i - w + 1);
        waiting++;
      }
      if (west && south && open[i + w - 1] && cost[i + w - 1] > d) {
        cost[i + w - 1] = d;
        aslant.push(i + w - 1);
        waiting++;
      }
      if (west && north && open[i - w - 1] && cost[i - w - 1] > d) {
        cost[i - w - 1] = d;
        aslant.push(i - w - 1);
        waiting++;
      }
    }
  }
  const far = new Float32Array(n * n);
  for (let i = 0; i < far.length; i++) {
    const c = cost[(((i / n) | 0) + 1) * w + (i % n) + 1];
    far[i] = c < NEVER ? (c * step) / STRAIGHT : NEVER;
  }
  return far;
}

function rimmed(g: Grid): Uint8Array {
  if (!g.rimmed) {
    const w = g.n + 2;
    g.rimmed = new Uint8Array(w * w);
    for (let b = 0; b < g.n; b++) {
      g.rimmed.set(g.open.subarray(b * g.n, (b + 1) * g.n), (b + 1) * w + 1);
    }
  }
  return g.rimmed;
}

/** Tiles in a straight line from each tile to the closest one that counts. Steps aslant are close to right. */
export function distanceTo(N: number, counts: (i: number) => boolean): Float32Array {
  const far = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    far[i] = counts(i) ? 0 : NEVER;
  }
  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      const i = z * N + x;
      let d = far[i];
      if (x) {
        d = Math.min(d, far[i - 1] + 1);
      }
      if (z) {
        d = Math.min(
          d,
          far[i - N] + 1,
          x ? far[i - N - 1] + 1.4 : d,
          x < N - 1 ? far[i - N + 1] + 1.4 : d,
        );
      }
      far[i] = d;
    }
  }
  for (let z = N - 1; z >= 0; z--) {
    for (let x = N - 1; x >= 0; x--) {
      const i = z * N + x;
      let d = far[i];
      if (x < N - 1) {
        d = Math.min(d, far[i + 1] + 1);
      }
      if (z < N - 1) {
        d = Math.min(
          d,
          far[i + N] + 1,
          x ? far[i + N - 1] + 1.4 : d,
          x < N - 1 ? far[i + N + 1] + 1.4 : d,
        );
      }
      far[i] = d;
    }
  }
  return far;
}

/** Who gets where first. */
export interface Claim {
  /** The start that is closest on foot, how far it is, and how much further the next one is. */
  p: number;
  d: number;
  margin: number;
}

export class Reach {
  readonly grid: Grid;
  /** Tiles from each start to every square. */
  readonly far: Float32Array[];

  constructor(m: Pick<Draft, 'N' | 'ter' | 'starts'>) {
    this.grid = walkable(m, 2);
    this.far = m.starts.map((s) => walk(this.grid, s.x, s.z));
  }

  /** Tiles that player p walks to a place. */
  from(p: number, x: number, z: number): number {
    return this.far[p][squareAt(this.grid, x, z)];
  }

  claim(x: number, z: number): Claim {
    return this.at(squareAt(this.grid, x, z));
  }

  at(i: number): Claim {
    let p = 0;
    let d = NEVER;
    let next = NEVER;
    this.far.forEach((far, k) => {
      const e = far[i];
      if (e < d) {
        next = d;
        d = e;
        p = k;
      } else {
        next = Math.min(next, e);
      }
    });
    return { p, d, margin: next - d };
  }
}
