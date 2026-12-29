import * as THREE from 'three';
import { at as sheetAt } from '../paint/sheet.ts';
import type { SkinPicture } from '../paint/skin.ts';
import type { SkinTexture } from '../paint/textures.ts';
import { A, M } from './channels.ts';
import { col } from './colour.ts';
import type {
  BallOptions,
  BoxOptions,
  Colour,
  ConeOptions,
  CylOptions,
  FaceOptions,
  FlagOptions,
  FlatHide,
  GridOptions,
  Hide,
  Joint,
  Painter,
  Placing,
  Rgb,
  RodOptions,
  Surface,
  TubeOptions,
  Vec,
} from './types.ts';

const V3 = THREE.Vector3;
const tmp = new V3();
const tmpMat = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const tmpScale = new V3();

function grow<T extends Float64Array | Float32Array | Uint32Array>(a: T, need: number): T {
  let cap = a.length;
  while (cap < need) cap *= 2;
  const b = new (a.constructor as new (n: number) => T)(cap);
  b.set(a);
  return b;
}

function writePiv(out: Float32Array, k: number, me: number[], J?: Joint | null): void {
  if (!J) {
    out[k] = out[k + 1] = out[k + 2] = out[k + 3] = 0;
    return;
  }
  const x = J[1] || 0;
  const y = J[2] || 0;
  const z = J[3] || 0;
  const w = J.abs ? 1 : 1 / (me[3] * x + me[7] * y + me[11] * z + me[15]);
  out[k] = J.abs ? x : (me[0] * x + me[4] * y + me[8] * z + me[12]) * w;
  out[k + 1] = J.abs ? y : (me[1] * x + me[5] * y + me[9] * z + me[13]) * w;
  out[k + 2] = J.abs ? z : (me[2] * x + me[6] * y + me[10] * z + me[14]) * w;
  out[k + 3] = J[0];
}

export class Geo {
  private vcap = 1024;
  private nv = 0;
  private ni = 0;
  private p = new Float64Array(3072);
  private n = new Float64Array(3072);
  private c = new Float32Array(3072);
  private a = new Float32Array(4096);
  private b = new Float32Array(4096);
  private x = new Float32Array(4096);
  private v = new Float32Array(2048);
  private u = new Float32Array(2048);
  private i = new Uint32Array(4096);
  /** Names of the parts, each with its first vertex. */
  marks?: [part: string, first: number][];
  hide?: Hide;
  private readonly stack = [new THREE.Matrix4()];
  private readonly nstack = [new THREE.Matrix3()];
  private def: Surface & { c?: Colour } = {};

  private growVerts(): void {
    const cap = (this.vcap *= 2);
    this.p = grow(this.p, cap * 3);
    this.n = grow(this.n, cap * 3);
    this.c = grow(this.c, cap * 3);
    this.a = grow(this.a, cap * 4);
    this.b = grow(this.b, cap * 4);
    this.x = grow(this.x, cap * 4);
    this.v = grow(this.v, cap * 2);
    this.u = grow(this.u, cap * 2);
  }

  get m() {
    return this.stack[this.stack.length - 1];
  }

