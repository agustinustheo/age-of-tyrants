// Forests of vast land. On one map they are great woods, on another belts that all run the same way, or many small groves.
// However they stand, they cover the same share of the ground.
import { cos, sin } from '../../exact.ts';
import type { MapId } from '../../data/ids.ts';
import { blob, markForest, near, plant } from '../things.ts';
import { isLand, startDistance, TER } from '../types.ts';
import type { Ground } from './ground.ts';
import { nearHome } from './riches.ts';

/** The share of the ground under trees. */
const COVER: Record<MapId, number> = {
  plains: 0.2,
  river: 0.3,
  isles: 0.34,
  dunes: 0.07,
  fjord: 0.35,
};
/** Trees that everyone has within this many tiles from home. */
const ENOUGH = 130;
const CLOSE = 24;

type Look = 'woods' | 'belts' | 'groves';

export function growWoods(g: Ground, likes?: (x: number, z: number) => number): void {
  const { m } = g;
  const { N, R } = m;
  const look = (['woods', 'belts', 'groves'] as const satisfies Look[])[Math.floor(R() * 3)];
  const far = R() * 600;
  const a = R() * Math.PI;
  const [c, s] = [cos(a), sin(a)];
  const noise = (x: number, z: number): number => {
    if (look === 'groves') {
      return m.G(x * 0.13 + far, z * 0.13 + 50, 2);
    }
    if (look === 'woods') {
      return (
        m.G(x * 0.045 + far, z * 0.045 + 50, 3) * 0.75 + m.G(x * 0.15, z * 0.15 + far, 2) * 0.25
      );
    }
    const [u, v] = [x * c + z * s, z * c - x * s];
    return m.G(u * 0.028 + far, v * 0.1 + 50, 3) * 0.85 + m.G(x * 0.16, z * 0.16 + far, 2) * 0.15;
  };
  const height = (x: number, z: number): number => {
    const like = likes?.(x, z) ?? 0;
    return like < -0.5 ? 0 : noise(x, z) + like;
  };
  // the line above which there are trees comes from the wanted share
  const some: number[] = [];
  for (let z = 2; z < N; z += 4) {
    for (let x = 2; x < N; x += 4) {
      if (isLand(m, z * N + x)) {
        some.push(height(x, z));
      }
    }
  }
  some.sort((p, q) => q - p);
  const line = some[Math.floor(some.length * COVER[m.kind])] ?? 1;

  for (let z = 1; z < N - 1; z++) {
    for (let x = 1; x < N - 1; x++) {
      const i = z * N + x;
      if (m.used[i] || !isLand(m, i) || (m.ter[i] === TER.SAND && m.kind !== 'dunes')) {
        continue;
      }
      const d = startDistance(m, x, z);
      if (d < 13) {
        continue;
      }
      const n = height(x, z) - Math.max(0, 18 - d) * 0.025;
      if ((n > line && R() < 0.93) || R() < 0.006) {
        plant(m, x, z);
      }
    }
  }
  evenOut(g);
  markForest(m);
}

/** Whoever has too few trees close to home gets some more. */
function evenOut(g: Ground): void {
  const { m } = g;
  m.starts.forEach((s, p) => {
    const close = nearHome(g, p);
    let n = 0;
    for (const t of m.things) {
      if (
        t.t === 'tree' &&
        Math.abs(t.x - s.x) < CLOSE &&
        Math.abs(t.z - s.z) < CLOSE &&
        close(t.x, t.z)
      ) {
        n++;
      }
    }
    for (let k = 0; k < 6 && n < ENOUGH; k++) {
      const q = near(m, s, 13, 20, 1, close);
      if (q) {
        const was = m.things.length;
        blob(m, 'tree', q, 24);
        n += m.things.length - was;
      }
    }
  });
}
