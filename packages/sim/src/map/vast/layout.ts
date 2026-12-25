// Lays out vast land. A map is drawn, looked at and thrown away again until everyone has the same chances on it. All
// comes from one seed, so everybody throws away the same drawings.
import type { MapId } from '../../data/ids.ts';
import { placeBases } from '../things.ts';
import type { Draft } from '../types.ts';
import { raiseHills } from '../land.ts';
import { openWays } from '../sites.ts';
import { stockWaters } from '../water.ts';
import { layCoast } from './coast.ts';
import { sketchDry } from './dry.ts';
import { sketchFjord } from './fjord.ts';
import { Ground } from './ground.ts';
import { NEVER } from './walks.ts';
import { sketchIsles } from './isles.ts';
import { nearHome, placeBanks, setTable, spreadRiches, stockIsles } from './riches.ts';
import { sketchRiver } from './river.ts';
import type { Sketch, Sketcher } from './sketch.ts';
import { growWoods } from './woods.ts';

const SKETCH: Record<MapId, Sketcher> = {
  plains: sketchDry,
  dunes: sketchDry,
  river: sketchRiver,
  isles: sketchIsles,
  fjord: sketchFjord,
};

/** Drawings it looks at before it gives up. That does not happen, but a loop has to have an end. */
const DRAWINGS = 600;
/** Drawings with the same plan. */
const SAME = 30;
/** Finished maps it compares before it takes the best. */
const TRIES = 4;
/** What the one who is worst off may have, as a share of what the best has. */
const LEAST = { things: 0.6, land: 0.64, foe: 0.77 };
/** Tiles from home, and tiles further from home than from someone else's, up to which a find is within reach. */
const WALK = 60;
const SHARED = 10;

export function layVast(m: Draft): Float32Array {
  let best: { m: Draft; hgt: Float32Array; fair: number } | null = null;
  for (let k = 0; k < TRIES; k++) {
    const now: Draft = {
      ...m,
      ter: new Uint8Array(m.N * m.N),
      used: new Uint8Array(m.N * m.N),
      things: [],
      starts: [],
    };
    const hgt = layOnce(now);
    const fair = fairness(now);
    if (!best || fair > best.fair) {
      best = { m: now, hgt, fair };
    }
    if (fair >= 1) {
      break;
    }
  }
  Object.assign(m, best?.m);
  return best?.hgt ?? new Float32Array(0);
}

function layOnce(m: Draft): Float32Array {
  let sketch: Sketch | null = null;
  let fate = 0;
  for (let k = 0; k < DRAWINGS && !sketch; k++) {
    m.starts = [];
    if (k % SAME === 0) {
      fate = m.R();
    }
    sketch = SKETCH[m.kind](m, fate);
  }
  if (!sketch) {
    throw new Error(`No fair map of ${m.kind} for seed ${m.seed}`);
  }
  layCoast(m, sketch.drawing);
  const hgt = raiseHills(m, sketch.rise);
  const g = new Ground(m);
  placeBases(m, (p) => nearHome(g, p));
  if (m.kind === 'plains' || m.kind === 'dunes') {
    setTable(g);
  }
  stockIsles(m, sketch.isles);
  spreadRiches(g, sketch);
  growWoods(g, sketch.woods);
  openWays(m, [
    ...g.taken,
    ...sketch.isles.map((e) => ({ x: Math.round(e.x), z: Math.round(e.z) })),
  ]);
  if (m.kind !== 'plains' && m.kind !== 'dunes') {
    placeBanks(m);
  }
  stockWaters(m);
  return hgt;
}

/** 1 and more when nobody has much less than another: things in reach, land, and tiles to the closest enemy. */
function fairness(m: Draft): number {
  const ground = new Ground(m);
  const { reach } = ground;
  const share = (list: readonly number[]) => Math.min(...list) / Math.max(1, ...list);
  const kinds = { gold: 0, stone: 1, berry: 2, dryo: 2, proto: 2, pachy: 2 } as const;
  const own = m.starts.map(() => [0, 0, 0]);
  for (const t of m.things) {
    if (!(t.t in kinds)) {
      continue;
    }
    const far = m.starts.map((_, p) => reach.from(p, t.x, t.z));
    const least = Math.min(...far);
    far.forEach((d, p) => {
      if (d < WALK && d < least + SHARED) {
        own[p][kinds[t.t as keyof typeof kinds]]++;
      }
    });
  }
  const foe = m.starts.map((s, p) =>
    Math.min(NEVER, ...m.starts.map((_, q) => (p === q ? NEVER : reach.from(q, s.x, s.z)))),
  );
  return Math.min(
    ...[0, 1, 2].map((k) => share(own.map((o) => o[k])) / LEAST.things),
    share(m.starts.map((_, p) => ground.acres(p))) / LEAST.land,
    share(foe) / LEAST.foe,
  );
}
