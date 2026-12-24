import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import { col, mix, shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { smooth } from '../shape/noise.ts';
import type { Painter } from '../shape/types.ts';
import type { Head } from './head.ts';
import { head } from './head.ts';
import { HEAD } from './heads.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import { limbs } from './limbs.ts';
import type { Frame } from './pieces.ts';

export function proto(g: Geo): void {
  const S = new Sculpt({ bob: 0.02, sig: 0.03 });
  const sk: HideOptions = {
    base: '#b08a58',
    belly: '#e2cfa2',
    dark: '#6e4a2a',
    limb: '#94744a',
    pat: 'bands',
    freq: 13,
    amt: 0.75,
    mottle: 0.6,
  };
  const tail = S.rig([A.TAIL, 0, 0.55, -0.42]);
  const neck = S.rig([A.NECK, 0, 0.56, 0.34, 0.8]);
  const jaw = S.rig(null, [A.NECK, 0, 0.56, 0.34, 0.8]);
  S.chain(
    [
      [0, 0.56, -0.5, 0.1, 0.13],
      [0, 0.62, -0.28, 0.18, 0.21],
      [0, 0.61, 0.0, 0.21, 0.24],
      [0, 0.56, 0.24, 0.17, 0.2],
      [0, 0.54, 0.4, 0.12, 0.15],
    ],
    { k: 0.06, tag: 'body' },
  )
    .ell([0.13, 0.56, -0.28], [0.09, 0.17, 0.16], { k: 0.06 })
    .ell([0.13, 0.52, 0.22], [0.075, 0.14, 0.11], { k: 0.05 })
    .chain(
      [
        [0, 0.57, -0.44, 0.115, 0.14],
        [0, 0.5, -0.72, 0.075, 0.1],
        [0, 0.4, -0.98, 0.035, 0.05],
        [0, 0.36, -1.18, 0.008, 0.012],
      ],
      { k: 0.06, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.56, 0.34, 0.13, 0.16],
        [0, 0.58, 0.52, 0.1, 0.12],
      ],
      { k: 0.06, rig: neck, wa: [0.1, 1], tag: 'neck' },
    );
  limbs(S, [
    { x: 0.15, z: -0.27, hip: 0.52, r: 0.062, nail: '#5c4a34' },
    { x: 0.15, z: 0.24, hip: 0.42, r: 0.054, front: 1, splay: 0.035, nail: '#5c4a34' },
  ]);
  let W!: Frame;
  let H!: Head;
  const N1 = { a: [A.NECK, 0, 0.56, 0.34, 0.8], bob: 0.02 };
  // big head with a short hooked beak and an upright frill
  S.in(0.66, 0.56, 0.22, 0.98, () => {
    H = head(S, neck, jaw, HEAD.proto, sk);
    W = H.W;
    S.def = { rig: neck, wa: 1, tag: 'head' };
    S.seg([0.08, -0.04, 0.0], [0.17, -0.09, -0.05], 0.055, 0.02, { k: 0.05 });
    S.seg([0, 0.2, -0.12], [0, 0.2005, -0.11913], [0.3, 0.27], [0.3, 0.27], { rt: 0.036, k: 0.05 });
    S.def = {};
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.proto.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const Q = hide(sk);
  const or = col('#c0592a');
  const cr = col('#e8c890');
  const P: Painter = (x, y, z, nx, ny, nz, k, ao, cav) => {
    let c = Q(x, y, z, nx, ny, nz, k, ao, cav);
    if (k.tag === 'head' && nz > 0.1 && y > 0.76) {
      const q = W([0.13, 0.27, -0.1]);
      const d = Math.hypot(Math.abs(x) - q[0], y - q[1]);
      c = mix(c, d < 0.06 ? shade(or, 0.5) : d < 0.095 ? cr : or, 0.75 * smooth(0.76, 0.82, y));
    }
    return c;
  };
  S.mesh(g, [[0.45], [-0.02, 1.2], [-1.25, 0.4]], 0.0259, P, { m: M.SKIN });
  S.mesh(g, [[0.45], [0.2, 1.25], [0.39, 1.1]], 0.0145, P, { m: M.SKIN });
  H.deco(g, N1, J1);
}
