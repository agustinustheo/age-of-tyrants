// Pieces pinned to the skin: horns, cloth, straps, eyes and teeth.
import { GOLD, LEATHER, WHITE } from '../people/colours.ts';
import type { Pin, Sculpt } from '../sculpt/sculpt.ts';
import { M } from '../shape/channels.ts';
import { col, mix, shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { smooth, spline } from '../shape/noise.ts';
import type { Colour, Flag, Surface, TubeOptions, Vec } from '../shape/types.ts';
import { IVORY, sides } from './colours.ts';

export const add = (a: Vec, b: Vec, k = 1): Vec => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];

const unit = (v: Vec): Vec => {
  const l = Math.hypot(...v) || 1;
  return v.map((q) => q / l);
};

const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const flipX = (p: Vec): Vec => [-p[0], p[1], p[2]];

// curved horn, claw or tooth through points [x,y,z], tapering to a tip; both sides if x is not 0
export const horn = (g: Geo, pts: Vec[], r: number, o: HornOptions = {}): void => {
  const base = o.c || IVORY;
  const { tip } = o;
  for (const s of o.one || (Math.abs(pts[0][0]) < 1e-6 && pts.every((p) => Math.abs(p[0]) < 1e-6))
    ? [1]
    : sides) {
    const P = spline(
      pts.map((p, i) => {
        const t = i / (pts.length - 1);
        const k = r * Math.pow(1 - t, o.pow ?? 0.75) + 0.002;
        return [s * p[0], p[1], p[2], k, k * (o.flat || 1)];
      }),
      o.n || 3,
    );
    const pin = typeof o.pin === 'function' ? o.pin(s) : o.pin;
    g.tube(P, {
      s: o.s || 6,
      c: tip ? (t: number) => mix(base, tip, smooth(0.35, 1, t)) : base,
      m: o.m ?? M.PLAIN,
      ...(o.ring
        ? {
            c: (t: number, _: number, i: number) =>
              shade(mix(base, o.tip || base, smooth(0.3, 1, t)), i % 2 ? 0.82 : 1.06),
          }
        : {}),
      ...pin,
    });
  }
};

// smooth-shaded two-sided grid of points; opt(i,j) gives options for the cell
export const sheet = (
  g: Geo,
  G: Vec[][],
  opt: (i: number, j: number) => SheetOptions,
  W?: (i: number, j: number) => number,
): void => {
  const n = G.length;
  const m = G[0].length;
  const N = G.map((r, i) =>
    r.map((_, j) => {
      const a = G[Math.max(0, i - 1)][j];
      const b = G[Math.min(n - 1, i + 1)][j];
      const c = G[i][Math.max(0, j - 1)];
      const d = G[i][Math.min(m - 1, j + 1)];
      return unit(cross(add(b, a, -1), add(d, c, -1)));
    }),
  );
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < m - 1; j++) {
      const id: [number, number][] = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ];
      const P = id.map(([a, b]) => G[a][b]);
      const Q = id.map(([a, b]) => N[a][b]);
      const o = opt(i, j);
      const w = W && id.map(([a, b]) => W(a, b));
      const { cv, ...look } = o;
      const c = cv ? id.map(([a, b]) => col(cv(a, b))) : null;
      g.face(P, { ...look, c: c ?? o.c, w }, Q);
      const back = <T>(k: T[]): T[] => [...k].reverse();
      g.face(
        back(P),
        { ...look, c: c ? back(c) : o.c, w: w && back(w) },
        back(Q).map((v) => v.map((q) => -q)),
      );
    }
  }
};

