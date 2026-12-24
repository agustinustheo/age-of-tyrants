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
}
/** Joints for the +x side; the -x side is mirrored with the channel map. */
export interface Rig {
  a: Joint | null;
  b?: Joint | null;
  mirror: boolean;
  leg?: Flag;
}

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
    const s = vx * p.sx + vy * p.sy + vz * p.sz;
    const h = vx * p.ux + vy * p.uy + vz * p.uz;
    const rx = p.x0 + (p.x1 - p.x0) * u;
    const ry = p.y0 + (p.y1 - p.y0) * u;
    const rt = t < 0 ? p.t0 : p.t1;
    this.u = u;
    if (p.sq) {
      const a = s / rx;
      const b = h / ry;
      const q = Math.sqrt(Math.sqrt(a * a * a * a + b * b * b * b));
      const e = al / rt;
      return (Math.sqrt(q * q + e * e) - 1) * Math.min(rx, ry);
    }
    const a = s / rx;
    const b = h / ry;
    const e = al / rt;
    const k0 = Math.sqrt(a * a + b * b + e * e);
    if (k0 < 1e-4) {
      return -Math.min(rx, ry);
    }
    const a1 = a / rx;
    const b1 = b / ry;
    const e1 = e / rt;
    return (k0 * (k0 - 1)) / Math.sqrt(a1 * a1 + b1 * b1 + e1 * e1);
  }

  // blended distance over a list of parts
  f(x: number, y: number, z: number, L: Part[] = this.P): number {
    if (x < 0) {
      x = -x;
    }
    let d = 1e3;
    const n = L.length;
    for (let i = 0; i < n;) {
      const p = L[i];
      const c = p.ch;
      let e = this.d1(p, x, y, z);
      for (i++; i < n && L[i].ch === c; i++) {
        const q = this.d1(L[i], x, y, z);
        if (q < e) {
          e = q;
        }
      }
      const k = p.k;
      if (p.cut) {
        e = -e;
        const h = k - Math.abs(d - e);
        d = Math.max(d, e) + (h > 0 ? (h * h) / (4 * k) : 0);
      } else {
        const h = k - Math.abs(d - e);
        d = Math.min(d, e) - (h > 0 ? (h * h) / (4 * k) : 0);
      }
    }
    return d;
  }

  near(x: number, y: number, z: number, r: number): Part[] {
    x = Math.abs(x);
    return this.P.filter((p) => Math.hypot(p.mx - x, p.my - y, p.mz - z) < p.br + r);
  }

  grad(x: number, y: number, z: number, L: Part[], e = 0.004): Vec {
    const f = (a: number, b: number, c: number) => this.f(x + a * e, y + b * e, z + c * e, L);
    const p = f(1, -1, -1);
    const q = f(-1, -1, 1);
    const r = f(-1, 1, -1);
    const s = f(1, 1, 1);
    const n = [p - q - r + s, -p - q + r + s, -p + q - r + s];
    const l = Math.hypot(...n) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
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
