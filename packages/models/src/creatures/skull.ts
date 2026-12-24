import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import { col, mix, shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { noise, smooth } from '../shape/noise.ts';
import type { Colour, Joint, Vec } from '../shape/types.ts';
import { BOB, sides } from './colours.ts';
import type { Frame } from './pieces.ts';
import { teeth } from './pieces.ts';

export function skull(g: Geo, N: Joint, c: Colour): void {
  const S = new Sculpt({ bob: BOB });
  const up = S.rig(N);
  const jw = S.rig([A.JAW, 0, -0.06, -0.08, 1.2], N);
  const n = { a: N, bob: BOB };
  const j = { a: S.rigs[jw].a, b: N, bob: BOB };
  const W: Frame = Object.assign((p: Vec) => p, { s: 1 });
  S.def = { rig: up, wa: 1, tag: 'head' };
  S.ell([0, 0.05, -0.06], [0.16, 0.15, 0.15], { k: 0.05 })
    .chain(
      [
        [0, 0.09, 0.04, 0.135, 0.13],
        [0, 0.085, 0.2, 0.1, 0.115],
        [0, 0.07, 0.38, 0.088, 0.1],
        [0, 0.035, 0.56, 0.07, 0.075],
      ],
      { k: 0.03, sq: 1 },
    )
    .chain(
      [
        [0.1, 0.19, -0.08, 0.03, 0.028],
        [0.14, 0.2, 0.04, 0.036, 0.03],
        [0.09, 0.185, 0.2, 0.02, 0.02],
      ],
      { k: 0.02 },
    )
    .chain(
      [
        [0.125, -0.07, -0.08, 0.025, 0.03],
        [0.14, -0.05, 0.04, 0.022, 0.024],
        [0.1, -0.045, 0.28, 0.02, 0.026],
        [0.05, -0.035, 0.57, 0.02, 0.025],
      ],
      { k: 0.016 },
    )
    .ell([0.14, 0.1, 0.06], [0.06, 0.06, 0.058], { cut: 1, k: 0.014 })
    .ell([0.11, 0.06, 0.25], [0.05, 0.06, 0.075], { cut: 1, k: 0.014 })
    .ell([0.14, 0.05, -0.09], [0.04, 0.08, 0.04], { cut: 1, k: 0.014 })
    .ell([0.07, 0.085, 0.53], [0.03, 0.026, 0.04], { cut: 1, k: 0.01 });
  S.def = { rig: jw, wa: 1, wb: 1, tag: 'jaw' };
  S.chain(
    [
      [0.115, -0.1, -0.1, 0.025, 0.055],
      [0.105, -0.2, 0.06, 0.024, 0.055],
      [0.08, -0.29, 0.3, 0.024, 0.042],
      [0.03, -0.34, 0.52, 0.03, 0.036],
    ],
    { k: 0.02 },
  ).ell([0.11, -0.17, 0.0], [0.03, 0.035, 0.05], { cut: 1, k: 0.012 });
  const B = col(c);
  const D = col('#3a3224');
  S.mesh(
    g,
    [[0.26], [-0.45, 0.32], [-0.3, 0.75]],
    0.0175,
    (x, y, z, _nx, _ny, _nz, _sk, ao) =>
      mix(
        mix(B, shade(B, 0.6), noise(x * 14, y * 14, z * 14) * 0.6),
        D,
        smooth(0.75, 0.25, ao) * 0.9,
      ),
    { m: M.PLAIN },
  );
  teeth(
    g,
    W,
    [
      [0.105, -0.066, 0.1],
      [0.085, -0.058, 0.33],
      [0.03, -0.05, 0.59],
    ],
    11,
    0.07,
    -1,
    0.016,
    n,
    '#f3ead0',
  );
  teeth(
    g,
    W,
    [
      [0.085, -0.24, 0.14],
      [0.066, -0.27, 0.32],
      [0.025, -0.305, 0.51],
    ],
    9,
    0.055,
    1,
    0.014,
    j,
    '#f3ead0',
  );
  for (const s of sides) {
    g.ball(s * 0.105, 0.1, 0.06, 0.036, 0.036, 0.036, {
      c: '#8dff5a',
      m: M.GLOW,
      s: 7,
      k: 5,
      ...n,
    });
  }
}
