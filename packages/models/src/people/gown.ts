// What women wear from the waist down: a long skirt with an apron, or a coat to the knee. Each half of the cloth
// follows its own leg, as in cloth.ts, and the steps are shorter, so that knees and heels stay inside it.
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import type { Colour, Surface, Vec } from '../shape/types.ts';
import { around, cos, mid, sin, TAU } from './colours.ts';

/** How a skirt is cut, and how far the legs move in it. */
export interface Cut {
  /** Height of the hem, and how wide it is there. */
  hem: number;
  wide: number;
  /** How far the thighs swing and the knees bend, 1 for a man's stride. */
  step: number;
  bend: number;
  folds: number;
  /** Colour of the apron over it. */
  apron?: Colour;
}
export const GOWN: Cut = {
  hem: 0.095,
  wide: 0.182,
  step: 0.62,
  bend: 0.5,
  folds: 9,
  apron: '#e3cfa2',
};
export const COAT: Cut = { hem: 0.165, wide: 0.168, step: 0.85, bend: 0.8, folds: 7 };

const TOP = 0.392;
const WAIST = 0.108;

interface Fall extends Surface {
  /** Lies over legs that stand turned by this much, the left one at 1 and the right one at -1. */
  legs?: Record<number, number>;
}

/** A piece of cloth on the skirt, from u0 to u1 around the body (the front is .5) and from the hem at 0 to the waist at 1. */
function panel(
  g: Geo,
  cut: Cut,
  [u0, u1]: [number, number],
  [v0, v1]: [number, number],
  [nu, nv]: [number, number],
  out: number,
  { legs, ...look }: Fall & { c?: Colour },
  /** How much wider it is at the hem. */
  flare = 1,
): void {
  const left = u1 <= 0.5; // cloth never spans both halves
  const middle = left ? u1 : u0;
  const place = (s: number, t: number): [u: number, v: number] => {
    const v = mid(v0, v1, t);
    const u = mid(u0, u1, s);
    return [middle + (u - middle) * mid(flare, 1, v), v];
  };
  const W = (s: number, t: number): number => {
    const [u, v] = place(s, t);
    return Math.min(1, Math.abs(sin(u * TAU)) * 1.7) * Math.min(1, (1 - v) * 1.4) * 0.97 * cut.step;
  };
  const bent = legs?.[left ? 1 : -1];
  g.grid(
    nu,
    nv,
    (s, t): Vec => {
      const [u, v] = place(s, t);
      const w = 1 - v;
      const r =
        mid(cut.wide, WAIST, Math.pow(v, 1.25)) + sin(u * TAU * cut.folds + 1) * 0.01 * w + out;
      const [x, z] = around(u, r, r * 0.88);
      const y = mid(cut.hem, TOP, v) + sin(u * TAU * cut.folds + 2) * 0.005 * w;
      if (bent === undefined) {
        return [x, y, z];
      }
      const a = (bent * W(s, t)) / cut.step;
      return [x, 0.38 + (y - 0.38) * cos(a) - z * sin(a), (y - 0.38) * sin(a) + z * cos(a)];
    },
    {
      flip: 1,
      ...look,
      ...(legs ? {} : { a: [left ? A.LEGL : A.LEGR, left ? 0.07 : -0.07, 0.38, 0], W }),
      ...(look.cell ? { at: place } : {}),
    },
  );
}

export function gown(g: Geo, cut: Cut, o: Fall & { c?: Colour }): void {
  g.mark('skirt');
  for (const h of [0, 0.5]) {
    panel(g, cut, [h, h + 0.5], [0, 1], [12, 6], 0, { cell: 'skirt', ...o });
  }
  if (!cut.apron) {
    return;
  }
  const linen: Fall & { c: Colour } = { c: cut.apron, cell: 'skirt', legs: o.legs };
  g.mark('apron');
  for (const [a, b] of [
    [0.39, 0.5],
    [0.5, 0.61],
  ]) {
    panel(g, cut, [a, b], [0.1, 1], [4, 6], 0.011, linen);
  }
  // the ends of its ribbons hang down behind
  panel(g, cut, [0.015, 0.05], [0.45, 0.98], [1, 4], 0.011, linen);
  panel(g, cut, [0.95, 0.985], [0.52, 0.98], [1, 4], 0.011, linen);
}

/** The ribbon of the apron, tied behind. */
export function sash(g: Geo, c: Colour): void {
  const linen = { c, m: M.CLOTH };
  g.mark('belt').tube(
    [
      [0, 0.374, 0, 0.123, 0.107],
      [0, 0.408, 0, 0.112, 0.095],
    ],
    { ...linen, s: 14, open: 1 },
  );
  for (const s of [1, -1]) {
    g.ball(s * 0.026, 0.39, -0.108, 0.026, 0.017, 0.011, {
      ...linen,
      s: 6,
      k: 4,
      r: [0, 0, s * 0.3],
    });
  }
}
