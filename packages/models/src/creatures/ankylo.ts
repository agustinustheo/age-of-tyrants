import { GOLD, LEATHER, STEEL, WOOD } from '../people/colours.ts';
import type { HumanOptions } from '../people/human.ts';
import { human } from '../people/human.ts';
import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import { col, mix, shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { noise, smooth } from '../shape/noise.ts';
import type { Painter } from '../shape/types.ts';
import { sides } from './colours.ts';
import type { Head } from './head.ts';
import { head } from './head.ts';
import { HEAD } from './heads.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import { limbs } from './limbs.ts';
import type { Frame } from './pieces.ts';
import { add, band, drape, horn } from './pieces.ts';

export function ankylo(g: Geo, p: number): void {
  const S = new Sculpt({ bob: 0.015, sig: 0.045 });
  const sk: HideOptions = {
    base: '#7d7650',
    belly: '#cdb887',
    dark: '#33331f',
    back: '#4b4a33',
    limb: '#67613f',
    pat: 'mottle',
    amt: 0.6,
    mottle: 0.9,
  };
  const tail = S.rig([A.TAIL, 0, 0.62, -0.78]);
  const neck = S.rig([A.NECK, 0, 0.64, 0.62, 0.5]);
  const jaw = S.rig(null, [A.NECK, 0, 0.64, 0.62, 0.5]);
  S.chain(
    [
      [0, 0.64, -0.86, 0.2, 0.17],
      [0, 0.72, -0.52, 0.43, 0.3],
      [0, 0.75, -0.08, 0.52, 0.36],
      [0, 0.7, 0.34, 0.45, 0.31],
      [0, 0.64, 0.62, 0.27, 0.22],
    ],
    { k: 0.1, tag: 'body' },
  )
    .chain(
      [
        [0, 0.64, -0.8, 0.21, 0.17],
        [0, 0.56, -1.14, 0.12, 0.11],
        [0, 0.53, -1.5, 0.07, 0.065],
        [0, 0.56, -1.78, 0.06, 0.055],
      ],
      { k: 0.1, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.66, 0.56, 0.25, 0.21],
        [0, 0.66, 0.8, 0.19, 0.165],
      ],
      { k: 0.08, rig: neck, wa: [0.1, 1], tag: 'neck' },
    );
  limbs(S, [
    { x: 0.36, z: -0.48, hip: 0.6, r: 0.12 },
    { x: 0.37, z: 0.38, hip: 0.54, r: 0.112, front: 1, splay: 0.05 },
  ]);
  S.def = { rig: tail, wa: 1, c: '#8d7c54' };
  S.ell([0.09, 0.56, -1.86], [0.12, 0.09, 0.15], { k: 0.04 }).ell(
    [0, 0.57, -1.97],
    [0.09, 0.08, 0.1],
    { k: 0.04 },
  );
  S.def = {};
  let W!: Frame;
  let H!: Head;
  const N1 = { a: [A.NECK, 0, 0.64, 0.62, 0.5], bob: 0.015 };
  // broad low head with a horn at each corner; the back is a dark banded shell
  S.in(0.68, 0.88, 0.16, 1, () => {
    H = head(S, neck, jaw, HEAD.ankylo, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.ankylo.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const Q = hide(sk);
  const sh = col('#3f3d33');
  const P: Painter = (x, y, z, nx, ny, nz, k, ao, cav) => {
    let c = Q(x, y, z, nx, ny, nz, k, ao, cav);
    if (k.tag === 'body' || k.tag === 'neck' || k.tag === 'tail' || k.tag === 'head') {
      const e =
        smooth(0.9, 0.8, z + (noise(x * 9, 5, y * 9) - 0.5) * 0.05) *
        smooth(0.0, 0.06, y - 0.62 + (noise(z * 7, 3, Math.abs(x) * 7) - 0.5) * 0.05);
      const gr = 1 - 0.5 * smooth(0.16, 0.04, Math.abs(((z * 4.2 + 40) % 1) - 0.5));
      c = mix(
        c,
        shade(
          sh,
          (0.75 + 0.5 * noise(x * 26, y * 26, z * 26)) * gr * (0.8 + 0.5 * Math.max(0, ny)),
        ),
        e * 0.95,
      );
    }
    return c;
  };
  S.mesh(g, [[0.72], [-0.03, 1.25], [-2.12, 0.74]], 0.0371, P, { m: M.SKIN });
  S.mesh(g, [[0.5], [0.3, 1.05], [0.728, 1.36]], 0.0195, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  horn(g, [W([0.16, 0.08, -0.06]), W([0.24, 0.12, -0.1]), W([0.31, 0.14, -0.16])], 0.055, {
    c: '#a89871',
    tip: '#e9ddba',
    flat: 0.8,
    s: 7,
    pin: N1,
  });
  horn(g, [W([0.15, -0.05, 0.0]), W([0.21, -0.09, -0.02]), W([0.27, -0.12, -0.06])], 0.045, {
    c: '#a89871',
    tip: '#e9ddba',
    flat: 0.8,
    s: 7,
    pin: N1,
  });
  for (const z of [0.5, 0.26, 0.02, -0.22, -0.46, -0.7]) {
    for (const a of [0.4, 0.95]) {
      const p = S.ray([0, 0.62, z], [Math.sin(a), Math.cos(a), 0]);
      if (p) {
        horn(
          g,
          [
            add(p, [Math.sin(a), Math.cos(a), 0], -0.015),
            add(p, [Math.sin(a), Math.cos(a), -0.3], 0.05),
          ],
          0.04,
          { c: '#b3a586', tip: '#ded3b6', n: 2, pin: { bob: 0.015 } },
        );
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = 0.46 - i * 0.26;
    const p = S.ray([0, 0.62, z], [1, -0.04, 0]);
    if (!p) {
      continue;
    }
    const l = 0.2 - Math.abs(i - 1.6) * 0.02;
    const q = [p[0] - 0.03, p[1], z];
    horn(g, [q, add(q, [l * 0.6, 0.02, -0.02]), add(q, [l * 1.1, 0.03, -0.1])], 0.065, {
      c: '#a4936a',
      tip: '#ece0bf',
      flat: 0.72,
      s: 7,
      pin: { bob: 0.015 },
    });
  }
  // gun carriage
  const t = S.top(-0.08) + 0.02;
  const b = { bob: 0.015 };
  drape(g, S, {
    y: 0.66,
    z0: -0.42,
    z1: 0.24,
    off: 0.075,
    drop: 0.1,
    team: 1,
    trim: GOLD,
    arc: 1.5,
    cut: 0.2,
  });
  g.box(0, t + 0.05, -0.22, 0.66, 0.06, 1.28, { c: WOOD, m: M.WOOD, ...b });
  for (const z of [-0.45, -0.05, 0.3]) {
    band(g, S, [0, 0.68, z], [0, 0, 1], 0.05, { off: 0.118, c: LEATHER, n: 22, pin: b });
  }
  for (const s of sides) {
    g.box(s * 0.15, t + 0.11, 0.0, 0.06, 0.22, 0.56, { c: '#7a5030', m: M.WOOD, tz: 0.7, ...b });
    g.at(
      s * 0.31,
      t + 0.16,
      -0.3,
      (k) => {
        k.cyl(0, -0.03, 0, 0.15, 0.15, 0.06, { c: '#5a3a20', m: M.WOOD, s: 14, bot: 1 });
        k.cyl(0, 0.031, 0, 0.05, 0.04, 0.03, { c: STEEL, m: M.METAL, s: 8 });
        k.cyl(0, -0.036, 0, 0.16, 0.16, 0.035, { c: STEEL, m: M.METAL, s: 14, open: 1 });
      },
      { rz: -s * 1.57, ...b },
    );
  }
  const Rr = { a: [A.RECOIL, 0, t + 0.25, 0], ...b };
  const y = t + 0.3;
  g.tube(
    [
      [0, y - 0.06, -0.56, 0.03, 0.03],
      [0, y - 0.06, -0.5, 0.055, 0.055],
      [0, y - 0.06, -0.46, 0.05, 0.05],
      [0, y - 0.05, -0.42, 0.14, 0.14],
      [0, y - 0.045, -0.36, 0.15, 0.15],
      [0, y - 0.03, -0.1, 0.135, 0.135],
      [0, y - 0.025, -0.08, 0.15, 0.15],
      [0, y - 0.02, -0.03, 0.15, 0.15],
      [0, y - 0.015, -0.01, 0.13, 0.13],
      [0, y + 0.02, 0.34, 0.112, 0.112],
      [0, y + 0.022, 0.36, 0.125, 0.125],
      [0, y + 0.026, 0.4, 0.125, 0.125],
      [0, y + 0.028, 0.42, 0.108, 0.108],
      [0, y + 0.06, 0.8, 0.098, 0.098],
      [0, y + 0.065, 0.83, 0.13, 0.13],
      [0, y + 0.072, 0.93, 0.135, 0.135],
      [0, y + 0.074, 0.95, 0.12, 0.12],
    ],
    {
      c: (_q, _a, i) => shade('#8d6a34', i === 6 || i === 7 || i === 10 || i === 11 ? 1.25 : 1),
      m: M.METAL,
      s: 16,
      ...Rr,
    },
  );
  g.tube(
    [
      [0, y + 0.074, 0.945, 0.085, 0.085],
      [0, y + 0.075, 0.953, 0.085, 0.085],
    ],
    { c: '#070605', s: 14, ...Rr },
  );
  g.cyl(0.2, t + 0.1, -0.52, 0.1, 0.1, 0.22, { c: '#5f3d22', m: M.WOOD, s: 10, ...b });
  const crew: [x: number, weapon: HumanOptions['weapon'], turned: number][] = [
    [0.21, 'none', -0.2],
    [-0.2, 'staff', 0.1],
  ];
  for (const [x, w, ry] of crew) {
    g.at(
      x,
      t + 0.112,
      -0.74,
      (k) => human(k, { still: 1, helm: 'kettle', armour: '#5a5a52', weapon: w }),
      { s: p, ry, ...b },
    );
  }
}
