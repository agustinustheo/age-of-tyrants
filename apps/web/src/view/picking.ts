// What is under the pointer.
import type { Entity, Point } from '@tyrants/sim';
import { ray, screenAt } from './camera.ts';
import { FWD } from './projection.ts';
import type { Sheet } from './sprites/bake.ts';
import type { Sprites } from './sprites/sprites.ts';
import type { View } from './view.ts';

/** Something on the screen, with the box around it. */
export interface Shown {
  e: Entity;
  /** What is picked first: 0 for units, more for what stands behind them in importance. */
  k: number;
  x: number;
  y: number;
  z: number;
  /** Half its width and depth, and its height. */
  r: number;
  d: number;
  h: number;
  /** The picture it was drawn with, for buildings. */
  s?: Sprites;
  f?: number;
}

/** Is this building's own picture under the pointer? The first question about a frame copies its outline from the sheet. */
export function drawn(v: View, q: Shown, at: Sheet, f: number, mx: number, my: number): boolean {
  const T = at.places;
  const i = f * 4;
  const w = T[i + 2];
  const h = T[i + 3];
  const [sx, sy] = screenAt(v, q.x, q.y, q.z);
  const u = Math.floor((mx - Math.floor(sx + 0.5)) / v.zoom + T[(at.n + f) * 4]);
  const t = Math.floor((v.h - my - Math.floor(v.h - sy + 0.5)) / v.zoom + T[(at.n + f) * 4 + 1]);
  if (u < 0 || t < 0 || u >= w || t >= h) {
    return false;
  }
  let m = at.solid[f];
  if (!m) {
    const b = new Uint8Array(w * h * 4);
    m = at.solid[f] = new Uint8Array(w * h);
    v.r.readRenderTargetPixels(at.rt, T[i], T[i + 1], w, h, b);
    for (let k = 0; k < m.length; k++) {
      m[k] = b[k * 4 + 3] >= 115 ? 1 : 0;
    }
  }
  return !!m[t * w + u];
}

/** Units come first, also when something hides them. `grow` is how far beside a unit still counts, `skip` leaves things out. */
export function pick(
  v: View,
  mx: number,
  my: number,
  grow = 0,
  skip: ((e: Entity) => boolean) | null = null,
): Entity | null {
  const o = ray(v, mx, my).map((a, i) => a - FWD[i] * 300);
  let best: Entity | null = null;
  let bs = 1e9;
  let gr: Point | null = null;
  for (const q of v.shown) {
    if (skip?.(q.e)) {
      continue;
    }
    if (q.s && q.f !== undefined) {
      const s = (q.x - o[0]) * FWD[0] + (q.y - o[1]) * FWD[1] + (q.z - o[2]) * FWD[2] + q.k * 40;
      if (s >= bs) {
        continue;
      }
      if (!drawn(v, q, q.s.at, q.f, mx, my)) {
        gr ||= v.ground(mx, my);
        if (Math.abs(gr.x - q.x) > q.r || Math.abs(gr.z - q.z) > q.d) {
          continue;
        }
      }
      bs = s;
      best = q.e;
      continue;
    }
    const g = q.k === 0 ? grow : 0;
    let a = 0;
    let b = 1e9;
    for (const [p, f, l, h] of [
      [o[0], FWD[0], q.x - q.r - g, q.x + q.r + g],
      [o[1], FWD[1], q.y, q.y + q.h + g],
      [o[2], FWD[2], q.z - q.d - g, q.z + q.d + g],
    ] as const) {
      let t0 = (l - p) / f;
      let t1 = (h - p) / f;
      if (t0 > t1) {
        [t0, t1] = [t1, t0];
      }
      a = Math.max(a, t0);
      b = Math.min(b, t1);
    }
    if (a > b) {
      continue;
    }
    const s = a + q.k * 40;
    if (s < bs) {
      bs = s;
      best = q.e;
    }
  }
  return best;
}
