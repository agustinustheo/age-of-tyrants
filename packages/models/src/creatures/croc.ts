import { BRONZE, LEATHER } from '../people/colours.ts';
import { human } from '../people/human.ts';
import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import type { Head } from './head.ts';
import { head } from './head.ts';
import { HEAD } from './heads.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import type { Frame } from './pieces.ts';
import { band, drape, horn } from './pieces.ts';

export function croc(g: Geo, p: number): void {
  const S = new Sculpt({ bob: 0.012, sig: 0.035 });
  const sk: HideOptions = {
    base: '#59633a',
    belly: '#c4b684',
    dark: '#2c331c',
    limb: '#4c5530',
    pat: 'bands',
    freq: 11,
    amt: 0.65,
    mottle: 0.8,
  };
  const tail = S.rig([A.TAIL, 0, 0.3, -0.66, 1.5]);
  const neck = S.rig([A.NECK, 0, 0.33, 0.62, 0.35]);
  const jaw = S.rig(null, [A.NECK, 0, 0.33, 0.62, 0.35]);
  S.chain(
    [
      [0, 0.31, -0.78, 0.15, 0.12],
      [0, 0.33, -0.42, 0.24, 0.17],
      [0, 0.34, 0.0, 0.28, 0.19],
      [0, 0.33, 0.38, 0.23, 0.165],
      [0, 0.33, 0.68, 0.16, 0.125],
    ],
    { k: 0.06, tag: 'body' },
  )
    .chain(
      [
        [0, 0.31, -0.68, 0.16, 0.13],
        [0, 0.27, -1.08, 0.1, 0.12],
        [0, 0.22, -1.55, 0.045, 0.09],
        [0, 0.2, -2.1, 0.01, 0.03],
      ],
      { k: 0.06, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.33, 0.62, 0.17, 0.13],
        [0, 0.35, 0.82, 0.14, 0.11],
      ],
      { k: 0.05, rig: neck, wa: [0.2, 1], tag: 'neck' },
    );
  for (const [z, f] of [
    [-0.46, 0],
    [0.4, 1],
  ]) {
    const R = S.rig(null, [f ? A.LEGR : A.LEGL, 0.22, 0.32, z, 0.8], true);
    S.rigs[R].leg = 1;
    const d = f ? 1 : -1;
    S.chain(
      [
        [0.17, 0.32, z, 0.085, 0.11],
        [0.34, 0.33, z + d * 0.03, 0.06, 0.075],
        [0.42, 0.22, z - d * 0.03, 0.048, 0.055],
      ],
      { k: 0.05, rig: R, wb: [0.5, 1], tag: 'body' },
    ).chain(
      [
        [0.42, 0.22, z - d * 0.03, 0.048, 0.055],
        [0.46, 0.1, z + 0.02, 0.034, 0.038],
        [0.48, 0.035, z + 0.06, 0.04, 0.028],
      ],
      { k: 0.02, rig: R, wb: 1, tag: 'foot' },
    );
    for (const q of [-1, -0.35, 0.35, 1]) {
      S.seg(
        [0.48, 0.03, z + 0.06],
        [0.48 + q * 0.075, 0.02, z + 0.17 - Math.abs(q) * 0.03],
        0.022,
        0.012,
        { k: 0.012, rig: R, wb: 1, tag: 'foot' },
      );
    }
  }
  let W!: Frame;
  let H!: Head;
  const N1 = { a: [A.NECK, 0, 0.33, 0.62, 0.35], bob: 0.012 };
  S.in(0.36, 0.86, 0.02, 1, () => {
    H = head(S, neck, jaw, HEAD.croc, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.croc.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[0.65], [-0.02, 0.7], [-2.15, 0.78]], 0.0315, P, { m: M.SKIN });
  S.mesh(g, [[0.3], [0.05, 0.65], [0.768, 1.7]], 0.0165, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  for (let i = 0; i < 16; i++) {
    const z = 0.5 - i * 0.15;
    if (z < 0.3 && z > -0.3) {
      continue;
    }
    const p = [0, S.top(z), z];
    horn(
      g,
      [
        [0.05 * Math.min(1, (z + 1.9) * 0.8), p[1] - 0.015, z + 0.03],
        [0.055 * Math.min(1, (z + 1.9) * 0.8), p[1] + 0.05, z - 0.03],
      ],
      0.032,
      { c: '#4a5230', tip: '#7a8050', n: 1, flat: 1.6, pin: S.pin(p) },
    );
  }
  const t = S.top(0.0);
  drape(g, S, {
    y: 0.32,
    z0: -0.24,
    z1: 0.22,
    off: 0.05,
    drop: 0.02,
    team: 1,
    trim: BRONZE,
    arc: 1.35,
    nz: 5,
  });
  g.tube(
    [
      [0, t + 0.15, -0.17, 0.09, 0.025],
      [0, t + 0.09, -0.13, 0.12, 0.04],
      [0, t + 0.07, 0.02, 0.11, 0.035],
      [0, t + 0.13, 0.14, 0.05, 0.03],
    ],
    { c: LEATHER, s: 8, bob: 0.012 },
  );
  for (const z of [-0.24, 0.2]) {
    band(g, S, [0, 0.3, z], [0, 0, 1], 0.04, { off: 0.055, n: 20, pin: { bob: 0.012 } });
  }
  g.at(
    0,
    t - 0.2 * p,
    0,
    (k) =>
      human(k, {
        seated: 1,
        reins: 1,
        wide: 0.8,
        weapon: 'spear',
        len: 0.95,
        armour: '#7d6a4c',
        helm: 'horn',
      }),
    { s: p, bob: 0.012 },
  );
}
