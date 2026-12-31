// Armour for animals: plates that lie over each other along the neck, the chest and the tail, and one over the face. They
// are fitted to the skin, so one set fits every animal.
import { GOLD, WHITE } from '../people/colours.ts';
import type { Pin, Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import { shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { spline } from '../shape/noise.ts';
import type { Colour, Flag, Vec } from '../shape/types.ts';
import type { HeadShape } from './head.ts';
import { at1 } from './head.ts';
import type { Frame } from './pieces.ts';
import { add, horn, sheet } from './pieces.ts';

/** What the plates are made of, and their edges. */
export interface Plate {
  c: Colour;
  m?: number;
  /** In the player's colour. */
  team?: Flag;
  trim?: Colour;
  trimM?: number;
}

const direction = (a: Vec, b: Vec): Vec => {
  const d = add(b, a, -1);
  const l = Math.hypot(...d) || 1;
  return d.map((v) => v / l);
};

/** The trunk with its neck and tail: plates do not follow arms and legs. */
const trunk = (S: Sculpt) =>
  S.P.filter((p) => p.rig < 0 || [A.NECK, A.TAIL].includes((S.rigs[p.rig].a?.[0] ?? 0) as never));

/**
 * Plates one after another along a line through the body. The back edge of each stands clear of the next.
 * `arc` is how far each side reaches down from the top, at both ends of the line.
 */
export function lames(g: Geo, S: Sculpt, line: Vec[], n: number, o: LamesOptions): void {
  const L = trunk(S);
  const P = spline(line, 8);
  const at = (t: number): Vec => {
    const q = Math.min(1, Math.max(0, t)) * (P.length - 1);
    const i = Math.min(P.length - 2, Math.floor(q));
    return P[i].map((v, k) => v + (P[i + 1][k] - v) * (q - i));
  };
  const off = o.off ?? 0.014;
  const lift = o.lift ?? 0.02;
  const K = o.k ?? 14;
  const edge = o.edge ?? 0.12;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1.12) / n;
    const arc = o.arc[0] + (o.arc[1] - o.arc[0]) * (n > 1 ? i / (n - 1) : 0);
    const T = direction(at(t0 - 0.02), at(t0 + 1 / n + 0.02));
    const U = [0, T[2], -T[1]];
    const up = U[1] < 0 ? U.map((v) => -v) : U;
    const row = (t: number, out: number): Vec[] =>
      Array.from({ length: K + 1 }, (_, j) => {
        const a = arc * ((j / K) * 2 - 1);
        const d = [Math.sin(a), up[1] * Math.cos(a), up[2] * Math.cos(a)];
        const c = at(t);
        return add(S.ray(c, d, L) ?? add(c, d, 0.08), d, out);
      });
    const rows = [
      row(t0, off),
      row(t0 + (t1 - t0) * (1 - edge), off + lift * (1 - edge)),
      row(t1, off + lift),
      row(t1, off + lift * 0.2),
    ];
    const top = rows[1][K / 2];
    const pin = o.pin ?? S.pin(top);
    const c = shade(o.c, i % 2 ? 1 : 0.88);
    sheet(g, rows, (r, j) => ({
      ...(r === 0 && !(o.trim && o.sides && (j === 0 || j === K - 1))
        ? { c, m: o.m ?? M.METAL, team: o.team ? 1 : 0 }
        : { c: o.trim ?? shade(o.c, 0.7), m: o.trimM ?? M.METAL }),
      ...pin,
    }));
    if (o.spikes) {
      const s = o.spikes;
      horn(
        g,
        [
          add(top, up, -0.01),
          add(add(top, up, s * 0.6), T, -s * 0.12),
          add(add(top, up, s), T, -s * 0.4),
        ],
        s * 0.26,
        { one: 1, c: o.spikeC ?? o.trim ?? o.c, m: M.METAL, n: 2, pin },
      );
    }
    if (o.studs) {
      for (const j of [2, K / 2 - 2, K / 2 + 2, K - 2]) {
        const p = add(rows[0][j], rows[1][j]).map((v) => v / 2);
        g.ball(p[0], p[1], p[2], o.studs, o.studs, o.studs, {
          c: o.trim ?? GOLD,
          m: M.METAL,
          s: 6,
          k: 4,
          ...pin,
        });
      }
    }
  }
}

