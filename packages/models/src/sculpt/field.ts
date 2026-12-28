// The space around an animal: how far any point is from its blended parts, and what follows from that.
import type { Flag, Joint, Rgb, Tag, Vec } from '../shape/types.ts';

/** One bone or muscle: an ellipse swept from a to a + L * t. */
export interface Part {
  ax: number;
  ay: number;
  az: number;
  tx: number;
  ty: number;
  tz: number;
  sx: number;
  sy: number;
  sz: number;
  ux: number;
  uy: number;
  uz: number;
  L: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Radius of the end caps. */
  t0: number;
  t1: number;
  /** Blend radius. */
  k: number;
  /** Boxy, carved away. */
  sq: number;
  cut: number;
  /** Parts of one chain do not blend with each other. */
  ch: number;
  rig: number;
  wa0: number;
  wa1: number;
  wb0: number;
  wb1: number;
  c: Rgb | null;
  tag: Tag;
  /** Middle, and how far it reaches from there. */
  mx: number;
  my: number;
  mz: number;
  br: number;
  rmax: number;
  rmin: number;
  br0: number;
  rat: number;
}
/** Joints for the +x side; the -x side is mirrored with the channel map. */
export interface Rig {
  a: Joint | null;
  b?: Joint | null;
  mirror: boolean;
  leg?: Flag;
}

const smin = (a: number, b: number, k: number): number => {
  const h = k - Math.abs(a - b);
  return (a < b ? a : b) - (h > 0 ? (h * h) / (4 * k) : 0);
};

export class Field {
  readonly P: Part[] = [];
  readonly rigs: Rig[] = [];
  /** Where along the part the last call of d1 landed, 0 to 1. */
  protected u = 0;
  private trunk?: Part[];

  // distance to one part
  d1(p: Part, x: number, y: number, z: number): number {
    const vx = x - p.ax;
    const vy = y - p.ay;
    const vz = z - p.az;
    const t = vx * p.tx + vy * p.ty + vz * p.tz;
    const u = t <= 0 ? 0 : t >= p.L ? 1 : t / p.L;
    const al = t - u * p.L;
    const rx = p.x0 + (p.x1 - p.x0) * u;
    const ry = p.y0 + (p.y1 - p.y0) * u;
    const rt = t < 0 ? p.t0 : p.t1;
    this.u = u;
    const a = (vx * p.sx + vy * p.sy + vz * p.sz) / rx;
    const b = (vx * p.ux + vy * p.uy + vz * p.uz) / ry;
    const e = al / rt;
    if (p.sq) {
      const q = Math.sqrt(Math.sqrt(a * a * a * a + b * b * b * b));
      return (Math.sqrt(q * q + e * e) - 1) * (rx < ry ? rx : ry);
    }
    const k0 = Math.sqrt(a * a + b * b + e * e);
    if (k0 < 1e-4) return -(rx < ry ? rx : ry);
    const a1 = a / rx;
    const b1 = b / ry;
    const e1 = e / rt;
    return (k0 * (k0 - 1)) / Math.sqrt(a1 * a1 + b1 * b1 + e1 * e1);
  }

  // blended distance over a list of parts
  f(x: number, y: number, z: number, L: Part[] = this.P): number {
    if (x < 0) x = -x;
    let d = 1e3;
    for (let i = 0, n = L.length; i < n;) {
      const p0 = L[i];
      const ch = p0.ch;
      const cut = p0.cut;
      const k = p0.k;
      const need = cut ? k - d : d + k;
      let e = 1e9;
      let any = false;
      for (; i < n && L[i].ch === ch; i++) {
        const p = L[i];
        const th = need < e ? need : e;
        const lim = th > 0 ? p.br0 + th * p.rat : p.br0;
        const dx = x - p.mx;
        const dy = y - p.my;
        const dz = z - p.mz;
        if (dx * dx + dy * dy + dz * dz > lim * lim) continue;
        const vx = x - p.ax;
        const vy = y - p.ay;
        const vz = z - p.az;
        const t = vx * p.tx + vy * p.ty + vz * p.tz;
        const u = t <= 0 ? 0 : t >= p.L ? 1 : t / p.L;
        const al = t - u * p.L;
        const rx = p.x0 + (p.x1 - p.x0) * u;
        const ry = p.y0 + (p.y1 - p.y0) * u;
        const rt = t < 0 ? p.t0 : p.t1;
        const a = (vx * p.sx + vy * p.sy + vz * p.sz) / rx;
        const b = (vx * p.ux + vy * p.uy + vz * p.uz) / ry;
        const ev = al / rt;
        let v: number;
        if (p.sq) {
          const q = Math.sqrt(Math.sqrt(a * a * a * a + b * b * b * b));
          v = (Math.sqrt(q * q + ev * ev) - 1) * (rx < ry ? rx : ry);
        } else {
          const k2 = a * a + b * b + ev * ev;
          const kl = th > 0 ? 1 + th / p.rmin : 1;
          if (k2 >= kl * kl) continue;
          const k0 = Math.sqrt(k2);
          if (k0 < 1e-4) {
            v = -(rx < ry ? rx : ry);
          } else {
            const a1 = a / rx;
            const b1 = b / ry;
            const e1 = ev / rt;
            v = (k0 * (k0 - 1)) / Math.sqrt(a1 * a1 + b1 * b1 + e1 * e1);
          }
        }
        if (v < e) {
          e = v;
          any = true;
        }
      }
      if (any) d = cut ? -smin(-d, e, k) : smin(d, e, k);
    }
    return d;
  }

