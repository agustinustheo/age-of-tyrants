// Arrows, stones, shells and bombs in flight.
import type { Missile, World } from '@tyrants/sim';
import { UNITS, WATER_Y } from '@tyrants/sim';
import { FLY } from './units.ts';
import type { View } from './view.ts';

/** Height of the arc, against the distance. */
const ARC: Record<Missile, number> = {
  bomb: 0,
  fire: 0,
  cannon: 0.06,
  rock: 0.32,
  arrow: 0.14,
  javelin: 0.14,
};

export function drawMissiles(v: View, w: World, alpha: number): void {
  for (const p of w.projs) {
    const k = (p.t + alpha * 0.05) / p.T;
    if (k < 0 || k > 1) {
      continue;
    }
    const at = (q: number): [x: number, y: number, z: number, distance: number] => {
      const D = Math.hypot(p.x - p.sx, p.z - p.sz);
      const arc = D * ARC[p.kind];
      return [
        p.sx + (p.x - p.sx) * q,
        p.kind === 'bomb' ? ya + (yb - ya) * q * q : ya + (yb - ya) * q + arc * 4 * q * (1 - q),
        p.sz + (p.z - p.sz) * q,
        D,
      ];
    };
    const from = w.get(p.from);
    const h0 = p.fa
      ? FLY - 0.2
      : p.fb
        ? 2.2
        : from
          ? (from.k === 'u' ? UNITS[from.type].h : 1) * 0.7
          : 0.7;
    const ya = Math.max(WATER_Y, w.height(p.sx, p.sz)) + h0;
    const yb = Math.max(WATER_Y, w.height(p.x, p.z)) + (p.air ? FLY : 0.35);
    const [x, y, z, D] = at(k);
    if (!v.inView(x, z, 3)) {
      continue;
    }
    if (!v.seesSpot(x, z)) {
      continue;
    }
    if (p.kind === 'fire') {
      v.fx.puff(x, y, z, 'fire');
    } else if (p.kind === 'arrow' || p.kind === 'javelin') {
      const b = at(Math.max(0, k - (p.kind === 'arrow' ? 0.42 : 0.6) / Math.max(0.6, D)));
      v.fx.line(
        b[0],
        b[1],
        b[2],
        x,
        y,
        z,
        p.kind === 'arrow' ? '#efe2bd' : '#c9a572',
        p.kind === 'arrow' ? 1.3 : 2,
      );
    } else {
      v.fx.dot(x, y, z, p.kind === 'rock' ? 0.12 : 0.09, p.kind === 'rock' ? '#8b867c' : '#19181b');
      if (p.kind === 'cannon' && Math.random() < 0.5) {
        v.fx.puff(x, y, z, 'trail');
      }
      if (p.kind === 'bomb') {
        v.fx.puff(x, y + 0.15, z, 'spark');
      }
    }
  }
}
