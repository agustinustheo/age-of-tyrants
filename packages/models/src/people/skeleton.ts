// the risen dead: a painted skull and rib cage on bone limbs
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import type { Joint, TubeOptions, Vec } from '../shape/types.ts';
import { skirt } from './cloth.ts';
import { BONE, mid, TEAM } from './colours.ts';
import { humanHead } from './head.ts';
import { shieldOn } from './shield.ts';

export function skeleton(g: Geo): void {
  const B = { c: BONE, s: 6 };
  const bone = (p: Vec, q: Vec, r: number, o: TubeOptions): void => {
    const m = p.map((k, i) => (k + q[i]) / 2);
    g.tube(
      [
        [...p, r * 1.5, r * 1.5],
        [...p.map((k, i) => mid(k, q[i], 0.15)), r, r],
        [...m, r * 0.85, r * 0.85],
        [...q.map((k, i) => mid(k, p[i], 0.15)), r, r],
        [...q, r * 1.5, r * 1.5],
      ],
      { ...B, ...o },
    );
  };
  const R = [A.HOLD, -0.14, 0.6, 0];
  const L = [A.ARMB, 0.14, 0.6, 0, 0.15];
  g.mark('leg');
  for (const [s, l, k] of [
    [1, A.LEGL, A.SHINL],
    [-1, A.LEGR, A.SHINR],
  ]) {
    const a = [l, s * 0.07, 0.38, 0];
    const b = { a: [k, s * 0.075, 0.2, 0.01], b: a };
    bone([s * 0.06, 0.38, 0], [s * 0.072, 0.2, 0.012], 0.018, { a });
    bone([s * 0.072, 0.2, 0.012], [s * 0.074, 0.035, -0.005], 0.016, b);
    g.tube(
      [
        [s * 0.075, 0.025, -0.03, 0.018, 0.018],
        [s * 0.078, 0.022, 0.05, 0.026, 0.014],
        [s * 0.08, 0.014, 0.1, 0.02, 0.008],
      ],
      { ...B, ...b },
    );
  }
  g.mark('trunk').tube(
    [
      [0, 0.345, 0, 0.088, 0.062],
      [0, 0.39, 0, 0.06, 0.046],
      [0, 0.45, 0.003, 0.1, 0.078],
      [0, 0.53, 0.005, 0.122, 0.088],
      [0, 0.59, 0, 0.12, 0.076],
      [0, 0.625, -0.004, 0.07, 0.05],
      [0, 0.65, -0.002, 0.025, 0.025],
    ],
    { cell: 'ribs', s: 16, vy: [0.3, 0.65] },
  );
  g.mark('head');
  humanHead(g, 'skull');
  skirt(g, 0.2, 0.39, 0.145, 0.094, { ...TEAM, folds: 5 });
  g.mark('belt').tube(
    [
      [0, 0.368, 0, 0.108, 0.094],
      [0, 0.402, 0, 0.104, 0.092],
    ],
    { c: '#33241a', s: 12, open: 1 },
  );
  g.mark('arm');
  bone([-0.128, 0.592, 0], [-0.21, 0.485, 0.02], 0.015, { a: R });
  bone([-0.21, 0.485, 0.02], [-0.222, 0.448, 0.142], 0.0125, { a: R });
  bone([0.128, 0.592, 0], [0.195, 0.49, 0], 0.015, { a: L });
  bone([0.195, 0.49, 0], [0.2, 0.43, 0.1], 0.013, { a: L });
  g.mark('hand');
  const hands: [Vec, Joint][] = [
    [[-0.225, 0.44, 0.17], R],
    [[0.2, 0.43, 0.1], L],
  ];
  for (const [q, w] of hands) {
    g.ball(q[0], q[1], q[2], 0.026, 0.03, 0.03, { ...B, k: 4, a: w });
  }
  const a = g.joints({ a: R }).a;
  g.mark('gear').at(
    -0.225,
    0.44,
    0.17,
    (k) => {
      k.box(0, 0.02, 0, 0.036, 0.4, 0.011, { c: '#8a7f62', m: M.METAL, t: 0.5, a });
      k.box(0, 0.012, 0, 0.1, 0.018, 0.022, { c: '#6b5a34', m: M.METAL, a });
      k.rod([0, -0.06, 0], [0, 0.02, 0], 0.011, { c: '#33241a', a });
    },
    { rx: 0.55 },
  );
  shieldOn(g, 'round', L);
  g.mark('');
}
