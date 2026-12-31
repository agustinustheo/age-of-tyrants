// head and neck; the face is painted on
import type { Cell } from '../paint/sheet.ts';
import { M } from '../shape/channels.ts';
import { shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { along, around, GOLD, mid, sin, STEEL, TAU, TEAM } from './colours.ts';
import { band, scarf } from './hair.ts';
import type { HumanOptions } from './human.ts';

export function humanHead(g: Geo, cell: Cell = 'face'): void {
  g.tube(
    [
      [0, 0.635, 0, 0.043, 0.042],
      [0, 0.668, 0.004, 0.039, 0.042],
      [0, 0.684, 0.015, 0.05, 0.056],
      [0, 0.708, 0.015, 0.064, 0.072],
      [0, 0.742, 0.01, 0.071, 0.08],
      [0, 0.776, 0.004, 0.073, 0.082],
      [0, 0.806, 0, 0.064, 0.072],
      [0, 0.828, -0.003, 0.043, 0.048],
      [0, 0.838, -0.004, 0.012, 0.014],
    ],
    { cell, vy: [0.635, 0.84], s: 14 },
  );
  if (cell !== 'skull') {
    g.ball(0, 0.727, 0.089, 0.011, 0.017, 0.013, { cell: 'bare', vr: [0.48, 0.6], s: 6, k: 4 });
  }
}

export function helmet(g: Geo, o: HumanOptions): void {
  const c = o.helmC || STEEL;
  const P = { c, m: M.PAINTM, s: 14 };
  switch (o.helm) {
    case 'great':
      g.tube(
        [
          [0, 0.652, 0.008, 0.079, 0.086],
          [0, 0.7, 0.008, 0.086, 0.096],
          [0, 0.765, 0.006, 0.089, 0.099],
          [0, 0.808, 0.004, 0.085, 0.094],
          [0, 0.832, 0.002, 0.06, 0.067],
          [0, 0.842, 0, 0.014, 0.014],
        ],
        { ...P, cell: 'greatHelm', vy: [0.652, 0.845], s: 16 },
      );
      break;
    case 'kettle':
      g.tube(
        [
          [0, 0.765, 0, 0.148, 0.152],
          [0, 0.776, 0, 0.142, 0.146],
          [0, 0.79, 0, 0.094, 0.1],
          [0, 0.822, 0, 0.084, 0.09],
          [0, 0.855, 0, 0.058, 0.062],
          [0, 0.872, 0, 0.012, 0.012],
        ],
        { ...P, cell: 'dome' },
      );
      break;
    case 'horn':
      g.tube(
        [
          [0, 0.77, 0, 0.079, 0.089],
          [0, 0.79, 0, 0.08, 0.09],
          [0, 0.824, 0, 0.07, 0.078],
          [0, 0.852, 0, 0.045, 0.05],
          [0, 0.866, 0, 0.01, 0.01],
        ],
        { ...P, cell: 'dome' },
      );
      g.box(0, 0.722, 0.092, 0.018, 0.06, 0.01, { c, m: M.METAL, t: 1.2 });
      for (const s of [1, -1]) {
        g.tube(
          [
            [s * 0.072, 0.81, 0, 0.021, 0.021],
            [s * 0.115, 0.825, 0.004, 0.018, 0.018],
            [s * 0.142, 0.865, 0.01, 0.012, 0.012],
            [s * 0.14, 0.92, 0.014, 0.003, 0.003],
          ],
          { c: (t) => shade('#e6dcc0', 1 - t * 0.45), s: 6 },
        );
      }
      break;
    case 'spike':
      g.tube(
        [
          [0, 0.768, 0, 0.08, 0.09],
          [0, 0.79, 0, 0.082, 0.092],
          [0, 0.83, 0, 0.066, 0.073],
          [0, 0.87, 0, 0.034, 0.036],
          [0, 0.95, 0, 0.006, 0.006],
        ],
        { ...P, cell: 'dome' },
      );
      g.grid(
        14,
        2,
        (u, v) => {
          const [x, z] = around(u * 0.66 - 0.33, mid(0.112, 0.083, v), mid(0.1, 0.09, v));
          return [x, mid(0.615, 0.775, v), z];
        },
        {
          c,
          m: M.PAINTM,
          cell: 'mail',
          at: (u, v) => [u * 0.16 + 0.16, v * 0.5],
          flip: 1,
          back: { c: '#222' },
        },
      );
      break;
    case 'kabuto':
      g.tube(
        [
          [0, 0.764, 0, 0.083, 0.094],
          [0, 0.79, 0, 0.087, 0.097],
          [0, 0.826, 0, 0.073, 0.08],
          [0, 0.852, 0, 0.044, 0.048],
          [0, 0.864, 0, 0.01, 0.01],
        ],
        { ...P, cell: 'kabuto' },
      );
      g.grid(
        14,
        3,
        (u, v) => {
          const [x, z] = around(u * 0.7 - 0.35, mid(0.15, 0.086, v), mid(0.14, 0.093, v));
          return [x, mid(0.655, 0.782, v), z];
        },
        {
          c,
          team: 1,
          m: M.PAINTM,
          cell: 'lamellar',
          at: (u, v) => [u, v * 0.45],
          flip: 1,
          back: { c: '#222' },
        },
      );
      for (const s of [1, -1]) {
        g.tube(
          [
            [s * 0.012, 0.795, 0.1, 0.016, 0.007],
            [s * 0.05, 0.825, 0.108, 0.016, 0.006],
            [s * 0.085, 0.885, 0.108, 0.011, 0.005],
            [s * 0.095, 0.95, 0.1, 0.002, 0.002],
          ],
          { c: GOLD, m: M.METAL, s: 6 },
        );
      }
      g.ball(0, 0.795, 0.1, 0.02, 0.02, 0.01, { c: GOLD, m: M.METAL, s: 8, k: 4 });
      break;
    case 'circlet': // over a woman's hair: a low helmet with a brow of gold
      g.tube(
        [
          [0, 0.784, -0.006, 0.088, 0.099],
          [0, 0.806, -0.007, 0.085, 0.096],
          [0, 0.838, -0.008, 0.066, 0.076],
          [0, 0.862, -0.008, 0.034, 0.038],
          [0, 0.872, -0.008, 0.008, 0.008],
        ],
        { ...P, cell: 'dome' },
      );
      g.tube(
        [
          [0, 0.776, -0.006, 0.09, 0.101],
          [0, 0.796, -0.006, 0.09, 0.101],
        ],
        { c: GOLD, m: M.METAL, s: 16, open: 1 },
      );
      g.ball(0, 0.796, 0.094, 0.018, 0.024, 0.01, { c: GOLD, m: M.METAL, s: 8, k: 4 });
      break;
    case 'cap':
      g.tube(
        [
          [0, 0.76, -0.004, 0.078, 0.086],
          [0, 0.79, 0, 0.08, 0.089],
          [0, 0.824, 0, 0.067, 0.075],
          [0, 0.85, 0, 0.038, 0.042],
          [0, 0.858, 0, 0.008, 0.008],
        ],
        { cell: 'jerkin', vr: [0.3, 0.75], s: 14 },
      );
      for (const s of [1, -1]) {
        g.ball(s * 0.072, 0.735, 0.004, 0.014, 0.04, 0.026, {
          cell: 'jerkin',
          vr: [0.4, 0.7],
          s: 6,
          k: 4,
        });
      }
      if (o.goggles) {
        g.tube(
          [
            [0, 0.787, 0.001, 0.084, 0.094],
            [0, 0.799, 0.001, 0.083, 0.093],
          ],
          { c: '#2e1d12', s: 14, open: 1 },
        );
        for (const s of [1, -1]) {
          g.cyl(s * 0.034, 0.79, 0.076, 0.027, 0.024, 0.024, {
            c: GOLD,
            m: M.METAL,
            r: [1.45, 0, 0],
            s: 10,
          });
          g.cyl(s * 0.034, 0.793, 0.098, 0.018, 0.016, 0.004, {
            c: '#9fd4e0',
            m: M.METAL,
            r: [1.45, 0, 0],
            s: 8,
          });
        }
      }
      break;
    case 'straw':
      g.grid(
        18,
        5,
        (u, v) => {
          const r = along([0.172, 0.128, 0.09, 0.081, 0.055, 0.004], v);
          const h = along([0, 0.018, 0.034, 0.062, 0.086, 0.093], v);
          const [x, z] = around(u, r);
          return [x, 0.772 + h + sin(u * TAU * 3) * 0.008 * (1 - v), z];
        },
        {
          flip: 1,
          ...TEAM,
          cell: 'straw',
          at: (u, v) => [u, along([0, 0.4, 0.64, 0.78, 0.9, 1], v)],
          back: { c: '#b08a50' },
        },
      );
      break;
    case 'scarf':
      scarf(g, o.haul === 'back');
      break;
    case 'band':
      band(g, o.helmC ?? '#5d7a48');
      break;
  }
}
