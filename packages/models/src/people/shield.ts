import type { Geo } from '../shape/geo.ts';
import type { FaceOptions, GridOptions, Joint } from '../shape/types.ts';
import { around, TEAM } from './colours.ts';

const kite = (v: number): number => 0.5 * Math.min(1, Math.pow(Math.max(0, v) / 0.62, 0.62));

const wood: FaceOptions = { cell: 'wood', c: '#b0a090', team: 0, m: 0 };

export function shieldOn(g: Geo, type: 'round' | 'kite', a: Joint): void {
  const o: GridOptions = { ...TEAM, a, back: wood };
  g.mark('shield').at(
    type === 'round' ? 0.247 : 0.238,
    0.435,
    type === 'round' ? 0.137 : 0.142,
    (k) => {
      if (type === 'round') {
        k.grid(
          18,
          3,
          (u, v) => {
            const [x, z] = around(u, 0.172 * (1 - v));
            return [x, z, 0.036 * (1 - Math.pow(1 - v, 2)) + (v > 0.6 ? 0.02 : 0)];
          },
          {
            ...o,
            cell: 'buckler',
            at: (u, v) => {
              const [x, z] = around(u, 0.5 * (1 - v));
              return [0.5 + x, 0.5 + z];
            },
          },
        );
      } else {
        k.grid(
          8,
          7,
          (u, v) => {
            const x = (u * 2 - 1) * kite(v) * 0.275;
            return [x, (v - 0.55) * 0.4, 0.02 - x * x * 2.2];
          },
          { ...o, cell: 'kite', at: (u, v) => [0.5 + (u * 2 - 1) * kite(v), v] },
        );
      }
    },
    { ry: type === 'round' ? 0.95 : 0.8, rx: -0.06 },
  );
}