// a strap or metal ring hugging the body in the plane through o with axis T
export const band = (g: Geo, S: Sculpt, o: Vec, T: Vec, w: number, opt: BandOptions = {}): void => {
  T = unit(T);
  const U = unit(cross(T, [1, 0, 0]));
  const n = opt.n || 18;
  const rows = [-0.5, 0.5].map((k) => {
    const c = add(o, T, k * w);
    const R: Vec[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 6.2832;
      const d = [Math.sin(a), U[1] * Math.cos(a), U[2] * Math.cos(a)];
      const p = S.ray(c, d, S.core) || add(c, d, 0.1);
      const of = opt.off ?? 0.012;
      R.push(add(p, d, d[1] > -0.1 ? of : Math.min(of, 0.016)));
    }
    return R;
  });
  const pin = opt.pin || S.pin(rows[0][0]);
  sheet(g, rows, () => ({ c: opt.c || LEATHER, m: opt.m ?? M.PLAIN, team: opt.team, ...pin }));
  if (opt.tassel) {
    for (let i = -6; i <= 6; i++) {
      const a = Math.PI + i * 0.2;
      const d = [Math.sin(a), U[1] * Math.cos(a), U[2] * Math.cos(a)];
      const q = S.ray(o, d, S.core);
      if (q) {
        const p = add(q, d, 0.02);
        g.cone(p, [p[0] * 1.03, p[1] - 0.11, p[2] + 0.02], 0.02, {
          team: 1,
          c: WHITE,
          m: M.CLOTH,
          ...pin,
        });
      }
    }
  }
  if (opt.studs) {
    for (let i = 0; i < n; i += 2) {
      const p = add(rows[0][i], rows[1][i]).map((v) => v / 2);
      g.ball(p[0], p[1], p[2], 0.018, 0.018, 0.018, { c: GOLD, m: M.METAL, s: 5, k: 4, ...pin });
    }
  }
};

// cloth or armour laid over the back and hanging down the flanks
export const drape = (g: Geo, S: Sculpt, o: DrapeOptions): Vec[][] => {
  const N = o.nz || 7;
  const K = o.n || 9;
  const R = o.drop ? 4 : 0;
  const off = o.off ?? 0.02;
  const end = o.arc ?? 1.9;
  const G: Vec[][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const z = o.z0 + (o.z1 - o.z0) * t;
    const row: Vec[] = [];
    const yc = typeof o.y === 'function' ? o.y(z) : o.y;
    let mx = 0;
    for (let j = 0; j <= K; j++) {
      const a = (end * j) / K;
      const d = [Math.sin(a), Math.cos(a), 0];
      let p = S.ray([0, yc, z], d) || [d[0] * 0.1, yc + d[1] * 0.1, z];
      p = add(
        p,
        d,
        off + smooth(0.8, 1.5, a) * 0.035 + (o.puff ? Math.sin(t * Math.PI) * o.puff : 0),
      );
      if (o.swing && a > 0.7) {
        p[0] +=
          smooth(0.7, 1.25, a) *
          Math.max(
            0,
            Math.max(...o.swing.map((q) => S.side(p[1] - Math.abs(q) * 0.2, z + q))) +
              off +
              0.035 -
              p[0],
          );
      }
      if (a > 1.2) {
        p[0] = Math.max(p[0], mx);
      }
      mx = Math.max(mx, p[0]);
      row.push(p);
    }
    const e = row[K];
    const dl = (o.drop || 0) * (1 - (o.cut ?? 0.3) * Math.pow(Math.abs(t * 2 - 1), 2.2));
    for (let r = 1; r <= R; r++) {
      const y = e[1] - (dl * r) / R;
      mx = Math.max(
        mx + 0.006,
        ...(o.swing || [-0.08, 0, 0.08]).map(
          (q) => S.side(y - Math.abs(q) * 0.2, z + q) + off + 0.04,
        ),
      );
      row.push([
        mx + ((Math.sin(i * 2.1) * 0.012 * r) / R) * (o.fold ?? 1),
        y,
        e[2] + Math.cos(i * 1.7) * 0.008,
      ]);
    }
    G.push(row);
  }
  g.mark('cloth');
  const J = K + R;
  for (const s of sides) {
    sheet(
      g,
      G.map((r) => r.map((p) => (s > 0 ? p : flipX(p)))),
      (i, j) => {
        const edge = o.trim && (j === J - 1 || i === 0 || i === N - 1);
        return edge
          ? { c: o.trim, m: o.trimM ?? M.METAL, bob: S.bob }
          : { c: o.c || WHITE, team: o.team ? 1 : 0, m: o.m ?? M.CLOTH, bob: S.bob };
      },
    );
  }
  g.mark('');
  return G;
};

