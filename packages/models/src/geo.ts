// Low-poly sculpting kit. Every model is one merged geometry whose vertices carry
// colour, material id, and up to two animated pivots, so a whole army is one draw call.
import * as THREE from '../vendor/three.module.js';
import { paintSkin, skinTexture } from './skin.js';
import { at, paintLivery, liveryTexture } from './livery.js';

// surface patterns, resolved in the fragment shader
export const M = {
  PLAIN: 0,
  STONE: 1,
  WOOD: 2,
  TILE: 3,
  THATCH: 4,
  SCALE: 5,
  METAL: 6,
  GLOW: 7,
  CLOTH: 8,
  LEAF: 9,
  FUR: 10,
  SKIN: 11,
  PAINT: 12,
  PAINTM: 13,
};

// animation channels, resolved in the vertex shader
export const A = {
  NONE: 0,
  LEGL: 1,
  LEGR: 2,
  SHINL: 3,
  SHINR: 4,
  PIKE: 5,
  WRIST: 6,
  JAVELIN: 7,
  HOLD: 8,
  TAIL: 9,
  NECK: 10,
  JAW: 11,
  ARM: 12,
  ARMB: 13,
  WINGL: 14,
  WINGR: 15,
  TIPL: 16,
  TIPR: 17,
  CAPE: 18,
  FLAG: 19,
  RECOIL: 20,
  SLING: 21,
  BOW: 22,
  OAR: 25,
  WIND: 26,
  SPIN: 27,
  SAIL: 28,
  BOB: 29,
};

const C = new THREE.Color();

export const col = (c) => {
  if (Array.isArray(c)) {
    return c;
  }
  C.set(c);
  return [C.r, C.g, C.b];
}; // linear rgb

export const mix = (a, b, t) => {
  a = col(a);
  b = col(b);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};
export const shade = (a, k) => col(a).map((v) => Math.min(1, v * k));
const V3 = THREE.Vector3;
const tmp = new V3();
const nm = new THREE.Matrix3();

