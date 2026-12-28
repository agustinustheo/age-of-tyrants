import { col } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { lerp, smooth, spline } from '../shape/noise.ts';
import type { Colour, Flag, Joint, Painter, Skin, Tag, Vec } from '../shape/types.ts';
import type { Part } from './field.ts';
import { Field } from './field.ts';
import type { MeshOptions } from './mesh.ts';
import { meshSkin } from './mesh.ts';
import type { Lip } from './slit.ts';

export class Sculpt extends Field {
  private ch = 0;
  readonly bob: number;
  /** How softly joints and colours blend. */
  private readonly sig: number;
  frame: Turned | null = null;
  /** What all parts drawn from here on have in common. */
  def: PartOptions = {};
  /** Set for a shut mouth. */
  lip?: Lip;
  /** Skull and jaw are one skin. */
  soft = false;

  constructor(o: { bob?: number; sig?: number } = {}) {
    super();
    this.bob = o.bob ?? 0;
    this.sig = o.sig ?? 0.035;
  }

  // rig: joints for the +x side; the -x side is mirrored with the channel map
  rig(a: Joint | null, b?: Joint | null, mirror = false): number {
    this.rigs.push({ a, b, mirror });
    return this.rigs.length - 1;
  }

  // local frame in the symmetry plane: positions become o + rotate(p, pitch) * s
  in(y: number, z: number, pitch: number, s: number, f: (s: this) => void): this {
    const old = this.frame;
    const c = Math.cos(pitch);
    const q = Math.sin(pitch);
    this.frame = { y, z, c, q, s };
    f(this);
    this.frame = old;
    return this;
  }

  w(p: Vec): Vec {
    const f = this.frame;
    if (!f) {
      return p;
    }
    const [x, y, z] = p;
    return [x * f.s, f.y + (y * f.c - z * f.q) * f.s, f.z + (y * f.q + z * f.c) * f.s];
  }

  // o: k blend radius, rig, wa/wb joint weights (number or [start,end]), c colour, tag, sq boxy, cut carve, rt end cap radius
  seg(a: Vec, b: Vec, r0: number | Vec, r1: number | Vec = r0, o: PartOptions = {}): this {
    this.ch++;
    this._seg(a, b, r0, r1, o);
    return this;
  }

  _seg(a: Vec, b: Vec, r0: number | Vec, r1: number | Vec, o: PartOptions): void {
    o = { ...this.def, ...o };
    a = this.w(a);
    b = this.w(b);
    const f = this.frame?.s || 1;
    const R0 = (Array.isArray(r0) ? r0 : [r0, r0]).map((v) => v * f);
    const R1 = (Array.isArray(r1) ? r1 : [r1, r1]).map((v) => v * f);
    let T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    let L = Math.hypot(...T);
    if (L < 1e-5) {
      T = this.frame ? [0, -this.frame.q, this.frame.c] : [0, 0, 1];
      L = 1e-5;
    } else {
      T = T.map((v) => v / L);
    }
    const ref = Math.abs(T[0]) > 0.8 ? [0, 0, -1] : [1, 0, 0];
    const d = ref[0] * T[0] + ref[1] * T[1] + ref[2] * T[2];
    let S = ref.map((v, i) => v - T[i] * d);
    const l = Math.hypot(...S);
    S = S.map((v) => v / l);
    const Up = [T[1] * S[2] - T[2] * S[1], T[2] * S[0] - T[0] * S[2], T[0] * S[1] - T[1] * S[0]];
    const two = (v?: number | Vec): Vec =>
      v === undefined ? [0, 0] : Array.isArray(v) ? v : [v, v];
    const wa = two(o.wa);
    const wb = two(o.wb);
    const rt = o.rt ? two(o.rt).map((v) => v * f) : [Math.min(...R0), Math.min(...R1)];
    const k = (o.k ?? 0.05) * (o.kabs ? 1 : f);
    const r0m = Math.max(...R0, ...R1, ...rt);
    const rmax = r0m * (o.sq ? 1.19 : 1);
    const rmin = Math.min(...R0, ...R1, ...rt);
    this.P.push({
      ax: a[0],
      ay: a[1],
      az: a[2],
      tx: T[0],
      ty: T[1],
      tz: T[2],
      sx: S[0],
      sy: S[1],
      sz: S[2],
      ux: Up[0],
      uy: Up[1],
      uz: Up[2],
      L,
      x0: R0[0],
      y0: R0[1],
      x1: R1[0],
      y1: R1[1],
      t0: rt[0],
      t1: rt[1],
      k,
      sq: o.sq ? 1 : 0,
      cut: o.cut ? 1 : 0,
      ch: this.ch,
      rig: o.rig ?? -1,
      wa0: wa[0],
      wa1: wa[1],
      wb0: wb[0],
      wb1: wb[1],
      c: o.c ? col(o.c) : null,
      tag: o.tag || 0,
      mx: (a[0] + b[0]) / 2,
      my: (a[1] + b[1]) / 2,
      mz: (a[2] + b[2]) / 2,
      br: L / 2 + r0m + k,
      rmax,
      rmin,
      br0: L / 2 + rmax,
      rat: rmax / rmin,
    });
  }

