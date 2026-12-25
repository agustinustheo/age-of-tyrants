// Where the resources are: squares of eight tiles, so that the nearest one of a kind is found without looking at every
// tree of a large map.
import type { Resource } from './types.ts';

const SQUARE = 8;

export class Finds {
  /** Squares along one side. */
  private readonly n: number;
  private readonly squares: Resource[][];

  constructor(N: number) {
    this.n = Math.ceil(N / SQUARE);
    this.squares = Array.from({ length: this.n * this.n }, () => []);
  }

  private square(r: Resource): Resource[] {
    const at = (v: number) => Math.max(0, Math.min(this.n - 1, (v / SQUARE) | 0));
    return this.squares[at(r.z) * this.n + at(r.x)];
  }

  add(r: Resource): void {
    this.square(r).push(r);
  }

  remove(r: Resource): void {
    const s = this.square(r);
    const i = s.indexOf(r);
    if (i >= 0) {
      s.splice(i, 1);
    }
  }

  /**
   * The one with the least `far` below `most`. `far` is never less than the distance to it, and answers for those that
   * do not count with Infinity. Of two that are as far, the older one wins, as if they were asked in the order they came.
   */
  nearest(
    x: number,
    z: number,
    most: number,
    far: (r: Resource, best: number) => number,
  ): Resource | null {
    const { n, squares } = this;
    const cx = Math.floor(x / SQUARE);
    const cz = Math.floor(z / SQUARE);
    let best: Resource | null = null;
    let m = most;
    const look = (a: number, b: number) => {
      if (a < 0 || b < 0 || a >= n || b >= n) {
        return;
      }
      for (const r of squares[b * n + a]) {
        const d = far(r, m);
        if (d < m || (d === m && best && r.id < best.id)) {
          m = d;
          best = r;
        }
      }
    };
    // rings of squares: everything in ring k is more than k - 1 squares away. Someone may ask from beside the map
    const rings = n + Math.max(0, -cx, -cz, cx - n + 1, cz - n + 1);
    for (let k = 0; k <= rings && (k - 1) * SQUARE <= m; k++) {
      for (let a = cx - k; a <= cx + k; a++) {
        look(a, cz - k);
        if (k) {
          look(a, cz + k);
        }
      }
      for (let b = cz - k + 1; b < cz + k; b++) {
        look(cx - k, b);
        look(cx + k, b);
      }
    }
    return best;
  }
}