export class Geo {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.a = [];
    this.b = [];
    this.x = [];
    this.v = [];
    this.u = [];
    this.i = [];
    this.stack = [new THREE.Matrix4()];
    this.def = {};
  }

  get m() {
    return this.stack[this.stack.length - 1];
  }

  // run f inside a local transform; extra default options apply to everything drawn there
  at(x, y, z, f, { ry = 0, rx = 0, rz = 0, s = 1, ...def } = {}) {
    const m = new THREE.Matrix4().compose(
      new V3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      Array.isArray(s) ? new V3(...s) : new V3(s, s, s),
    );
    this.stack.push(this.m.clone().multiply(m));
    const old = this.def;
    this.def = { ...old, ...def };
    f(this);
    this.def = old;
    this.stack.pop();
    return this;
  }

  // names the part drawn from here on; test/gear.mjs uses it to look for parts that pass through each other
  mark(part) {
    (this.marks ||= []).push([part, this.p.length / 3]);
    return this;
  }

  // tri with per-vertex {p,n,c,w}
  vert(p, n, o, c, w, uv) {
    const P = tmp.set(...p).applyMatrix4(this.m);
    this.p.push(P.x, P.y, P.z);
    nm.getNormalMatrix(this.m);
    const q = new V3(...n).applyMatrix3(nm).normalize();
    this.n.push(q.x, q.y, q.z);
    this.i.push(this.p.length / 3 - 1);
    this.c.push(...c);
    const A1 = o.a;
    const B1 = o.b;
    const piv = (a) => {
      if (!a) {
        return [0, 0, 0, 0];
      }
      const t = new V3(a[1] || 0, a[2] || 0, a[3] || 0);
      if (!a.abs) {
        t.applyMatrix4(this.m);
      }
      return [t.x, t.y, t.z, a[0]];
    };
    this.a.push(...piv(A1));
    this.b.push(...piv(B1));
    this.x.push(
      A1 ? (typeof A1[4] === 'number' ? A1[4] : 1) * (w ?? 1) : 0,
      B1 ? (B1[4] ?? 1) : 0,
      o.team || 0,
      o.m || 0,
    );
    this.v.push(o.v || 0, o.bob || 0);
    if (o.cell && uv) {
      const t = at(o.cell, ...uv);
      this.u.push(t[0], t[1]);
      if (!o.m) {
        this.x[this.x.length - 1] = M.PAINT;
      }
    } else {
      this.u.push(0, 0);
    }
  }

  // indexed vertices and triangles, used by the sculptor
  point(p, n, o, c) {
    this.vert(p, n, { ...this.def, ...o }, c);
    this.i.pop();
    return this.p.length / 3 - 1;
  }

  tris(list) {
    for (const k of list) {
      this.i.push(k);
    }
  }

  // what the skin painter needs to know about each sculpted vertex
  paintable(paint) {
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

  face(pts, o = {}, ns) {
    // convex polygon, fan-triangulated; ns optional normals
    o = { ...this.def, ...o };
    const c0 = o.c || (o.cell ? '#fff' : '#888');
    const a = pts[0];
    const b = pts[1];
    const c = pts[2];
    let n;
    if (!ns) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const L = Math.hypot(...n) || 1;
      n = n.map((k) => k / L);
    }
    const cc = pts.map((p, i) =>
      col(
        typeof c0 === 'function'
          ? c0(p, i)
          : Array.isArray(c0) && Array.isArray(c0[0])
            ? c0[i]
            : c0,
      ),
    );
    const W = o.w;
    for (let i = 1; i < pts.length - 1; i++) {
      for (const k of [0, i, i + 1]) {
        this.vert(pts[k], ns ? ns[k] : n, o, cc[k], W ? W[k] : undefined, o.uv && o.uv[k]);
      }
    }
    return this;
  }

  two(pts, o = {}) {
    this.face(pts, o);
    const w = o.w && [...o.w].reverse();
    const c = Array.isArray(o.c) && Array.isArray(o.c[0]) ? [...o.c].reverse() : o.c;
    return this.face([...pts].reverse(), { ...o, w, c, uv: o.uv && [...o.uv].reverse() });
  }

  // resolve joint pivots before a shape moves into its own frame
  joints(o) {
    const q = { ...this.def, ...o };
    const f = (a) => {
      if (!a || a.abs) {
        return a;
      }
      const t = new V3(a[1] || 0, a[2] || 0, a[3] || 0).applyMatrix4(this.m);
      const r = [a[0], t.x, t.y, t.z, a[4]];
      r.abs = true;
      return r;
    };
    return { ...o, ...(q.a ? { a: f(q.a) } : {}), ...(q.b ? { b: f(q.b) } : {}) };
  }

  box(x, y, z, w, h, d, o = {}) {
    // y is the base; o.t tapers the top, o.r = [rx,ry,rz]
    o = this.joints(o);
    const t = o.t ?? 1;
    const tz = o.tz ?? t;
    const a = w / 2;
    const b = d / 2;
    const f = (g) => {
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
      const q = (i, j, k, l) =>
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

  cyl(x, y, z, r0, r1, h, o = {}) {
    // vertical frustum with base at y
    o = this.joints(o);
    const s = o.s || 8;
    const f = (g) => {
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

  rod(a, b, r, o = {}) {
    return this.tube(
      [
        [...a, r, r],
        [...b, o.r1 ?? r, o.r1 ?? r],
      ],
      { s: 5, ...o },
    );
  }

  ball(x, y, z, rx, ry, rz, o = {}) {
    o = this.joints(o);
    const s = o.s || 8;
    const k = o.k || 6;
    const y0 = o.half ? 0 : -Math.PI / 2;
    const f = (g) => {
      const P = (i, j) => {
        const u = (i / s) * 6.2832;
        const v = y0 + ((Math.PI / 2 - y0) * j) / k;
        const c = Math.cos(v);
        const n = [Math.sin(u) * c, Math.sin(v), Math.cos(u) * c];
        const uv = o.cell && [
          i / s,
          (o.vr?.[0] ?? 0) + (((o.vr?.[1] ?? 1) - (o.vr?.[0] ?? 0)) * j) / k,
        ];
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
          const f = (...q) => {
            const h = i < s / 2 ? 0.5 : -0.5;
            g.face(
              q.map((e) => e[0]),
              o.cell ? { ...o, uv: q.map((e) => [e[2][0] + h, e[2][1]]) } : o,
              q.map((e) => e[1]),
            );
          };
          if (j === k - 1) {
            f(a, b, c);
          } else if (j === 0 && !o.half) {
            f(a, c, d);
          } else {
            f(a, b, c, d);
          }
        }
      }
    };
    const r = o.r || [0, 0, 0];
    return this.at(x, y, z, f, { rx: r[0], ry: r[1], rz: r[2] });
  }

  // With o.cell a shape wears a cell of the painted sheet: vr is the range of v along it, vy maps v from height.
  // Loft along a spine. pts: [x,y,z,rx,ry]. c may be (t, angle, ring) => colour with angle 0 at the top.
  tube(pts, o = {}) {
    o = { ...this.def, ...o };
    const s = o.s || 9;
    const n = pts.length;
    const rings = [];
    const W = o.w;
    let pU = null;
    let pS = null; // W: fn(t) weight for animation a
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
      const R = [];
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
      R.T = T;
      R.flip = new V3().crossVectors(S, U).dot(T) > 0;
      rings.push(R);
    }
    const cf = typeof o.c === 'function';
    const t = (i) => i / (n - 1);
    const len = [0];
    for (let i = 1; i < n; i++) {
      len.push(len[i - 1] + Math.hypot(...[0, 1, 2, 3].map((k) => pts[i][k] - pts[i - 1][k])));
    }
    const V = (i) =>
      o.vy
        ? (pts[i][1] - o.vy[0]) / (o.vy[1] - o.vy[0])
        : (o.vr?.[0] ?? 0) + (((o.vr?.[1] ?? 1) - (o.vr?.[0] ?? 0)) * len[i]) / len[n - 1];
    const UV = (j, i) => (o.cell ? [j / s, V(i)] : 0);
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < s; j++) {
        const a = rings[i][j];
        const b = rings[i][j + 1];
        const c = rings[i + 1][j + 1];
        const d = rings[i + 1][j];
        const g = (j / s) * 6.2832;
        const g2 = ((j + 1) / s) * 6.2832;
        const pp = [a, b, c, d];
        const cc = cf
          ? [o.c(t(i), g, i), o.c(t(i), g2, i), o.c(t(i + 1), g2, i + 1), o.c(t(i + 1), g, i + 1)]
          : o.c;
        const w = W ? [W(t(i)), W(t(i)), W(t(i + 1)), W(t(i + 1))] : undefined;
        const idx = rings[i].flip ? [3, 2, 1, 0] : [0, 1, 2, 3];
        const uv = o.cell && [UV(j, i), UV(j + 1, i), UV(j + 1, i + 1), UV(j, i + 1)];
        this.face(
          idx.map((k) => pp[k][0]),
          {
            ...o,
            c: cf ? idx.map((k) => cc[k]) : cc,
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
        const q = R.slice(0, s).map((k) => k[0]);
        if (e > 0 === R.flip) {
          q.reverse();
        }
        const cc = cf ? o.c(t(i), 1.57, i) : o.c;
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
  grid(nu, nv, P, o = {}) {
    const e = 0.01;
    const q = [];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const K = (i, j) => q[j * (nu + 1) + i];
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
    const put = (f, o, s) =>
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
        put(f, o, 1);
        if (o.back) {
          put([...f].reverse(), { ...o, ...(o.back === true ? {} : o.back) }, -1);
        }
      }
    }
    return this;
  }

  cone(a, b, r, o = {}) {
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

  flag(x, y, z, w, h, o = {}) {
    // pennant streaming toward -z, swallow-tailed
    const n = 4;
    const t = o.tail ?? 0.35;
    for (let i = 0; i < n; i++) {
      const a = i / n;
      const b = (i + 1) / n;
      const ya = a * h * 0.12;
      const yb = b * h * 0.12;
      const cut = (k) => (i === n - 1 && k ? h * t : 0);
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

  banner(x, y, z, w, h, o = {}) {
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
  static from({ attrs, index, paint }) {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of attrs) {
      g.setAttribute(k, new THREE.BufferAttribute(a, n));
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.userData.paint = paint;
    return g;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.userData.marks = this.marks;
    const F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', F(this.p, 3));
    g.setAttribute('normal', F(this.n, 3));
    g.setAttribute('color', F(this.c, 3));
    g.setAttribute('aA', F(this.a, 4));
    g.setAttribute('aB', F(this.b, 4));
    g.setAttribute('aX', F(this.x, 4));
    g.setAttribute('aV', F(this.v, 2));
    g.setAttribute('aU', F(this.u, 2));
    g.setIndex(
      this.p.length / 3 > 65535
        ? new THREE.BufferAttribute(new Uint32Array(this.i), 1)
        : new THREE.BufferAttribute(new Uint16Array(this.i), 1),
    );
    g.computeBoundingBox();
    g.computeBoundingSphere();
    if (this.hide) {
      const h = this.hide;
      const P = [];
      const N = [];
      for (const i of h.V) {
        P.push(this.p[i * 3] - h.x, this.p[i * 3 + 1], this.p[i * 3 + 2]);
        N.push(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]);
      }
      g.userData.hide = { ...h, P, N };
    }
    return g;
  }
}

// ---------------------------------------------------------------- shared material
export const U = {
  uTime: { value: 0 },
  uFow: { value: null },
  uN: { value: 1 },
  uSun: { value: new THREE.Vector3(0.5, 0.7, 0.3) },
  uCloud: { value: 0 },
  uFowOn: { value: 0 },
  uFog: { value: new THREE.Color('#0d0b0a') },
  uSkin: { value: null },
  uSkO: { value: new THREE.Vector4() },
  uSkS: { value: new THREE.Vector4() },
  uSkR: { value: new THREE.Vector4() },
  uPpl: { value: null },
};

// the sheet people wear: handed over by a worker, or painted here the first time it is needed
export const wearLivery = (k) => {
  U.uPpl.value ||= liveryTexture(k);
};

const painted = (g) => {
  if (g.userData.people === undefined) {
    const a = g.attributes.aX.array;
    g.userData.people = false;
    for (let i = 3; i < a.length; i += 4) {
      if (a[i] > 11.5) {
        g.userData.people = true;
        break;
      }
    }
  }
  return g.userData.people;
};

// paint a model's skin the first time it is shown
const skinOf = (g) => {
  const u = g.userData;
  if (!u.skin && (u.paint || u.hide)) {
    u.skin = skinTexture(u.paint || paintSkin(u.hide));
    u.paint = u.hide = null;
  }
  return u.skin;
};

export const VERT_HEAD = /* glsl */ `
attribute vec4 aA; attribute vec4 aB; attribute vec4 aX; attribute vec2 aV; attribute vec2 aU; varying vec2 vU;
attribute vec4 iA; attribute vec4 iT; attribute vec2 iE;
uniform float uTime;
varying vec3 vO; varying vec3 vON; varying vec3 vW; varying float vMat; varying float vTeam; varying vec3 vTC; varying float vClip; varying float vFlash;
mat3 rX(float a){float s=sin(a),c=cos(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rY(float a){float s=sin(a),c=cos(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rZ(float a){float s=sin(a),c=cos(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
void anim(inout vec3 p, inout vec3 n, vec4 pv, float w){
  int k=int(pv.w+.5); if(k==0) return;
  float ph=iA.x, mv=iA.y, at=iA.z, t=uTime+iE.x, hit=sin(clamp(at,0.,1.)*3.1416);
  float swing=smoothstep(0.,.35,at)*(1.-smoothstep(.38,.6,at)), lev=smoothstep(0.,.25,at)*(1.-smoothstep(.75,1.,at)); vec3 q=p-pv.xyz; mat3 R=mat3(1.); vec3 tr=vec3(0.);
  if(k==1) R=rX(-sin(ph)*.62*mv*w);
  else if(k==2) R=rX(sin(ph)*.62*mv*w);
  else if(k==3) R=rX(max(0.,cos(ph))*.95*mv*w);
  else if(k==4) R=rX(max(0.,-cos(ph))*.95*mv*w);
  // armed arms stay almost still on the march. PIKE levels its spear and thrusts, HOLD chops; a WRIST keeps a staff
  // upright whatever the arm does, and JAVELIN also turns the point to the front for the throw
  else if(k==5) { R=rX((lev*1.3+sin(ph)*.035*mv)*w); tr=vec3(0.,0.,(smoothstep(.25,.45,at)*(1.-smoothstep(.5,.75,at))*.2-lev*.04)*w); }
  else if(k==6) R=rX((2.3*swing-hit*.35-sin(ph)*.07*mv)*w);
  else if(k==7) R=rX((2.3*swing-hit*.35-sin(ph)*.07*mv+lev*1.22)*w);
  else if(k==8) R=rX((-2.3*swing+hit*.35+sin(ph)*.07*mv)*w);
  else if(k==9) R=rY((sin(t*1.5-w*1.8)*.22+sin(ph)*.16*mv)*w)*rX(sin(t*1.1-w)*.06*w-hit*.12*w);
  else if(k==10) R=rX((sin(ph*2.)*.06*mv+sin(t*1.3)*.05+hit*.55)*w)*rY(sin(t*.6)*.14*w*(1.-mv*.6));
  else if(k==11) R=rX((hit*.55+(.5-.5*cos(ph))*.24*mv*(1.-hit)+(.5-.5*cos(t*1.5))*.05*(1.-mv))*w); // bites, pants with each stride, breathes at rest
  else if(k==12) R=rX((-2.3*swing+hit*.35+sin(ph)*.35*mv)*w);
  else if(k==13) R=rX((-sin(ph)*.4*mv-hit*.25)*w);
  else if(k==14) R=rZ((sin(ph)*.5+.12)*w);
  else if(k==15) R=rZ(-(sin(ph)*.5+.12)*w);
  else if(k==16) R=rZ(sin(ph-1.)*.55*w);
  else if(k==17) R=rZ(-sin(ph-1.)*.55*w);
  else if(k==18) R=rX((.27*mv+sin(ph*2.)*.04*mv+sin(t*1.4-w*2.)*.03)*w); // streams back clear of the heels
  else if(k==19) { tr=vec3(sin(t*4.5-w*4.)*.11*w,sin(t*3.7-w*3.)*.03*w-.02*w,0.); }
  else if(k==20) tr=vec3(0.,0.,-hit*.22*w);
  else if(k==21) R=rX((1.5*swing)*w);
  else if(k==22) R=rX(-hit*.25*w);
  else if(k==25) R=rY(sin(ph)*.45*mv*w)*rZ(cos(ph)*.12*mv*w);
  else if(k==27) R=rZ(t*.9*w);
  else if(k==28) tr=vec3(0.,0.,(sin(t*1.1)*.03+.03*mv)*w);
  else if(k==29) tr=vec3(0.,sin(t*1.7)*.05*w,0.);
  p=R*q+pv.xyz+tr; n=R*n;
}
void deform(inout vec3 p, inout vec3 n){
  if(aV.x>0.5 && abs(aV.x-iA.w)>.5){ p=vec3(0.,-50.,0.); return; }
  anim(p,n,aA,aX.x); anim(p,n,aB,aX.y); p.y+=abs(sin(iA.x))*aV.y*iA.y;
}`;

const NOISE = /* glsl */ `
float h13(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
uniform sampler2D uFow; uniform float uN,uTime,uCloud,uFowOn; uniform vec3 uFog;
float clouds(vec2 w){ vec3 q=vec3(w*.045+vec2(uTime*.012,uTime*.008),uTime*.01); return mix(1.,.62+.38*smoothstep(.36,.62,n3(q)*.65+n3(q*2.3)*.35),uCloud); }
vec3 fow(vec3 c, vec2 w){ if(uFowOn<.5) return c; vec2 uv=w/uN; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return uFog; vec2 f=texture2D(uFow,uv).rg; float e=smoothstep(.15,.85,f.r),v=smoothstep(.1,.9,f.g); float g=dot(c,vec3(.3,.55,.15)); c=mix(mix(c,vec3(g)*vec3(.86,.9,1.05),.45)*.42,c,v); return mix(uFog,c,e); }
`;

export { NOISE };

// opts.bake: write display-ready colour plus the team mask in alpha, for sprite atlases
export function unitMaterial({ bake, ...opts } = {}) {
  if (bake) {
    opts.blending = THREE.NoBlending;
  }
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0,
    ...opts,
  });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal=normal; vec3 dP=position; deform(dP,objectNormal);',
      )
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed=dP; vO=position; vON=normal; vU=aU; vMat=aX.w; vTeam=aX.z; vTC=iT.rgb; vClip=iT.w-position.y; vFlash=iE.y; vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vO,vON,vW,vTC; varying float vMat,vTeam,vClip,vFlash; varying vec2 vU;\n' +
          NOISE +
          /* glsl */ `
      float gRough; float gMetal; float gGlow; float gTeam; uniform sampler2D uPpl;
      // greys on the sheet take the garment's dye, colours stay as painted, and the masked parts take the player's colour
      vec3 paint(vec3 dye){ vec4 k=texture2D(uPpl,vU); float hi=max(k.r,max(k.g,k.b)), lo=min(k.r,min(k.g,k.b)); vec3 c=k.rgb*mix(dye,vec3(1.),smoothstep(.06,.22,(hi-lo)/max(hi,.02))); gTeam=vTeam*k.a; return mix(c,vTC*(dot(k.rgb,vec3(.33))*1.2),gTeam); }
      uniform sampler2D uSkin; uniform vec4 uSkO,uSkS,uSkR;
      vec3 skin(vec3 c){ vec3 p=vec3(abs(vO.x-uSkO.x),vO.yz-uSkO.yz), q=p*uSkO.w; q.x+=3.; vec3 r=vec3(p.x,p.yz-3./uSkO.w)/uSkR.xyz, w=pow(abs(normalize(vON)),vec3(3.));
        vec4 a=texture2D(uSkin,q.zy*uSkS.zw), b=texture2D(uSkin,vec2(q.z,q.x+uSkS.y)*uSkS.zw), f=texture2D(uSkin,vec2(q.x+uSkS.x,q.y)*uSkS.zw);
        vec3 e=abs(vec3(a.a,b.a,f.a)-r)*uSkR.xyz/uSkR.z; w*=1.-smoothstep(vec3(.012),vec3(.03),e); float t=w.x+w.y+w.z; vec3 k=(a.rgb*w.x+b.rgb*w.y+f.rgb*w.z)/max(t,1e-4); return mix(c,k,smoothstep(0.,.04,t)); }
      vec3 surface(vec3 c){
        int m=int(vMat+.5); vec3 an=abs(vON); vec2 uv= an.y>max(an.x,an.z)? vO.xz : (an.x>an.z? vO.zy : vO.xy); gRough=.88; gMetal=0.; gGlow=0.; float big=n3(vO*2.3+3.), fine=n3(vO*13.);
        if(m==1){ vec2 b=uv*vec2(2.6,4.4); float r=floor(b.y); b.x+=mod(r,2.)*.5; vec2 f=fract(b); float e=min(min(f.x,1.-f.x)*1.6,min(f.y,1.-f.y)); float id=h13(vec3(floor(b.x),r,1.7)); c*=.84+.3*id; c*=mix(.6,1.,smoothstep(.02,.12,e)); }
        else if(m==2){ float s=fract(uv.x*5.5); float id=h13(vec3(floor(uv.x*5.5),3.,1.)); c*=.8+.35*id; c*=mix(.62,1.,smoothstep(0.,.1,min(s,1.-s))); c*=.9+.2*n3(vec3(uv.x*30.,uv.y*3.,1.)); }
        else if(m==3){ float a=(an.x>an.z?vO.z:vO.x); vec2 b=vec2(a*6.,vO.y*6.5+(an.x>an.z?0.:0.)); float r=floor(b.y); b.x+=mod(r,2.)*.5; vec2 f=fract(b); c*=.78+.34*h13(vec3(floor(b.x),r,5.)); c*=mix(.62,1.08,smoothstep(0.,.35,f.y)); c*=mix(.8,1.,smoothstep(0.,.12,min(f.x,1.-f.x))); }
        else if(m==4){ c*=.72+.5*n3(vec3((an.x>an.z?vO.z:vO.x)*26.,vO.y*3.5,2.)); }
        else if(m==5){ float t=n3(vO*22.); c*=.76+.44*t; c*=.86+.26*big; gRough=.72; }
        else if(m==11){ gRough=.82; return skin(c); }
        else if(m==12){ gRough=.86; return c; }
        else if(m==13){ gRough=.42; gMetal=.3; return c*1.1; }
        else if(m==6){ gRough=.34; gMetal=.55; c*=.8+.4*n3(vO*vec3(9.,5.,9.)); }
        else if(m==7){ gGlow=1.; c*=.85+.3*sin(uTime*5.+vO.x*7.+vO.y*5.); }
        else if(m==8){ c*=.8+.32*n3(vec3(vO.x*9.,vO.y*3.,vO.z*9.)); }
        else if(m==9){ c*=.62+.66*n3(vO*7.5); c*=.85+.3*big; }
        else if(m==10){ c*=.7+.55*n3(vec3(vO.x*20.,vO.y*7.,vO.z*20.)); }
        c*=.9+.2*big; c*=.94+.12*fine; return c; }`,
      )
      .replace(
        '#include <color_fragment>',
        `if(vClip<0.) discard; vec3 base=vColor.rgb; gTeam=vTeam; if(vMat>11.5) base=paint(vColor.rgb); else if(vTeam>.01){ float l=dot(vColor.rgb,vec3(.33)); base=mix(vColor.rgb,vTC*(l*1.15),vTeam);} diffuseColor.rgb=surface(base); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.25,.12),vFlash*.6);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gMetal;')
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight+=diffuseColor.rgb*gGlow*1.6; float rim=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.); outgoingLight+=diffuseColor.rgb*rim*.22;\n#include <opaque_fragment>`,
      );
    if (bake) {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <dithering_fragment>',
        'vec3 k=gl_FragColor.rgb*.92; k=k*(2.51*k+.03)/(k*(2.43*k+.59)+.14); gl_FragColor=vec4(pow(clamp(k,0.,1.),vec3(1./2.2)),1.-.5*gTeam);',
      );
    }
  };
  mat.customProgramCacheKey = () => 'unit' + !!bake + JSON.stringify(opts);
  return mat;
}

