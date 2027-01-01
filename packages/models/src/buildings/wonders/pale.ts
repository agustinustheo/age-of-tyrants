// The Pale Covenant: a cathedral with the bones of a great tyrant lying over it, skull above the door.
import { skull } from '../../creatures/skull.ts';
import { BONE } from '../../people/colours.ts';
import { A, M } from '../../shape/channels.ts';
import { spline } from '../../shape/noise.ts';
import type { Vec } from '../../shape/types.ts';
import type { Kit } from '../kit.ts';
import { arch, corners, fire, QUARTER, ruins, terrace } from './parts.ts';

const OLD = '#e6dcbd';

/** A square tower with a needle for a roof. */
function spire(g: Kit, x: number, z: number, w: number, h: number, top: number): void {
  g.box(x, 0.4, z, w, h - 0.4, w, g.W({ t: 0.92 }));
  g.box(x, h * 0.55, z, w * 1.05, 0.08, w * 1.05, g.T());
  g.box(x, h - 0.04, z, w * 1.12, 0.12, w * 1.12, g.T());
  for (const [a, b] of corners) {
    const [u, v] = [x + a * w * 0.5, z + b * w * 0.5];
    g.cyl(u, h, v, 0.07, 0, 0.62, { c: OLD, s: 5 });
  }
  g.cyl(x, h + 0.06, z, w * 0.62, 0, top, g.R({ s: 8, off: 0.39 }));
  g.cone([x, h + top - 0.08, z], [x, h + top + 0.32, z], 0.035, { c: OLD });
  for (const a of [0, QUARTER, Math.PI, -QUARTER]) {
    const [u, v] = [Math.sin(a), Math.cos(a)];
    arch(g, [x + u * w * 0.475, h * 0.66, z + v * w * 0.475], a, w * 0.34, h * 0.24, {
      fill: g.st.glow,
      fillM: M.GLOW,
      r: 0.03,
    });
  }
}

/** Vertebrae along a line, each with two thick ends and a spine on top. */
function vertebrae(g: Kit, line: Vec[], n: number, spike: number): void {
  const P = spline(line, n);
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b] = [P[i], P[i + 1]];
    const at = (t: number, k: number): Vec => {
      const r = (a[3] + (b[3] - a[3]) * t) * k;
      return [0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * t).concat(r, r);
    };
    g.tube([at(0.04, 1), at(0.25, 0.74), at(0.7, 0.74), at(0.96, 1)], { c: OLD, s: 8 });
    // what lies between two of them, so that no gap shows in a bend
    g.ball(a[0], a[1], a[2], a[3] * 0.86, a[3] * 0.86, a[3] * 0.86, { c: BONE, s: 6, k: 4 });
    const m = at(0.5, 1);
    const h = m[3] * spike;
    g.cone([m[0], m[1] + m[3] * 0.4, m[2]], [m[0], m[1] + h, m[2] - h * 0.3], m[3] * 0.5, {
      c: BONE,
      s: 5,
    });
  }
}

/** A long bone with a knob at each end. */
function bone(g: Kit, a: Vec, b: Vec, r: number): void {
  const at = (t: number, k: number): Vec =>
    [0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * t).concat(r * k, r * k);
  g.tube([at(0, 1.1), at(0.14, 1.25), at(0.3, 0.8), at(0.7, 0.75), at(0.87, 1.15), at(1, 1)], {
    c: OLD,
    s: 8,
  });
}

