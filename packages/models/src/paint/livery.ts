// The painted sheet every human wears. Bodies are simple tubes; faces, folds, mail, plate, belts and
// heraldry are painted here once and wrapped around them. Alpha marks what takes the player's colour.
import { srgbEnc } from '../shape/colour.ts';
import { noise, smooth } from '../shape/noise.ts';
import type { Rgb } from '../shape/types.ts';
import type { Cell, Picture } from './sheet.ts';
import { CELLS, COLS, N, ROWS } from './sheet.ts';

const L_CACHE: Record<string, Rgb> = {};
const L = (h: string): Rgb =>
  (L_CACHE[h] ||= (() => {
    const n = parseInt(h.slice(1), 16);
    const f = (v: number): number =>
      (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    return [f(n >> 16), f((n >> 8) & 255), f(n & 255)];
  })());

const mx = (a: Rgb, b: Rgb, t: number): Rgb =>
  t <= 0
    ? a
    : t >= 1
      ? b
      : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const sh = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];

const abs = Math.abs;

const sin = Math.sin;

const hyp = (a: number, b: number): number => Math.sqrt(a * a + b * b);

const bump = (d: number, w: number): number => Math.exp(-(d * d) / (w * w));

const dab = (u: number, v: number, a: number, b: number, r: number, q = r): number => {
  const du = (u - a) / r;
  const dv = (v - b) / q;
  const d2 = du * du + dv * dv;
  return d2 >= 1.3225 ? 0 : smooth(1.15, 0.75, Math.sqrt(d2));
}; // soft line, soft dot

const grey = (k: number): Rgb => [k, k, k];

const SK = L('#c98f66');

const SKD = L('#7a4428');

const SKL = L('#ecbd92');

const HAIR = L('#3b2415');

const GOLDC = L('#d9a640');

const LEA = L('#6a4326');

const INK = L('#1a1009');

const CREAM = L('#efe4c6');

const BONEC = L('#ddd2b0');

// cloth folds: soft light and dark ridges that wander
const fold = (u: number, v: number, f: number, w = 1): number => {
  const a = sin(u * f + noise(u * 7, v * 3, 3) * 5 * w + v * 1.5);
  const b = sin(u * f * 1.9 + noise(u * 9, v * 5, 8) * 6 * w - v * 2);
  return 0.78 + 0.24 * a + 0.1 * b;
};

const weave = (u: number, v: number): number => 0.94 + 0.12 * noise(u * 150, v * 150, 1);

const round = (u: number): number =>
  0.72 + 0.34 * Math.pow(0.5 + 0.5 * Math.cos((u - 0.5) * 6.2832), 0.8); // darker towards the sides and back

const rivet = (u: number, v: number, nu: number, v0: number, r = 0.012): [number, number] => {
  const x = ((u * nu) % 1) - 0.5;
  return [dab(x / nu, v, 0, v0, r, r * 1.3), dab(x / nu, v, -r * 0.3, v0 + r * 0.4, r * 0.45)];
};

