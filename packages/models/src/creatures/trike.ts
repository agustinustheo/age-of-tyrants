import { GOLD, LEATHER } from '../people/colours.ts';
import { human } from '../people/human.ts';
import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import type { Vec } from '../shape/types.ts';
import type { Head } from './head.ts';
import { head } from './head.ts';
import { HEAD } from './heads.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import { limbs } from './limbs.ts';
import type { Frame } from './pieces.ts';
import { band, drape, horn } from './pieces.ts';

export function trike(g: Geo, p: number): void {
  const S = new Sculpt({ bob: 0.02, sig: 0.045 });
  const sk: HideOptions = {
    base: '#877a5e',
    belly: '#cdbb92',
    dark: '#3b3527',
    back: '#57503e',
    limb: '#6e644e',
    pat: 'bands',
    freq: 7.5,
    amt: 0.72,
    mottle: 0.8,
  };
  const tail = S.rig([A.TAIL, 0, 0.82, -0.75]);
  const neck = S.rig([A.NECK, 0, 0.84, 0.5, 0.6]);
  const jaw = S.rig(null, [A.NECK, 0, 0.84, 0.5, 0.6]);
  S.chain(
    [
      [0, 0.82, -0.82, 0.16, 0.2],
      [0, 0.95, -0.52, 0.31, 0.36],
      [0, 0.98, -0.12, 0.4, 0.44],
      [0, 0.92, 0.26, 0.35, 0.4],
      [0, 0.84, 0.54, 0.24, 0.29],
    ],
    { k: 0.1, tag: 'body' },
  )
    .ell([0.24, 0.86, -0.5], [0.17, 0.28, 0.28], { k: 0.1 })
    .ell([0.25, 0.82, 0.36], [0.14, 0.25, 0.2], { k: 0.09 })
    .chain(
      [
        [0, 0.84, -0.74, 0.19, 0.22],
        [0, 0.66, -1.08, 0.12, 0.14],
        [0, 0.5, -1.36, 0.06, 0.07],
        [0, 0.42, -1.62, 0.015, 0.018],
      ],
      { k: 0.1, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.86, 0.5, 0.24, 0.28],
        [0, 0.84, 0.74, 0.19, 0.22],
      ],
      { k: 0.1, rig: neck, wa: [0.1, 1], tag: 'neck' },
    );
  limbs(S, [
    { x: 0.27, z: -0.5, hip: 0.8, r: 0.125 },
    { x: 0.29, z: 0.4, hip: 0.68, r: 0.115, front: 1, splay: 0.05 },
  ]);
  let W!: Frame;
  let H!: Head;
  const N1 = { a: [A.NECK, 0, 0.84, 0.5, 0.6], bob: 0.02 };
  S.in(0.92, 0.84, 0.3, 1, () => {
    H = head(S, neck, jaw, HEAD.trike, sk);
    W = H.W;
    S.def = { rig: neck, wa: 1, tag: 'head' };
    S.seg([0.12, -0.05, 0.0], [0.23, -0.12, -0.06], 0.075, 0.03, { k: 0.07 });
    S.seg([0, 0.25, -0.2], [0, 0.2504, -0.1994], [0.47, 0.42], [0.47, 0.42], { rt: 0.05, k: 0.07 });
    S.def = {};
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.trike.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[0.7], [-0.03, 1.7], [-1.7, 0.62]], 0.0378, P, { m: M.SKIN });
  S.mesh(g, [[0.7], [0.2, 1.7], [0.608, 1.7]], 0.021, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  horn(
    g,
    [W([0.105, 0.13, 0.1]), W([0.15, 0.24, 0.24]), W([0.18, 0.33, 0.46]), W([0.17, 0.43, 0.74])],
    0.06,
    { c: '#8a785a', tip: '#e9dcb8', s: 9, n: 4, pow: 0.7, pin: N1 },
  );
  horn(g, [W([0, 0.05, 0.36]), W([0, 0.13, 0.4]), W([0, 0.2, 0.47])], 0.042, {
    c: '#8a785a',
    tip: '#e2d3ab',
    s: 8,
    pin: N1,
  });
  const FP = (a: number, q: number): Vec =>
    W([
      Math.sin(a) * 0.47 * q,
      0.25 + Math.cos(a) * 0.42 * q * 0.83,
      -0.2 - Math.cos(a) * 0.42 * q * 0.55,
    ]);
  for (let i = 0; i < 15; i++) {
    const a = (i / 14 - 0.5) * 3.7;
    horn(g, [FP(a, 0.97), FP(a, 1.07)], 0.03, {
      one: 1,
      c: '#a08f6c',
      tip: '#cfc09a',
      pin: N1,
      n: 2,
    });
  }
  // a cloth in the owner's colour and a saddle
  drape(g, S, {
    y: (z) => 0.9 + (z < -0.3 ? 0 : 0.02),
    z0: -0.5,
    z1: 0.22,
    off: 0.03,
    drop: 0.22,
    team: 1,
    trim: GOLD,
    nz: 9,
    arc: 1.85,
  });
  band(g, S, [0, 0.86, 0.42], [0, 0, 1], 0.06, {
    c: LEATHER,
    off: 0.02,
    n: 22,
    pin: { bob: 0.02 },
  });
  const t = S.top(-0.08);
  g.tube(
    [
      [0, t + 0.14, -0.25, 0.13, 0.03],
      [0, t + 0.09, -0.21, 0.15, 0.05],
      [0, t + 0.06, -0.08, 0.14, 0.045],
      [0, t + 0.12, 0.06, 0.06, 0.04],
    ],
    { c: LEATHER, s: 9, bob: 0.02 },
  );
  g.at(
    0,
    t - 0.19 * p,
    -0.08,
    (k) =>
      human(k, {
        seated: 1,
        reins: 1,
        wide: 1,
        armour: '#6d6a62',
        helm: 'great',
        helmC: '#7d7a70',
        weapon: 'sword',
        cape: true,
      }),
    { s: p, bob: 0.02 },
  );
}
