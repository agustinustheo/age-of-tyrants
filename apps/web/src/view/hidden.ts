// What can hardly be seen because something taller stands in front of it.
import type { Building, World } from '@tyrants/sim';
import { BUILDINGS } from '@tyrants/sim';
import { FWD } from './projection.ts';

/** From this share on something counts as hidden. A wall is so narrow that less is enough. */
export const HIDDEN = 0.6;
export const HIDDEN_WALL = 0.3;
/** How strongly it then shows through. A building site is needed more and shows in full. */
export const LOST = 0.7;
const TREE = 1.5;
/** Length of a step towards the camera, and the height above which nothing hides anything. */
const STEP = 0.35;
const TOP = 4.5;

/** How high the solid part of a building reaches. `part` leaves out thin tips and battlements. */
export const heightOf = (b: Building, part = 0.85): number => {
  const h = BUILDINGS[b.type].h;
  return b.done ? h * part : Math.max(0.5, h * 0.62 * b.prog);
};
/** Anything a little higher than a neighbour of the same kind hides it, but not the neighbour itself. */
const BEFORE = 0.9;

/** Something that stands on the ground, by its middle, half its width and depth, and its height. */
export interface Body {
  id: number;
  x: number;
  z: number;
  r: number;
  d: number;
  h: number;
  /** Trees do not count: what grows or lies in a forest belongs there. */
  wild?: boolean;
}

/** Does something else stand between this point and the camera? */
function covered(w: World, { id, wild }: Body, x: number, y: number, z: number): boolean {
  const N = w.N;
  let [a, b, c] = [x, y, z];
  while (b < TOP) {
    a -= FWD[0] * STEP;
    b -= FWD[1] * STEP;
    c -= FWD[2] * STEP;
    if (a < 0 || c < 0 || a >= N || c >= N) {
      return false;
    }
    const o = w.occ[(c | 0) * N + (a | 0)];
    if (o && o !== id) {
      const e = w.get(o);
      const h = !e
        ? 0
        : e.k === 'b'
          ? heightOf(e, BEFORE)
          : e.k === 'r' && e.type === 'tree' && !wild
            ? TREE
            : 0;
      if (e && w.height(e.x, e.z) + h > b) {
        return true;
      }
    }
  }
  return false;
}

/** How much of its top is behind something else, 0 to 1. What shows its top is not lost, however little that is. */
export function hiddenShare(w: World, body: Body): number {
  const { x, z, r, d, h } = body;
  const y = w.height(x, z) + h;
  let n = 0;
  for (const i of [-0.7, 0, 0.7]) {
    for (const j of [-0.7, 0, 0.7]) {
      if (covered(w, body, x + i * r, y, z + j * d)) {
        n++;
      }
    }
  }
  return n / 9;
}

/** Remembers for a moment what is hidden: nothing that stands still changes often. */
export class Hidden {
  private readonly known = new Map<number, { t: number; is: boolean }>();

  /** t is the time in seconds. */
  has(w: World, b: Body, t: number, from = HIDDEN): boolean {
    let k = this.known.get(b.id);
    if (!k || t - k.t > 0.5 || t < k.t) {
      k = { t: t - (b.id % 8) * 0.03, is: hiddenShare(w, b) >= from };
      this.known.set(b.id, k);
    }
    return k.is;
  }

  clear(): void {
    this.known.clear();
  }
}
