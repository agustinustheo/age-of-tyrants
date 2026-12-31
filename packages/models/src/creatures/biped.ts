// girth, deep: body size; leg, arm: limb thickness and length; neck: spine points [y,z,rx,ry]
import { GOLD, LEATHER } from '../people/colours.ts';
import type { Pin } from '../sculpt/sculpt.ts';
import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import { spline } from '../shape/noise.ts';
import type { Colour, Flag, Vec } from '../shape/types.ts';
import type { Barding } from './armour.ts';
import { facePlate, lames } from './armour.ts';
import { BOB, HORN, sides } from './colours.ts';
import type { Head } from './head.ts';
import { at1, head } from './head.ts';
import type { HeadName } from './heads.ts';
import { crown, HEAD } from './heads.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import type { Frame } from './pieces.ts';
import { band, drape, horn } from './pieces.ts';

export function biped(g: Geo, o: BipedLook): Biped {
  const G = o.girth || 1;
  const L = o.leg || 1;
  const Ar = o.arm ?? 1;
  const S = new Sculpt({ bob: BOB });
  const nk = o.neck;
  const T = o.tail || 1;
  const bz = o.barrel || 1;
  const tail = S.rig([A.TAIL, 0, 1.02, -0.36]);
  const neck = S.rig([A.NECK, 0, nk[0][0], nk[0][1]]);
  const leg = S.rig([A.SHINL, 0.19 * G, 0.63, 0.13], [A.LEGL, 0.15 * G, 1, -0.08], true);
  S.rigs[leg].leg = 1;
  const arm = S.rig([A.ARMB, 0.14 * G, 0.95, 0.42]);
  // trunk: hips, ribs, keel of the chest
  S.chain(
    [
      [0, 1.04, -0.4, 0.115 * G, 0.15 * G],
      [0, 1.03, -0.18, 0.16 * G, 0.225 * G],
      [0, 1, 0.08, 0.19 * G * bz, 0.262 * G * bz],
      [0, 0.99, 0.32, 0.182 * G * bz, 0.25 * G * bz],
      [0, 1.03, 0.54, 0.125 * G, 0.17 * G],
    ],
    { k: 0.06, tag: 'body' },
  )
    .ell([0, 0.84 - (G - 1) * 0.16, 0.4], [0.1 * G, 0.11 * G, 0.15], { k: 0.08 })
    .ell([0.1 * G, 1.1, -0.14], [0.085 * G, 0.13 * G, 0.2], { k: 0.07 })
    .ell([0.115 * G, 1.0, 0.4], [0.075 * G, 0.14 * G, 0.13], { k: 0.06 });
  S.chain(
    [
      [0, 1.04, -0.32, 0.125 * G, 0.16 * G],
      [0, 1.03, -0.7, 0.088 * G, 0.112 * G],
      [0, 1.02, -1.15, 0.052 * G, 0.062 * G],
      [0, 1.05, -1.6 * T, 0.026 * G, 0.03 * G],
      [0, 1.13, -2.05 * T, 0.016, 0.017],
    ],
    { k: 0.07, rig: tail, wa: [0, 1], tag: 'tail', n: 4 },
  );
  S.chain(
    nk.map(([y, z, a, b]) => [0, y, z, a, b]),
    { k: 0.07, rig: neck, wa: [0.1, 1], tag: 'neck', n: 4 },
  );
  // hind leg: heavy thigh, drumstick, long ankle, three toes
  const lx = 0.16 * G;
  const kx = 0.2 * G + 0.01;
  const k3 = kx + 0.005;
  S.chain(
    [
      [lx * 0.75, 1.06, -0.12, 0.085 * L, 0.19 * L],
      [lx, 0.9, -0.04, 0.105 * L, 0.18 * L],
      [kx - 0.01, 0.74, 0.07, 0.085 * L, 0.125 * L],
      [kx, 0.62, 0.13, 0.062 * L, 0.078 * L],
    ],
    { k: 0.06, rig: leg, wb: [0.75, 1], tag: 'body', n: 3 },
  );
  S.chain(
    [
      [kx, 0.64, 0.13, 0.06 * L, 0.072 * L],
      [kx, 0.53, 0.035, 0.064 * L, 0.088 * L],
      [kx, 0.41, -0.075, 0.042 * L, 0.054 * L],
      [k3, 0.29, -0.165, 0.03 * L, 0.04 * L],
    ],
    { k: 0.035, rig: leg, wa: 1, wb: 1, tag: 'body', n: 3 },
  );
  S.ell([k3, 0.29, -0.18], [0.032 * L, 0.036 * L, 0.034 * L], {
    k: 0.02,
    rig: leg,
    wa: 1,
    wb: 1,
    tag: 'foot',
  });
  S.chain(
    [
      [k3, 0.29, -0.165, 0.03 * L, 0.036 * L],
      [k3, 0.17, -0.095, 0.026 * L, 0.028 * L],
      [k3, 0.06, -0.03, 0.036 * L, 0.034 * L],
    ],
    { k: 0.02, rig: leg, wa: 1, wb: 1, tag: 'foot' },
  );
  const toes: Vec[][] = [];
  for (const [d, l] of [
    [-1, 0.17],
    [0, 0.24],
    [1, 0.19],
  ]) {
    const X = (q: number): number => k3 + d * (0.018 + q * 0.3) * L;
    const z = -0.03;
    S.chain(
      [
        [X(0), 0.05, z, 0.028 * L, 0.03 * L],
        [X(l * 0.4), 0.052, z + l * 0.42, 0.021 * L, 0.026 * L],
        [X(l * 0.7), 0.036, z + l * 0.74, 0.024 * L, 0.022 * L],
        [X(l), 0.03, z + l, 0.017 * L, 0.02 * L],
      ],
      { k: 0.016, rig: leg, wa: 1, wb: 1, tag: 'foot', n: 2 },
    );
    if (o.sickle && d < 0) {
      toes.push([
        [X(l * 0.5), 0.06, z + l * 0.5],
        [X(l * 0.5) - 0.005, 0.16, z + l * 0.62],
        [X(l * 0.55) - 0.005, 0.13, z + l * 0.95],
      ]);
    } else {
      toes.push([
        [X(l * 0.95), 0.036, z + l * 0.95],
        [X(l * 1.12), 0.034, z + l * 1.14],
        [X(l * 1.2), 0.008, z + l * 1.26],
      ]);
    }
  }
  S.seg([k3 - 0.01, 0.07, -0.05], [k3 - 0.03, 0.03, -0.12], 0.018 * L, 0.011 * L, {
    k: 0.012,
    rig: leg,
    wa: 1,
    wb: 1,
    tag: 'foot',
  });
  // arms
  const ax = 0.13 * G;
  const el = [ax + 0.07 * G, 0.96 - 0.17 * Ar, 0.39 - 0.03 * Ar];
  const wr = [ax + 0.045 * G, 0.93 - 0.2 * Ar, 0.42 + 0.13 * Ar];
  const q = 0.55 + 0.45 * Ar;
  const claws: Vec[][] = [];
  if (Ar) {
    S.chain(
      [
        [ax, 0.97, 0.42, 0.05 * q, 0.07 * q],
        [...el, 0.034 * q, 0.042 * q],
      ],
      { k: 0.04, rig: arm, wa: [0.4, 1], tag: 'body', n: 2 },
    ).chain(
      [
        [...el, 0.034 * q, 0.042 * q],
        [
          (el[0] + wr[0]) / 2,
          (el[1] + wr[1]) / 2 - 0.01,
          (el[2] + wr[2]) / 2,
          0.034 * q,
          0.038 * q,
        ],
        [...wr, 0.02 * q, 0.022 * q],
      ],
      { k: 0.016, rig: arm, wa: 1, tag: 'body', n: 2 },
    );
    for (const d of o.fingers === 2 ? [-0.7, 0.7] : [-1, 0, 1]) {
      const f = [wr[0] + d * 0.028 * q, wr[1] - 0.045 * Ar, wr[2] + 0.075 * Ar];
      S.seg(wr, f, 0.015 * q, 0.011 * q, { k: 0.012, rig: arm, wa: 1, tag: 'foot' });
      const cl = (o.claws || 0.05) * q;
      claws.push([
        f,
        [f[0] + d * cl * 0.22, f[1] - cl * 0.28, f[2] + cl * 0.62],
        [f[0] + d * cl * 0.34, f[1] - cl * 1.05, f[2] + cl * 0.92],
      ]);
    }
  }
  // head
  const e = nk[nk.length - 1];
  const hs = o.hs || 1;
  const jaw = S.rig(null, [A.NECK, 0, nk[0][0], nk[0][1]]);
  const H = HEAD[o.head];
  let sk!: Head;
  S.in(e[0] + (o.headUp || 0), e[1], o.look || 0, hs, () => {
    sk = head(
      S,
      neck,
      jaw,
      {
        ...H,
        more:
          H.dome || o.crest
            ? (q) => {
                if (H.dome) {
                  crown(q, o.dome);
                }
                if (o.crest) {
                  q.chain(
                    [
                      [0, 0.1, 0.13, 0.01, 0.02],
                      [0, 0.145, 0.06, 0.016, 0.08],
                      [0, 0.145, -0.05, 0.014, 0.078],
                      [0, 0.095, -0.12, 0.01, 0.03],
                    ],
                    { k: 0.012, c: o.crest },
                  );
                }
                H.more?.(q);
              }
            : H.more,
      },
      o,
    );
  });
  const { W } = sk;
  S.rigs[jaw].a = [A.JAW, ...W(sk.jaw), H.line ? 0 : 1];
  o.FI = sk.paint;
  const P = hide(o);
  const cell = o.cell || 0.035;
  const hz = e[1] - 0.1 * hs;
  S.mesh(g, [[0.62], [-0.03, 2.4], [-2.1 * T - 0.1, hz + 0.012]], cell, P, { m: o.m ?? M.SKIN });
  S.mesh(
    g,
    [[0.4], [0.9, 2.6], [hz, e[1] + 1.05 * hs]],
    o.headCell || 0.0135 * Math.max(1, hs * 0.95),
    P,
    { m: o.m ?? M.SKIN },
  );
  const N1 = { a: [A.NECK, 0, nk[0][0], nk[0][1]], bob: BOB };
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: BOB };
  const LG = (s: number): Pin => ({
    a: [s > 0 ? A.SHINL : A.SHINR, s * kx, 0.63, 0.13],
    b: [s > 0 ? A.LEGL : A.LEGR, s * lx, 1, -0.08],
  });
  toes.forEach((t, i) =>
    horn(g, t, (o.sickle && i === 0 ? 0.024 : 0.016) * L, {
      c: HORN,
      tip: '#171210',
      pin: LG,
      flat: 1.3,
    }),
  );
  claws.forEach((c) =>
    horn(g, c, ((o.claws ?? 0) > 0.1 ? 0.02 : 0.011) * q, {
      c: o.clawC || HORN,
      tip: '#171210',
      pin: (s) => ({ a: [A.ARMB, s * ax, 0.95, 0.42], bob: BOB }),
      flat: 1.4,
    }),
  );
  sk.deco(g, N1, J1);
  const r = {
    S,
    W,
    N1,
    G,
    H: { f: (H.corner ?? H.eye[1]) + 0.03, y: at1(H.up, H.eye[1], 2) + 0.012 },
  };
  if (o.tack) {
    tack(g, r, o.tack);
  }
  if (o.barding) {
    barding(g, r, o, o.barding);
  }
  return r;
}