// a small eye set into the skin under the brow, at height y and depth z of the head frame
export const eyes = (
  g: Geo,
  S: Sculpt,
  W: Frame,
  [y, z]: Vec,
  r: number,
  pin: Pin,
  c: Colour = '#d9971f',
): void => {
  const o = W([0, y, z]);
  const q = S.ray(o, [1, 0, 0]);
  if (!q) {
    return;
  }
  r *= W.s;
  for (const s of sides) {
    const X = q[0] - r * 0.42;
    g.ball(s * X, o[1], o[2], r, r * 0.86, r * 1.12, {
      c: (v) => mix(c, '#120a05', smooth(0.5, 0.82, Math.hypot(v[1], v[2]) / r)),
      s: 12,
      k: 8,
      ...pin,
    });
    g.ball(s * (X + r * 0.72), o[1], o[2] + r * 0.12, r * 0.3, r * 0.52, r * 0.24, {
      c: '#050302',
      s: 7,
      k: 5,
      ...pin,
    });
  }
};

// tooth row along [x,y,z] points in the head frame; dir -1 hangs down
export const teeth = (
  g: Geo,
  W: Frame,
  pts: Vec[],
  n: number,
  len: number,
  dir: number,
  r: number,
  pin: Pin,
  c: Colour = IVORY,
): void => {
  const P = spline(pts, 6);
  const at = (t: number): Vec => {
    const q = t * (P.length - 1);
    const i = Math.min(P.length - 2, Math.floor(q));
    const f = q - i;
    return P[i].map((v, k) => v + (P[i + 1][k] - v) * f);
  };
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.5) / n);
    const l = len * (0.72 + 0.5 * Math.abs(Math.sin(i * 2.3 + 1)));
    for (const s of sides) {
      const a = W([p[0], p[1] - dir * l * 0.15, p[2]]);
      const b = W([p[0] * 0.99, p[1] + dir * l, p[2] - l * 0.22]);
      const k = r * (W.s || 1);
      a[0] *= s;
      b[0] *= s;
      g.tube(
        [
          [...a, k, k],
          [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + l * 0.1, k * 0.72, k * 0.72],
          [...b, 0.002, 0.002],
        ],
        { s: 4, c: (t) => mix(shade(c, 0.78), c, t), ...pin },
      );
    }
  }
};

export interface HornOptions extends Omit<TubeOptions, 'c'> {
  c?: Colour;
  /** Colour of the tip. */
  tip?: Colour;
  /** On one side only. */
  one?: Flag;
  /** How fast it tapers. */
  pow?: number;
  /** Depth against width. */
  flat?: number;
  n?: number;
  /** Rings along it. */
  ring?: Flag;
  /** What it is held by; the side is 1 or -1. */
  pin?: Pin | ((side: number) => Pin);
}
export interface SheetOptions extends Surface {
  c?: Colour;
  /** Colour at each point of the grid. */
  cv?: (i: number, j: number) => Colour;
}
export interface BandOptions {
  n?: number;
  /** Gap between the skin and the strap. */
  off?: number;
  pin?: Pin;
  c?: Colour;
  m?: number;
  team?: number;
  tassel?: Flag;
  studs?: Flag;
}
export interface DrapeOptions {
  /** Height of the middle of the body, from which rays look for the skin. */
  y: number | ((z: number) => number);
  z0: number;
  z1: number;
  nz?: number;
  n?: number;
  off?: number;
  /** How far round the body it goes, and how far it hangs down from there. */
  arc?: number;
  drop?: number;
  puff?: number;
  cut?: number;
  fold?: number;
  /** Where along the body the legs swing. */
  swing?: Vec;
  c?: Colour;
  m?: number;
  team?: Flag;
  trim?: Colour;
  trimM?: number;
}
/** Takes a point of the head's frame to the model. */
export interface Frame {
  (p: Vec): Vec;
  /** Its scale. */
  s: number;
}