function face(
  u: number,
  v: number,
  o: { hair?: Rgb; beard?: Rgb; woman?: boolean } = {},
): number[] {
  const x = u - 0.5;
  const ax = abs(x);
  const n = noise(u * 26, v * 26, 2);
  const m = noise(u * 60, v * 14, 5);
  let c = mx(SK, SKD, smooth(0.12, 0.3, ax) * 0.45);
  c = mx(c, SKL, bump(ax, 0.06) * smooth(0.3, 0.5, v) * 0.35);
  c = mx(c, sh(SK, 1.12), n * 0.3);
  c = mx(c, SKD, smooth(0.2, 0.06, v) * 0.75);
  c = mx(c, L('#b9553c'), dab(ax, v, 0.085, 0.4, 0.05, 0.07) * 0.4); // neck shadow, cheeks
  c = mx(c, SKD, dab(ax, v, 0.066, 0.56, 0.055, 0.07) * 0.75);
  c = mx(c, SKL, bump(x, 0.014) * smooth(0.4, 0.46, v) * smooth(0.66, 0.58, v) * 0.8);
  c = mx(c, SKD, bump(ax - 0.026, 0.012) * smooth(0.38, 0.42, v) * smooth(0.56, 0.48, v) * 0.7);
  c = mx(c, SKD, dab(ax, v, 0.012, 0.395, 0.022, 0.02) * 0.8); // sockets, nose
  c = mx(c, L('#f3ead8'), dab(ax, v, 0.066, 0.55, 0.03, 0.026));
  c = mx(c, L('#2a1a10'), dab(ax, v, 0.062, 0.552, 0.014, 0.026));
  c = mx(c, INK, bump(v - 0.58, 0.014) * smooth(0.036, 0.03, abs(ax - 0.066)) * 0.95); // eyes
  c = mx(
    c,
    o.hair || HAIR,
    bump(v - 0.635 + abs(ax - 0.06) * 0.5, o.woman ? 0.013 : 0.02) *
      smooth(0.048, 0.036, abs(ax - 0.064)),
  );
  c = o.woman
    ? mx(c, L('#a8483a'), bump(v - 0.3 - ax * 0.1, 0.02) * smooth(0.046, 0.034, ax))
    : mx(c, L('#7a2f24'), bump(v - 0.3 - ax * 0.15, 0.014) * smooth(0.052, 0.04, ax));
  c = mx(c, SKL, dab(x, v, 0, 0.225, 0.03, 0.03) * 0.3); // brows, mouth, chin
  c = mx(c, SKD, dab(ax, v, 0.25, 0.5, 0.035, 0.1) * 0.6);
  c = mx(c, SKL, dab(ax, v, 0.24, 0.5, 0.018, 0.06) * 0.5); // ears
  if (o.beard) {
    const b =
      smooth(0.47, 0.4, v - bump(ax - 0.17, 0.06) * 0.12 + m * 0.05) *
      smooth(0.24, 0.2, ax) *
      (1 - smooth(0.035, 0.025, ax) * smooth(0.285, 0.3, v) * smooth(0.33, 0.315, v));
    c = mx(c, sh(o.beard, 0.55 + 0.9 * m), b);
  } else if (!o.woman) {
    c = mx(c, SKD, smooth(0.4, 0.3, v) * smooth(0.22, 0.16, ax) * m * 0.35);
  }
  const hl = 0.79 - smooth(0.13, 0.26, ax) * 0.62 + (m - 0.5) * 0.08;
  c = mx(
    c,
    sh(o.hair || HAIR, 0.5 + 1.2 * m),
    smooth(hl - 0.02, hl + 0.02, v) * (v < 0.17 ? 0 : 1),
  );
  return [...c, 0];
}

const plateBase = (u: number, v: number): number => {
  const x = u - 0.5;
  return (
    0.56 +
    0.5 * bump(x + 0.07, 0.06) +
    0.3 * bump(abs(x) - 0.3, 0.05) +
    0.12 * noise(u * 9, v * 9, 4) -
    0.1 * noise(u * 70, v * 20, 2) * smooth(0.5, 0.8, noise(u * 5, v * 5, 9))
  );
};

const mail = (u: number, v: number, f = 46): number => {
  const r = Math.floor(v * f * 0.8);
  const x = ((u * f + (r % 2) * 0.5) % 1) - 0.5;
  const y = ((v * f * 0.8) % 1) - 0.5;
  const d = hyp(x, y);
  return 0.3 + 0.62 * smooth(0.2, 0.32, d) * smooth(0.52, 0.42, d) + 0.2 * smooth(-0.3, 0.4, y);
};

const cross = (x: number, y: number, a: number, b: number): number =>
  Math.max(
    smooth(b + 0.006, b, abs(x)) * smooth(a + 0.006, a, abs(y)),
    smooth(b + 0.006, b, abs(y)) * smooth(a * 0.8 + 0.006, a * 0.8, abs(x)),
  );

