import { BONE, BRONZE, GOLD, LEATHER, WOOD } from '../people/colours.ts';
import { human } from '../people/human.ts';
import type { Pin } from '../sculpt/sculpt.ts';
import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import { mix } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { smooth } from '../shape/noise.ts';
import type { Vec } from '../shape/types.ts';
import { sides } from './colours.ts';
import { facePlate, lames } from './armour.ts';
import type { Head } from './head.ts';
import { head } from './head.ts';
import { HEAD } from './heads.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import { limbs } from './limbs.ts';
import type { Frame } from './pieces.ts';
import { add, band, drape, horn, sheet } from './pieces.ts';
import { skull } from './skull.ts';

/** `bone`: after its upgrade its thrower is built of the bones of giants. */
export function stego(g: Geo, p: number, bone = false): void {
  const S = new Sculpt({ bob: 0.02, sig: 0.045 });
  const sk: HideOptions = {
    base: '#a5763f',
    belly: '#e0c48c',
    dark: '#4a2a18',
    back: '#6b3f22',
    limb: '#6f4b2c',
    pat: 'bands',
    freq: 8.5,
    amt: 0.7,
    mottle: 0.7,
    ...(bone ? { base: '#6d5a4c', belly: '#c3ad8c', dark: '#1f1713', back: '#3d2d26' } : {}),
  };
  const wood = bone ? { c: BONE, m: M.PLAIN } : { c: WOOD, m: M.WOOD };
  const beam = bone ? { c: '#c9bd98', m: M.PLAIN } : { c: '#7a5030', m: M.WOOD };
  const tail = S.rig([A.TAIL, 0, 0.95, -0.78]);
  const neck = S.rig([A.NECK, 0, 0.72, 0.52, 0.6]);
  const jaw = S.rig(null, [A.NECK, 0, 0.72, 0.52, 0.6]);
  S.chain(
    [
      [0, 0.96, -0.88, 0.15, 0.2],
      [0, 1.1, -0.56, 0.27, 0.35],
      [0, 1.12, -0.16, 0.33, 0.42],
      [0, 0.95, 0.22, 0.29, 0.37],
      [0, 0.76, 0.52, 0.18, 0.23],
    ],
    { k: 0.1, tag: 'body' },
  )
    .ell([0.21, 0.98, -0.52], [0.14, 0.32, 0.26], { k: 0.09 })
    .ell([0.21, 0.74, 0.3], [0.11, 0.2, 0.15], { k: 0.07 })
    .chain(
      [
        [0, 0.98, -0.78, 0.17, 0.22],
        [0, 0.88, -1.15, 0.11, 0.14],
        [0, 0.8, -1.5, 0.065, 0.08],
        [0, 0.84, -1.86, 0.03, 0.034],
      ],
      { k: 0.1, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.78, 0.46, 0.19, 0.24],
        [0, 0.74, 0.74, 0.12, 0.15],
        [0, 0.78, 0.96, 0.082, 0.1],
        [0, 0.84, 1.12, 0.066, 0.074],
      ],
      { k: 0.1, rig: neck, wa: [0.1, 1], tag: 'neck' },
    );
  limbs(S, [
    { x: 0.24, z: -0.5, hip: 0.95, r: 0.118, toes: [-0.6, 0, 0.6] },
    { x: 0.24, z: 0.34, hip: 0.58, r: 0.09, front: 1, splay: 0.05 },
  ]);
  let W!: Frame;
  let H!: Head;
  const N1 = { a: [A.NECK, 0, 0.72, 0.52, 0.6], bob: 0.02 };
  S.in(0.87, 1.14, 0.12, 1.25, () => {
    H = head(S, neck, jaw, HEAD.stego, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.stego.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[0.6], [-0.03, 1.7], [-1.95, 1.0]], 0.0378, P, { m: M.SKIN });
  S.mesh(g, [[0.3], [0.45, 1.15], [0.988, 1.7]], 0.016, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  // two rows of broad leaf-shaped plates, tallest over the hips
  for (let i = 0; i < 13; i++) {
    const s = i % 2 ? 1 : -1;
    const t = i / 12;
    const z = 0.92 - t * 2.3;
    if (z > 0.2 && z < 0.5) {
      continue;
    }
    const mid = z < 0.3 && z > -0.55;
    const h = 0.13 + Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.05)), 1.3) * 0.43;
    const w = h * 0.36;
    const y0 = S.top(z);
    const x = (mid ? 0.13 : 0.04) * s;
    const y = mid ? S.top(z, 0.13) : y0;
    const lean = (mid ? 0.3 : 0.14) * s;
    const p = [x, y - 0.04, z];
    const pin = S.pin([0, y0, z]);
    const up = [Math.sin(lean), Math.cos(lean), 0];
    const Q = (u: number, v: number, d: number): Vec =>
      add(
        add(add(p, up, v * h), [0, 0, 1], u * w - v * h * 0.2),
        [Math.cos(lean), -Math.sin(lean), 0],
        d,
      );
    const wd = (v: number): number => Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + v * 0.8)), 0.8);
    for (const d of [1, -1]) {
      const G = Array.from({ length: 7 }, (_, a) =>
        Array.from({ length: 5 }, (_, b) => {
          const v = a / 6;
          const u = b / 2 - 1;
          return Q(u * wd(v), v, d * 0.022 * (1 - u * u) * (1 - v * 0.8));
        }),
      );
      sheet(g, d > 0 ? G : G.map((r) => [...r].reverse()), () => ({
        m: M.PLAIN,
        ...pin,
        cv: (a, b) =>
          mix(
            bone
              ? mix('#2a1512', '#7d2318', smooth(0, 0.6, a / 6))
              : mix('#5a3018', '#a85a28', smooth(0, 0.6, a / 6)),
            bone ? '#e8dcb8' : '#e0b468',
            smooth(0.5, 1, a / 6 + Math.abs(b / 2 - 1) * 0.35) * 0.8,
          ),
      }));
    }
  }
  for (const [z, l] of [
    ...(bone ? [[-1.45, 0.46]] : []),
    [-1.62, bone ? 0.44 : 0.36],
    [-1.77, bone ? 0.38 : 0.32],
  ]) {
    const y = S.top(z) - 0.03;
    horn(
      g,
      [
        [0.02, y, z],
        [0.15, y + 0.1, z - 0.06],
        [l * 0.86, y + 0.16, z - l * 0.5],
      ],
      0.036,
      { c: '#a89871', tip: '#efe3c2', s: 7, pin: S.pin([0, y, z]) },
    );
  }
  // stone thrower on a pack frame
  const t = S.top(-0.1);
  drape(g, S, { y: 1.0, z0: -0.42, z1: 0.2, off: 0.03, drop: 0.2, team: 1, trim: GOLD, arc: 1.8 });
  g.box(0, t + 0.03, -0.12, 0.32, 0.05, 0.7, { ...wood, bob: 0.02 });
  for (const s of sides) {
    g.box(s * 0.14, t + 0.08, 0.02, 0.05, 0.34, 0.07, { ...beam, bob: 0.02 });
    g.rod([s * 0.14, t + 0.4, 0.02], [s * 0.14, t + 0.06, -0.36], 0.022, { c: wood.c, bob: 0.02 });
  }
  g.box(0, t + 0.4, 0.02, 0.36, 0.05, 0.07, { ...beam, bob: 0.02 });
  if (bone) {
    boneFrame(g, S, W, N1, t);
  }
  g.cyl(-0.13, t + 0.13, -0.3, 0.05, 0.05, 0.26, {
    c: BRONZE,
    m: M.METAL,
    r: [0, 0, -1.57],
    bob: 0.02,
  });
  const L = [A.SLING, 0, t + 0.12, 0.02];
  g.rod([0, t + 0.12, 0.02], [0, t + 0.45, -0.64], bone ? 0.036 : 0.026, {
    c: bone ? BONE : '#54351b',
    a: L,
    bob: 0.02,
  });
  g.cyl(0, t + 0.43, -0.68, 0.06, 0.11, 0.07, { c: LEATHER, a: L, bob: 0.02 });
  g.ball(0, t + 0.53, -0.69, bone ? 0.105 : 0.08, bone ? 0.105 : 0.08, bone ? 0.105 : 0.08, {
    c: bone ? '#4c4744' : '#77736b',
    m: M.STONE,
    s: 8,
    k: 6,
    lump: 0.08,
    a: L,
    bob: 0.02,
  });
  for (const z of [-0.36, 0.14]) {
    band(g, S, [0, 1, z], [0, 0, 1], 0.04, { off: 0.07, n: 20, pin: { bob: 0.02 } });
  }
  const rt = S.top(0.36);
  g.at(
    0,
    rt - 0.22 * p,
    0.34,
    (k) =>
      human(k, {
        seated: 1,
        reins: 1,
        wide: 0.8,
        helm: 'kettle',
        weapon: 'none',
        armour: '#6d6a62',
        ...(bone ? { helm: 'horn', helmC: BONE, armour: '#8a7a5c' } : {}),
      }),
    { s: p, bob: 0.02 },
  );
}

