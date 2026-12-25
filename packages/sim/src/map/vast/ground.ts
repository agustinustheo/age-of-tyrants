// Finds places for what there is to find. Distances are what one walks, so a gold field across the river is not close.
import type { Point, Spot } from '../../types.ts';
import { hypot } from '../../exact.ts';
import { pieces } from '../spots.ts';
import { free } from '../things.ts';
import type { Draft } from '../types.ts';
import { inside } from '../types.ts';
import { NEVER, Reach } from './walks.ts';

/** Tiles kept between two finds. */
const APART = 9;
const TRIES = 160;

export class Ground {
  readonly m: Draft;
  readonly reach: Reach;
  /** The piece of land each tile is on. */
  readonly land: Int32Array;
  /** Where finds are, with the start each belongs to. */
  readonly taken: (Point & { p: number })[] = [];
  /** The squares closest to each start, the nearest first. */
  private readonly own: { i: number; d: number }[][];

  constructor(m: Draft) {
    this.m = m;
    this.land = pieces(m);
    this.reach = new Reach(m);
    this.own = m.starts.map(() => []);
    const { n } = this.reach.grid;
    for (let i = 0; i < n * n; i++) {
      const c = this.reach.at(i);
      if (c.d < NEVER) {
        this.own[c.p].push({ i, d: c.d });
      }
    }
    this.own.forEach((list) => list.sort((a, b) => a.d - b.d || a.i - b.i));
  }

  /** Tiles from home within which this share of everyone's land lies. */
  depth(share: number): number {
    return Math.min(...this.own.map((list) => list[Math.floor((list.length - 1) * share)]?.d ?? 0));
  }

  /** Squares of land closest to player p. */
  acres(p: number): number {
    return this.own[p].length;
  }

  private spot(i: number): Spot {
    const { n, step } = this.reach.grid;
    const R = this.m.R;
    return [(i % n) * step + (R() < 0.5 ? 0 : 1), ((i / n) | 0) * step + (R() < 0.5 ? 0 : 1)];
  }

  private fits([x, z]: Spot, gap: number, room: number): boolean {
    const { m } = this;
    return (
      inside(m, x - 3, z - 3) &&
      inside(m, x + 3, z + 3) &&
      free(m, x, z, room) &&
      this.taken.every((t) => hypot(t.x - x, t.z - z) >= gap)
    );
  }

  private take([x, z]: Spot, p: number): Spot {
    this.taken.push({ x, z, p });
    return [x, z];
  }

  /** A place in the land of player p, about d tiles from home, with this many free tiles around it if there are any. */
  ownPlace(p: number, d: number, room = 2): Spot | null {
    const { R } = this.m;
    const list = this.own[p];
    const first = (v: number): number => {
      let a = 0;
      let b = list.length;
      while (a < b) {
        const c = (a + b) >> 1;
        if (list[c].d < v) {
          a = c + 1;
        } else {
          b = c;
        }
      }
      return a;
    };
    for (let k = 0; k < TRIES; k++) {
      const wide = 2.5 + k * 0.12;
      const a = first(Math.max(12, d - wide));
      const b = first(d + wide);
      if (b <= a) {
        continue;
      }
      const at = this.spot(list[a + Math.floor(R() * (b - a))].i);
      if (this.fits(at, k < TRIES * 0.7 ? APART : APART / 2, k < TRIES * 0.6 ? room : 1)) {
        return this.take(at, p);
      }
    }
    // chance has found nothing: the closest one to that distance
    let best: Spot | null = null;
    let off = NEVER;
    for (const c of list) {
      const e = Math.abs(c.d - d);
      if (c.d > 11 && e < off) {
        const { n, step } = this.reach.grid;
        const at: Spot = [(c.i % n) * step, ((c.i / n) | 0) * step];
        if (this.fits(at, APART / 2, 1)) {
          off = e;
          best = at;
        }
      }
    }
    return best && this.take(best, p);
  }

  /** A place that player p and a neighbour reach at about the same time. */
  borderPlace(p: number): Spot | null {
    const { n } = this.reach.grid;
    const { R } = this.m;
    for (let k = 0; k < 900; k++) {
      const i = Math.floor(R() * n * n);
      const c = this.reach.at(i);
      if (c.p !== p || c.margin > 5 + k * 0.012 || c.d < 22) {
        continue;
      }
      const at = this.spot(i);
      if (this.fits(at, k < 500 ? 18 : APART, 2)) {
        return this.take(at, p);
      }
    }
    return null;
  }

  /** The place that is most nearly as far for everyone, with room for a treasure. Between two there are many: any of them. */
  evenPlace(): Spot | null {
    const { grid, far } = this.reach;
    const { R } = this.m;
    let best: Spot | null = null;
    let least = NEVER;
    for (let k = 0; k < 700; k++) {
      const i = Math.floor(R() * grid.n * grid.n);
      const d = far.map((f) => f[i]);
      const most = Math.max(...d);
      if (most >= NEVER || Math.min(...d) < 26) {
        continue;
      }
      const uneven =
        far.length > 2 ? most - Math.min(...d) : Math.max(0, Math.abs(d[0] - (d[1] ?? 0)) - 6);
      if (uneven >= least) {
        continue;
      }
      const at = this.spot(i);
      if (this.fits(at, 14, 5)) {
        least = uneven;
        best = at;
      }
    }
    return best && this.take(best, this.reach.claim(...best).p);
  }
}
