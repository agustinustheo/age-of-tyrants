// Trees, bushes, mines and fish.
import { A, M } from './shape/channels.ts';
import { mix, shade } from './shape/colour.ts';
import type { Geo } from './shape/geo.ts';
import type { Colour, Vec } from './shape/types.ts';

export const leaf = (
  g: Geo,
  x: number,
  y: number,
  z: number,
  r: number,
  c: Colour,
  seed: number,
  sq = 0.8,
): Geo =>
  g.ball(x, y, z, r, r * sq, r, {
    c: (p) =>
      mix(shade(c, 0.55), shade(c, 1.25), Math.max(0, Math.min(1, (p[1] / (r * sq) + 1) / 2))),
    m: M.LEAF,
    lump: 0.13,
    seed,
    s: 7,
    k: 5,
    a: [A.WIND, 0, 0, 0],
  });

export const NATURE = {
  oak: (g, v) => {
    const h = 0.8 + v * 0.12;
    const c = ['#6d8a34', '#86953a', '#55752f'][v % 3];
    g.tube(
      [
        [0, -0.1, 0, 0.13, 0.13],
        [0.03, h * 0.6, 0, 0.08, 0.08],
        [0.05, h + 0.2, 0.02, 0.05, 0.05],
      ],
      { c: '#4e3824', m: M.WOOD, s: 6 },
    );
    leaf(g, 0, h + 0.55, 0, 0.58, c, v);
    leaf(g, 0.36, h + 0.3, 0.12, 0.38, shade(c, 0.9), v + 2);
    leaf(g, -0.32, h + 0.28, -0.16, 0.4, shade(c, 0.95), v + 4);
    leaf(g, 0.02, h + 0.95, -0.05, 0.38, shade(c, 1.1), v + 6);
  },
  redwood: (g, v) => {
    const h = 2.3 + v * 0.35;
    const c = ['#3f6236', '#4a6b34', '#38593a'][v % 3];
    g.tube(
      [
        [0, -0.1, 0, 0.18, 0.18],
        [0, 0.4, 0, 0.11, 0.11],
        [0, h, 0, 0.03, 0.03],
      ],
      { c: '#6a4028', m: M.WOOD, s: 7 },
    );
    for (let i = 0; i < 5; i++) {
      g.cyl(0, 0.75 + i * h * 0.17, 0, 0.62 - i * 0.1, 0.1, 0.62, {
        c: (p) => (p[1] < 0.1 ? shade(c, 0.6) : shade(c, 1.15)),
        m: M.LEAF,
        s: 8,
        off: i,
      });
    }
  },
  fern: (g, v) => {
    const h = 1.1 + v * 0.3;
    const c = '#6f9637';
    g.tube(
      [
        [0, -0.1, 0, 0.1, 0.1],
        [0.06, h * 0.5, 0, 0.075, 0.075],
        [0, h, 0.04, 0.085, 0.085],
      ],
      { c: '#5b4630', m: M.THATCH, s: 6 },
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + v;
      const s = Math.sin(a);
      const q = Math.cos(a);
      const P = (r: number, y: number, w: number): [Vec, Vec] => [
        [s * r + q * w, y, q * r - s * w + 0.04],
        [s * r - q * w, y, q * r + s * w + 0.04],
      ];
      const [p0, p1] = P(0.05, h, 0.03);
      const [q0, q1] = P(0.45, h + 0.22, 0.13);
      const [r0, r1] = P(0.85, h - 0.02, 0.07);
      const [e0] = P(1.05, h - 0.3, 0);
      g.two([p0, p1, q1, q0], { c: shade(c, 0.75), m: M.LEAF });
      g.two([q0, q1, r1, r0], { c, m: M.LEAF });
      g.two([r0, r1, e0], { c: shade(c, 1.2), m: M.LEAF });
    }
  },
  palm: (g, v) => {
    const h = 1.9 + v * 0.35;
    const c = '#6a8c3a';
    const bx = 0.22;
    g.tube(
      [
        [0, -0.1, 0, 0.11, 0.11],
        [0.08, h * 0.5, 0, 0.07, 0.07],
        [bx, h, 0, 0.06, 0.06],
      ],
      { c: '#7a5c3a', m: M.THATCH, s: 6 },
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + v;
      const s = Math.sin(a);
      const q = Math.cos(a);
      const P = (r: number, y: number, w: number): [Vec, Vec] => [
        [bx + s * r + q * w, y, q * r - s * w],
        [bx + s * r - q * w, y, q * r + s * w],
      ];
      const [p0, p1] = P(0.03, h, 0.03);
      const [q0, q1] = P(0.4, h + 0.14, 0.12);
      const [r0, r1] = P(0.75, h - 0.1, 0.08);
      const [e0] = P(0.95, h - 0.45, 0);
      g.two([p0, p1, q1, q0], { c: shade(c, 0.7), m: M.LEAF });
      g.two([q0, q1, r1, r0], { c, m: M.LEAF });
      g.two([r0, r1, e0], { c: shade(c, 1.2), m: M.LEAF });
    }
    for (let i = 0; i < 3; i++) {
      g.ball(bx + Math.sin(i * 2) * 0.09, h - 0.07, Math.cos(i * 2) * 0.09, 0.05, 0.06, 0.05, {
        c: '#8a4a22',
        s: 5,
        k: 4,
      });
    }
  },
  pine: (g, v) => {
    const h = 1.8 + v * 0.35;
    const c = '#37554a';
    g.tube(
      [
        [0, -0.1, 0, 0.11, 0.11],
        [0, h, 0, 0.02, 0.02],
      ],
      { c: '#4a3526', m: M.WOOD, s: 6 },
    );
    for (let i = 0; i < 4; i++) {
      const y = 0.4 + i * h * 0.2;
      const r = 0.62 - i * 0.13;
      g.cyl(0, y, 0, r, 0.06, 0.66, {
        c: (p) => (p[1] < 0.1 ? shade(c, 0.6) : c),
        m: M.LEAF,
        s: 8,
        off: i * 0.6,
      });
      g.cyl(0, y + 0.17, 0, r * 0.78, 0.05, 0.52, { c: '#eef3f6', s: 8, off: i * 0.6 });
    }
  },
  bush: (g, v) => {
    leaf(g, 0, 0.22, 0, 0.34, '#4f6f30', v, 0.75);
    leaf(g, 0.2, 0.17, 0.12, 0.24, '#587a34', v + 3, 0.75);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = 0.26 + (i % 3) * 0.05;
      g.ball(Math.sin(a) * r, 0.2 + (i % 4) * 0.08, Math.cos(a) * r, 0.045, 0.045, 0.045, {
        c: i % 3 ? '#b3203c' : '#d8455a',
        s: 5,
        k: 4,
      });
    }
  },
  gold: (g, v) => {
    const R = (i: number): number => {
      const x = Math.sin(i * 91.7 + v * 13) * 43758.5;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 6; i++) {
      g.ball(
        (R(i) - 0.5) * 0.6,
        0.1 + R(i + 9) * 0.1,
        (R(i + 3) - 0.5) * 0.6,
        0.16 + R(i + 5) * 0.12,
        0.18 + R(i + 6) * 0.16,
        0.16 + R(i + 7) * 0.1,
        {
          c: i % 3 === 0 ? '#6e6555' : '#d9a429',
          m: i % 3 ? M.METAL : M.STONE,
          lump: 0.25,
          seed: i,
          s: 5,
          k: 4,
        },
      );
    }
  },
  stone: (g, v) => {
    const R = (i: number): number => {
      const x = Math.sin(i * 71.3 + v * 19) * 43758.5;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 5; i++) {
      g.ball(
        (R(i) - 0.5) * 0.55,
        0.1 + R(i + 9) * 0.1,
        (R(i + 3) - 0.5) * 0.55,
        0.18 + R(i + 5) * 0.14,
        0.2 + R(i + 6) * 0.18,
        0.18 + R(i + 7) * 0.12,
        { c: i % 2 ? '#8b8a86' : '#a3a099', lump: 0.28, seed: i, s: 5, k: 4 },
      );
    }
  },
  rock: (g, v) => {
    for (let i = 0; i < 3; i++) {
      g.ball(
        Math.sin(i * 2.3 + v) * 0.2,
        0.06,
        Math.cos(i * 2.3 + v) * 0.2,
        0.16 + (i % 2) * 0.1,
        0.13 + (i % 2) * 0.1,
        0.15,
        { c: '#7d766a', lump: 0.28, seed: i + v, s: 6, k: 4 },
      );
    }
  },
  fish: (g) => {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57;
      g.at(
        Math.sin(a) * 0.28,
        -0.03,
        Math.cos(a) * 0.28,
        (k) => {
          k.tube(
            [
              [0, 0, -0.16, 0.008, 0.03],
              [0, 0.01, 0, 0.03, 0.05],
              [0, 0, 0.14, 0.008, 0.012],
            ],
            { c: '#9fb8c2', m: M.METAL, s: 5 },
          );
          k.two(
            [
              [0, 0, -0.14],
              [0, 0.06, -0.24],
              [0, -0.05, -0.24],
            ],
            { c: '#7f9ba8' },
          );
        },
        { ry: a + 1.57, a: [A.BOB, 0, 0, 0, 1] },
      );
    }
  },
  relic: (g) => {
    g.ball(0, 0.3, 0, 0.2, 0.26, 0.2, {
      c: '#f0a02c',
      m: M.GLOW,
      s: 8,
      k: 6,
      a: [A.BOB, 0, 0, 0, 1],
    });
    g.tube(
      [
        [-0.05, 0.24, 0.05, 0.02, 0.02],
        [0, 0.32, 0.1, 0.04, 0.04],
        [0.04, 0.3, 0, 0.02, 0.02],
      ],
      { c: '#3a1c08', s: 5 },
    );
    g.cyl(0, 0, 0, 0.22, 0.16, 0.1, { c: '#6b655b', m: M.STONE, s: 7 });
  },
  stump: (g) => {
    g.cyl(0, -0.05, 0, 0.13, 0.1, 0.17, { c: '#5b4128', m: M.WOOD, s: 7 });
  },
  tuft: (g, v) => {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + v;
      const h = 0.16 + (i % 3) * 0.06;
      const x = Math.sin(a) * 0.09;
      const z = Math.cos(a) * 0.09;
      const q = 0.018;
      g.two(
        [
          [x - q, 0, z],
          [x + q, 0, z],
          [x + Math.sin(a) * 0.07, h, z + Math.cos(a) * 0.07],
        ],
        {
          c: [0.55, 0.55, 1].map((k) => shade('#ffffff', k)),
          team: 1,
          a: [A.FLAG, 0, 0, 0],
          w: [0, 0, 0.3],
        },
      );
    }
  },
} satisfies Record<string, (g: Geo, v: number) => unknown>;