/** Ribs that rise beside the thrower, a skull before it, and plates of bone on the neck and the face. */
function boneFrame(g: Geo, S: Sculpt, W: Frame, pin: Pin, t: number): void {
  const b = { bob: 0.02 };
  for (const z of [-0.34, -0.14, 0.06]) {
    horn(
      g,
      [
        [0.15, t + 0.05, z],
        [0.34, t + 0.16, z - 0.01],
        [0.38, t + 0.42, z - 0.04],
        [0.24, t + 0.66, z - 0.08],
      ],
      0.04,
      { c: '#cbbf9b', tip: '#f3ead0', s: 7, n: 4, pow: 0.6, pin: b },
    );
  }
  g.at(0, t + 0.42, 0.14, (k) => skull(k, [A.NONE, 0, 0, 0], '#b5a67e'), { s: 0.3, rx: 0.2, ...b });
  const plate = { c: '#d3c8a4', m: M.PLAIN, trim: BRONZE, sides: true };
  lames(
    g,
    S,
    [
      [0, 0.77, 0.52],
      [0, 0.74, 0.74],
      [0, 0.78, 0.96],
    ],
    4,
    { ...plate, arc: [1.5, 1.7], off: 0.02, lift: 0.025, studs: 0.016 },
  );
  facePlate(g, S, W, HEAD.stego, pin, plate);
}