const PAINT: Record<Cell, (u: number, v: number) => number[]> = {
  face: (u, v) => face(u, v),
  beard: (u, v) => face(u, v, { beard: HAIR }),
  elder: (u, v) => face(u, v, { beard: L('#cfc8b8'), hair: L('#b5ad9c') }),
  skull: (u, v) => {
    const x = u - 0.5;
    const ax = abs(x);
    const n = noise(u * 22, v * 22, 3);
    let c = mx(BONEC, L('#8d7c58'), n * 0.5 + smooth(0.12, 0.4, ax) * 0.4);
    c = mx(c, INK, dab(ax, v, 0.07, 0.55, 0.05, 0.08));
    c = mx(c, L('#7dff6a'), dab(ax, v, 0.068, 0.55, 0.018, 0.026));
    c = mx(c, INK, dab(ax, v, 0.012, 0.4, 0.018, 0.045));
    const t = smooth(0.33, 0.31, v) * smooth(0.19, 0.21, v) * smooth(0.12, 0.1, ax);
    c = mx(c, INK, t * (0.35 + 0.65 * smooth(0.25, 0.4, abs(((u * 34) % 1) - 0.5))));
    c = mx(c, INK, bump(v - 0.26, 0.012) * smooth(0.13, 0.11, ax));
    c = mx(c, L('#5c4a2c'), dab(ax, v, 0.15, 0.4, 0.035, 0.07) * 0.7);
    return [...c, 0];
  },
  hood: (u, v) => {
    const x = u - 0.5;
    const k = fold(u, v, 26) * weave(u, v) * round(u);
    const e = hyp(x / 0.125, (v - 0.6) / 0.22);
    let c = grey(k * (1 + 0.3 * bump(e - 1.12, 0.09)));
    let m = 1;
    if (e < 1.05) {
      const f = face(u, 0.12 + (v - 0.4) * 1.75);
      const q = 1 - smooth(0.6, 0.78, v) * 0.6;
      c = mx(grey(k * 0.5), mx(INK, f, q), smooth(1.04, 0.92, e));
      m = smooth(0.95, 1.05, e);
    }
    c = mx(c, grey(0.25), bump(v - 0.2, 0.02) * 0.5);
    return [...c, m];
  },
  tunic: (u, v) => {
    const x = u - 0.5;
    const ax = abs(x);
    const k =
      (0.8 +
        0.2 * fold(u, v, 30) * 1.1 -
        smooth(0.35, 0.0, v) * 0.22 * sin(u * 60 + noise(u * 8, v * 4, 1) * 6)) *
      weave(u, v) *
      round(u);
    const neck = hyp(x / 0.1, (v - 1) / 0.3);
    let c = grey(
      k *
        (1 + 0.16 * bump(ax - 0.1, 0.05) * bump(v - 0.6, 0.12)) *
        (1 - 0.35 * dab(ax, v, 0.25, 0.62, 0.05, 0.2)),
    );
    let m = 1;
    const tr = smooth(1.28, 1.2, neck) * smooth(0.92, 1, neck);
    c = mx(c, sh(CREAM, 0.7 + 0.3 * k), tr);
    m *= 1 - tr;
    if (neck < 1) {
      c = mx(SK, SKD, smooth(0.4, 1, neck) * 0.6);
      m = 0;
    }
    const lace =
      smooth(0.012, 0.008, abs(ax - 0.5 * ((v * 22) % 1) * 0.04)) *
      smooth(0.4, 0.42, v) *
      smooth(0.72, 0.7, v);
    c = mx(c, CREAM, lace * 0.8);
    m *= 1 - lace * 0.8;
    return [...c, m];
  },
  skirt: (u, v) => {
    const k = fold(u, v, 44) * weave(u, v) * (0.72 + 0.3 * v) * (0.85 + 0.15 * round(u));
    const h = smooth(0.13, 0.115, v) * smooth(0.045, 0.06, v);
    return [...mx(grey(k), sh(CREAM, 0.6 + 0.4 * k), h), 1 - h];
  },
  mail: (u, v) => {
    const x = abs(u - 0.5);
    const b = Math.min(x, abs(u - (u < 0.5 ? 0 : 1)));
    const k = mail(u, v) * round(u) * 1.15;
    const t = smooth(0.128, 0.122, b - (1 - v) * 0.02) * smooth(0.9, 0.88, v);
    let c = grey(k);
    let m = 0;
    if (t > 0) {
      const e = smooth(0.018, 0.012, abs(b - (1 - v) * 0.02 - 0.112));
      const f = (0.75 + 0.3 * fold(u, v, 22)) * weave(u, v);
      const q = x < 0.2 ? cross(u - 0.5, (v - 0.55) * 0.45, 0.068, 0.015) : 0;
      c = mx(c, mx(grey(f), sh(CREAM, f), Math.max(e, q)), t);
      m = t * (1 - Math.max(e, q));
    }
    return [...sh(c, 1 - 0.4 * smooth(0.9, 1, v)), m];
  },
  plate: (u, v) => {
    const x = u - 0.5;
    const ax = abs(x);
    const chest = 0.5 - ax * 0.5;
    let k =
      plateBase(u, v) +
      0.4 * bump(ax - 0.075, 0.045) * bump(v - 0.64, 0.1) -
      0.4 * bump(v - chest + 0.02, 0.018) * smooth(0.24, 0.2, ax) -
      0.28 * smooth(0.25, 0.5, ax);
    for (const y of [0.1, 0.2, 0.3]) {
      k -= 0.42 * bump(v - y - ax * 0.1, 0.011);
      k += 0.25 * bump(v - y - 0.022 - ax * 0.1, 0.012);
    }
    k +=
      0.3 * bump(x, 0.008) * smooth(0.4, 0.5, v) -
      0.5 * bump(v - 0.87 + bump(x, 0.1) * 0.06, 0.014);
    let c = grey(Math.max(0.08, k));
    let m = 0;
    const [r, s] = rivet(u, v, 18, 0.9);
    c = mx(c, GOLDC, r);
    c = mx(c, CREAM, s);
    const d = x * 0.85 + (v - 0.56) * 0.42;
    const st =
      smooth(0.05, 0.044, abs(d)) *
      smooth(0.36, 0.38, v) *
      smooth(0.84, 0.82, v) *
      smooth(0.24, 0.22, ax);
    c = mx(c, grey(0.85 * weave(u, v) * (0.9 + 0.2 * bump(d, 0.02))), st);
    m = st;
    const e = smooth(0.058, 0.052, abs(d)) - smooth(0.048, 0.042, abs(d));
    c = mx(
      c,
      sh(LEA, 0.5),
      e * smooth(0.36, 0.38, v) * smooth(0.84, 0.82, v) * smooth(0.24, 0.22, ax),
    );
    return [...c, m];
  },
  jerkin: (u, v) => {
    const x = u - 0.5;
    const ax = abs(x);
    const n = noise(u * 30, v * 30, 4);
    const k =
      (0.62 + 0.5 * n) * round(u) * (0.85 + 0.25 * bump(ax - 0.1, 0.06) * bump(v - 0.62, 0.14));
    let c = sh(L('#9a6a3e'), k * 1.1);
    for (const a of [0.13, 0.3]) {
      c = mx(c, INK, bump(ax - a, 0.006) * 0.7);
      c = mx(
        c,
        CREAM,
        bump(ax - a - 0.014, 0.004) * smooth(0.2, 0.3, abs(((v * 26) % 1) - 0.5)) * 0.7,
      );
    }
    c = mx(c, INK, smooth(0.018, 0.012, ax) * smooth(0.1, 0.12, v) * smooth(0.86, 0.84, v));
    const z = (v * 9) % 1;
    c = mx(
      c,
      CREAM,
      smooth(0.01, 0.005, abs(ax - abs(z - 0.5) * 0.08)) *
        smooth(0.12, 0.14, v) *
        smooth(0.82, 0.8, v) *
        smooth(0.05, 0.045, ax),
    );
    const [r, s] = rivet(u, v, 14, 0.94, 0.014);
    c = mx(c, L('#b8bcc0'), r);
    c = mx(c, CREAM, s);
    return [...c, 0];
  },
  robe: (u, v) => {
    const ax = abs(u - 0.5);
    const k = fold(u, v, 30, 0.7) * weave(u, v) * round(u) * 1.08;
    const b = smooth(0.05, 0.045, ax);
    const e = smooth(0.058, 0.052, ax) - b;
    const g = Math.max(smooth(0.035, 0.03, abs(v - 0.93)), 0);
    let c = grey(k);
    c = mx(c, sh(L('#9b3a28'), 0.7 + 0.4 * k), b);
    c = mx(
      c,
      GOLDC,
      Math.max(e, g, b * smooth(0.02, 0.012, hyp(ax, (((v * 7) % 1) - 0.5) * 0.14))),
    );
    return [...c, 0];
  },
  fur: (u, v) => {
    const n = noise(u * 60 + v * 6, v * 13, 2);
    const m = noise(u * 34 - v * 5, v * 8, 7);
    const k = (0.35 + 0.95 * n * 0.6 + 0.5 * m * 0.6) * round(u);
    let c = sh(L('#9b8465'), k * 1.35);
    c = mx(c, CREAM, smooth(0.62, 0.85, n) * 0.5);
    const x = abs((u - 0.5) * 0.8 + (v - 0.5) * 0.35);
    const s = smooth(0.04, 0.034, x);
    c = mx(c, sh(LEA, 0.8 + 0.3 * m), s);
    c = mx(c, GOLDC, s * dab(u, v, 0.5, 0.5, 0.035, 0.05));
    return [...c, 0];
  },
  lamellar: (u, v) => {
    const f = 9;
    const y = (v * f) % 1;
    const r = Math.floor(v * f);
    const x = (u * 34 + (r % 2) * 0.5) % 1;
    const k =
      (0.55 + 0.5 * y) * round(u) * (0.75 + 0.35 * smooth(0.0, 0.2, x) * smooth(1, 0.8, x)) -
      0.4 * smooth(0.12, 0, y);
    let c = grey(Math.max(0.05, k * 1.15));
    const cord =
      smooth(0.25, 0.35, y) * smooth(0.62, 0.52, y) * smooth(0.3, 0.36, x) * smooth(0.7, 0.64, x);
    c = mx(c, grey(0.9), cord);
    const m = cord;
    return [...c, m];
  },
  cloth: (u, v) => {
    const k = fold(u, v, 24) * weave(u, v);
    const h = smooth(0.05, 0.04, v) * smooth(0.012, 0.02, v);
    return [...mx(grey(k), sh(GOLDC, 0.7 + 0.3 * k), h), 1 - h];
  },
  sleeve: (u, v) => {
    const k =
      (0.76 + 0.24 * sin(v * 34 + sin(u * 6.28) * 2.2 + noise(u * 5, v * 5, 1) * 5)) *
      weave(u, v) *
      (0.85 + 0.2 * sin(u * 6.28));
    const h = smooth(0.13, 0.115, v) * smooth(0.03, 0.04, v);
    return [...mx(grey(k), sh(CREAM, k), h), 1 - h];
  },
  bare: (u, v) => {
    const n = noise(u * 14, v * 14, 2);
    let c = mx(SK, SKD, 0.15 + 0.5 * n * 0.6 + 0.25 * sin(u * 6.28));
    c = mx(c, SKL, bump(v - 0.68, 0.1) * 0.35);
    const s = smooth(0.72, 0.76, v + n * 0.03);
    const b = smooth(0.3, 0.28, v) * smooth(0.06, 0.08, v);
    const k = (0.8 + 0.3 * sin(v * 60 + sin(u * 6.28) * 2)) * weave(u, v);
    c = mx(c, sh(LEA, 0.75 + 0.5 * n), b);
    c = mx(c, INK, b * smooth(0.2, 0.35, abs(((v * 26) % 1) - 0.5)) * 0.5);
    c = mx(c, grey(k), s);
    return [...c, s];
  },
  plateArm: (u, v) => {
    let k =
      0.55 + 0.45 * bump(u - 0.35, 0.1) + 0.15 * noise(u * 9, v * 9, 4) - 0.15 * sin(u * 6.28);
    for (const y of [0.9, 0.8, 0.56, 0.44, 0.2, 0.13]) {
      k -= 0.4 * bump(v - y, 0.012);
      k += 0.22 * bump(v - y - 0.025, 0.014);
    }
    const c = grey(Math.max(0.08, k));
    const [r] = rivet(u, v, 5, 0.5, 0.03);
    return [...mx(c, GOLDC, r), 0];
  },
  mailArm: (u, v) => {
    const c = grey(mail(u, v, 22) * 1.1 * (0.85 + 0.2 * sin(u * 6.28)));
    const b = smooth(0.26, 0.24, v);
    return [...mx(c, sh(LEA, 0.7 + 0.5 * noise(u * 20, v * 20, 1)), b), 0];
  },
  hose: (u, v) => {
    const k =
      (0.75 + 0.2 * sin(v * 24 + noise(u * 6, v * 4, 2) * 7) + 0.1 * noise(u * 60, v * 60, 1)) *
      (0.82 + 0.24 * Math.cos((u - 0.5) * 6.28));
    return [...grey(k), 0];
  },
  boot: (u, v) => {
    const n = noise(u * 22, v * 22, 6);
    const x = abs(u - 0.5);
    let c = sh(L('#8a5c36'), (0.6 + 0.55 * n) * (0.8 + 0.3 * Math.cos((u - 0.5) * 6.28)));
    c = mx(c, sh(L('#b98a58'), 0.8 + 0.4 * n), smooth(0.86, 0.88, v));
    c = mx(c, INK, bump(v - 0.855, 0.012) * 0.8);
    c = mx(
      c,
      INK,
      smooth(0.2, 0.32, abs(((v * 9 + x * 1.6) % 1) - 0.5)) *
        smooth(0.16, 0.13, x) *
        smooth(0.84, 0.82, v) *
        0.55,
    );
    c = mx(c, INK, smooth(0.06, 0.03, v));
    return [...c, 0];
  },
  greave: (u, v) => {
    const x = u - 0.5;
    let k =
      0.5 +
      0.5 * bump(x + 0.05, 0.05) +
      0.3 * bump(abs(x) - 0.27, 0.05) +
      0.1 * noise(u * 9, v * 9, 1);
    for (const y of [0.93, 0.78, 0.1]) {
      k -= 0.4 * bump(v - y, 0.015);
      k += 0.2 * bump(v - y - 0.03, 0.016);
    }
    return [...grey(Math.max(0.08, k)), 0];
  },
  dome: (u, v) => {
    const x = u - 0.5;
    let k =
      0.5 +
      0.75 * bump(x + 0.1, 0.07) * bump(v - 0.5, 0.3) +
      0.25 * bump(abs(x) - 0.32, 0.06) +
      0.15 * v +
      0.12 * noise(u * 10, v * 10, 5);
    const b = smooth(0.24, 0.22, v);
    k = k * (1 - b * 0.25) - 0.5 * bump(v - 0.235, 0.014) + 0.2 * bump(v - 0.05, 0.03);
    let c = grey(Math.max(0.08, k));
    const [r, s] = rivet(u, v, 16, 0.13, 0.012);
    c = mx(c, GOLDC, r);
    c = mx(c, CREAM, s);
    c = mx(c, grey(k * 1.3), bump(x, 0.018) * smooth(0.24, 0.26, v) * 0.8);
    return [...c, 0];
  },
  greatHelm: (u, v) => {
    const x = u - 0.5;
    const ax = abs(x);
    let k =
      0.5 + 0.5 * bump(x + 0.1, 0.05) + 0.25 * bump(ax - 0.3, 0.05) + 0.14 * noise(u * 9, v * 9, 7);
    k -= 0.45 * bump(v - 0.8, 0.012) + 0.4 * bump(v - 0.06, 0.014);
    k += 0.2 * bump(v - 0.825, 0.014);
    let c = grey(Math.max(0.08, k));
    c = mx(c, GOLDC, smooth(0.02, 0.015, ax) * smooth(0.1, 0.12, v) * smooth(0.8, 0.78, v));
    c = mx(c, GOLDC, smooth(0.045, 0.038, abs(v - 0.575)) * smooth(0.2, 0.19, ax));
    c = mx(
      c,
      L('#050404'),
      smooth(0.024, 0.018, abs(v - 0.575)) * smooth(0.17, 0.16, ax) * smooth(0.01, 0.016, ax),
    );
    const hx = ((ax * 28) % 1) - 0.5;
    const hy = ((v * 14) % 1) - 0.5;
    c = mx(
      c,
      L('#050404'),
      smooth(0.32, 0.24, hyp(hx, hy)) *
        smooth(0.14, 0.16, v) *
        smooth(0.42, 0.4, v) *
        smooth(0.035, 0.04, ax) *
        smooth(0.15, 0.14, ax),
    );
    const [r] = rivet(u, v, 16, 0.86, 0.012);
    return [...mx(c, GOLDC, r), 0];
  },
  kabuto: (u, v) => {
    const x = u - 0.5;
    const z = (u * 18) % 1;
    const k =
      (0.5 + 0.5 * smooth(0.0, 0.3, z) * smooth(1, 0.6, z)) * (0.75 + 0.5 * bump(x + 0.1, 0.09)) +
      0.1 * noise(u * 9, v * 9, 1);
    let c = grey(k);
    c = mx(c, GOLDC, smooth(0.13, 0.115, v));
    c = mx(c, INK, bump(v - 0.13, 0.012));
    const [r] = rivet(u, v, 18, 0.4, 0.01);
    return [...mx(c, GOLDC, r), 0];
  },
  straw: (u, v) => {
    const k =
      0.62 +
      0.22 * sin(u * 6.2832 * 26 + sin(v * 60) * 0.8) +
      0.2 * sin(v * 70) * 0.6 +
      0.25 * noise(u * 60, v * 10, 1);
    let c = sh(L('#d8b565'), k * 1.05);
    c = mx(c, L('#7c5a26'), bump(v - 0.1, 0.02) * 0.6 + bump(v - 0.68, 0.012));
    const b = smooth(0.76, 0.74, v) * smooth(0.66, 0.68, v);
    return [...mx(c, grey(0.8), b), b];
  },
  kite: (u, v) => {
    const x = u - 0.5;
    const n = noise(u * 40, v * 12, 3);
    const k = (0.78 + 0.22 * n) * (1.12 - 1.1 * x * x * 2 - 0.2 * (1 - v));
    const w = 0.5 * Math.min(1, Math.pow(Math.max(0, v) / 0.62, 0.62));
    const d = Math.min(w - abs(x), 1 - v);
    const e = smooth(0.05, 0.042, d);
    const q = cross(x, (v - 0.62) * 1.1, 0.34, 0.05);
    let c = mx(grey(k), sh(CREAM, k), q);
    let m = 1 - q;
    c = mx(c, sh(CREAM, k * 0.5), q * smooth(0.7, 0.85, n) * 0.6);
    c = mx(c, grey(0.45 + 0.5 * n + 0.3 * bump(d - 0.025, 0.008)), e);
    m *= 1 - e;
    c = mx(c, INK, bump(d - 0.052, 0.006) * 0.8);
    return [...c, m];
  },
  buckler: (u, v) => {
    const x = u - 0.5;
    const y = v - 0.5;
    const d = hyp(x, y);
    const b = (u * 7) % 1;
    const n = noise(u * 8, v * 40, 3);
    const k =
      (0.72 + 0.3 * n) * (1.05 - 0.5 * d) * (0.7 + 0.3 * smooth(0, 0.08, Math.min(b, 1 - b)));
    const p = Math.atan2(y, x);
    const q = smooth(0.5, 0.6, 0.5 + 0.5 * sin(p * 4)) * smooth(0.4, 0.39, d);
    let c = mx(grey(k), sh(CREAM, k), q);
    let m = 1 - q;
    const e = smooth(0.425, 0.435, d);
    c = mx(c, grey(0.5 + 0.4 * bump(d - 0.46, 0.012) + 0.2 * bump(p - 2.2, 0.5)), e);
    m *= 1 - e;
    const o = smooth(0.13, 0.12, d);
    c = mx(c, grey(0.35 + 0.7 * bump(hyp(x + 0.035, y - 0.035), 0.05)), o);
    m *= 1 - o;
    c = mx(c, INK, bump(d - 0.13, 0.012) * 0.8 + bump(d - 0.425, 0.008) * 0.7);
    return [...c, m];
  },
  ribs: (u, v) => {
    const x = abs(u - 0.5);
    const n = noise(u * 30, v * 30, 1);
    let c = sh(L('#241a12'), 0.7 + 0.6 * n);
    const s = Math.max(
      smooth(0.026, 0.018, x) * (0.7 + 0.3 * smooth(0.2, 0.35, abs(((v * 14) % 1) - 0.5))),
      smooth(0.026, 0.018, 0.5 - x),
    );
    const y = (v * 7.2 + (x < 0.25 ? x : 0.5 - x) * 5.5) % 1;
    const r = smooth(0.24, 0.17, abs(y - 0.5)) * smooth(0.3, 0.34, v) * smooth(0.95, 0.92, v);
    c = mx(c, sh(mx(BONEC, L('#8d7c58'), n), 0.7 + 0.5 * smooth(0.3, 0.6, y)), Math.max(s, r));
    return [...c, 0];
  },
  wood: (u, v) => {
    const n = noise(u * 40, v * 5, 2);
    return [
      ...sh(
        L('#7a5230'),
        (0.55 + 0.7 * n) * (0.7 + 0.3 * smooth(0, 0.1, abs(((u * 5) % 1) - 0.5))),
      ),
      0,
    ];
  },
  woman: (u, v) => face(u, v, { woman: true, hair: L('#6b3a1c') }),
};

const COORDS = Float64Array.from({ length: N }, (_, i) =>
  Math.min(0.9999, Math.max(0, ((i + 0.5) / N - 0.03) / 0.94)),
);

export function paintLivery(): Picture {
  const W = N * COLS;
  const H = N * ROWS;
  const px = new Uint8Array(W * H * 4);
  CELLS.forEach((cell, i) => {
    const f = PAINT[cell];
    const X = (i % COLS) * N;
    const Y = ((i / COLS) | 0) * N;
    for (let y = 0; y < N; y++) {
      const v = COORDS[y];
      const row = (Y + y) * W + X;
      for (let x = 0; x < N; x++) {
        const c = f(COORDS[x], v);
        const o = (row + x) * 4;
        px[o] = srgbEnc(c[0]);
        px[o + 1] = srgbEnc(c[1]);
        px[o + 2] = srgbEnc(c[2]);
        px[o + 3] = Math.min(1, Math.max(0, c[3])) * 255;
      }
    }
  });
  return { px, w: W, h: H };
}
