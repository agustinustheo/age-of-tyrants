import { GOLD, WHITE } from '../people/colours.ts';
import { human } from '../people/human.ts';
import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import { sides } from './colours.ts';
import { facePlate, lames } from './armour.ts';
import type { Head } from './head.ts';
import { head } from './head.ts';
import { HEAD } from './heads.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import { limbs } from './limbs.ts';
import type { Frame } from './pieces.ts';
import { band, drape } from './pieces.ts';

/** `iron`: the fort of the elite is plated, and so is the long neck. */
export function brachio(g: Geo, p: number, iron = false): void {
  const B = 0.03;
  const S = new Sculpt({ bob: B, sig: 0.09 });
  const sk: HideOptions = {
    base: '#8b8570',
    belly: '#cbc1a6',
    dark: '#4d4b3a',
    back: '#5f5c49',
    limb: '#7a7463',
    pat: 'net',
    freq: 7,
    amt: 0.7,
    mottle: 0.8,
    size: 2.3,
    ...(iron ? { base: '#6f6b60', dark: '#2f2e27', back: '#45433a', limb: '#5a564b' } : {}),
  };
  const wall = iron ? { c: '#8d949b', m: M.METAL } : { c: '#7a5230', m: M.WOOD };
  const merlon = iron ? { c: '#b0b6bc', m: M.METAL } : { c: '#8a5f38', m: M.WOOD };
  const tail = S.rig([A.TAIL, 0, 1.8, -1.1]);
  const neck = S.rig([A.NECK, 0, 2.35, 0.95, 0.45]);
  const jaw = S.rig(null, [A.NECK, 0, 2.35, 0.95, 0.45]);
  S.chain(
    [
      [0, 1.78, -1.3, 0.26, 0.32],
      [0, 1.95, -0.85, 0.5, 0.56],
      [0, 2.02, -0.2, 0.66, 0.74],
      [0, 2.14, 0.45, 0.6, 0.7],
      [0, 2.32, 0.95, 0.36, 0.44],
    ],
    { k: 0.2, tag: 'body' },
  )
    .ell([0.38, 1.72, -0.8], [0.24, 0.46, 0.42], { k: 0.18 })
    .ell([0.4, 1.98, 0.56], [0.22, 0.46, 0.36], { k: 0.16 })
    .chain(
      [
        [0, 1.8, -1.2, 0.29, 0.34],
        [0, 1.45, -1.85, 0.16, 0.2],
        [0, 1.05, -2.45, 0.08, 0.1],
        [0, 0.8, -3.0, 0.02, 0.022],
      ],
      { k: 0.18, rig: tail, wa: [0, 1], tag: 'tail' },
    );
  S.chain(
    [
      [0, 2.3, 0.85, 0.36, 0.44],
      [0, 2.75, 1.22, 0.24, 0.29],
      [0, 3.3, 1.45, 0.18, 0.21],
      [0, 3.85, 1.56, 0.145, 0.165],
      [0, 4.3, 1.62, 0.125, 0.135],
      [0, 4.5, 1.7, 0.115, 0.12],
    ],
    { k: 0.18, rig: neck, wa: [0.05, 1], tag: 'neck' },
  );
  limbs(S, [
    { x: 0.42, z: -0.78, hip: 1.62, r: 0.2, toes: [-0.6, 0, 0.6] },
    { x: 0.46, z: 0.6, hip: 1.95, knee: 0.9, r: 0.19, front: 1, toes: [-0.6, 0, 0.6] },
  ]);
  let W!: Frame;
  let H!: Head;
  const N1 = { a: [A.NECK, 0, 2.35, 0.95, 0.45], bob: B };
  // small head with the high nasal arch
  S.in(4.52, 1.74, 0.22, 1.15, () => {
    H = head(S, neck, jaw, HEAD.brachio, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.brachio.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[1], [-0.05, 3.0], [-3.1, 1.75]], 0.0728, P, { m: M.SKIN });
  S.mesh(g, [[0.5], [2.95, 4.2], [1.0, 2.0]], 0.0504, P, { m: M.SKIN });
  S.mesh(g, [[0.4], [4.17, 5], [1.3, 2.5]], 0.0235, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  // howdah: caparison, timber fort, tower and archers
  const b = { bob: B };
  const t = S.top(-0.1);
  drape(g, S, {
    y: 1.95,
    z0: -0.95,
    z1: 0.5,
    off: 0.05,
    drop: 0.55,
    team: 1,
    trim: GOLD,
    nz: 12,
    n: 11,
    arc: 1.7,
    cut: 0.35,
  });
  for (const z of [-0.7, -0.1, 0.4]) {
    band(g, S, [0, 1.95, z], [0, 0, 1], 0.09, { off: 0.1, n: 26, pin: b });
  }
  const y = t + 0.08;
  const W1 = 1.42;
  const D = 1.58;
  const z0 = -0.18;
  g.box(0, y, z0, W1, 0.09, D, { c: '#5a3a20', m: M.WOOD, ...b });
  for (const [x, z, w, d] of [
    [0, D / 2, W1, 0.07],
    [0, -D / 2, W1, 0.07],
    [W1 / 2, 0, 0.07, D],
    [-W1 / 2, 0, 0.07, D],
  ]) {
    g.box(x, y + 0.08, z0 + z, w, 0.28, d, { ...wall, ...b });
    for (let i = -2; i < 3; i++) {
      g.box(
        x + (w > 0.5 ? i * 0.29 : 0),
        y + 0.36,
        z0 + z + (d > 0.5 ? i * 0.32 : 0),
        w > 0.5 ? 0.14 : 0.08,
        0.11,
        d > 0.5 ? 0.14 : 0.08,
        { ...merlon, ...b },
      );
    }
    for (let i = -1; i < 2; i++) {
      const px = x + (w > 0.5 ? i * 0.36 : Math.sign(x) * 0.045);
      const pz = z0 + z + (d > 0.5 ? i * 0.4 : Math.sign(z) * 0.045);
      g.at(
        px,
        y + 0.22,
        pz,
        (k) => k.cyl(0, 0, 0, 0.1, 0.1, 0.02, { team: 1, c: WHITE, m: M.WOOD, s: 10 }),
        { rx: w > 0.5 ? Math.sign(z) * 1.57 : 0, rz: d > 0.5 ? -Math.sign(x) * 1.57 : 0, ...b },
      );
    }
  }
  for (const x of sides) {
    for (const z of sides) {
      g.box((x * W1) / 2, y - 0.04, z0 + (z * D) / 2, 0.12, 0.62, 0.12, {
        c: '#5a3a20',
        m: M.WOOD,
        ...b,
      });
      g.cone(
        [(x * W1) / 2, y + 0.57, z0 + (z * D) / 2],
        [(x * W1) / 2, y + 0.75, z0 + (z * D) / 2],
        0.06,
        { c: GOLD, m: M.METAL, ...b },
      );
    }
  }
  g.box(0, y + 0.08, z0 - 0.26, 0.56, 0.74, 0.54, {
    ...(iron ? wall : { c: '#8a5c34', m: M.WOOD }),
    ...b,
  });
  g.box(0, y + 0.8, z0 - 0.26, 0.68, 0.06, 0.66, { c: '#5a3a20', m: M.WOOD, ...b });
  g.box(0, y + 0.3, z0 + 0.015, 0.18, 0.3, 0.02, { c: '#1c120b', ...b });
  g.cyl(0, y + 0.86, z0 - 0.26, 0.48, 0.02, 0.5, { c: WHITE, team: 1, m: M.TILE, s: 8, ...b });
  g.rod([0, y + 1.3, z0 - 0.26], [0, y + 1.82, z0 - 0.26], 0.018, { c: GOLD, ...b });
  g.flag(0, y + 1.8, z0 - 0.26, 0.6, 0.26, b);
  if (iron) {
    const plate = { c: '#9aa1a8', trim: GOLD, sides: true };
    lames(
      g,
      S,
      [
        [0, 2.4, 0.95],
        [0, 2.75, 1.22],
        [0, 3.3, 1.45],
        [0, 3.85, 1.56],
        [0, 4.3, 1.62],
      ],
      11,
      { ...plate, arc: [1.5, 2.1], off: 0.04, lift: 0.045, spikes: 0.2 },
    );
    facePlate(g, S, W, HEAD.brachio, N1, { ...plate, plume: 0.4 });
    for (const s of sides) {
      const x = (s * W1) / 2;
      g.rod([x, y + 0.6, z0 + D / 2], [x, y + 1.5, z0 + D / 2], 0.018, { c: GOLD, ...b });
      g.flag(x, y + 1.48, z0 + D / 2, 0.5, 0.24, b);
    }
  }
  for (const [x, z, r] of [
    [0.42, 0.5, 0.4],
    [-0.42, 0.5, -0.3],
    [0.44, 0.06, 1.57],
    [-0.44, 0.06, -1.57],
    [0, 0.52, 0],
  ]) {
    g.at(
      x,
      y + 0.08,
      z0 + z,
      (k) =>
        human(k, {
          still: 1,
          weapon: 'bow',
          helm: 'spike',
          helmC: GOLD,
          ...(iron ? { armour: '#a9b0b7', dress: 'mail', plume: 0.14 } : {}),
        }),
      { s: p, ry: r, ...b },
    );
  }
}
