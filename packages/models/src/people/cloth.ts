// skirts, coats and robes: a flared tube of cloth that ripples towards the hem
import { A, M } from '../shape/channels.ts';
import { shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import type { Colour, Flag, GridOptions } from '../shape/types.ts';
import { around, cos, GOLD, mid, sin, TAU } from './colours.ts';

export function skirt(
  g: Geo,
  y0: number,
  y1: number,
  r0: number,
  r1: number,
  o: SkirtOptions = {},
): Geo {
  g.mark('skirt');
  const n = o.folds || 7;
  const step = o.step ?? 1;
  const dz = o.dz || 0;
  const nu = (o.nu || 20) / 2;
  const { legs, ...look } = o;
  // each half follows its own leg, so a stride lifts the cloth and never pokes through it
  for (const h of [0, 0.5]) {
    const W = (u: number, v: number): number =>
      Math.min(1, Math.abs(sin((h + u / 2) * TAU)) * 1.7) *
      Math.min(1, (1 - v) * 1.25) *
      0.95 *
      step;
    const leg: GridOptions = o.still
      ? {}
      : { a: [h ? A.LEGR : A.LEGL, h ? -0.07 : 0.07, 0.38, 0], W };
    const bent = legs?.[h ? -1 : 1];
    g.grid(
      nu,
      4,
      (t, v) => {
        const u = h + t / 2;
        const w = 1 - v;
        const r = mid(r0, r1, Math.pow(v, 1.3)) + sin(u * TAU * n + 1) * 0.011 * w;
        const [x, z] = around(u, r, r * 0.86);
        const y = mid(y0, y1, v) + sin(u * TAU * n + 2) * 0.006 * w;
        if (bent) {
          const a = bent * W(t, v);
          return [x, 0.38 + (y - 0.38) * cos(a) - z * sin(a), (y - 0.38) * sin(a) + z * cos(a)];
        }
        return [x, y, z + dz * w];
      },
      { flip: 1, cell: 'skirt', ...look, ...leg, at: (t, v) => [h + t / 2, v] },
    );
  }
  return g;
}

// cloak from the shoulders: hangs clear of the back on foot, spreads over the saddle on a rider
export function cloak(g: Geo, o: CloakOptions = {}): void {
  const L = o.len || 0.44;
  const sat = o.seated;
  g.mark('cape').grid(
    8,
    6,
    (u, v) => {
      const d = 1 - v;
      const x = u * 2 - 1;
      const w = mid(0.125, sat ? 0.2 : 0.19, d);
      const y = sat ? 0.155 * sin(Math.min(1, d * 1.7) * 1.5708) + 0.05 * d : d * L;
      const z = sat ? 0.05 * d + 0.33 * Math.pow(d, 1.7) : Math.pow(d, 0.8) * 0.13;
      return [
        -x * w,
        0.632 - y - (1 - x * x) * 0.01 * v,
        -0.088 - z + x * x * 0.075 * (1 - d * 0.4) + sin(u * 15 + 1) * 0.014 * d,
      ];
    },
    {
      cell: 'cloth',
      back: { c: shade(o.c || '#d8d8d8', 0.7) },
      a: [A.CAPE, 0, 0.62, -0.09],
      W: (_u, v) => Math.pow(1 - v, 0.8) * (sat ? 0.3 : 1),
      ...o,
    },
  );
  for (const s of [1, -1]) {
    g.ball(s * 0.1, 0.628, 0.045, 0.019, 0.019, 0.012, { c: GOLD, m: M.METAL, s: 6, k: 4 });
  }
}

export interface SkirtOptions extends GridOptions {
  folds?: number;
  /** How far it follows a stride, 0 to 1. */
  step?: number;
  dz?: number;
  nu?: number;
  /** Does not move with the legs. */
  still?: Flag;
  /** Lies over legs that stand turned by this much, the left one at 1 and the right one at -1. */
  legs?: Record<number, number>;
}
export interface CloakOptions extends Omit<GridOptions, 'c'> {
  c?: Colour;
  len?: number;
  seated?: Flag;
}
