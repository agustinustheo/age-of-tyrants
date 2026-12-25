// Homes on land that all share, once its water is drawn.
import type { Draft } from '../types.ts';
import type { Drawing } from './coast.ts';
import { patches } from './coast.ts';
import { findHomes } from './homes.ts';
import { distanceTo, gridOf } from './walks.ts';

/** Shares of the side that lie between two homes at least, by number of players. */
const APART: readonly number[] = [0, 0, 0.6, 0.49, 0.4, 0.33, 0.29];
/** Tiles around a start that stay dry, and tiles to the edge of the map. */
const DRY = 12;
const EDGE = 17;
/** Homes more unfair than this are drawn again. */
const FAIR = 0.12;
/** Times it looks for homes on a map before the map is drawn again, for each player. */
const THROWS = 2;

/** Puts everyone somewhere fair, or returns false. `water` is how far it may be from a home to the water, if that counts, and with `sail` it is the largest water. */
export function putHomes(
  m: Draft,
  d: Drawing,
  water?: { most: number; spread: number },
  sail = false,
): boolean {
  const { N } = m;
  const grid = gridOf(N, 4, (i) => !d.wet[i] || !!d.ford[i]);
  const wet = distanceTo(N, (i) => !!d.wet[i]);
  let sea = wet;
  if (sail) {
    // all have to get at the same water, or their ships would never meet
    const [most] = patches(N, (i) => !!d.wet[i]).sort((a, b) => b.length - a.length);
    const same = new Uint8Array(N * N);
    most?.forEach((i) => (same[i] = 1));
    sea = distanceTo(N, (i) => !!same[i]);
  }
  const all: { i: number; off: number }[] = [];
  for (let i = 0; i < grid.n * grid.n; i++) {
    const x = (i % grid.n) * 4 + 2;
    const z = ((i / grid.n) | 0) * 4 + 2;
    const off = sea[z * N + x];
    if (
      wet[z * N + x] > DRY &&
      Math.min(x, z, N - x, N - z) > EDGE &&
      (!water || off < water.most)
    ) {
      all.push({ i, off });
    }
  }
  for (let k = 0; k < THROWS * m.players && all.length; k++) {
    // everyone lives as far from the water as the others: at some distance of a home that could be
    const at = all[Math.floor(m.R() * all.length)].off;
    const places = all
      .filter(({ off }) => !water || Math.abs(off - at) <= water.spread / 2)
      .map(({ i }) => i);
    const found = findHomes(grid, m.players, m.R, {
      places,
      apart: (APART[m.players] ?? 0.29) * N,
    });
    if (found && found.cost <= FAIR) {
      m.starts = found.homes;
      return true;
    }
  }
  return false;
}
