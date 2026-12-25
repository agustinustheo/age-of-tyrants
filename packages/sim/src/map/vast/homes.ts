// Finds where everyone starts: not on a ring, but anywhere that gives all of them the same chances. It throws the homes
// on the map by chance, lets each one settle a little towards the middle of its own land, and then moves one after the
// other until nobody is much worse off.
import { atan2, hypot } from '../../exact.ts';
import type { Point } from '../../types.ts';
import type { Random } from '../random.ts';
import type { Grid } from './walks.ts';
import { NEVER, squareAt, walk } from './walks.ts';

/** How unequal homes may be: the most that anyone has, divided by the least. */
const FOE = 1.22; // tiles to the closest enemy
const PRESSED = 1.5; // how close all enemies are together
const LAND = 1.38; // land that is closest to this home
/** Moves for each home, and how unfair it may be before the first and before the last of them. */
const MOVES = 20;
const HOPE = 1;
const LITTLE = 0.15;

export interface Wishes {
  /** Squares where a home may stand. */
  places: readonly number[];
  /** Fewest tiles between two homes. */
  apart: number;
}

const over = (value: number, limit: number): number => Math.max(0, value / limit - 1);
const ratio = (list: readonly number[]): number =>
  Math.max(...list) / Math.max(1, Math.min(...list));

/** Whose land each square is, or -1. */
function owners(far: readonly Float32Array[]): Int8Array {
  const out = new Int8Array(far[0].length).fill(-1);
  const least = new Float32Array(out.length).fill(NEVER);
  far.forEach((f, p) => {
    for (let s = 0; s < out.length; s++) {
      if (f[s] < least[s]) {
        least[s] = f[s];
        out[s] = p;
      }
    }
  });
  return out;
}

/** How unfair these homes are. 0 is fair enough. It stops counting at `enough`. */
function unfairness(
  homes: readonly number[],
  far: readonly Float32Array[],
  apart: number,
  enough: number,
): number {
  if (homes.length < 2) {
    return 0;
  }
  const foe = homes.map((h, i) =>
    far.reduce((d, f, k) => (k === i ? d : Math.min(d, f[h])), NEVER),
  );
  if (Math.max(...foe) >= NEVER) {
    return 100;
  }
  const pressed = homes.map((h, i) =>
    far.reduce((sum, f, k) => sum + (k === i ? 0 : 1 / Math.max(1, f[h] * f[h])), 0),
  );
  const cost =
    over(ratio(foe), FOE) +
    over(Math.max(...pressed) / Math.min(...pressed), PRESSED) +
    over(apart, Math.max(1, Math.min(...foe))) * 2;
  if (cost >= enough) {
    return cost;
  }
  const land = homes.map(() => 0);
  for (const p of owners(far)) {
    if (p >= 0) {
      land[p]++;
    }
  }
  return cost + over(ratio(land), LAND);
}

/** Homes for n players, and how unfair they are, or null when there is no hope. */
export function findHomes(
  grid: Grid,
  n: number,
  R: Random,
  { places, apart }: Wishes,
): { homes: Point[]; cost: number } | null {
  if (places.length < n) {
    return null;
  }
  const allowed = new Uint8Array(grid.n * grid.n);
  places.forEach((i) => (allowed[i] = 1));
  const middle = (i: number): Point => ({
    x: ((i % grid.n) + 0.5) * grid.step,
    z: (((i / grid.n) | 0) + 0.5) * grid.step,
  });
  const pick = () => places[Math.floor(R() * places.length)];
  const from = (i: number): Float32Array => {
    const at = middle(i);
    return walk(grid, at.x, at.z);
  };
  /** The allowed square closest to a point. */
  const closest = (x: number, z: number): number => {
    let best = places[0];
    let d = NEVER;
    const a = x / grid.step - 0.5;
    const b = z / grid.step - 0.5;
    for (const i of places) {
      const dx = (i % grid.n) - a;
      const dz = ((i / grid.n) | 0) - b;
      const e = dx * dx + dz * dz;
      if (e < d) {
        d = e;
        best = i;
      }
    }
    return best;
  };

  /** As the crow flies: good enough to begin with, and quick. */
  const straight = (i: number): Float32Array => {
    const out = new Float32Array(grid.open.length);
    const a = i % grid.n;
    const b = (i / grid.n) | 0;
    for (let s = 0; s < out.length; s++) {
      out[s] = grid.open[s] ? hypot((s % grid.n) - a, ((s / grid.n) | 0) - b) : NEVER;
    }
    return out;
  };

  // each new home goes to the best of a few places: far from the others, but not as far as possible
  const homes: number[] = [];
  let far: Float32Array[] = [];
  while (homes.length < n) {
    let best = pick();
    let d = -1;
    for (let k = 0; k < 6; k++) {
      const at = pick();
      const e = far.reduce((least, f) => Math.min(least, f[at]), NEVER);
      if (e > d) {
        d = e;
        best = at;
      }
    }
    homes.push(best);
    far.push(straight(best));
  }
  for (let round = n > 3 ? 2 : 1; round > 0; round--) {
    const sum = homes.map(() => ({ x: 0, z: 0, k: 0 }));
    owners(far).forEach((p, i) => {
      if (p >= 0) {
        sum[p].x += ((i % grid.n) + 0.5) * grid.step;
        sum[p].z += (((i / grid.n) | 0) + 0.5) * grid.step;
        sum[p].k++;
      }
    });
    const part = 0.45 + R() * 0.4;
    sum.forEach(({ x, z, k }, p) => {
      const at = middle(homes[p]);
      if (k) {
        homes[p] = closest(at.x + (x / k - at.x) * part, at.z + (z / k - at.z) * part);
        far[p] = straight(homes[p]);
      }
    });
  }
  far = homes.map(from);

  let cost = unfairness(homes, far, apart, NEVER);
  for (let k = 0; k < MOVES * n && cost > 0; k++) {
    if (k % n === 0 && cost > HOPE - ((HOPE - LITTLE) * k) / (MOVES * n)) {
      return null;
    }
    const i = k % n;
    const at = middle(homes[i]);
    const r = (k < MOVES * n * 0.4 ? 0.2 : 0.09) * grid.n * grid.step;
    let next = -1;
    for (let q = 0; q < 12 && next < 0; q++) {
      const to = squareAt(grid, at.x + (R() - 0.5) * 2 * r, at.z + (R() - 0.5) * 2 * r);
      next = allowed[to] ? to : -1;
    }
    if (next < 0) {
      continue;
    }
    const [old, was] = [homes[i], far[i]];
    homes[i] = next;
    far[i] = from(next);
    const c = unfairness(homes, far, apart, cost);
    if (c < cost) {
      cost = c;
    } else {
      homes[i] = old;
      far[i] = was;
    }
  }
  return { homes: around(homes.map(middle), R), cost };
}

/** In the order in which one meets them going around, so that the next in the list is a neighbour. */
export function around(homes: readonly Point[], R: Random): Point[] {
  const c = { x: 0, z: 0 };
  for (const h of homes) {
    c.x += h.x / homes.length;
    c.z += h.z / homes.length;
  }
  const turn = Math.floor(R() * homes.length);
  const way = R() < 0.5 ? 1 : -1;
  const list = homes
    .map((h) => ({ x: Math.round(h.x), z: Math.round(h.z), a: atan2(h.z - c.z, h.x - c.x) * way }))
    .sort((a, b) => a.a - b.a)
    .map(({ x, z }) => ({ x, z }));
  return [...list.slice(turn), ...list.slice(0, turn)];
}