  near(x: number, y: number, z: number, r: number, extraRatio = 0): Part[] {
    const ax = x < 0 ? -x : x;
    const out: Part[] = [];
    for (let i = 0; i < this.P.length; i++) {
      const p = this.P[i];
      const lim = extraRatio ? p.br0 + r + (extraRatio + p.k) * p.rat : p.br + r;
      const dx = p.mx - ax;
      const dy = p.my - y;
      const dz = p.mz - z;
      if (dx * dx + dy * dy + dz * dz < lim * lim) out.push(p);
    }
    return out;
  }

  /** Exact sign test over ball `(cx, cy, cz, sRad)` (`cx >= 0`): `+1` outside, `-1` inside, `0` otherwise. */
  ballSign(cx: number, cy: number, cz: number, sRad: number, L: Part[]): -1 | 0 | 1 {
    let dl = 1e3;
    let inside = false;
    let cutNear = false;
    for (let i = 0, n = L.length; i < n;) {
      const { ch, k, cut } = L[i];
      let e = 1e9;
      for (; i < n && L[i].ch === ch; i++) {
        const p = L[i];
        if (cut) {
          const lim = p.br0 + sRad + k * p.rat;
          const dx = cx - p.mx;
          const dy = cy - p.my;
          const dz = cz - p.mz;
          if (dx * dx + dy * dy + dz * dz < lim * lim) cutNear = true;
          continue;
        }
        const vx = cx - p.ax;
        const vy = cy - p.ay;
        const vz = cz - p.az;
        const t = vx * p.tx + vy * p.ty + vz * p.tz;
        const dt = t < 0 ? -t : t > p.L ? t - p.L : 0;
        const s = vx * p.sx + vy * p.sy + vz * p.sz;
        const hh = vx * p.ux + vy * p.uy + vz * p.uz;
        const dist = Math.sqrt(dt * dt + s * s + hh * hh);
        if (dist + sRad < p.rmin) inside = true;
        const d0 = dist - sRad;
        const lb = d0 > p.rmax ? (d0 - p.rmax) / p.rat : -p.rmax;
        if (lb < e) e = lb;
      }
      if (!cut) dl = smin(dl, e, k);
    }
    return dl > 0 ? 1 : inside && !cutNear ? -1 : 0;
  }

  grad(x: number, y: number, z: number, L: Part[], e = 0.004): Vec {
    const p = this.f(x + e, y - e, z - e, L);
    const q = this.f(x - e, y - e, z + e, L);
    const r = this.f(x - e, y + e, z - e, L);
    const s = this.f(x + e, y + e, z + e, L);
    const nx = p - q - r + s;
    const ny = -p - q + r + s;
    const nz = -p + q - r + s;
    const l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  }

  // march from inside to the skin; returns the point, or null
  ray(o: Vec, dir: Vec, L: Part[] = this.P, max = 3): Vec | null {
    const l = Math.hypot(...dir);
    const D = dir.map((v) => v / l);
    let t = 0;
    let last = 0;
    const at = (s: number) => this.f(o[0] + D[0] * s, o[1] + D[1] * s, o[2] + D[2] * s, L);
    let d = at(0);
    if (d > 0) {
      return null;
    }
    while (t < max) {
      last = t;
      t += Math.max(0.008, -d * 0.7);
      d = at(t);
      if (d > 0) {
        for (let i = 0; i < 8; i++) {
          const m = (last + t) / 2;
          if (at(m) > 0) {
            t = m;
          } else {
            last = m;
          }
        }
        return [o[0] + D[0] * t, o[1] + D[1] * t, o[2] + D[2] * t];
      }
    }
    return null;
  }

  top(z: number, x = 0): number {
    let y = 6;
    for (let i = 0; i < 90; i++) {
      const d = this.f(x, y, z);
      if (d < 0.002) {
        break;
      }
      y -= Math.max(0.004, d * 0.8);
    }
    return y;
  }

  // trunk only, so straps do not run down the legs
  get core(): Part[] {
    return (this.trunk ||= this.P.filter((p) => p.rig < 0 || !this.rigs[p.rig].leg));
  }

  // half width of the whole animal at a height, coming in from the side
  side(y: number, z: number): number {
    let x = 1.6;
    for (let i = 0; i < 60; i++) {
      const d = this.f(x, y, z);
      if (d < 0.003) {
        return x;
      }
      x -= Math.max(0.005, d * 0.8);
      if (x < 0) {
        return 0;
      }
    }
    return x;
  }
}
