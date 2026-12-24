// Every head is two plain wedges, a skull and a lower jaw, drawn as stations along the muzzle in a frame whose
// origin is the skull joint and +z the nose. up: [z, top, lip, half width], low: [z, lip, chin, half width].
// eye: [y, z, r], nose: [y, z, r], teeth: [first z, count, length]; line: the mouth is shut and only painted on;
// beak: [z, colour]. Lips, nostrils, eye sockets and the inside of the mouth are paint.
import type { Pin, Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import { col, mix, shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { smooth } from '../shape/noise.ts';
import type { Colour, Flag, Joint, Rgb, Tag, Vec } from '../shape/types.ts';
import { DEEP, FLESH } from './colours.ts';
import type { HeadPaint, HideOptions } from './hide.ts';
import type { Frame } from './pieces.ts';
import { eyes, sheet, teeth } from './pieces.ts';

export const at1 = (L: Vec[], z: number, k: number): number => {
  if (z <= L[0][0]) {
    return L[0][k];
  }
  for (let i = 1; i < L.length; i++) {
    if (z <= L[i][0]) {
      const t = (z - L[i - 1][0]) / (L[i][0] - L[i - 1][0]);
      return L[i - 1][k] + (L[i][k] - L[i - 1][k]) * t;
    }
  }
  return L[L.length - 1][k];
};

export const head = (S: Sculpt, N: number, J: number, h: HeadShape, o: HeadColours = {}): Head => {
  if (!S.frame) {
    throw new Error('a head needs a frame');
  }
  const F = { ...S.frame };
  const toModel = (p: Vec): Vec => {
    const old = S.frame;
    S.frame = F;
    const q = S.w(p);
    S.frame = old;
    return q;
  };
  const low = h.line
    ? h.low.map((q) => [
        q[0],
        at1(h.up, q[0], 2) + 0.012,
        q[2],
        Math.max(q[3], at1(h.up, q[0], 3) * 0.86),
      ])
    : h.low;
  const [b0] = h.up;
  const up = [
    [b0[0] - b0[3] * 0.55, b0[1] - (b0[1] - b0[2]) * 0.28, b0[2] - 0.01, b0[3] * 0.78],
    ...h.up,
  ];
  const st = (L: Vec[]): Vec[] => L.map(([z, a, b, w]) => [0, (a + b) / 2, z, w, (a - b) / 2]);
  const W: Frame = Object.assign(toModel, { s: F.s });
  S.def = { rig: N, wa: 1, tag: 'head' };
  S.ell(
    [0, (b0[2] + low[0][2]) / 2 + 0.01, b0[0] - 0.01],
    [b0[3] * 0.8, (b0[2] - low[0][2]) * 0.62 + 0.02, b0[3] * 0.85],
    { k: 0.1 },
  ).chain(st(up), { k: h.k || 0.06, sq: 1, n: 5 });
  if (h.brow) {
    S.chain(
      h.brow.map(([x, y, z, q]) => [x, y, z, q, q * 0.8]),
      { k: h.brow[0][3] * 1.6 },
    );
  }
  h.more?.(S);
  S.soft = !!h.line;
  S.def = h.line ? { rig: N, wa: 1, tag: 'head' } : { rig: J, wa: 1, wb: 1, tag: 'jaw' };
  S.chain(st(low), { k: h.line ? 0.06 : 0.012, sq: 1, n: 5 });
  S.def = {};
  const [ey, ez, er] = h.eye;
  const nz = h.nose;
  const z1 = up[up.length - 1][0];
  const zc = h.corner ?? ez - er;
  const lip = (z: number): number => at1(up, z, 2) - 0.004;
  const dk = col('#140b08');
  const bk = h.beak && { z: h.beak[0], c: col(o.beak || h.beak[1]) };
  const fl = col(FLESH);
  const dp = col(DEEP);
  const colour = (
    c: Rgb,
    X: number,
    Y: number,
    Z: number,
    nx: number,
    ny: number,
    tag: Tag,
  ): Rgb => {
    const x = Math.abs(X) / F.s;
    const y = ((Y - F.y) * F.c + (Z - F.z) * F.q) / F.s;
    const z = ((Z - F.z) * F.c - (Y - F.y) * F.q) / F.s;
    if (bk) {
      c = mix(c, bk.c, smooth(bk.z - 0.02, bk.z + 0.02, z + (y - lip(z)) * 0.25));
    }
    if (
      !h.line &&
      z > zc - 0.03 &&
      x < at1(tag === 'jaw' ? low : up, z, 3) * (tag === 'jaw' ? 0.95 : 0.9) &&
      (tag === 'jaw' ? ny > 0.05 && y > at1(low, z, 1) - 0.022 : ny < -0.4)
    ) {
      return mix(dp, fl, smooth(zc, zc + (z1 - zc) * 0.55, z));
    }
    const side = smooth(0.15, 0.45, Math.abs(nx));
    c = mix(
      c,
      shade(c, 0.2),
      smooth(2.3, 1.1, Math.hypot((y - ey) * 1.25, (z - ez) * 0.85) / er) * 0.85 * side,
    );
    c = mix(
      c,
      dk,
      smooth(1.15, 0.6, Math.hypot((y - nz[0]) * 1.5, z - nz[1]) / nz[2]) * 0.9 * side,
    );
    if (h.line && z > zc) {
      c = mix(
        c,
        dk,
        smooth(0.0095, 0.002, Math.abs(y - ly(z)) / (h.lw || 1)) *
          0.6 *
          smooth(zc, zc + (z1 - zc) * 0.25, z),
      );
    }
    return c;
  };
  // a shut mouth is one skin with a painted line; what lies below the line in front of the corner still swings open
  const ly = (z: number): number => {
    const t = smooth(zc + (z1 - zc) * 0.6, zc, z);
    return lip(z) + t * t * (z1 - zc) * 0.09;
  };
  const pv = W([0, ly(zc), zc]);
  const gape = (m: number): Joint => [A.JAW, ...pv, m * (h.open || 1.2)];
  const loc = (Y: number, Z: number): [number, number] => [
    ((Y - F.y) * F.c + (Z - F.z) * F.q) / F.s,
    ((Z - F.z) * F.c - (Y - F.y) * F.q) / F.s,
  ];
  if (h.line) {
    S.lip = {
      side: (Y, Z) => {
        const [y, z] = loc(Y, Z);
        return y - ly(z);
      },
      open: (Y, Z) => loc(Y, Z)[1] > zc,
      joint: (Y, Z) => {
        const [y, z] = loc(Y, Z);
        const v = y - ly(z);
        const m =
          z > zc ? +(v <= 0) : smooth(zc - (z1 - zc) * 0.5, zc, z) * smooth(0.006, -0.012, v);
        return m > 0.01 ? gape(m) : null;
      },
    };
  }
  // roof and floor of that mouth
  const mouth = (g: Geo, n: Pin): void => {
    const R: Vec[][] = [];
    for (let i = 0; i <= 30; i++) {
      const z = zc + ((z1 + 0.04 - zc) * i) / 30;
      const q = S.ray(W([0, ly(z), z]), [1, 0, 0]);
      if (!q) {
        if (R.length) {
          break;
        }
        continue;
      }
      const x = q[0] * 0.96;
      R.push(
        [-1, -0.5, 0, 0.5, 1].map((k) => {
          const p = W([0, ly(z), z]);
          return [x * k, p[1], p[2]];
        }),
      );
    }
    if (R.length > 6) {
      R.length -= 2;
    }
    if (R.length < 2) {
      return;
    }
    const cv = (i: number, j: number): Rgb =>
      mix(dp, fl, smooth(0, R.length * 0.8, i) * (j === 0 || j === 4 ? 0.15 : 0.5));
    const skins: [number, Pin][] = [
      [0.004, n],
      [-0.004, { ...n, a: gape(1), b: n.a }],
    ];
    for (const [d, pin] of skins) {
      sheet(
        g,
        R.map((r) => r.map((p) => [p[0], p[1] + d, p[2]])),
        () => ({ m: M.PLAIN, cv, ...pin }),
      );
    }
  };
  return {
    W,
    paint: Object.assign(colour, { calm: !!h.line }),
    jaw: [0, (low[0][1] + low[0][2]) / 2 + 0.02, low[0][0]],
    deco(g: Geo, n: Pin, j: Pin): void {
      eyes(g, S, W, [ey, ez], er, n, o.eye || h.eyeC);
      if (h.line) {
        mouth(g, n);
      }
      if (!h.teeth) {
        return;
      }
      const [z0, cnt, len, wide] = h.teeth;
      const row = (L: Vec[], k: number, d: number): Vec[] => {
        const e = L[L.length - 1];
        const p = L.filter((q) => q[0] > z0 + 0.03 && q !== e).map((q) => [
          q[3] * 0.84,
          q[k] + d,
          q[0],
        ]);
        return [
          [at1(L, z0, 3) * 0.84, at1(L, z0, k) + d, z0],
          ...p,
          [e[3] * 0.74, e[k] + d, e[0]],
          [e[3] * 0.22, e[k] + d, e[0] + Math.min(e[3], Math.abs(e[1] - e[2]) / 2) * 0.62],
        ];
      };
      const rr = wide || len * 0.24;
      teeth(g, W, row(up, 2, 0.008), cnt, len, -1, rr, n);
      teeth(g, W, row(low, 1, -0.008), cnt - 1, len * 0.8, 1, rr * 0.9, j);
    },
  };
};

/** Colours that are not part of the shape. */
interface HeadColours extends Partial<HideOptions> {
  beak?: Colour;
  eye?: Colour;
}
export interface HeadShape {
  /** Skull: [z, top, lip, half width]. */
  up: Vec[];
  /** Lower jaw: [z, lip, chin, half width]. */
  low: Vec[];
  brow?: Vec[] | null;
  /** Anything else that grows on it. */
  more?: (S: Sculpt) => unknown;
  /** [y, z, r] */
  eye: Vec;
  nose: Vec;
  eyeC?: Colour;
  /** [first z, count, length, width] */
  teeth?: Vec;
  beak?: [z: number, colour: Colour];
  /** The mouth is shut and only painted on; how thick that line is. */
  line?: Flag;
  lw?: number;
  /** Where the corner of the mouth lies, and how far it opens. */
  corner?: number;
  open?: number;
  k?: number;
  dome?: Flag;
}
export interface Head {
  W: Frame;
  paint: HeadPaint;
  /** The joint of the jaw, in the head's frame. */
  jaw: Vec;
  /** Eyes and teeth, held by the skull and by the jaw. */
  deco: (g: Geo, skull: Pin, jaw: Pin) => void;
}