export function depthMaterial() {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
      .replace(
        '#include <begin_vertex>',
        'vec3 nn=normal; vec3 transformed=position; deform(transformed,nn); vClip=iT.w-position.y;',
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vClip;')
      .replace('#include <clipping_planes_fragment>', 'if(vClip<0.) discard;');
  };
  return mat;
}

// One instanced batch per model. Rewritten each frame from the visible entities.
export class Batch {
  constructor(geo, mat, depth, scene, cap = 16, cast = true) {
    this.src = geo;
    this.mat = mat;
    this.depth = depth;
    this.scene = scene;
    this.cast = cast;
    this.n = 0;
    this.alloc(cap);
  }

  alloc(cap) {
    const g = new THREE.BufferGeometry();
    for (const k in this.src.attributes) {
      g.setAttribute(k, this.src.attributes[k]);
    }
    g.setIndex(this.src.index);
    g.boundingSphere = this.src.boundingSphere;
    const old = this.mesh;
    const A = (n) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.iA = A(4);
    this.iT = A(4);
    this.iE = A(2);
    g.setAttribute('iA', this.iA);
    g.setAttribute('iT', this.iT);
    g.setAttribute('iE', this.iE);
    const m = new THREE.InstancedMesh(g, this.mat, cap);
    m.customDepthMaterial = this.depth;
    m.castShadow = this.cast;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    if (!U.uPpl.value && painted(this.src)) {
      wearLivery(paintLivery());
    }
    const k = skinOf(this.src);
    if (k) {
      m.onBeforeRender = () => {
        U.uSkin.value = k.tx;
        U.uSkO.value.copy(k.o);
        U.uSkS.value.copy(k.s);
        U.uSkR.value.copy(k.r);
      };
    }
    if (old) {
      m.instanceMatrix.array.set(old.instanceMatrix.array);
      this.iA.array.set(old.geometry.attributes.iA.array);
      this.iT.array.set(old.geometry.attributes.iT.array);
      this.iE.array.set(old.geometry.attributes.iE.array);
      this.scene.remove(old);
      old.geometry.dispose();
      old.dispose();
    }
    this.cap = cap;
    this.mesh = m;
    this.scene.add(m);
  }

