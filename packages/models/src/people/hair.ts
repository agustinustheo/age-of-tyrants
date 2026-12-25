// Women's hair, and what they wear on it. Everything fits over the head of head.ts.
import { A, M } from '../shape/channels.ts';
import { shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import type { Colour, Joint, Vec } from '../shape/types.ts';
import { around, mid, sin, TAU } from './colours.ts';

const HAIR = '#7d4522';
/** 0 below a, 1 above b. */
const ease = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** How far to the front a direction points, 1 to -1. */
const front = (u: number): number => -Math.cos(u * TAU);

/** A shell around the head, open below. `edge` is where it ends in each direction, as a part of its height. */
function shell(
  g: Geo,
  [rx, ry, rz]: Vec,
  edge: (u: number) => number,
  look: { c: Colour; m: number },
  /** How far it stands out behind. */
  knot = 0,
): void {
  g.grid(
    16,
    6,
    (u, v) => {
      const a = mid(Math.asin(edge(u)), Math.PI / 2, v);
      const [x, z] = around(u, rx * Math.cos(a), rz * Math.cos(a));
      const behind = Math.max(0, -front(u)) ** 2 * Math.cos(a) ** 2;
      return [x, 0.757 + ry * sin(a), z - 0.004 - knot * behind];
    },
    { flip: 1, ...look, back: { c: shade(look.c, 0.55), m: look.m } },
  );
}

/** Hair with a parting, over the ears and down to the neck. `flat` leaves room for a load behind the neck. */
export const hair = (g: Geo, c: Colour = HAIR, flat = false): void =>
  shell(
    g,
    [0.08, 0.091, 0.084],
    (u) => mid(flat ? -0.45 : -0.72, 0.4, ease(0.35, 0.72, front(u))),
    { c, m: M.FUR },
    flat ? 0 : 0.022,
  );

/** A straw-yellow scarf tied over the hair, which shows at the forehead and below the knot. */
export function scarf(g: Geo, flat = false): void {
  const linen = { c: '#e0b659', m: M.CLOTH };
  shell(
    g,
    [0.087, 0.099, 0.09],
    (u) => mid(flat ? 0.05 : 0.2, 0.8, ease(-0.8, 0.95, front(u))),
    linen,
    flat ? 0 : 0.022,
  );
  if (flat) {
    return;
  }
  g.ball(0, 0.772, -0.118, 0.024, 0.016, 0.014, { ...linen, s: 7, k: 4 });
  for (const s of [1, -1]) {
    g.two(
      [
        [s * 0.004, 0.772, -0.124],
        [s * 0.022, 0.772, -0.122],
        [s * 0.052, 0.712, -0.126],
        [s * 0.02, 0.704, -0.13],
      ],
      { ...linen, c: '#c99a40' },
    );
  }
}

/** A ribbon round the head. */
export const band = (g: Geo, c: Colour): Geo =>
  g.tube(
    [
      [0, 0.785, -0.008, 0.084, 0.094],
      [0, 0.806, -0.008, 0.078, 0.087],
    ],
    { c, m: M.CLOTH, s: 16, open: 1 },
  );

/** Plaited hair along a line. */
function plait(g: Geo, line: Vec[], c: Colour, a?: Joint): void {
  const n = line.length - 1;
  const twist = 5;
  const pts: Vec[] = [];
  for (let i = 0; i <= n * twist; i++) {
    const k = Math.min(n - 1, (i / twist) | 0);
    const t = i / twist - k;
    const p = line[k].map((q, j) => mid(q, line[k + 1][j], t));
    const thick = p[3] * (0.86 + 0.2 * Math.abs(sin(i * 1.05)));
    pts.push([p[0], p[1], p[2], thick, thick]);
  }
  g.tube(pts, {
    c: (_, angle, ring) => shade(c, 0.8 + 0.35 * Math.abs(sin(angle * 1.5 + ring * 1.05))),
    m: M.FUR,
    s: 7,
    ...(a ? { a, w: (t) => t } : {}),
  });
}

/** Over the left shoulder, where no load and no quiver is in its way. */
export const plaitInFront = (g: Geo, c: Colour = HAIR): void => {
  g.mark('hair');
  plait(
    g,
    [
      [0.062, 0.706, -0.03, 0.02],
      [0.074, 0.682, 0.016, 0.022],
      [0.078, 0.652, 0.072, 0.023],
      [0.076, 0.59, 0.114, 0.023],
      [0.07, 0.52, 0.124, 0.021],
      [0.066, 0.47, 0.117, 0.016],
    ],
    c,
  );
  g.ball(0.066, 0.462, 0.111, 0.015, 0.012, 0.015, { c: '#efe4cb', m: M.CLOTH, s: 6, k: 4 });
  g.cone([0.066, 0.456, 0.111], [0.064, 0.425, 0.107], 0.015, { c, m: M.FUR });
};

/** From the back of the head. It swings with the stride, beside the quiver. */
export const plaitBehind = (g: Geo, c: Colour = HAIR): void => {
  g.mark('hair');
  const a: Joint = [A.CAPE, 0, 0.76, -0.09, 0.6];
  plait(
    g,
    [
      [0, 0.762, -0.08, 0.026],
      [-0.008, 0.752, -0.112, 0.032],
      [-0.028, 0.708, -0.14, 0.033],
      [-0.05, 0.65, -0.156, 0.031],
      [-0.066, 0.585, -0.156, 0.027],
      [-0.072, 0.525, -0.148, 0.014],
    ],
    c,
    a,
  );
};

/** A hood that is not on the head: it lies round the shoulders and behind the neck. */
export function hoodDown(g: Geo, c: Colour): void {
  g.mark('mantle').tube(
    [
      [0, 0.535, -0.004, 0.163, 0.122],
      [0, 0.575, -0.004, 0.153, 0.115],
      [0, 0.622, -0.004, 0.12, 0.1],
      [0, 0.65, -0.004, 0.08, 0.078],
      [0, 0.664, -0.004, 0.066, 0.066],
    ],
    { c, cell: 'hood', vy: [0.545, 0.95], s: 18, open: 1 },
  );
  g.ball(0, 0.646, -0.07, 0.074, 0.026, 0.042, { c: shade(c, 0.85), m: M.CLOTH, s: 10, k: 5 });
}