/** A plate over the face, from the nose to behind the eyes, which it leaves free. */
export function facePlate(
  g: Geo,
  S: Sculpt,
  W: Frame,
  head: HeadShape,
  pin: Pin,
  o: FaceOptions,
): void {
  const n = 16;
  const K = 12;
  const zs = head.up.map((q) => q[0]);
  const z0 = o.from ?? zs[0] + 0.02;
  const z1 = zs[zs.length - 1] - (o.nose ?? 0.04);
  const [ey, ez, er] = head.eye;
  const up = direction(W([0, 0, 0]), W([0, 1, 0]));
  const off = o.off ?? 0.016;
  const G = Array.from({ length: n + 1 }, (_, i) => {
    const z = z0 + ((z1 - z0) * i) / n;
    const top = at1(head.up, z, 1);
    const y = top * 0.35 + at1(head.up, z, 2) * 0.1;
    const c = W([0, y, z]);
    // the edge runs above the eye
    const near = Math.exp(-(((z - ez) / (er * 2.6)) ** 2));
    const free = Math.atan2(at1(head.up, z, 3), ey + er * 1.5 - y);
    const arc = (o.arc ?? 1.25) * (1 - near) + Math.min(o.arc ?? 1.25, free) * near;
    return Array.from({ length: K + 1 }, (_a, j) => {
      const a = arc * ((j / K) * 2 - 1);
      const d = [Math.sin(a), up[1] * Math.cos(a), up[2] * Math.cos(a)];
      return add(S.ray(c, d) ?? add(c, d, 0.04 * W.s), d, off * W.s);
    });
  });
  sheet(g, G, (i, j) => ({
    ...(o.trim && (i === n - 1 || i === 0 || j === 0 || j === K - 1)
      ? { c: o.trim, m: o.trimM ?? M.METAL }
      : {
          c: shade(o.c, Math.abs(j - K / 2 + 0.5) < 2 ? 1.12 : 0.95),
          m: o.m ?? M.METAL,
          team: o.team ? 1 : 0,
        }),
    ...pin,
  }));
  if (o.spike) {
    const i = Math.round(n * 0.35);
    const p = G[i][K / 2];
    const f = direction(W([0, 0, 0]), W([0, 0, 1]));
    horn(
      g,
      [
        add(p, up, -0.01),
        add(add(p, up, o.spike * 0.6), f, o.spike * 0.35),
        add(add(p, up, o.spike), f, o.spike * 0.9),
      ],
      o.spike * 0.22,
      { one: 1, c: o.trim ?? o.c, m: M.METAL, pin, s: 7 },
    );
  }
  if (o.plume) {
    plume(g, G[0][K / 2], up, o.plume, pin);
  }
}

/** A fan of feathers in the player's colour. */
export function plume(g: Geo, p: Vec, up: Vec, h: number, pin: Pin): void {
  const back = [0, up[2] > 0 ? up[2] : 0.3, -1];
  for (const [i, a] of [0.15, 0.5, 0.85, 1.2, 1.5].entries()) {
    const d = add(
      up.map((v) => v * Math.cos(a)),
      back,
      Math.sin(a),
    );
    const l = h * (1 - Math.abs(i - 1.5) * 0.1);
    g.tube(
      [
        [...add(p, d, -0.01), 0.008, 0.012],
        [...add(p, d, l * 0.45), h * 0.045, h * 0.15],
        [...add(add(p, d, l * 0.85), back, h * 0.1), h * 0.04, h * 0.14],
        [...add(add(p, d, l), back, h * 0.22), 0.003, 0.004],
      ],
      { c: i % 2 ? '#e8e8e8' : WHITE, team: 1, m: M.CLOTH, s: 6, ...pin },
    );
  }
}

export interface LamesOptions extends Plate {
  arc: [first: number, last: number];
  /** Gap below the front edge, and how much further out the back edge stands. */
  off?: number;
  lift?: number;
  /** Corners across; even. */
  k?: number;
  /** Width of the trim, as a part of the plate. */
  edge?: number;
  /** Trim also along the lower edges. */
  sides?: boolean;
  /** Height of a spike on each plate, and size of its studs. */
  spikes?: number;
  spikeC?: Colour;
  studs?: number;
  pin?: Pin;
}
export interface FaceOptions extends Plate {
  /** Where it begins behind the eyes, and how far before the tip of the nose it ends. */
  from?: number;
  nose?: number;
  arc?: number;
  off?: number;
  /** Height of a horn on the forehead, and of feathers behind it. */
  spike?: number;
  plume?: number;
}
/** What a two-legged mount wears. */
export interface Barding extends Plate {
  /** Number of plates on the neck, on the chest and over the root of the tail. */
  neck?: number;
  chest?: number;
  rump?: number;
  /** How much of the neck they cover, from the shoulders, and how far they go round it. */
  reach?: number;
  round?: number;
  face?: Partial<FaceOptions> | false;
  spikes?: number;
  spikeC?: Colour;
  studs?: number;
}
