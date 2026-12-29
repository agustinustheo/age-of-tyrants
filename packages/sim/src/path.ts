// Grid A* with line-of-sight smoothing, plus connected regions per movement domain.
// Domains: 0 land, 1 water, 2 amphibious. Flyers do not path.
import type { Domain } from './data/ids.ts';
import { hypot } from './exact.ts';
import type { Rect, Spot } from './types.ts';
import type { Field } from './ways.ts';

export type DomainIndex = 0 | 1 | 2;
export const DOM: Record<Exclude<Domain, 'air'>, DomainIndex> = { land: 0, water: 1, amph: 2 };

const DX = new Int8Array([1, -1, 0, 0, 1, 1, -1, -1]);
const DZ = new Int8Array([0, 0, 1, -1, 1, -1, 1, -1]);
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
  changed = true;
  opened: number[] = [];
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
    if (dom === 0 ? t === 4 : dom === 1 && t !== 4 && t !== 3) {
      return false;
    }
    if (!this.block[i]) {
      return true;
    }
    const g = this.gate[i];
    return g > 0 && (team === -1 || g === team + 1);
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
    const { N, stack: parent, from: rmap, ter, block, gate } = this;
    const S = N * N;
    for (let d = 0; d < 3; d++) {
      const c = this.comp[d];
      let next = 0;
      for (let z = 0; z < N; z++) {
        const row = z * N;
        let lf = 0;
        for (let x = 0; x < N; x++) {
          const i = row + x;
          if (
            (block[i] && !gate[i]) ||
            (d === 0 ? ter[i] === 4 : d === 1 && ter[i] !== 4 && ter[i] !== 3)
          ) {
            c[i] = lf = 0;
            continue;
          }
          let up = z > 0 ? c[i - N] : 0;
          if (!up) {
            c[i] = lf ||= parent[++next] = next;
          } else if (!lf || lf === up) {
            c[i] = lf = up;
          } else {
            while (parent[up] !== up) up = parent[up] = parent[parent[up]];
            let b = lf;
            while (parent[b] !== b) b = parent[b] = parent[parent[b]];
            c[i] = lf = up < b ? (parent[b] = up) : (parent[up] = b);
          }
        }
      }
      const size = (this.size[d] = [0]);
      let n = 0;
      for (let id = 1; id <= next; id++) {
        const p = parent[id];
        rmap[id] = p === id ? (size.push(0), ++n) : rmap[p];
      }
      for (let i = 0; i < S; i++) {
        if (c[i]) {
          size[(c[i] = rmap[c[i]])]++;
        }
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
    const dx = x1 - x0;
    const dz = z1 - z0;
    const L = hypot(dx, dz);
    if (L < 1e-4) {
      return true;
    }
    const { N } = this;
    const n = Math.ceil(L / 0.3);
    const ox = (-dz / L) * w;
    const oz = (dx / L) * w;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + dx * t;
      const z = z0 + dz * t;
      const ax = (x + ox) | 0;
      const az = (z + oz) | 0;
      if (ax < 0 || az < 0 || ax >= N || az >= N || !this.passI(az * N + ax, dom, team)) {
        return false;
      }
      const bx = (x - ox) | 0;
      const bz = (z - oz) | 0;
      if (bx < 0 || bz < 0 || bx >= N || bz >= N || !this.passI(bz * N + bx, dom, team)) {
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
    const { x0: rx0, x1: rx1, z0: rz0, z1: rz1 } = rect;
    const cap = heap.length - 8;
    const oct = (px: number, pz: number): number => {
      const a = rx0 > px ? rx0 - px : px > rx1 ? px - rx1 : 0;
      const b = rz0 > pz ? rz0 - pz : pz > rz1 ? pz - rz1 : 0;
      return (a > b ? a : b) + 0.4142 * (a < b ? a : b);
    };
    g[s] = 0;
    f[s] = oct((s % N) + 0.5, ((s / N) | 0) + 0.5);
    seen[s] = G;
    from[s] = -1;
    heap[0] = s;
    let n = 1;
    let best = s;
    let bh = f[s];
    let end = -1;
    let exp = 0;
    while (n && n < cap) {
      const i = heap[0];
      const l = heap[--n];
      const fl = f[l];
      let k = 0;
      for (;;) {
        let c = (k << 1) + 1;
        if (c >= n) {
          break;
        }
        if (c + 1 < n && f[heap[c + 1]] < f[heap[c]]) {
          c++;
        }
        if (f[heap[c]] >= fl) {
          break;
        }
        heap[k] = heap[c];
        k = c;
      }
      heap[k] = l;
      if (done[i] === G) {
        continue;
      }
      done[i] = G;
      const x = i % N;
      const z = (i / N) | 0;
      const a = rx0 > x + 0.5 ? rx0 - (x + 0.5) : x + 0.5 > rx1 ? x + 0.5 - rx1 : 0;
      const b = rz0 > z + 0.5 ? rz0 - (z + 0.5) : z + 0.5 > rz1 ? z + 0.5 - rz1 : 0;
      const h = (a > b ? a : b) + 0.4142 * (a < b ? a : b);
      if (h < bh) {
        bh = h;
        best = i;
      }
      if (a <= reach && b <= reach && hypot(a, b) <= reach) {
        end = i;
        break;
      }
      if (++exp > limit) {
        break;
      }
      const gi = g[i];
      for (let dir = 0; dir < 8; dir++) {
        const u = x + DX[dir];
        const v = z + DZ[dir];
        const j = v * N + u;
        if (
          u < 0 ||
          v < 0 ||
          u >= N ||
          v >= N ||
          !this.passI(j, dom, team) ||
          (dir > 3 && (!this.passI(z * N + u, dom, team) || !this.passI(v * N + x, dom, team)))
        ) {
          continue;
        }
        const ng = gi + (dir < 4 ? 1 : 1.4142);
        if (done[j] === G || (seen[j] === G && ng >= g[j])) {
          continue;
        }
        seen[j] = G;
        g[j] = ng;
        f[j] = ng + oct(u + 0.5, v + 0.5) * 1.02;
        const fj = f[j];
        from[j] = i;
        let hk = n++;
        while (hk > 0) {
          const p = (hk - 1) >> 1;
          if (f[heap[p]] <= fj) {
            break;
          }
          heap[hk] = heap[p];
          hk = p;
        }
        heap[hk] = j;
      }
    }
    this.exp = exp;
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