  // run f inside a local transform; extra default options apply to everything drawn there
  at(
    x: number,
    y: number,
    z: number,
    f: (g: this) => unknown,
    { ry = 0, rx = 0, rz = 0, s = 1, ...def }: Placing = {},
  ): this {
    tmpMat.compose(
      tmp.set(x, y, z),
      tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz, 'YXZ')),
      Array.isArray(s) ? tmpScale.set(s[0], s[1], s[2]) : tmpScale.set(s, s, s),
    );
    const next = this.m.clone().multiply(tmpMat);
    this.stack.push(next);
    this.nstack.push(new THREE.Matrix3().getNormalMatrix(next));
    const old = this.def;
    this.def = { ...old, ...def };
    f(this);
    this.def = old;
    this.stack.pop();
    this.nstack.pop();
    return this;
  }

  // names the part drawn from here on; test/gear.mjs uses it to look for parts that pass through each other
  mark(part: string): this {
    (this.marks ||= []).push([part, this.nv]);
    return this;
  }

  // tri with per-vertex {p,n,c,w}
  vert(p: Vec, n: Vec, o: FaceOptions, c: Rgb, w?: number, uv?: Vec): void {
    const idx = this.addVert(p, n, o, c, w, uv);
    if (this.ni === this.i.length) this.i = grow(this.i, this.ni + 1);
    this.i[this.ni++] = idx;
  }

  private addVert(p: Vec, n: Vec, o: FaceOptions, c: Rgb, w?: number, uv?: Vec): number {
    if (this.nv === this.vcap) this.growVerts();
    const idx = this.nv++;
    const k3 = idx * 3;
    const k4 = idx * 4;
    const k2 = idx * 2;
    const me = this.m.elements;
    const ne = this.nstack[this.nstack.length - 1].elements;
    const px = p[0];
    const py = p[1];
    const pz = p[2];
    const pw = 1 / (me[3] * px + me[7] * py + me[11] * pz + me[15]);
    this.p[k3] = (me[0] * px + me[4] * py + me[8] * pz + me[12]) * pw;
    this.p[k3 + 1] = (me[1] * px + me[5] * py + me[9] * pz + me[13]) * pw;
    this.p[k3 + 2] = (me[2] * px + me[6] * py + me[10] * pz + me[14]) * pw;
    const nx0 = n[0];
    const ny0 = n[1];
    const nz0 = n[2];
    const nx = ne[0] * nx0 + ne[3] * ny0 + ne[6] * nz0;
    const ny = ne[1] * nx0 + ne[4] * ny0 + ne[7] * nz0;
    const nz = ne[2] * nx0 + ne[5] * ny0 + ne[8] * nz0;
    const inv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    this.n[k3] = nx * inv;
    this.n[k3 + 1] = ny * inv;
    this.n[k3 + 2] = nz * inv;
    this.c[k3] = c[0];
    this.c[k3 + 1] = c[1];
    this.c[k3 + 2] = c[2];
    const { a: A1, b: B1 } = o;
    writePiv(this.a, k4, me, A1);
    writePiv(this.b, k4, me, B1);
    this.x[k4] = A1 ? (A1[4] ?? 1) * (w ?? 1) : 0;
    this.x[k4 + 1] = B1 ? (B1[4] ?? 1) : 0;
    this.x[k4 + 2] = o.team || 0;
    this.x[k4 + 3] = o.m || 0;
    this.v[k2] = o.v || 0;
    this.v[k2 + 1] = o.bob || 0;
    if (o.cell && uv) {
      const t = sheetAt(o.cell, uv[0], uv[1]);
      this.u[k2] = t[0];
      this.u[k2 + 1] = t[1];
      if (!o.m) this.x[k4 + 3] = M.PAINT;
    } else {
      this.u[k2] = this.u[k2 + 1] = 0;
    }
    return idx;
  }

  // indexed vertices and triangles, used by the sculptor
  point(p: Vec, n: Vec, o: Surface, c: Rgb): number {
    return this.addVert(p, n, { ...this.def, ...o }, c);
  }

  tris(list: readonly number[]): void {
    const need = this.ni + list.length;
    if (need > this.i.length) {
      this.i = grow(this.i, need);
    }
    this.i.set(list, this.ni);
    this.ni = need;
  }

  // what the skin painter needs to know about each sculpted vertex
  paintable(paint: Painter): Hide {
    const e = this.m.elements;
    return (this.hide ||= {
      V: [],
      T: [],
      tag: [],
      C: [],
      paint,
      x: e[12],
      y: e[13],
      z: e[14],
      s: Math.hypot(e[0], e[1], e[2]),
    });
  }

  face(pts: Vec[], o: FaceOptions = {}, ns?: Vec[] | null): this {
    // convex polygon, fan-triangulated; ns optional normals
    o = { ...this.def, ...o };
    const c0 = o.c || (o.cell ? '#fff' : '#888');
    const a = pts[0];
    const b = pts[1];
    const c = pts[2];
    let n: Vec = [];
    if (!ns) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const L = Math.hypot(...n) || 1;
      n = n.map((k) => k / L);
    }
    const W = o.w;
    const uv = o.uv;
    const cc =
      typeof c0 === 'function' ? pts.map((p, i) => col(c0(p, i))) : isList(c0) ? c0.map(col) : null;
    const flat = cc ? cc[0] : col(c0 as Colour);
    for (let i = 1; i < pts.length - 1; i++) {
      this.vert(pts[0], ns ? ns[0] : n, o, cc ? cc[0] : flat, W?.[0], uv?.[0]);
      this.vert(pts[i], ns ? ns[i] : n, o, cc ? cc[i] : flat, W?.[i], uv?.[i]);
      this.vert(pts[i + 1], ns ? ns[i + 1] : n, o, cc ? cc[i + 1] : flat, W?.[i + 1], uv?.[i + 1]);
    }
    return this;
  }

  two(pts: Vec[], o: FaceOptions = {}): this {
    this.face(pts, o);
    const w = o.w && [...o.w].reverse();
    const c = isList(o.c) ? [...o.c].reverse() : o.c;
    return this.face([...pts].reverse(), { ...o, w, c, uv: o.uv && [...o.uv].reverse() });
  }

  // resolve joint pivots before a shape moves into its own frame
  joints<O extends Surface>(o: O): O {
    const q: Surface = { ...this.def, ...o };
    const f = (a: Joint) => {
      if (a.abs) {
        return a;
      }
      const t = new V3(a[1] || 0, a[2] || 0, a[3] || 0).applyMatrix4(this.m);
      const r: Joint = [a[0], t.x, t.y, t.z, a[4] ?? 1];
      r.abs = true;
      return r;
    };
    return { ...o, ...(q.a ? { a: f(q.a) } : {}), ...(q.b ? { b: f(q.b) } : {}) };
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, o: BoxOptions = {}): this {
    // y is the base; o.t tapers the top, o.r = [rx,ry,rz]
    o = this.joints(o);
    const t = o.t ?? 1;
    const tz = o.tz ?? t;
    const a = w / 2;
    const b = d / 2;
    const f = (g: this) => {
      const P = [
        [-a, 0, -b],
        [a, 0, -b],
        [a, 0, b],
        [-a, 0, b],
        [-a * t, h, -b * tz],
        [a * t, h, -b * tz],
        [a * t, h, b * tz],
        [-a * t, h, b * tz],
      ];
      const q = (i: number, j: number, k: number, l: number) =>
        g.face(
          [P[i], P[j], P[k], P[l]],
          o.cell
            ? {
                ...o,
                uv: [
                  [0, 0],
                  [1, 0],
                  [1, 1],
                  [0, 1],
                ],
              }
            : o,
        );
      q(3, 2, 6, 7);
      q(1, 0, 4, 5);
      q(2, 1, 5, 6);
      q(0, 3, 7, 4);
      q(7, 6, 5, 4);
      if (!o.nob) {
        q(0, 1, 2, 3);
      }
    };
    const r = o.r || [0, 0, 0];
    return this.at(x, y, z, f, { rx: r[0], ry: r[1], rz: r[2] });
  }

  cyl(
    x: number,
    y: number,
    z: number,
    r0: number,
    r1: number,
    h: number,
    o: CylOptions = {},
  ): this {
    // vertical frustum with base at y
    o = this.joints(o);
    const s = o.s || 8;
    const f = (g: this) => {
      const sl = (r0 - r1) / h;
      for (let i = 0; i < s; i++) {
        const u = (i / s) * 6.2832 + (o.off || 0);
        const v = ((i + 1) / s) * 6.2832 + (o.off || 0);
        const A = [Math.sin(u), Math.cos(u)];
        const B = [Math.sin(v), Math.cos(v)];
        const N = o.flat
          ? null
          : [
              [A[0], sl, A[1]],
              [B[0], sl, B[1]],
              [B[0], sl, B[1]],
              [A[0], sl, A[1]],
            ];
        const p = [
          [A[0] * r0, 0, A[1] * r0],
          [B[0] * r0, 0, B[1] * r0],
          [B[0] * r1, h, B[1] * r1],
          [A[0] * r1, h, A[1] * r1],
        ];
        if (r1 < 1e-3) {
          g.face(p.slice(0, 3), o, N && N.slice(0, 3));
        } else {
          g.face(p, o, N);
          if (!o.open) {
            g.face([[0, h, 0], p[3], p[2]], o);
          }
        }
        if (o.bot) {
          g.face([[0, 0, 0], p[1], p[0]], o);
        }
      }
    };
    const r = o.r || [0, 0, 0];
    return this.at(x, y, z, f, { rx: r[0], ry: r[1], rz: r[2] });
  }

  rod(a: Vec, b: Vec, r: number, o: RodOptions = {}): this {
    return this.tube(
      [
        [...a, r, r],
        [...b, o.r1 ?? r, o.r1 ?? r],
      ],
      { s: 5, ...o },
    );
  }

  ball(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    o: BallOptions = {},
  ): this {
    o = this.joints(o);
    const s = o.s || 8;
    const k = o.k || 6;
    const y0 = o.half ? 0 : -Math.PI / 2;
    const f = (g: this) => {
      const P = (i: number, j: number) => {
        const u = (i / s) * 6.2832;
        const v = y0 + ((Math.PI / 2 - y0) * j) / k;
        const c = Math.cos(v);
        const n = [Math.sin(u) * c, Math.sin(v), Math.cos(u) * c];
        const uv = [i / s, (o.vr?.[0] ?? 0) + (((o.vr?.[1] ?? 1) - (o.vr?.[0] ?? 0)) * j) / k];
        const j2 = o.lump ? 1 + Math.sin(i * 2.7 + j * 1.9 + (o.seed || 0)) * o.lump : 1;
        return [
          [n[0] * rx * j2, n[1] * ry * j2, n[2] * rz * j2],
          [n[0] / rx, n[1] / ry, n[2] / rz],
          uv,
        ];
      };
      for (let i = 0; i < s; i++) {
        for (let j = 0; j < k; j++) {
          const a = P(i, j);
          const b = P(i + 1, j);
          const c = P(i + 1, j + 1);
          const d = P(i, j + 1);
          const put = (...q: Vec[][]) => {
            const h = i < s / 2 ? 0.5 : -0.5;
            g.face(
              q.map((e) => e[0]),
              o.cell ? { ...o, uv: q.map((e) => [e[2][0] + h, e[2][1]]) } : o,
              q.map((e) => e[1]),
            );
          };
          if (j === k - 1) {
            put(a, b, c);
          } else if (j === 0 && !o.half) {
            put(a, c, d);
          } else {
            put(a, b, c, d);
          }
        }
      }
    };
    const r = o.r || [0, 0, 0];
    return this.at(x, y, z, f, { rx: r[0], ry: r[1], rz: r[2] });
  }

  // With o.cell a shape wears a cell of the painted sheet: vr is the range of v along it, vy maps v from height.
  // Loft along a spine. pts: [x,y,z,rx,ry]. c may be (t, angle, ring) => colour with angle 0 at the top.
  tube(pts: Vec[], o: TubeOptions = {}): this {
    o = { ...this.def, ...o };
    const s = o.s || 9;
    const n = pts.length;
    const rings: { at: [point: Vec, normal: Vec][]; T: THREE.Vector3; flip: boolean }[] = [];
    const W = o.w;
    let pU: THREE.Vector3 | null = null;
    let pS: THREE.Vector3 | null = null; // W: fn(t) weight for animation a
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n - 1, i + 1)];
      const T = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const ref = Math.abs(T.x) > 0.75 ? new V3(0, 0, -1) : new V3(1, 0, 0);
      const S = ref.sub(T.clone().multiplyScalar(ref.dot(T))).normalize();
      const U = new V3().crossVectors(T, S).normalize();
      if (
        pU ? pU.dot(U) < 0 : Math.abs(T.x) <= 0.75 && (Math.abs(T.y) < 0.95 ? U.y < 0 : U.z > 0)
      ) {
        U.negate();
      }
      if (pS && pS.dot(S) < 0) {
        S.negate();
      }
      pU = U;
      pS = S;
      const p = pts[i];
      const R: [Vec, Vec][] = [];
      for (let j = 0; j <= s; j++) {
        const g = (j / s) * 6.2832;
        const sn = Math.sin(g);
        const cs = Math.cos(g);
        const rx = p[3];
        const ry = p[4] ?? p[3];
        R.push([
          [
            p[0] + S.x * sn * rx + U.x * cs * ry,
            p[1] + S.y * sn * rx + U.y * cs * ry,
            p[2] + S.z * sn * rx + U.z * cs * ry,
          ],
          [
            S.x * sn * ry + U.x * cs * rx,
            S.y * sn * ry + U.y * cs * rx,
            S.z * sn * ry + U.z * cs * rx,
          ],
        ]);
      }
      rings.push({ at: R, T, flip: new V3().crossVectors(S, U).dot(T) > 0 });
    }
    const paint = o.c;
    const cf = typeof paint === 'function' ? paint : null;
    const plain = typeof paint === 'function' ? undefined : paint;
    const t = (i: number): number => i / (n - 1);
    const len = [0];
    for (let i = 1; i < n; i++) {
      len.push(len[i - 1] + Math.hypot(...[0, 1, 2, 3].map((k) => pts[i][k] - pts[i - 1][k])));
    }
    const V = (i: number): number =>
      o.vy
        ? (pts[i][1] - o.vy[0]) / (o.vy[1] - o.vy[0])
        : (o.vr?.[0] ?? 0) + (((o.vr?.[1] ?? 1) - (o.vr?.[0] ?? 0)) * len[i]) / len[n - 1];
    const UV = (j: number, i: number): Vec => [j / s, V(i)];
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < s; j++) {
        const a = rings[i].at[j];
        const b = rings[i].at[j + 1];
        const c = rings[i + 1].at[j + 1];
        const d = rings[i + 1].at[j];
        const g = (j / s) * 6.2832;
        const g2 = ((j + 1) / s) * 6.2832;
        const pp = [a, b, c, d];
        const cc = cf
          ? [cf(t(i), g, i), cf(t(i), g2, i), cf(t(i + 1), g2, i + 1), cf(t(i + 1), g, i + 1)]
          : null;
        const w = W ? [W(t(i)), W(t(i)), W(t(i + 1)), W(t(i + 1))] : undefined;
        const idx = rings[i].flip ? [3, 2, 1, 0] : [0, 1, 2, 3];
        const uv = o.cell && [UV(j, i), UV(j + 1, i), UV(j + 1, i + 1), UV(j, i + 1)];
        this.face(
          idx.map((k) => pp[k][0]),
          {
            ...o,
            c: cc ? idx.map((k) => cc[k]) : plain,
            w: w && idx.map((k) => w[k]),
            uv: uv && idx.map((k) => uv[k]),
          },
          idx.map((k) => pp[k][1]),
        );
      }
    }
    for (const [i, e] of [
      [0, -1],
      [n - 1, 1],
    ]) {
      if (pts[i][3] > 0.015 && !o.open) {
        const R = rings[i];
        const N = [R.T.x * e, R.T.y * e, R.T.z * e];
        const q = R.at.slice(0, s).map((k) => k[0]);
        if (e > 0 === R.flip) {
          q.reverse();
        }
        const cc = cf ? cf(t(i), 1.57, i) : plain;
        const w = W ? W(t(i)) : undefined;
        this.face(
          q,
          {
            ...o,
            c: cc,
            w: w === undefined ? undefined : q.map(() => w),
            uv: o.cell && q.map((_, j) => UV(j, i)),
          },
          q.map(() => N),
        );
      }
    }
    return this;
  }

  // Smooth sheet: P(u, v) gives each point, seen from the side where u runs right and v runs up. o.W(u, v) weighs the
  // animation, o.at(u, v) says where on the painted cell a point lies, o.back paints the other side.
  grid(nu: number, nv: number, P: (u: number, v: number) => Vec, o: GridOptions = {}): this {
    const { flip: _flip, W: _W, at: _at, back: _back, ...look } = o;
    const e = 0.01;
    const q: Corner[] = [];
    const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const K = (i: number, j: number) => q[j * (nu + 1) + i];
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        const a = sub(P(u + e, v), P(u - e, v));
        const v0 = Math.max(0.02, Math.min(0.98, v));
        const b = sub(P(u, v0 + e), P(u, v0 - e));
        const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const l = (Math.hypot(...n) || 1) * (o.flip ? -1 : 1);
        q.push({
          p: P(u, v),
          n: n.map((t) => t / l),
          uv: o.at ? o.at(u, v) : [u, v],
          w: o.W ? o.W(u, v) : 1,
        });
      }
    }
    const put = (f: Corner[], o: FaceOptions, s: number) =>
      this.face(
        f.map((t) => t.p),
        { ...o, w: f.map((t) => t.w), uv: f.map((t) => t.uv) },
        f.map((t) => (s < 0 ? t.n.map((k) => -k) : t.n)),
      );
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const f = [K(i, j), K(i + 1, j), K(i + 1, j + 1), K(i, j + 1)];
        if (o.flip) {
          f.reverse();
        }
        put(f, look, 1);
        if (o.back) {
          put([...f].reverse(), { ...look, ...(o.back === true ? {} : o.back) }, -1);
        }
      }
    }
    return this;
  }

  cone(a: Vec, b: Vec, r: number, o: ConeOptions = {}): this {
    return this.tube(
      [
        [...a, r, o.r2 ?? r],
        [
          a[0] * 0.5 + b[0] * 0.5 + (o.bend?.[0] || 0),
          a[1] * 0.5 + b[1] * 0.5 + (o.bend?.[1] || 0),
          a[2] * 0.5 + b[2] * 0.5 + (o.bend?.[2] || 0),
          r * 0.6,
          (o.r2 ?? r) * 0.6,
        ],
        [...b, 0.004, 0.004],
      ],
      { s: 5, ...o },
    );
  }

  flag(x: number, y: number, z: number, w: number, h: number, o: FlagOptions = {}): this {
    // pennant streaming toward -z, swallow-tailed
    const n = 4;
    const t = o.tail ?? 0.35;
    for (let i = 0; i < n; i++) {
      const a = i / n;
      const b = (i + 1) / n;
      const ya = a * h * 0.12;
      const yb = b * h * 0.12;
      const cut = (k: number): number => (i === n - 1 && k ? h * t : 0);
      this.two(
        [
          [x, y - h + ya + 0, z - a * w],
          [x, y - h + yb + cut(1) * 0.5, z - b * w],
          [x, y - yb - cut(1) * 0.5, z - b * w],
          [x, y - ya, z - a * w],
        ],
        { team: 1, c: '#fff', m: M.CLOTH, a: [A.FLAG, x, y, z], w: [a, b, b, a], ...o },
      );
    }
    return this;
  }

  banner(x: number, y: number, z: number, w: number, h: number, o: FaceOptions = {}): this {
    // hanging cloth facing +z
    this.two(
      [
        [x - w / 2, y - h, z],
        [x, y - h * 1.18, z + 0.01],
        [x + w / 2, y - h, z],
        [x + w / 2, y, z],
        [x - w / 2, y, z],
      ],
      { team: 1, c: '#fff', m: M.CLOTH, ...o },
    );
    return this;
  }

  // a finished model sent over from a worker
  static from({ attrs, index, paint }: SentModel): ModelGeometry {
    const g: ModelGeometry = new THREE.BufferGeometry();
    for (const [k, a, n] of attrs) {
      g.setAttribute(k, new THREE.BufferAttribute(a, n));
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.userData.paint = paint;
    return g;
  }

  build(): ModelGeometry {
    const g: ModelGeometry = new THREE.BufferGeometry();
    const nv = this.nv;
    g.userData.marks = this.marks;
    const F = (a: Float32Array | Float64Array, s: number): THREE.BufferAttribute =>
      new THREE.BufferAttribute(
        a instanceof Float64Array ? new Float32Array(a.subarray(0, nv * s)) : a.slice(0, nv * s),
        s,
      );
    g.setAttribute('position', F(this.p, 3));
    g.setAttribute('normal', F(this.n, 3));
    g.setAttribute('color', F(this.c, 3));
    g.setAttribute('aA', F(this.a, 4));
    g.setAttribute('aB', F(this.b, 4));
    g.setAttribute('aX', F(this.x, 4));
    g.setAttribute('aV', F(this.v, 2));
    g.setAttribute('aU', F(this.u, 2));
    g.setIndex(
      nv > 65535
        ? new THREE.BufferAttribute(this.i.slice(0, this.ni), 1)
        : new THREE.BufferAttribute(new Uint16Array(this.i.subarray(0, this.ni)), 1),
    );
    g.computeBoundingBox();
    g.computeBoundingSphere();
    if (this.hide) {
      const h = this.hide;
      const P: number[] = [];
      const N: number[] = [];
      for (const i of h.V) {
        P.push(this.p[i * 3] - h.x, this.p[i * 3 + 1], this.p[i * 3 + 2]);
        N.push(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]);
      }
      g.userData.hide = { ...h, P, N };
    }
    return g;
  }
}

interface Corner {
  p: Vec;
  n: Vec;
  uv: Vec;
  w: number;
}

const isList = (c: FaceOptions['c']): c is Colour[] => Array.isArray(c) && typeof c[0] !== 'number';

/** What is kept with a finished model. */
export interface ModelData {
  marks?: [part: string, first: number][];
  /** An unpainted skin, or a painted one that is not a texture yet. */
  hide?: FlatHide | null;
  paint?: SkinPicture | null;
  skin?: SkinTexture;
  /** Whether it wears the painted sheet. */
  people?: boolean;
}
export type ModelGeometry = THREE.BufferGeometry & { userData: ModelData };
/** A finished model as a worker sends it. */
export interface SentModel {
  attrs: [name: string, numbers: Float32Array, size: number][];
  index: Uint16Array | Uint32Array;
  paint: SkinPicture | null;
}
