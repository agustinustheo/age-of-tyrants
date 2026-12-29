// The painter's palette. base: flank, dark: markings, back: along the spine, belly, limb, face: colours.
// pat: bands | spots | net | saddle | mottle. Called per vertex for the undercoat and then, with cav
// (how hollow the surface is), per texel of the painted skin.
import { col, mix, shade } from '../shape/colour.ts';
import { noise, smooth } from '../shape/noise.ts';
import type { Colour, Painter, Rgb, Tag } from '../shape/types.ts';

const ridged = (x: number, y: number, z: number, p: number): number => {
  const v = 1 - Math.abs(2 * noise(x, y, z) - 1);
  if (p === 1) return v;
  const v2 = v * v;
  return p === 5 ? v2 * v2 * v : v2 * v2 * v2;
};

export const hide = (o: HideOptions): Painter => {
  const B = col(o.base);
  const Y = col(o.belly);
  const D = col(o.dark);
  const K = col(o.back || mix(o.base, o.dark, 0.45));
  const L = col(o.limb || shade(o.base, 0.72));
  const F = o.face && col(o.face);
  const B6 = shade(B, 0.6);
  const B15 = shade(B, 1.5);
  const F6 = F && shade(F, 0.6);
  const fr = o.freq || 9;
  const am = o.amt ?? 0.85;
  const rough = o.mottle ?? 0.5;
  const sz = 1 / (o.size || 1);
  const out: Rgb = [0, 0, 0];
  return (X, Yy, Z, nx, ny, _nz, sk, _ao, cav) => {
    const x = X * sz;
    const y = Yy * sz;
    const z = Z * sz;
    const a = noise(x * 2.6 + 7, y * 2.6, z * 2.6);
    const b = noise(x * 8, y * 8 + 3, z * 8);
    const f = noise(x * 23, y * 23, z * 23 + 5);
    const t = sk.tag;
    const head = t === 'head' || t === 'jaw';
    const foot = t === 'foot';
    const fine = cav !== undefined;
    const up = smooth(-0.5, 0.15, ny + (b - 0.5) * 0.5);
    // broad washes: dark back, warm flank, pale underside
    let m = smooth(0.35, 0.8, a) * rough;
    let r = B[0] + (B6[0] - B[0]) * m;
    let g = B[1] + (B6[1] - B[1]) * m;
    let bl = B[2] + (B6[2] - B[2]) * m;
    m = smooth(0.5, 0.8, b) * 0.3 * rough;
    r += (B15[0] - r) * m;
    g += (B15[1] - g) * m;
    bl += (B15[2] - bl) * m;
    m = smooth(0.35, 0.95, ny + (b - 0.5) * 0.5) * 0.85;
    r += (K[0] - r) * m;
    g += (K[1] - g) * m;
    bl += (K[2] - bl) * m;
    m = smooth(0.12, -0.6, ny + (b - 0.5) * 0.45 + (a - 0.5) * 0.3) * (foot ? 0.3 : 0.94);
    r += (Y[0] - r) * m;
    g += (Y[1] - g) * m;
    bl += (Y[2] - bl) * m;
    if (t === 'neck' || t === 'jaw') {
      m = smooth(0.05, -0.45, ny) * 0.6;
      r += (Y[0] - r) * m;
      g += (Y[1] - g) * m;
      bl += (Y[2] - bl) * m;
    }
    // markings with ragged edges
    let q = 0;
    const rag = (b - 0.5) * 0.55 + (f - 0.5) * (fine ? 0.3 : 0.15);
    if (o.pat === 'bands') {
      const w = foot
        ? Math.sin(y * fr * 4 + b * 3)
        : Math.sin(z * fr * 1.35 + a * 4 + x * 2 - y * 3);
      q = smooth(0.1, 0.36, w + rag * 0.8 - 1.1 * smooth(0.45, -0.35, ny)) * up;
    } else if (o.pat === 'spots') {
      q = smooth(0.55, 0.63, noise(x * fr, y * fr + 9, z * fr) + rag * 0.16) * up;
    } else if (o.pat === 'net') {
      const w = ridged(x * fr * 0.6 + 2, y * fr * 0.6, z * fr * 0.6, 1);
      q = (1 - smooth(0.62, 0.82, w + rag * 0.3)) * up * 0.8;
    } else if (o.pat === 'saddle') {
      q = smooth(0.0, 0.55, ny + rag * 0.9);
    } else {
      q = smooth(0.5, 0.8, b + rag * 0.3) * 0.7 * up;
    }
    m = q * am * (head ? 0.55 : foot ? 0.55 : 1);
    r += (D[0] - r) * m;
    g += (D[1] - g) * m;
    bl += (D[2] - bl) * m;
    if (foot) {
      r += (L[0] - r) * 0.62;
      g += (L[1] - g) * 0.62;
      bl += (L[2] - bl) * 0.62;
    }
    if (F && F6 && head) {
      m = 0.85 * (o.faceAt ? smooth(o.faceAt - 0.08, o.faceAt + 0.08, Z + (b - 0.5) * 0.1) : 1);
      r += (F[0] + (F6[0] - F[0]) * b - r) * m;
      g += (F[1] + (F6[1] - F[1]) * b - g) * m;
      bl += (F[2] + (F6[2] - F[2]) * b - bl) * m;
    }
    if (fine) {
      // brushwork, kept quiet: a little speckle, soft folds at the joints, then gentle light and shade
      const f1 = 1 - smooth(0.42, 0.2, noise(x * 60, y * 60, z * 60)) * 0.114;
      r *= f1;
      g *= f1;
      bl *= f1;
      let s = smooth(0.62, 0.85, noise(x * 95 + 9, y * 95, z * 95)) * 0.22;
      r += (Math.min(1, r * 1.45) - r) * s;
      g += (Math.min(1, g * 1.45) - g) * s;
      bl += (Math.min(1, bl * 1.45) - bl) * s;
      if (!head) {
        const h = foot
          ? ridged(x * 3, y * 30, z * 3 + b, 5)
          : t === 'neck' || t === 'tail'
            ? ridged(x * 2, y * 3 + b * 0.6, z * 19 + y * 7, 5)
            : ridged(x * 3, y * 4 + z * 2, z * 13 + y * 7 + b, 6);
        const f3 = 1 - h * 0.135;
        r *= f3;
        g *= f3;
        bl *= f3;
      }
      if (cav > 0) {
        const f4 = 1 - Math.min(1, cav * (head && o.FI?.calm ? 0.2 : 0.9)) * 0.6;
        r *= f4;
        g *= f4;
        bl *= f4;
      } else {
        s = Math.min(0.7, -cav * 0.8);
        r += (Math.min(1, r * 1.5) - r) * s;
        g += (Math.min(1, g * 1.5) - g) * s;
        bl += (Math.min(1, bl * 1.5) - bl) * s;
      }
      const l = (r + g + bl) / 3;
      const lit = 1.18 + 0.22 * ny;
      r = Math.max(0, l + (r - l) * 1.12) * lit;
      g = Math.max(0, l + (g - l) * 1.12) * lit;
      bl = Math.max(0, l + (bl - l) * 1.12) * lit;
    }
    out[0] = r;
    out[1] = g;
    out[2] = bl;
    const c = o.FI && head ? o.FI(out, X, Yy, Z, nx, ny, t) : out;
    if (fine && sk.c && sk.cw > 0.01) {
      const k =
        (0.72 + 0.5 * noise(x * 30, y * 9, z * 30)) *
        (cav > 0 ? 1 - Math.min(0.7, cav * 0.8) : 1 + Math.min(0.4, -cav * 0.5));
      const w = sk.cw < 1 ? sk.cw : 1;
      const sc = sk.c;
      c[0] += (Math.min(1, sc[0] * k) - c[0]) * w;
      c[1] += (Math.min(1, sc[1] * k) - c[1]) * w;
      c[2] += (Math.min(1, sc[2] * k) - c[2]) * w;
    }
    return c;
  };
};

/** Colours a head on top of the hide: the mouth, the eye sockets, the nostrils and the beak. */
export interface HeadPaint {
  (c: Rgb, X: number, Y: number, Z: number, nx: number, ny: number, tag: Tag): Rgb;
  /** Little shading, for a shut mouth. */
  calm: boolean;
}
export interface HideOptions {
  base: Colour;
  belly: Colour;
  dark: Colour;
  back?: Colour;
  limb?: Colour;
  face?: Colour;
  /** Where the coloured face begins. */
  faceAt?: number;
  /** Markings: how many and how strong. */
  pat?: 'bands' | 'spots' | 'net' | 'saddle' | 'mottle';
  freq?: number;
  amt?: number;
  /** How uneven the ground colour is. */
  mottle?: number;
  size?: number;
  FI?: HeadPaint;
}