// plates over the neck, the chest, the root of the tail and the face
function barding(g: Geo, r: Biped, o: BipedLook, b: Barding): void {
  const { S, W, N1, G } = r;
  const nk = o.neck.map(([y, z]) => [0, y, z]);
  const reach = b.reach ?? 0.8;
  const round = b.round ?? 1.9;
  if (b.chest) {
    lames(
      g,
      S,
      [
        [0, 1.0, 0.27],
        [0, 1.0, 0.42],
        [0, nk[0][1] - 0.02, nk[0][2] + 0.03],
      ],
      b.chest,
      { ...b, arc: [1.25, round + 0.35], sides: true, pin: { bob: BOB } },
    );
  }
  if (b.neck) {
    const line = spline(nk, 6);
    lames(g, S, line.slice(0, Math.round(line.length * reach)), b.neck, {
      ...b,
      arc: [round, round * 0.85],
      sides: true,
    });
  }
  if (b.rump) {
    const e = -0.38 - 0.17 * b.rump;
    lames(
      g,
      S,
      [
        [0, 1.03, -0.36],
        [0, 1.03, (e - 0.36) / 2],
        [0, 1.02, e],
      ],
      b.rump,
      { ...b, arc: [1.15 / Math.sqrt(G), 1.3], sides: true },
    );
  }
  if (b.face !== false) {
    facePlate(g, S, W, HEAD[o.head], N1, { ...b, ...b.face });
  }
}

