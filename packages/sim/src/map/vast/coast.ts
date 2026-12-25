// Turns water and land as they were drawn into ground: shallows and beaches of changing width along every shore.
import type { Point } from '../../types.ts';
import type { Draft } from '../types.ts';
import { TER } from '../types.ts';
import { distanceTo } from './walks.ts';

/** A drawing of a map: what is under water, and what lies over that. */
export interface Drawing {
  wet: Uint8Array;
  /** Water one can wade through. */
  ford: Uint8Array;
  /** Bare ground: the beds of dry rivers and rocky places. 1 is earth, 2 is sand. */
  bare: Uint8Array;
  /** No flat shores: a small pond would be nothing else. */
  steep: boolean;
}

export const blank = (N: number): Drawing => ({
  wet: new Uint8Array(N * N),
  ford: new Uint8Array(N * N),
  bare: new Uint8Array(N * N),
  steep: false,
});

/** Every piece of what counts, as lists of tiles. */
export function patches(N: number, counts: (i: number) => boolean): number[][] {
  const seen = new Uint8Array(N * N);
  const out: number[][] = [];
  for (let s = 0; s < N * N; s++) {
    if (seen[s] || !counts(s)) {
      continue;
    }
    seen[s] = 1;
    const patch = [s];
    for (let q = 0; q < patch.length; q++) {
      const i = patch[q];
      const x = i % N;
      for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
        if (j >= 0 && j < N * N && !seen[j] && counts(j)) {
          seen[j] = 1;
          patch.push(j);
        }
      }
    }
    out.push(patch);
  }
  return out;
}

/** Where these tiles are. */
export function middleOf(N: number, tiles: readonly number[]): Point {
  let x = 0;
  let z = 0;
  for (const i of tiles) {
    x += (i % N) / tiles.length;
    z += ((i / N) | 0) / tiles.length;
  }
  return { x, z };
}

/** Fills puddles, and drowns scraps of land that are smaller than this. */
export function tidy(N: number, d: Drawing, puddle: number, scrap: number): void {
  for (const patch of patches(N, (i) => !!d.wet[i])) {
    if (patch.length < puddle) {
      patch.forEach((i) => (d.wet[i] = 0));
    }
  }
  for (const patch of patches(N, (i) => !d.wet[i])) {
    if (patch.length < scrap) {
      patch.forEach((i) => (d.wet[i] = 1));
    }
  }
}

/** Gives every tile its ground. */
export function layCoast(m: Draft, d: Drawing): void {
  const { N } = m;
  const toLand = distanceTo(N, (i) => !d.wet[i]);
  const toWater = distanceTo(N, (i) => !!d.wet[i]);
  const flat = m.R() * 500;
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const z = (i / N) | 0;
    if (d.wet[i]) {
      // most shores fall off at once, and some are flat far out
      const shelf =
        !d.steep && toLand[i] < 5
          ? Math.max(1.2, (m.F(x * 0.06 + flat, z * 0.06, 2) - 0.5) * 14)
          : 1.2;
      m.ter[i] = d.ford[i] || toLand[i] <= shelf ? TER.SHALLOW : TER.WATER;
      continue;
    }
    const beach = toWater[i] < 5 ? 0.7 + m.F(x * 0.11, z * 0.11 + flat, 2) * 1.6 : 0;
    if (toWater[i] <= beach || d.bare[i] === 2) {
      m.ter[i] = TER.SAND;
    } else {
      m.ter[i] = d.bare[i] || m.G(x * 0.09, z * 0.09, 3) > 0.62 ? TER.DIRT : TER.GRASS;
    }
  }
}
