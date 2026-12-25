// Grid A* with line-of-sight smoothing, plus connected regions per movement domain.
// Domains: 0 land, 1 water, 2 amphibious. Flyers do not path.
import type { Domain } from './data/ids.ts';
import { hypot } from './exact.ts';
import type { Rect, Spot } from './types.ts';
import type { Field } from './ways.ts';

export type DomainIndex = 0 | 1 | 2;
export const DOM: Record<Exclude<Domain, 'air'>, DomainIndex> = { land: 0, water: 1, amph: 2 };

const D8: readonly (readonly [dx: number, dz: number, cost: number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.4142],
  [1, -1, 1.4142],
  [-1, 1, 1.4142],
  [-1, -1, 1.4142],
];

const POCKET = 40; // tiles
export const rectDist = (x: number, z: number, r: Rect): number =>
  hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

export class Nav {
  readonly N: number;
  readonly ter: Uint8Array;
  /** Something solid stands on the tile. */
  readonly block: Uint8Array;
  /** Team + 1 of a gate on this tile. */
  readonly gate: Uint8Array;
  /** Which connected region each tile is in, by domain. 0 is none. */
  readonly comp: readonly Int32Array[];
  /** Tiles in each region, by domain. */
  readonly size: number[][] = [[0], [0], [0]];
  /** The regions are out of date. */
  dirty = true;
  /** Goes up with every building that is put down: what was known about ways may no longer hold. */
  shut = 0;
  /** Ways for many to the same place: see ways.ts. The newest first. */
  fields: Field[] = [];
  /** More has changed than the tiles in `opened`, so all regions have to be found again. */
  private changed = true;
  private opened: number[] = [];
  /** Tiles the last search looked at, and whether it fell short of the goal. */
  exp = 0;
  partial = false;
  // scratch space for the search
  private gen = 0;
  private readonly g: Float32Array;
  private readonly f: Float32Array;
  private readonly from: Int32Array;
  private readonly seen: Uint32Array;
  private readonly done: Uint32Array;
  private readonly heap: Int32Array;
  private readonly stack: Int32Array;

  constructor(N: number, ter: Uint8Array) {
    this.N = N;
    this.ter = ter;
    const S = N * N;
    this.block = new Uint8Array(S);
    this.gate = new Uint8Array(S);
    this.comp = [new Int32Array(S), new Int32Array(S), new Int32Array(S)];
    this.g = new Float32Array(S);
    this.f = new Float32Array(S);
    this.from = new Int32Array(S);
    this.seen = new Uint32Array(S);
    this.done = new Uint32Array(S);
    this.heap = new Int32Array(S * 4);
    this.stack = new Int32Array(S);
  }

  // team: -1 ignores gate ownership
  pass(x: number, z: number, dom: DomainIndex, team: number): boolean {
    x |= 0;
    z |= 0;
    if (x < 0 || z < 0 || x >= this.N || z >= this.N) {
      return false;
    }
    return this.passI(z * this.N + x, dom, team);
  }

  passI(i: number, dom: DomainIndex, team: number): boolean {
    const t = this.ter[i];
    if (dom === 0 ? t === 4 : dom === 1 ? t !== 4 && t !== 3 : false) {
      return false;
    }
    if (!this.block[i]) {
      return true;
    }
    return this.gate[i] > 0 && (team === -1 || this.gate[i] === team + 1);
  }

  /** Something solid is gone from tile i. */
  open(i: number): void {
    this.block[i] = 0;
    this.opened.push(i);
    this.dirty = true;
  }

  /** Tiles have been built on, or cleared of a building. */
  change(): void {
    this.changed = true;
    this.dirty = true;
  }

