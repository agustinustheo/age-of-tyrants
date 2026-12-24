// The bone tyrant.
import { skull } from '../creatures/skull.ts';
import { WHITE } from '../people/colours.ts';
import { human } from '../people/human.ts';
import { A, M } from '../shape/channels.ts';
import { mix, shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { spline } from '../shape/noise.ts';
import type { Joint, Vec } from '../shape/types.ts';

export function bones(g: Geo, man: number): void {
  const B = '#d6ccab';
  const bob = 0.06;
  const N = [A.NECK, 0, 1.16, 0.5];
  const v = (pts: Vec[], n: number, r: number, a?: Joint, w?: (t: number) => number): void => {
    const P = spline(pts, n);
    P.forEach((p, i) => {
      const t = i / (P.length - 1);
      const q = { c: B, bob, s: 6, k: 4, ...(a ? { a: [...a.slice(0, 4), w ? w(t) : t] } : {}) };
      g.ball(p[0], p[1], p[2], p[3] * r, p[3] * r, p[3] * r * 1.15, q);
      g.cone(
        [p[0], p[1] + p[3] * 0.7, p[2]],
        [p[0], p[1] + p[3] * 2.3, p[2] - p[3] * 0.8],
        p[3] * 0.4,
        { c: shade(B, 0.85), bob, ...(q.a ? { a: q.a } : {}) },
      );
    });
  };
  v(
    [
      [0, 1.24, -0.4, 0.085],
      [0, 1.3, 0, 0.09],
      [0, 1.26, 0.5, 0.085],
    ],
    5,
    1,
  );
  v(
    [
      [0, 1.22, -0.45, 0.08],
      [0, 1.1, -1.1, 0.05],
      [0, 1.2, -2.0, 0.012],
    ],
    6,
    1,
    [A.TAIL, 0, 1.2, -0.4],
  );
  v(
    [
      [0, 1.26, 0.55, 0.08],
      [0, 1.5, 0.8, 0.08],
      [0, 1.68, 0.9, 0.075],
    ],
    3,
    1,
    N,
    (t) => 0.3 + 0.7 * t,
  );
  for (let i = 0; i < 7; i++) {
    for (const s of [1, -1]) {
      const z = -0.22 + i * 0.115;
      const d = 0.3 + Math.sin((i / 6) * Math.PI) * 0.12;
      g.tube(
        spline(
          [
            [0, 1.27, z, 0.02, 0.024],
            [s * d * 0.62, 1.24, z - 0.03, 0.022, 0.026],
            [s * d * 0.98, 1.02, z - 0.01, 0.02, 0.024],
            [s * d * 0.74, 0.8, z + 0.05, 0.017, 0.02],
            [s * 0.05, 0.73, z + 0.1, 0.011, 0.012],
          ],
          4,
        ),
        { c: (t) => mix(B, shade(B, 0.7), t), s: 6, bob },
      );
    }
  }
  for (const [s, L, K] of [
    [1, A.LEGL, A.SHINL],
    [-1, A.LEGR, A.SHINR],
  ]) {
    const hip = [L, s * 0.2, 1.12, -0.18];
    const sh = { a: [K, s * 0.26, 0.62, 0.14], b: hip, c: B, m: M.PLAIN };
    g.ball(s * 0.14, 1.12, -0.2, 0.1, 0.16, 0.2, { c: shade(B, 0.9), bob, k: 5 });
    g.tube(
      spline(
        [
          [s * 0.2, 1.14, -0.2, 0.085, 0.08],
          [s * 0.22, 1.02, -0.11, 0.052, 0.055],
          [s * 0.24, 0.82, 0.02, 0.046, 0.05],
          [s * 0.26, 0.68, 0.11, 0.062, 0.066],
          [s * 0.26, 0.61, 0.15, 0.078, 0.08],
        ],
        3,
      ),
      { c: B, s: 9, a: hip },
    );
    g.tube(
      spline(
        [
          [s * 0.26, 0.64, 0.15, 0.066, 0.07],
          [s * 0.26, 0.55, 0.09, 0.046, 0.05],
          [s * 0.26, 0.4, -0.02, 0.034, 0.038],
          [s * 0.26, 0.27, -0.12, 0.054, 0.056],
          [s * 0.26, 0.18, -0.09, 0.036, 0.038],
          [s * 0.26, 0.05, 0.0, 0.046, 0.042],
        ],
        3,
      ),
      { s: 8, ...sh },
    );
    for (const d of [-0.5, 0, 0.5]) {
      g.cone([s * 0.26 + d * 0.06, 0.05, 0], [s * 0.26 + d * 0.26, 0.015, 0.26], 0.04, sh);
    }
    g.rod([s * 0.18, 1.06, 0.5], [s * 0.2, 0.9, 0.6], 0.02, { c: B, bob });
  }
  g.at(0, 1.66, 0.92, (k) => skull(k, [A.NECK, 0, -0.5, -0.42], B), { s: 1.02 });
  g.ball(0, 1.02, 0.15, 0.16, 0.17, 0.28, { c: '#58d84a', m: M.GLOW, bob, k: 5 });
  for (const s of [1, -1]) {
    g.two(
      [
        [s * 0.3, 1.24, -0.2],
        [s * 0.3, 1.24, 0.2],
        [s * 0.38, 0.78, 0.2],
        [s * 0.4, 0.6, -0.02],
        [s * 0.38, 0.74, -0.18],
      ],
      { c: WHITE, team: 1, m: M.CLOTH, bob },
    );
  }
  g.box(0, 1.4, 0, 0.26, 0.05, 0.34, { c: '#2a2030', bob });
  g.at(
    0,
    1.22,
    0,
    (k) =>
      human(k, {
        seated: 1,
        tunic: '#1c1722',
        hood: '#19141f',
        helm: 'none',
        weapon: 'staff',
        cape: '#221a2a',
        wide: 0.6,
      }),
    { s: man, bob },
  );
}