// saddle cloth, saddle, one breast strap and the reins
function tack(g: Geo, r: Biped, o: Tack): void {
  const { S, W, N1, G, H } = r;
  const zs = o.z ?? -0.02;
  const len = o.len || 0.27;
  const top = S.top(zs);
  drape(g, S, {
    y: 1,
    z0: zs - len,
    z1: zs + len * 0.95,
    off: 0.028,
    drop: o.drop ?? 0.16,
    team: o.c ? 0 : 1,
    c: o.c,
    m: o.m,
    trim: o.trim || GOLD,
    trimM: o.trimM,
    cut: 0.35,
    arc: o.arc || 1.95,
    swing: [-0.34, -0.26, -0.17, -0.08, 0, 0.08, 0.17, 0.26],
  }); // hangs clear of the thigh's whole stride
  const rs = o.rs || 1;
  g.tube(
    [
      [0, 0.16, -0.2, 0.1, 0.025],
      [0, 0.1, -0.17, 0.13, 0.05],
      [0, 0.055, -0.06, 0.125, 0.045],
      [0, 0.06, 0.06, 0.115, 0.04],
      [0, 0.12, 0.15, 0.06, 0.04],
      [0, 0.17, 0.17, 0.03, 0.025],
    ].map(([, y, z, a, b]) => [0, top + y * rs, zs + z * rs, a * rs, b * rs]),
    { c: LEATHER, s: 9, bob: BOB },
  );
  band(g, S, [0, 1.0, 0.43], [0, -0.18, 1], 0.05, {
    c: o.collar || LEATHER,
    m: o.collar ? M.METAL : M.PLAIN,
    off: 0.016,
    n: 20,
    pin: { bob: BOB },
  });
  const f = H.f;
  const hand = [0.03 * rs, top + (0.19 + (o.lift || 0)) * rs, zs + 0.21 * rs];
  const p = S.ray(W([0, H.y, f]), [1, 0, 0]) || W([0.06, H.y, f]);
  for (const s of sides) {
    const mid = [s * (0.16 * G), (p[1] + hand[1]) / 2 - 0.06, (p[2] + hand[2]) / 2 - 0.02];
    const P = spline([[s * p[0], p[1], p[2]], mid, hand], 4);
    g.tube(
      P.map((q) => [...q, 0.007, 0.007]),
      { c: '#3b2415', s: 4, a: N1.a, bob: BOB, w: (t) => 1 - t },
    );
  }
}