  /** Joins the opened tiles to the regions around them. False when that joins two regions, or is too much. */
  private grow(): boolean {
    const { N, opened } = this;
    if (this.changed || opened.length > 200) {
      return false;
    }
    for (const i of opened) {
      const x = i % N;
      for (const d of [0, 1, 2] as const) {
        const c = this.comp[d];
        if (c[i] || !this.passI(i, d, -1)) {
          continue;
        }
        let near = 0;
        for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
          const k = j >= 0 && j < N * N ? c[j] : 0;
          if (k && near && k !== near) {
            return false;
          }
          near ||= k;
        }
        if (near) {
          this.size[d][near]++;
        } else {
          near = this.size[d].push(1) - 1;
        }
        c[i] = near;
      }
    }
    return true;
  }

  regions(): void {
    this.dirty = false;
    const grown = this.grow();
    this.changed = false;
    this.opened = [];
    if (grown) {
      return;
    }
    const { N, stack } = this;
    const S = N * N;
    for (const d of [0, 1, 2] as const) {
      const c = this.comp[d].fill(0);
      const size = (this.size[d] = [0]);
      let n = 0;
      for (let s = 0; s < S; s++) {
        if (c[s] || !this.passI(s, d, -1)) {
          continue;
        }
        n++;
        let sp = 0;
        let k = 0;
        stack[sp++] = s;
        c[s] = n;
        while (sp) {
          const i = stack[--sp];
          const x = i % N;
          k++;
          if (x > 0 && !c[i - 1] && this.passI(i - 1, d, -1)) {
            c[i - 1] = n;
            stack[sp++] = i - 1;
          }
          if (x < N - 1 && !c[i + 1] && this.passI(i + 1, d, -1)) {
            c[i + 1] = n;
            stack[sp++] = i + 1;
          }
          if (i >= N && !c[i - N] && this.passI(i - N, d, -1)) {
            c[i - N] = n;
            stack[sp++] = i - N;
          }
          if (i < S - N && !c[i + N] && this.passI(i + N, d, -1)) {
            c[i + N] = n;
            stack[sp++] = i + N;
          }
        }
        size.push(k);
      }
    }
  }

  compAt(x: number, z: number, dom: DomainIndex): number {
    x |= 0;
    z |= 0;
    return x < 0 || z < 0 || x >= this.N || z >= this.N ? 0 : this.comp[dom][z * this.N + x];
  }

  // can something in region c stand within one tile of rect?
  touches(rect: Rect, dom: DomainIndex, c: number, m = 1): boolean {
    if (!c) {
      return false;
    }
    for (let z = Math.floor(rect.z0) - m; z < Math.ceil(rect.z1) + m; z++) {
      for (let x = Math.floor(rect.x0) - m; x < Math.ceil(rect.x1) + m; x++) {
        if (this.compAt(x, z, dom) === c && x >= 0 && z >= 0) {
          return true;
        }
      }
    }
    return false;
  }

  // a pocket is a scrap of ground shut in by buildings, trees or rock
  pocket(x: number, z: number, dom: DomainIndex): boolean {
    const c = this.compAt(x, z, dom);
    return !c || this.size[dom][c] < POCKET;
  }

  roomy(x: number, z: number, dom: DomainIndex, team: number, max = 12): Spot | null {
    // closest standable tile centre outside any pocket
    const X = x | 0;
    const Z = z | 0;
    let best: Spot | null = null;
    let bd = 1e9;
    for (let v = Z - max; v <= Z + max; v++) {
      for (let u = X - max; u <= X + max; u++) {
        if (!this.pass(u, v, dom, team) || this.pocket(u, v, dom)) {
          continue;
        }
        const d = hypot(u + 0.5 - x, v + 0.5 - z);
        if (d < bd) {
          bd = d;
          best = [u + 0.5, v + 0.5];
        }
      }
    }
    return best;
  }

  nearest(x: number, z: number, dom: DomainIndex, c = 0, team = -1, max = 60): Spot | null {
    // closest standable tile centre, optionally in region c
    const X = x | 0;
    const Z = z | 0;
    if (this.pass(X, Z, dom, team) && (!c || this.compAt(X, Z, dom) === c)) {
      return [x, z];
    }
    let best: Spot | null = null;
    let bd = 1e9;
    for (let r = 1; r < max; r++) {
      if (best && r > bd + 1) {
        break;
      }
      for (let a = -r; a <= r; a++) {
        for (const [p, q] of [
          [a, -r],
          [a, r],
          [-r, a],
          [r, a],
        ]) {
          const u = X + p;
          const v = Z + q;
          if (!this.pass(u, v, dom, team) || (c && this.compAt(u, v, dom) !== c)) {
            continue;
          }
          const d = hypot(u + 0.5 - x, v + 0.5 - z);
          if (d < bd) {
            bd = d;
            best = [u + 0.5, v + 0.5];
          }
        }
      }
    }
    return best;
  }

  /** The same for region c however far it is: looks at every tile of the map. */
  closest(x: number, z: number, dom: DomainIndex, c: number, team: number): Spot | null {
    const { N } = this;
    const comp = this.comp[dom];
    let best: Spot | null = null;
    let bd = 1e9;
    for (let i = 0; i < N * N; i++) {
      if (comp[i] !== c || !this.passI(i, dom, team)) {
        continue;
      }
      const u = (i % N) + 0.5;
      const v = ((i / N) | 0) + 0.5;
      const d = hypot(u - x, v - z);
      if (d < bd) {
        bd = d;
        best = [u, v];
      }
    }
    return best;
  }

  clear(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    dom: DomainIndex,
    team: number,
    w = 0.28,
  ): boolean {
    // corridor of half-width w is free
    const dx = x1 - x0;
    const dz = z1 - z0;
    const L = hypot(dx, dz);
    if (L < 1e-4) {
      return true;
    }
    const n = Math.ceil(L / 0.3);
    const ox = (-dz / L) * w;
    const oz = (dx / L) * w;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + dx * t;
      const z = z0 + dz * t;
      if (!this.pass(x + ox, z + oz, dom, team) || !this.pass(x - ox, z - oz, dom, team)) {
        return false;
      }
    }
    return true;
  }

  // Path from a point until within `reach` of rect. Returns [[x,z],...] or null when already there.
  find(
    sx: number,
    sz: number,
    rect: Rect,
    reach: number,
    dom: DomainIndex,
    team: number,
    limit = 9000,
  ): Spot[] | null {
    const { N, g, f, from, seen, done, heap } = this;
    const G = ++this.gen;
    this.exp = 0;
    this.partial = false;
    let s = (sz | 0) * N + (sx | 0);
    if (!this.passI(s, dom, team)) {
      const q = this.nearest(sx, sz, dom, 0, team, 8);
      if (!q) {
        return null;
      }
      s = (q[1] | 0) * N + (q[0] | 0);
    }
    const H = (i: number): number => {
      const x = (i % N) + 0.5;
      const z = ((i / N) | 0) + 0.5;
      const a = Math.max(rect.x0 - x, 0, x - rect.x1);
      const b = Math.max(rect.z0 - z, 0, z - rect.z1);
      return Math.max(a, b) + 0.4142 * Math.min(a, b);
    };
    const D = (i: number): number => rectDist((i % N) + 0.5, ((i / N) | 0) + 0.5, rect);
    let n = 0;
    const cap = heap.length - 8;
    const push = (i: number): void => {
      let k = n++;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (f[heap[p]] <= f[i]) {
          break;
        }
        heap[k] = heap[p];
        k = p;
      }
      heap[k] = i;
    };
    const pop = (): number => {
      const r = heap[0];
      const l = heap[--n];
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= n) {
          break;
        }
        if (c + 1 < n && f[heap[c + 1]] < f[heap[c]]) {
          c++;
        }
        if (f[heap[c]] >= f[l]) {
          break;
        }
        heap[k] = heap[c];
        k = c;
      }
      heap[k] = l;
      return r;
    };
    g[s] = 0;
    f[s] = H(s);
    seen[s] = G;
    from[s] = -1;
    push(s);
    let best = s;
    let bh = f[s];
    let end = -1;
    while (n && n < cap) {
      const i = pop();
      if (done[i] === G) {
        continue;
      }
      done[i] = G;
      const h = H(i);
      if (h < bh) {
        bh = h;
        best = i;
      }
      if (D(i) <= reach) {
        end = i;
        break;
      }
      if (++this.exp > limit) {
        break;
      }
      const x = i % N;
      const z = (i / N) | 0;
      for (let k = 0; k < 8; k++) {
        const [a, b, c] = D8[k];
        const u = x + a;
        const v = z + b;
        if (u < 0 || v < 0 || u >= N || v >= N) {
          continue;
        }
        const j = v * N + u;
        if (done[j] === G || !this.passI(j, dom, team)) {
          continue;
        }
        if (k > 3 && (!this.passI(z * N + u, dom, team) || !this.passI(v * N + x, dom, team))) {
          continue;
        }
        const ng = g[i] + c;
        if (seen[j] === G && ng >= g[j]) {
          continue;
        }
        seen[j] = G;
        g[j] = ng;
        f[j] = ng + H(j) * 1.02;
        from[j] = i;
        push(j);
      }
    }
    if (end < 0) {
      end = best;
      this.partial = true;
    }
    const pts: Spot[] = [];
    for (let i = end; i >= 0 && i !== s; i = from[i]) {
      pts.push([(i % N) + 0.5, ((i / N) | 0) + 0.5]);
    }
    pts.reverse();
    return this.pull(sx, sz, pts, dom, team);
  }

  /** Leaves out the tiles that a straight walk passes anyway. */
  pull(sx: number, sz: number, pts: readonly Spot[], dom: DomainIndex, team: number): Spot[] {
    const out: Spot[] = [];
    let cx = sx;
    let cz = sz;
    let i = 0; // string pulling
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 24);
      while (j > i && !this.clear(cx, cz, pts[j][0], pts[j][1], dom, team)) {
        j--;
      }
      out.push(pts[j]);
      [cx, cz] = pts[j];
      i = j + 1;
    }
    return out;
  }
}