  begin() {
    this.n = 0;
  }

  // matrix elements directly: position, yaw, scale, optional roll (deaths) and pitch
  add(
    x,
    y,
    z,
    yaw,
    s,
    phase,
    move,
    atk,
    variant,
    tc,
    clip = 1e3,
    seed = 0,
    flash = 0,
    roll = 0,
    pitch = 0,
    sy = 1,
  ) {
    if (this.n >= this.cap) {
      this.alloc(this.cap * 2);
    }
    const i = this.n++;
    const e = this.mesh.instanceMatrix.array;
    const o = i * 16;
    const c = Math.cos(yaw);
    const q = Math.sin(yaw);
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    // R = Ry(yaw) * Rx(pitch) * Rz(roll)
    e[o] = (c * cr + q * sp * sr) * s;
    e[o + 1] = cp * sr * s;
    e[o + 2] = (-q * cr + c * sp * sr) * s;
    e[o + 3] = 0;
    e[o + 4] = (-c * sr + q * sp * cr) * s * sy;
    e[o + 5] = cp * cr * s * sy;
    e[o + 6] = (q * sr + c * sp * cr) * s * sy;
    e[o + 7] = 0;
    e[o + 8] = q * cp * s;
    e[o + 9] = -sp * s;
    e[o + 10] = c * cp * s;
    e[o + 11] = 0;
    e[o + 12] = x;
    e[o + 13] = y;
    e[o + 14] = z;
    e[o + 15] = 1;
    const a = this.iA.array;
    const t = this.iT.array;
    const k = i * 4;
    a[k] = phase;
    a[k + 1] = move;
    a[k + 2] = atk;
    a[k + 3] = variant;
    t[k] = tc[0];
    t[k + 1] = tc[1];
    t[k + 2] = tc[2];
    t[k + 3] = clip;
    this.iE.array[i * 2] = seed;
    this.iE.array[i * 2 + 1] = flash;
  }

  end() {
    const m = this.mesh;
    m.count = this.n;
    m.visible = this.n > 0;
    if (!this.n) {
      return;
    }
    for (const [a, n] of [
      [m.instanceMatrix, 16],
      [this.iA, 4],
      [this.iT, 4],
      [this.iE, 2],
    ]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * n);
      a.needsUpdate = true;
    }
  }
}