/** Saddle cloth, saddle, strap and reins. */
export interface Tack {
  z?: number;
  len?: number;
  drop?: number;
  c?: Colour;
  m?: number;
  trim?: Colour;
  trimM?: number;
  arc?: number;
  collar?: Colour;
  /** Size of the rider, and how much higher they sit. */
  rs?: number;
  lift?: number;
}
/** What a two-legged dinosaur looks like. */
export interface BipedLook extends HideOptions {
  /** Spine from the shoulders to the skull: [y, z, half width, half depth]. */
  neck: Vec[];
  head: HeadName;
  /** Size of the head, how high it is held, and where it looks. */
  hs?: number;
  headUp?: number;
  look?: number;
  eye?: Colour;
  beak?: Colour;
  crest?: Colour;
  dome?: Colour;
  girth?: number;
  barrel?: number;
  leg?: number;
  arm?: number;
  tail?: number;
  fingers?: number;
  claws?: number;
  clawC?: Colour;
  sickle?: Flag;
  brow?: Colour;
  m?: number;
  /** How fine the mesh is. */
  cell?: number;
  headCell?: number;
  tack?: Tack;
  barding?: Barding;
}
/** What is needed to dress it. */
export interface Biped {
  S: Sculpt;
  W: Frame;
  N1: Pin;
  G: number;
  /** Where the reins meet the head. */
  H: { f: number; y: number };
}
