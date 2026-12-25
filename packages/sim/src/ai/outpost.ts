// Where a computer player on vast land puts its second town center: beside gold it has seen, far enough from home to be
// worth it, and on its own side of the map.
import { hypot } from '../exact.ts';
import { UNITS } from '../data/units.ts';
import type { Point } from '../types.ts';
import type { Turn } from './turn.ts';

/** Tiles from home that it looks at. */
const NEAR = 26;
const FAR = 58;
/** Tiles around enemies, and around animals that bite, where it does not settle. */
const DANGER = 34;
const BITES = 9;

/** Gold to settle beside, or null when it knows of none. */
export function outpost(t: Turn): Point | null {
  const { world, p, home } = t;
  if (!world.limits.vast || t.noLand) {
    return null;
  }
  const foes = world.blds.filter((b) => world.foe(b.owner, p.id));
  const biters = world.units.filter((u) => !u.owner && UNITS[u.type].hostile);
  const land = world.nav.nearest(home.x, home.z + 3, 0, 0, -1, 10);
  const c = land ? world.nav.compAt(land[0], land[1], 0) : 0;
  let best: Point | null = null;
  let m = FAR;
  for (const r of world.ress) {
    if (r.type !== 'gold' || !p.exp[(r.z | 0) * world.N + (r.x | 0)]) {
      continue;
    }
    const d = hypot(r.x - home.x, r.z - home.z);
    if (
      d > NEAR &&
      d < m &&
      world.nav.touches({ x0: r.x, z0: r.z, x1: r.x, z1: r.z }, 0, c) &&
      foes.every((b) => hypot(b.x - r.x, b.z - r.z) > DANGER) &&
      biters.every((u) => hypot(u.x - r.x, u.z - r.z) > BITES)
    ) {
      m = d;
      best = { x: r.x, z: r.z };
    }
  }
  return best;
}