/** What is left of the tyrant. It crouches over the roof, and its feet stand beside the walls. */
function tyrant(g: Kit): void {
  // the neck rises from the skull and runs on along the ridge, over the hips, and down into the tail
  vertebrae(
    g,
    [
      [0, 3.12, 0.86, 0.2],
      [0, 3.62, 0.66, 0.2],
      [0, 4.05, 0.3, 0.2],
      [0, 4.2, -0.25, 0.2],
      [0, 4.22, -0.9, 0.2],
      [0, 4.1, -1.5, 0.19],
    ],
    3,
    2.5,
  );
  vertebrae(
    g,
    [
      [0, 4.1, -1.5, 0.19],
      [0.1, 3.5, -2.08, 0.17],
      [0.55, 2.5, -2.34, 0.15],
      [1.3, 1.45, -2.3, 0.135],
      [1.95, 0.8, -1.85, 0.115],
      [2.2, 0.54, -1.05, 0.09],
      [2.16, 0.45, -0.2, 0.065],
      [2.02, 0.4, 0.6, 0.035],
    ],
    3,
    2.1,
  );
  g.at(0, 3.08, 1.06, (k) => skull(k, [A.NONE, 0, 0, 0], OLD), { s: 2.55, rx: 0.16 });
  for (const s of [1, -1]) {
    // the ribs hang over the roof and end in the air; drawn from the side, so that they bend without a twist
    for (let i = 0; i < 6; i++) {
      const k = 1 - Math.abs(i - 2) * 0.07;
      g.at(
        0,
        0,
        0.12 - i * 0.27,
        (q) => {
          q.tube(
            spline(
              [
                [0, 4.18, 0.06, 0.07, 0.07],
                [0.0, 4.02, 0.62 * k, 0.085, 0.085],
                [s * 0.03, 3.4, 1.22 * k, 0.085, 0.085],
                [s * 0.07, 2.6, 1.44 * k, 0.075, 0.075],
                [s * 0.12, 3.4 - 1.6 * k, 1.32 * k, 0.035, 0.035],
              ],
              4,
            ),
            { c: i % 2 ? BONE : OLD, s: 7 },
          );
        },
        { ry: s * QUARTER },
      );
    }
    // hip, thigh, shin, foot and claws
    g.ball(s * 0.27, 4.04, -1.42, 0.07, 0.2, 0.46, {
      c: BONE,
      s: 10,
      k: 6,
      r: [0.12, 0, s * 0.35],
    });
    g.ball(s * 0.42, 3.86, -1.46, 0.15, 0.15, 0.15, { c: OLD, s: 8, k: 6 });
    bone(g, [s * 0.5, 3.8, -1.5], [s * 1.62, 2.6, -1.0], 0.15);
    bone(g, [s * 1.62, 2.6, -1.0], [s * 1.56, 1.35, -1.62], 0.12);
    bone(g, [s * 1.56, 1.35, -1.62], [s * 1.66, 0.52, -1.22], 0.105);
    for (const d of [-0.24, 0, 0.24]) {
      const x = s * 1.66 + d;
      g.tube(
        [
          [s * 1.66, 0.5, -1.22, 0.085, 0.085],
          [x, 0.46, -0.98, 0.075, 0.075],
          [x + d * 0.3, 0.38, -0.74, 0.06, 0.06],
        ],
        { c: OLD, s: 6 },
      );
      g.cone([x + d * 0.3, 0.4, -0.76], [x + d * 0.5, 0.32, -0.5], 0.06, { c: '#4a4238', s: 6 });
    }
  }
}

export function pale(g: Kit): void {
  const y = terrace(
    g,
    [
      [4.8, 0.16],
      [4.3, 0.16, g.st.wall],
    ],
    { w: 1.0, near: 1.85, c: '#5a5f6a', front: true },
  );
  ruins(g, 1.8, y, 20, [g.st.wall, g.st.base, OLD]);
  // the nave
  g.box(0, y, -0.75, 1.9, 2.0, 2.7, g.W());
  // the walls from inside, which show once the roof is gone
  for (const s of [1, -1]) {
    g.box(s * 0.88, y, -0.75, 0.1, 1.2, 2.6, g.W());
  }
  g.box(0, y, -2.03, 1.8, 1.2, 0.1, g.W());
  g.gable(0, y + 2.0, -0.95, 1.9, 2.3, 1.5, { ov: 0.1 });
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) {
      arch(g, [s * 0.955, y + 0.42, 0.14 - i * 0.6], s * QUARTER, 0.32, 1.2, {
        fill: g.st.glow,
        fillM: M.GLOW,
        r: 0.04,
      });
    }
  }
  // its front: two needles, and between them the wall that carries the skull
  g.box(0, y, 0.72, 1.7, 2.25, 0.5, g.W());
  g.box(0, y + 2.2, 0.72, 1.74, 0.12, 0.58, g.T());
  for (const s of [1, -1]) {
    spire(g, s * 1.2, 0.74, 0.78, 3.5, 3.0);
    g.flag(s * 1.2, 6.45, 0.74, 0.8, 0.42);
    g.banner(s * 1.2, 2.25, 1.155, 0.52, 1.45);
    g.at(s * 1.605, 2.25, 0.74, (k) => k.banner(0, 0, 0, 0.52, 1.45), { ry: s * QUARTER });
    fire(g, s * 0.72, y, 1.9, 1.15);
    fire(g, s * 1.9, y, 1.9, 1.15);
  }
  arch(g, [0, y, 0.98], 0, 0.86, 1.3, { fill: '#121016', frame: OLD, frameM: M.PLAIN, lit: 0.5 });
  tyrant(g);
}
