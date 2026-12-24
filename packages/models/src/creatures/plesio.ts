import { GOLD, LEATHER } from '../people/colours.ts';
import { human } from '../people/human.ts';
import type { Pin } from '../sculpt/sculpt.ts';
import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import type { Head } from './head.ts';
import { head } from './head.ts';
import { HEAD } from './heads.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import type { Frame } from './pieces.ts';
import { drape } from './pieces.ts';

export function plesio(g: Geo, p: number): void {
  const S = new Sculpt({ bob: 0, sig: 0.05 });
  const sk: HideOptions = {
    base: '#4b6a74',
    belly: '#d3dacb',
    dark: '#172730',
    back: '#26404a',
    limb: '#33474f',
    pat: 'spots',
    freq: 7,
    amt: 0.7,
    mottle: 0.8,
  };
  const tail = S.rig([A.TAIL, 0, 0.1, -0.72]);
  const neck = S.rig([A.NECK, 0, 0.2, 0.5, 0.55]);
  const jaw = S.rig(null, [A.NECK, 0, 0.2, 0.5, 0.55]);
  S.chain(
    [
      [0, 0.08, -0.86, 0.13, 0.11],
      [0, 0.15, -0.45, 0.34, 0.22],
      [0, 0.19, 0.02, 0.43, 0.27],
      [0, 0.19, 0.42, 0.3, 0.21],
      [0, 0.26, 0.66, 0.17, 0.15],
    ],
    { k: 0.09, tag: 'body' },
  )
    .chain(
      [
        [0, 0.09, -0.78, 0.15, 0.12],
        [0, 0.05, -1.12, 0.08, 0.07],
        [0, 0.03, -1.5, 0.015, 0.02],
      ],
      { k: 0.08, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.24, 0.56, 0.2, 0.17],
        [0, 0.42, 0.84, 0.125, 0.125],
        [0, 0.78, 0.98, 0.092, 0.1],
        [0, 1.18, 0.95, 0.078, 0.085],
        [0, 1.5, 0.94, 0.07, 0.078],
        [0, 1.62, 1.02, 0.07, 0.072],
      ],
      { k: 0.09, rig: neck, wa: [0.1, 1], tag: 'neck', n: 5 },
    );
  for (const [z, l, q] of [
    [0.32, 0.78, 1],
    [-0.46, 0.64, 0.9],
  ]) {
    const R = S.rig([A.OAR, 0.3, 0.1, z], null, true);
    S.chain(
      [
        [0.26, 0.1, z, 0.13, 0.06],
        [0.26 + l * 0.4, 0.05, z - 0.06, 0.13 * q, 0.04],
        [0.26 + l * 0.75, 0.0, z - 0.17, 0.1 * q, 0.03],
        [0.26 + l, -0.03, z - 0.3, 0.035, 0.018],
      ].map(([x, y, zz, a, b]) => [x, y, zz, a, b]),
      { k: 0.05, rig: R, wa: [0.5, 1], tag: 'foot' },
    );
  }
  let W!: Frame;
  let H!: Head;
  const N1: Pin = { a: [A.NECK, 0, 0.2, 0.5, 0.55] };
  S.in(1.64, 1.05, 0.16, 1.05, () => {
    H = head(S, neck, jaw, HEAD.plesio, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.plesio.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[1.12], [-0.2, 1.0], [-1.55, 1.2]], 0.0406, P, { m: M.SKIN });
  S.mesh(g, [[0.3], [0.97, 1.9], [0.7, 1.5]], 0.0175, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  const t = S.top(0);
  drape(g, S, {
    y: 0.2,
    z0: -0.26,
    z1: 0.24,
    off: 0.035,
    drop: 0.0,
    team: 1,
    trim: GOLD,
    arc: 1.25,
    nz: 5,
  });
  g.tube(
    [
      [0, t + 0.15, -0.17, 0.09, 0.025],
      [0, t + 0.09, -0.13, 0.12, 0.04],
      [0, t + 0.06, 0.02, 0.11, 0.035],
      [0, t + 0.12, 0.14, 0.05, 0.03],
    ],
    { c: LEATHER, s: 8 },
  );
  g.at(
    0,
    t - 0.2 * p,
    0,
    (k) =>
      human(k, {
        seated: 1,
        wide: 1,
        weapon: 'lance',
        len: 1.1,
        pennant: 1,
        hood: '#2d4034',
        cape: true,
      }),
    { s: p },
  );
}
