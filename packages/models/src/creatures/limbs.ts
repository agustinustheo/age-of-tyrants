// pillar legs with a bent knee or elbow and toenails
import type { Sculpt } from '../sculpt/sculpt.ts';
import { A } from '../shape/channels.ts';
import type { Colour, Flag, Vec } from '../shape/types.ts';

export function limbs(S: Sculpt, list: Limb[]): number[] {
  return list.map((l) => {
    const { x, z, hip, r, front } = l;
    const knee = l.knee ?? hip * 0.42;
    const b = front ? -1 : 1;
    const kx = x + (l.splay || 0);
    const kz = z + b * r * 0.55;
    const R = S.rig(
      [front ? A.SHINR : A.SHINL, kx, knee, kz, 0.6],
      [front ? A.LEGR : A.LEGL, x, hip, z, 0.55],
      true,
    );
    S.rigs[R].leg = 1;
    const fz = z + (l.foot ?? r * 0.1);
    S.chain(
      [
        [x * 0.82, hip * 1.02, z - b * r * 0.1, r * 1.15, r * 1.9],
        [x * 0.97, hip * 0.78, z + b * r * 0.15, r * 1.2, r * 1.55],
        [kx, (hip * 0.78 + knee) / 2, z + b * r * 0.5, r * 1.0, r * 1.12],
        [kx, knee, kz, r * 0.82, r * 0.86],
      ],
      { k: r * 0.7, rig: R, wb: [0.55, 1], tag: 'body', n: 3 },
    );
    S.chain(
      [
        [kx, knee * 1.05, kz, r * 0.82, r * 0.86],
        [kx, knee * 0.62, (kz + fz) / 2, r * 0.72, r * 0.74],
        [kx, r * 0.5, fz, r * 0.86, r * 0.9],
      ],
      { k: r * 0.3, rig: R, wa: 1, wb: 1, tag: 'foot', n: 3, rt: r * 0.4 },
    );
    S.ell([kx, r * 0.36, fz + r * 0.28], [r * 1.02, r * 0.4, r * 1.12], {
      k: r * 0.3,
      rig: R,
      wa: 1,
      wb: 1,
      tag: 'foot',
    });
    for (const d of l.toes || [-0.75, -0.25, 0.25, 0.75]) {
      S.ell(
        [
          kx + Math.sin(d * 1.25) * r * 0.98,
          r * 0.3,
          fz + r * 0.25 + Math.cos(d * 1.25) * r * 1.08,
        ],
        [r * 0.25, r * 0.27, r * 0.24],
        { k: r * 0.08, rig: R, wa: 1, wb: 1, c: l.nail || '#b9a77e' },
      );
    }
    return R;
  });
}

export interface Limb {
  x: number;
  z: number;
  hip: number;
  knee?: number;
  /** Thickness. */
  r: number;
  front?: Flag;
  /** How far the foot stands out. */
  splay?: number;
  foot?: number;
  /** Where the toenails are. */
  toes?: Vec;
  nail?: Colour;
}
