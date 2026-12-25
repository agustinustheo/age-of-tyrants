// what villagers bring home. Berries and grain ride in a basket on the hip, logs and meat lie across the shoulders,
// gold and stone hang from a yoke and fish from the spear that caught them, so every load shows from every side
import { A, M } from '../shape/channels.ts';
import { col } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import type { BallOptions, Surface, TubeOptions } from '../shape/types.ts';
import { BONE, cos, sin } from './colours.ts';
import { fishSpear } from './fisher.ts';
import { human } from './human.ts';
import type { Wears } from './villagers.ts';
import { MAN } from './villagers.ts';

const wicker = (
  g: Geo,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  o: TubeOptions = {},
): void => {
  g.tube(
    [
      [x, y - h, z, r * 0.72, r * 0.72],
      [x, y - h * 0.5, z, r * 0.92, r * 0.92],
      [x, y, z, r, r],
      [x, y + 0.006, z, r * 0.86, r * 0.86],
      [x, y - 0.012, z, 0.004, 0.004],
    ],
    { cell: 'straw', c: '#a97a42', vr: [0.45, 0.75], s: 12, ...o },
  );
  g.tube(
    [
      [x, y - 0.012, z, r * 1.03, r * 1.03],
      [x, y + 0.008, z, r * 1.05, r * 1.05],
      [x, y + 0.012, z, r * 0.94, r * 0.94],
    ],
    { c: '#7d5429', m: M.THATCH, s: 12, open: 1, ...o },
  );
};

const lumps = (
  g: Geo,
  x: number,
  y: number,
  z: number,
  r: number,
  list: Lump[],
  o?: BallOptions,
): void =>
  list.forEach(([a, d, u, s, c, sy = 0.8], i) =>
    g.ball(x + sin(a) * d * r, y + u, z + cos(a) * d * r, s, s * sy, s * 0.92, {
      c,
      s: 6,
      k: 4,
      r: [a, i, a * 2],
      ...o,
    }),
  );

/** A fish that hangs from its mouth at 0, with the tail down. */
function hung(g: Geo, n: number, o: Surface): void {
  const back = '#5f7d92';
  const side = '#d9e8f0';
  const belly = '#ffffff';
  g.tube(
    [
      [0, 0, 0, 0.01, 0.012],
      [0, -0.12 * n, 0.002, 0.024, 0.04],
      [0, -0.36 * n, 0.004, 0.032, 0.056],
      [0, -0.62 * n, 0.002, 0.022, 0.04],
      [0, -0.84 * n, 0, 0.009, 0.015],
    ],
    {
      c: (_, a) => (cos(a) > 0.45 ? back : cos(a) < -0.45 ? belly : side),
      s: 10,
      ...o,
    },
  );
  const fin = { c: back, ...o };
  g.two(
    [
      [0, -0.8 * n, 0],
      [0, -n, -0.055],
      [0, -0.93 * n, 0],
      [0, -n, 0.055],
    ],
    fin,
  );
  g.two(
    [
      [0, -0.28 * n, -0.05],
      [0, -0.56 * n, -0.075],
      [0, -0.56 * n, -0.035],
    ],
    fin,
  );
  for (const s of [1, -1]) {
    g.ball(s * 0.02, -0.12 * n, 0.012, 0.006, 0.009, 0.009, { c: '#1c2226', s: 5, k: 4, ...o });
  }
}

/** The spear across the shoulders, with fish on both ends. */
function catchOf(g: Geo): void {
  const y = 0.668;
  const z = -0.1;
  g.at(0, y, z, (k) => fishSpear(k, {}, 0.64, 0.52), { ry: Math.PI / 2 });
  for (const e of [-1, 1]) {
    const { a } = g.joints({ a: [e > 0 ? A.ARM : A.ARMB, e * 0.42, y, z, 0.25] });
    for (const [x, dz, turn, n, low] of [
      [0.365, 0.01, 1.05, 0.33, 0.035],
      [0.485, -0.01, 2.1, 0.3, 0.05],
    ]) {
      g.rod([e * x, y, z], [e * x, y - low, z + dz], 0.0045, { c: '#d6bd8a', s: 4, a });
      g.at(e * x, y - low, z + dz, (k) => hung(k, n, { a }), { ry: e * turn });
    }
  }
}

