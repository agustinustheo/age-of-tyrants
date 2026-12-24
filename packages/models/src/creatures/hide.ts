// The painter's palette. base: flank, dark: markings, back: along the spine, belly, limb, face: colours.
// pat: bands | spots | net | saddle | mottle. Called per vertex for the undercoat and then, with cav
// (how hollow the surface is), per texel of the painted skin.
import { col, mix, shade } from '../shape/colour.ts';
import { noise, smooth } from '../shape/noise.ts';
import type { Colour, Painter, Rgb, Tag } from '../shape/types.ts';

const ridged = (x: number, y: number, z: number, p: number): number =>
  Math.pow(1 - Math.abs(2 * noise(x, y, z) - 1), p);

export const hide = (o: HideOptions): Painter => {
  const B = col(o.base);
  const Y = col(o.belly);
  const D = col(o.dark);
  const K = col(o.back || mix(o.base, o.dark, 0.45));
  const L = col(o.limb || shade(o.base, 0.72));
  const F = o.face && col(o.face);
  const fr = o.freq || 9;
  const am = o.amt ?? 0.85;
  const rough = o.mottle ?? 0.5;
  const sz = 1 / (o.size || 1);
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
    let c = mix(B, shade(B, 0.6), smooth(0.35, 0.8, a) * rough);
    c = mix(c, shade(B, 1.5), smooth(0.5, 0.8, b) * 0.3 * rough);
    c = mix(c, K, smooth(0.35, 0.95, ny + (b - 0.5) * 0.5) * 0.85);
    c = mix(
      c,
      Y,
      smooth(0.12, -0.6, ny + (b - 0.5) * 0.45 + (a - 0.5) * 0.3) * (foot ? 0.3 : 0.94),
    );
    if (t === 'neck' || t === 'jaw') {
      c = mix(c, Y, smooth(0.05, -0.45, ny) * 0.6);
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
    c = mix(c, D, q * am * (head ? 0.55 : foot ? 0.55 : 1));
    if (foot) {
      c = mix(c, L, 0.62);
    }
    if (F && head) {
      c = mix(
        c,
        mix(F, shade(F, 0.6), b),
        0.85 * (o.faceAt ? smooth(o.faceAt - 0.08, o.faceAt + 0.08, Z + (b - 0.5) * 0.1) : 1),
      );
    }
    if (fine) {
      // brushwork, kept quiet: a little speckle, soft folds at the joints, then gentle light and shade
      const m = noise(x * 60, y * 60, z * 60);
      const g = noise(x * 95 + 9, y * 95, z * 95);
      c = mix(c, shade(c, 0.62), smooth(0.42, 0.2, m) * 0.3);
      c = mix(c, shade(c, 1.45), smooth(0.62, 0.85, g) * 0.22);
      const h = foot
        ? ridged(x * 3, y * 30, z * 3 + b, 5)
        : t === 'neck' || t === 'tail'
          ? ridged(x * 2, y * 3 + b * 0.6, z * 19 + y * 7, 5)
          : ridged(x * 3, y * 4 + z * 2, z * 13 + y * 7 + b, 6);
      if (!head) {
        c = mix(c, shade(c, 0.55), h * 0.3);
      }
      c =
        cav > 0
          ? mix(c, shade(c, 0.4), Math.min(1, cav * (head && o.FI?.calm ? 0.2 : 0.9)))
          : mix(c, shade(c, 1.5), Math.min(0.7, -cav * 0.8));
      const l = (c[0] + c[1] + c[2]) / 3;
      c = c.map((v) => Math.max(0, l + (v - l) * 1.12) * (1.18 + 0.22 * ny));
    }
    if (o.FI && head) {
      c = o.FI(c, X, Yy, Z, nx, ny, t);
    }
    if (fine && sk.c && sk.cw > 0.01) {
      const h = shade(
        sk.c,
        (0.72 + 0.5 * noise(x * 30, y * 9, z * 30)) *
          (cav > 0 ? 1 - Math.min(0.7, cav * 0.8) : 1 + Math.min(0.4, -cav * 0.5)),
      );
      c = mix(c, h, Math.min(1, sk.cw));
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