  ell(c: Vec, r: number | Vec, o: PartOptions = {}): this {
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r];
    return this.seg(c, c, [rx, ry], [rx, ry], { rt: rz, ...o });
  }

  // tapering chain through [x,y,z,rx,ry] points, joint weights running along it
  chain(pts: Vec[], o: ChainOptions = {}): this {
    o = { ...this.def, ...o };
    const D = o.raw ? pts : spline(pts, o.n || 4);
    const n = D.length - 1;
    const wa = Array.isArray(o.wa) ? o.wa : [o.wa || 0, o.wa || 0];
    const wb = Array.isArray(o.wb) ? o.wb : [o.wb || 0, o.wb || 0];
    this.ch++;
    for (let i = 0; i < n; i++) {
      const p = D[i];
      const q = D[i + 1];
      const t = i / n;
      const u = (i + 1) / n;
      this._seg(p.slice(0, 3), q.slice(0, 3), [p[3], p[4] ?? p[3]], [q[3], q[4] ?? q[3]], {
        ...o,
        wa: [lerp(wa[0], wa[1], t), lerp(wa[0], wa[1], u)],
        wb: [lerp(wb[0], wb[1], t), lerp(wb[0], wb[1], u)],
      });
    }
    return this;
  }

  private wa = new Float64Array(16);
  private wb = new Float64Array(16);
  private ds = new Float64Array(64);
  private us = new Float64Array(64);

  // joints, colour and tag at a point on the skin
  skin(x: number, y: number, z: number, L?: Part[]): Skin {
    const sx = x < 0 ? -1 : 1;
    const ax = x < 0 ? -x : x;
    const parts = L ?? this.near(x, y, z, 0.12);
    const n = parts.length;
    const R = this.rigs;
    const nr = R.length;
    if (nr > this.wa.length) {
      this.wa = new Float64Array(nr);
      this.wb = new Float64Array(nr);
    }
    if (n > this.ds.length) {
      this.ds = new Float64Array(n * 2);
      this.us = new Float64Array(n * 2);
    }
    const { wa, wb, ds, us } = this;
    wa.fill(0, 0, nr);
    wb.fill(0, 0, nr);
    let dm = 1e9;
    let near: Tag = 0;
    let anyCol = false;
    for (let i = 0; i < n; i++) {
      const p = parts[i];
      if (p.cut) continue;
      const d = this.d1(p, ax, y, z);
      ds[i] = d;
      us[i] = this.u;
      if (p.c) anyCol = true;
      if (d < dm) {
        dm = d;
        near = p.tag;
      }
    }
    const sig = !this.soft && (near === 'jaw' || near === 'head') ? 0.009 : this.sig; // skull and jaw part cleanly
    let W = 0;
    let cw = 0;
    let plain = 0;
    let c0 = 0;
    let c1 = 0;
    let c2 = 0;
    for (let i = 0; i < n; i++) {
      const p = parts[i];
      if (p.cut) continue;
      const dd = ds[i] - dm;
      const e = dd === 0 ? 1 : Math.exp(-dd / sig);
      W += e;
      if (p.rig >= 0) {
        const u = us[i];
        wa[p.rig] += e * (p.wa0 + (p.wa1 - p.wa0) * u);
        wb[p.rig] += e * (p.wb0 + (p.wb1 - p.wb0) * u);
      }
      if (anyCol) {
        const q = dd === 0 ? 1 : Math.exp(-dd / 0.012);
        if (p.c) {
          c0 += p.c[0] * q;
          c1 += p.c[1] * q;
          c2 += p.c[2] * q;
          cw += q;
        } else plain += q;
      }
    }
    let best = -1;
    let bw = -1;
    for (let k = 0; k < nr; k++) {
      const v = wa[k] > wb[k] ? wa[k] : wb[k];
      if (v > bw) {
        bw = v;
        best = k;
      }
    }
    const r = best >= 0 && bw > 0 ? R[best] : null;
    const o: Skin = {
      bob: this.bob,
      tag: near,
      cw: cw / (cw + plain || 1),
      c: cw ? [c0 / cw, c1 / cw, c2 / cw] : null,
    };
    if (!r) return o;
    W ||= 1;
    let va = wa[best] / W;
    let vb = wb[best] / W;
    if (r.mirror) {
      const m = smooth(0, 0.07, ax);
      va *= m;
      vb *= m;
    }
    const jnt = (j: Joint, v: number): Joint =>
      sx < 0 && r.mirror
        ? [MIR[j[0]] ?? j[0], -j[1], j[2], j[3], v * (j[4] ?? 1)]
        : [j[0], j[1], j[2], j[3], v * (j[4] ?? 1)];
    if (r.a) o.a = jnt(r.a, va);
    if (r.b) o.b = jnt(r.b, vb);
    if (r.leg) o.bob = this.bob * (1 - vb);
    if (this.lip && o.a && near === 'head') {
      const m = this.lip.joint(y, z);
      if (m) {
        o.b = o.a;
        o.a = m;
      }
    }
    return o;
  }

  /** Meshes the skin inside a box. */
  mesh(g: Geo, box: Vec[], h: number, paint: Painter, o: MeshOptions = {}): this {
    meshSkin(this, g, box, h, paint, o);
    return this;
  }

  // joints only, for things pinned to the skin (spikes, eyes, straps)
  pin(p: Vec): Pin {
    const { a, b, bob } = this.skin(p[0], p[1], p[2]);
    return { a, b, bob };
  }
}

const MIR: Record<number, number> = { 1: 2, 2: 1, 3: 4, 4: 3, 12: 13, 13: 13 };

/** A frame in the plane of symmetry: turned by the angle with cosine c and sine q. */
export interface Turned {
  y: number;
  z: number;
  c: number;
  q: number;
  s: number;
}
export interface PartOptions {
  /** Blend radius; `kabs`: not scaled with the frame. */
  k?: number;
  kabs?: Flag;
  rig?: number;
  /** Joint weights, or [start, end]. */
  wa?: number | Vec;
  wb?: number | Vec;
  c?: Colour;
  tag?: Tag;
  /** Boxy, carved away. */
  sq?: Flag;
  cut?: Flag;
  /** Radius of the end caps. */
  rt?: number | Vec;
}
export interface ChainOptions extends PartOptions {
  /** Points as they are, without a curve through them. */
  raw?: Flag;
  /** Steps between points. */
  n?: number;
}
/** What holds something to the skin. */
export interface Pin {
  a?: Joint | null;
  b?: Joint | null;
  bob?: number;
}