export function carrier(g: Geo, load: Load, who: Wears = MAN): void {
  const hip = load === 'berries' || load === 'grain';
  human(g, {
    ...who,
    weapon: 'none',
    haul: hip ? 'hip' : 'back',
  });
  g.mark('gear');
  if (hip) {
    const x = 0.28;
    const y = 0.475;
    const z = 0.137;
    const r = 0.103;
    wicker(g, x, y, z, r, 0.15);
    if (load === 'berries') {
      lumps(g, x, y, z, r, [
        [0, 0, 0.03, 0.062, '#a82b45'],
        ...Array.from({ length: 9 }, (_, i): Lump => [
          i * 0.698,
          0.6,
          0.012 + (i % 3) * 0.01,
          0.036,
          ['#b8324a', '#8f2140', '#c8485a', '#5d7d33'][i % 4],
          0.95,
        ]),
      ]);
    } else {
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4;
        const d = 0.75 * Math.sqrt(i / 13) * r;
        const p = [x + sin(a) * d * 0.7, y - 0.02, z + cos(a) * d * 0.7];
        const q = [
          x + 0.015 + sin(a) * d * 1.5,
          y + 0.15 + (i % 3) * 0.022,
          z + 0.04 + cos(a) * d * 1.5,
        ];
        const c = ['#d8ae4c', '#e6c468', '#c4963a'][i % 3];
        g.rod(p, q, 0.0065, { c: '#c9a24a', s: 4 });
        g.ball(q[0], q[1], q[2], 0.017, 0.042, 0.017, { c, s: 5, k: 4 });
      }
    }
  } else if (load === 'wood') {
    const y = 0.665;
    const z = -0.135;
    [
      [0, 0, 0.037, 0.33],
      [0.066, -0.004, 0.033, 0.3],
      [0.034, 0.058, 0.034, 0.34],
      [-0.03, 0.056, 0.028, 0.27],
    ].forEach(([dz, dy, r, n], i) => {
      const k = (i % 2 ? 1 : -1) * 0.02;
      const Z = z - dz * 0.9;
      const Y = y + dy;
      g.tube(
        [
          [-n + k, Y, Z, r, r],
          [k, Y + 0.003, Z, r * 1.04, r * 1.04],
          [n + k, Y, Z, r * 0.95, r * 0.95],
        ].map((p) => p),
        { cell: 'wood', c: ['#7c5532', '#6a4527', '#8a6039', '#74502f'][i], s: 8 },
      );
      for (const e of [-1, 1]) {
        g.cyl(e * n + k + e * 0.001, Y, Z, r * 0.93, r * 0.93, 0.012, {
          c: '#dcb67c',
          r: [0, 0, 1.5708],
          s: 8,
        });
      }
    });
    for (const e of [-1, 1]) {
      g.tube(
        [
          [e * 0.15 - 0.012, y + 0.024, z - 0.012, 0.082, 0.078],
          [e * 0.15 + 0.012, y + 0.024, z - 0.012, 0.082, 0.078],
        ],
        { c: '#c9ab74', s: 10, open: 1 },
      );
    }
  } else if (load === 'meat') {
    const y = 0.672;
    const z = -0.135;
    g.tube(
      [
        [-0.27, y, z, 0.02, 0.02],
        [-0.21, y + 0.005, z - 0.005, 0.06, 0.062],
        [-0.08, y + 0.012, z - 0.012, 0.075, 0.078],
        [0.06, y + 0.012, z - 0.012, 0.07, 0.074],
        [0.17, y + 0.004, z - 0.004, 0.042, 0.044],
        [0.24, y, z, 0.024, 0.026],
      ],
      {
        c: (t) => col(t < 0.12 || t > 0.9 ? '#e2c4ae' : t > 0.3 && t < 0.5 ? '#c9705c' : '#ad4c3c'),
        s: 10,
      },
    );
    g.rod([0.22, y, z], [0.35, y, z], 0.016, { c: BONE, s: 6 });
    for (const k of [-1, 1]) {
      g.ball(0.36, y + k * 0.014, z, 0.02, 0.02, 0.022, { c: BONE, s: 6, k: 4 });
    }
    g.rod([-0.25, y, z], [-0.33, y, z], 0.015, { c: BONE, s: 6 });
    g.ball(-0.335, y, z, 0.022, 0.024, 0.022, { c: BONE, s: 6, k: 4 });
  } else if (load === 'fish') {
    catchOf(g);
  } else {
    const y = 0.665;
    const z = -0.1;
    g.tube(
      [
        [-0.44, y - 0.02, z, 0.013, 0.013],
        [-0.2, y, z, 0.017, 0.017],
        [0.2, y, z, 0.017, 0.017],
        [0.44, y - 0.02, z, 0.013, 0.013],
      ],
      { cell: 'wood', c: '#a07448', s: 7 },
    );
    for (const e of [-1, 1]) {
      const a = [e > 0 ? A.ARM : A.ARMB, e * 0.42, y - 0.02, z, 0.3];
      const x = e * 0.42;
      const b = 0.3;
      const r = 0.098;
      for (let i = 0; i < 3; i++) {
        const t = i * 2.094 + 0.5;
        g.rod([x, y - 0.02, z], [x + sin(t) * r, b, z + cos(t) * r], 0.0055, {
          c: '#d6bd8a',
          s: 4,
          a,
        });
      }
      wicker(g, x, b, z, r, 0.1, { a });
      const G = load === 'gold';
      lumps(
        g,
        x,
        b,
        z,
        r,
        G
          ? [
              [0, 0, 0.035, 0.052, '#f3c33c'],
              [0.4, 0.6, 0.012, 0.042, '#ffd95e'],
              [1.7, 0.6, 0.016, 0.038, '#dfa420'],
              [2.9, 0.62, 0.01, 0.044, '#f7cf4c'],
              [4.1, 0.6, 0.015, 0.04, '#ffe27e'],
              [5.3, 0.58, 0.012, 0.042, '#e8b02c'],
              [2.3, 0.3, 0.06, 0.034, '#ffe588'],
            ]
          : [
              [0.3, 0.3, 0.035, 0.062, '#b9bcc0'],
              [2.2, 0.55, 0.02, 0.054, '#8e9297'],
              [4.2, 0.5, 0.024, 0.058, '#a4a8ad'],
              [5.4, 0.62, 0.012, 0.044, '#cdd0d3'],
              [3.1, 0.2, 0.072, 0.042, '#c4c7ca'],
            ],
        { a, ...(G ? { m: M.METAL } : { s: 5, k: 3, m: M.STONE }) },
      );
    }
  }
  g.mark('');
}

export type Load = 'berries' | 'grain' | 'meat' | 'wood' | 'gold' | 'stone' | 'fish';
/** Angle, distance from the middle, height, size, colour, and how flat it is. */
type Lump = [angle: number, out: number, up: number, size: number, c: string, flat?: number];
