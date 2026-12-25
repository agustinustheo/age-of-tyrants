// What is under the pointer.
import type { Entity, Point } from '@tyrants/sim';
import { ray, screenAt } from './camera.ts';
import { FWD, PPU } from './projection.ts';
import type { Sheet } from './sprites/bake.ts';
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
  s?: Sheet;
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

/** Smaller than this many pixels nothing can be hit, so units that far from the pointer count too. */
export const NEAR_MISS = 12;
const BESIDE_A_TREE = 7;
/** From this zoom down, units are too small to be hit beside trees. */
const FAR = 0.5;

interface Hit {
  e: Entity;
  /** The lowest is picked first. */
  s: number;
}

/**
 * Everything under the pointer, what is picked first at the front. Units come first, also when something hides them,
 * and then what stands closest to the camera. `grow` is how many pixels beside a unit still count when nothing else is
 * there: then the closest one comes first. `skip` leaves things out.
 */
export function under(
  v: View,
  mx: number,
  my: number,
  grow = 0,
  skip: ((e: Entity) => boolean) | null = null,
): Entity[] {
  const o = ray(v, mx, my).map((a, i) => a - FWD[i] * 300);
  const hits: Hit[] = [];
  const near: Hit[] = [];
  const reach = grow / (PPU * v.zoom);
  let gr: Point | null = null;
  for (const q of v.shown) {
    if (skip?.(q.e)) {
      continue;
    }
    if (q.s && q.f !== undefined) {
      if (!drawn(v, q, q.s, q.f, mx, my)) {
        gr ||= v.ground(mx, my);
        if (Math.abs(gr.x - q.x) > q.r || Math.abs(gr.z - q.z) > q.d) {
          continue;
        }
      }
      const s = (q.x - o[0]) * FWD[0] + (q.y - o[1]) * FWD[1] + (q.z - o[2]) * FWD[2];
      hits.push({ e: q.e, s: s + q.k * 40 });
      continue;
    }
    const a = enters(q, o, 0);
    if (a !== null) {
      hits.push({ e: q.e, s: a + q.k * 40 });
    } else if (q.k === 0 && reach && enters(q, o, reach) !== null) {
      const [x, y] = screenAt(v, q.x, q.y + q.h / 2, q.z);
      near.push({ e: q.e, s: Math.hypot(x - mx, y - my) });
    }
  }
  const sorted = (L: Hit[]) => L.sort((a, b) => a.s - b.s).map((h) => h.e);
  const L = sorted(hits);
  if (!L.length) {
    return sorted(near);
  }
  if (v.zoom < FAR && L[0].k === 'r') {
    const beside = near.filter((h) => h.s < BESIDE_A_TREE + (PPU * v.zoom) / 2);
    return [...sorted(beside), ...L];
  }
  return L;
}

/** How far along the line of sight the box around something begins, or null when the line passes beside it. */
function enters(q: Shown, o: readonly number[], g: number): number | null {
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
  return a > b ? null : a;
}

export const pick = (
  v: View,
  mx: number,
  my: number,
  grow = 0,
  skip: ((e: Entity) => boolean) | null = null,
): Entity | null => under(v, mx, my, grow, skip)[0] ?? null;

/** For another click at the same spot: what comes after the one that is selected, and in the end the first one again. */
export function nextUnder(all: readonly Entity[], sel: ReadonlySet<number>): Entity | null {
  const i = sel.size === 1 ? all.findIndex((e) => sel.has(e.id)) : -1;
  return all[(i + 1) % Math.max(1, all.length)] ?? null;
}
