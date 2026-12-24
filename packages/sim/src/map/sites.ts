// What there is to find on a map with room to explore. Everyone gets the same sites at about the same distance from
// home, and richer ones lie where the land of two players meets.
import { cos, hypot, sin, sq } from '../exact.ts';
import type { Point, Spot } from '../types.ts';
import { blob, free } from './things.ts';
import type { Draft } from './types.ts';
import { inside, isLand, nearestStart, TER } from './types.ts';

/** Tiles kept between two sites. */
const APART = 9;
const TRIES = 260;

/** Numbers the pieces of land that deep water keeps apart. */
function pieces(m: Draft): Int32Array {
  const { N } = m;
  const c = new Int32Array(N * N);
  const open: number[] = [];
  let n = 0;
  for (let s = 0; s < N * N; s++) {
    if (c[s] || m.ter[s] === TER.WATER) {
      continue;
    }
    c[s] = ++n;
    open.push(s);
    for (let i = open.pop(); i !== undefined; i = open.pop()) {
      const x = i % N;
      for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
        if (j >= 0 && j < N * N && !c[j] && m.ter[j] !== TER.WATER) {
          c[j] = n;
          open.push(j);
        }
      }
    }
  }
  return c;
}

interface Search {
  m: Draft;
  land: Int32Array;
  /** Where sites are, with the start each belongs to. */
  taken: (Point & { p: number })[];
}

const apart = (s: Search, x: number, z: number, d: number): boolean =>
  s.taken.every((t) => hypot(t.x - x, t.z - z) >= d);

function fits(s: Search, p: number, x: number, z: number, k: number): boolean {
  const { m, land } = s;
  if (!inside(m, x - 3, z - 3) || !inside(m, x + 3, z + 3) || !free(m, x, z, k < 160 ? 2 : 1)) {
    return false;
  }
  const home = m.starts[p];
  return (
    land[z * m.N + x] === land[home.z * m.N + home.x] && apart(s, x, z, k < 180 ? APART : APART / 2)
  );
}

/** A place in the land of player p, about d tiles from home. */
function ownPlace(s: Search, p: number, d: number): Spot | null {
  const { m } = s;
  const home = m.starts[p];
  for (let k = 0; k < TRIES; k++) {
    const a = m.R() * Math.PI * 2;
    const r = Math.max(12, d + (m.R() - 0.5) * (3 + k * 0.14));
    const x = Math.round(home.x + cos(a) * r);
    const z = Math.round(home.z + sin(a) * r);
    if (fits(s, p, x, z, k) && nearestStart(m, x, z).p === p) {
      s.taken.push({ x, z, p });
      return [x, z];
    }
  }
  // chance has found nothing: look everywhere
  let best: Spot | null = null;
  let off = 1e9;
  for (let z = 3; z < m.N - 3; z++) {
    for (let x = 3; x < m.N - 3; x++) {
      const e = Math.abs(hypot(x - home.x, z - home.z) - d);
      if (e < off && nearestStart(m, x, z).p === p && fits(s, p, x, z, TRIES)) {
        off = e;
        best = [x, z];
      }
    }
  }
  if (best) {
    s.taken.push({ x: best[0], z: best[1], p });
  }
  return best;
}

/** A place that player p and a neighbour reach at about the same time. */
function borderPlace(s: Search, p: number): Spot | null {
  const { m } = s;
  for (let k = 0; k < TRIES * 4; k++) {
    const x = 4 + Math.floor(m.R() * (m.N - 8));
    const z = 4 + Math.floor(m.R() * (m.N - 8));
    const at = nearestStart(m, x, z);
    if (
      at.p === p &&
      at.margin < 5 + k * 0.01 &&
      at.d > 22 &&
      at.d < m.N * 0.48 &&
      apart(s, x, z, k < TRIES * 2 ? 18 : APART) &&
      fits(s, p, x, z, 0)
    ) {
      s.taken.push({ x, z, p });
      return [x, z];
    }
  }
  return null;
}

type Animal = 'proto' | 'pachy' | 'dryo' | 'wildRaptor';

/** n animals side by side. */
function herd(m: Draft, t: Animal, [x, z]: Spot, n: number): void {
  for (let k = 0; k < n; k++) {
    m.things.push({ t, x: x + (k % 2), z: z + (k >> 1) });
  }
}

/** Keeps trees off the ground around a site. */
function clearing(m: Draft, [x, z]: Spot, r: number): void {
  for (let b = -r; b <= r; b++) {
    for (let a = -r; a <= r; a++) {
      if (inside(m, x + a, z + b) && sq(a) + sq(b) <= sq(r) + 1) {
        m.used[(z + b) * m.N + (x + a)] = 1;
      }
    }
  }
}

/** Resources, herds, raptors and relics for all, in rounds in which everyone gets one of a kind. */
export function placeSites(m: Draft): Point[] {
  const s: Search = { m, land: pieces(m), taken: [] };
  const n = m.starts.length;
  const isles = m.kind === 'isles';
  /** As many for each player as this makes of the usual number on a map of 96 by 96. */
  const each = (usual: number): number => Math.max(1, Math.ceil((usual * sq(m.N / 96)) / n - 0.15));
  const ring = hypot(m.starts[0].x - m.N / 2, m.starts[0].z - m.N / 2);
  const near = isles ? 13 : 22;
  const far = isles ? m.N * 0.2 : Math.max(34, ring * (n === 2 ? 1.15 : 0.9));

  const rounds = (count: number, from: number, to: number, put: (at: Spot) => void) => {
    for (let i = 0; i < count; i++) {
      const d = from + m.R() * (to - from);
      for (let k = 0; k < n; k++) {
        const at = ownPlace(s, (k + i) % n, d);
        if (at) {
          put(at);
        }
      }
    }
  };
  /** A rich find with raptors around it. */
  const hoard = (at: Spot) => {
    blob(m, 'gold', at, 8);
    const [x, z] = at;
    for (const [a, b] of [
      [3, 0],
      [0, 3],
      [-3, 0],
      [0, -3],
    ]) {
      if (free(m, x + a, z + b)) {
        blob(m, 'stone', [x + a, z + b], 5);
        break;
      }
    }
    clearing(m, at, 4);
    herd(m, 'wildRaptor', [x + 2, z - 3], 3);
  };
  const relic = (at: Spot) => {
    m.things.push({ t: 'relic', x: at[0], z: at[1] });
    clearing(m, at, 3);
  };

  if (!isles) {
    for (let p = 0; p < n; p++) {
      const at = borderPlace(s, p);
      if (at) {
        hoard(at);
      }
    }
    for (let k = 0; k < 3; k++) {
      const at = borderPlace(s, Math.floor(m.R() * n));
      if (at) {
        relic(at);
      }
    }
    rounds(1, (near + far) / 2, far, relic);
  }
  rounds(each(m.kind === 'dunes' ? 8 : isles ? 6 : 4), near, far, (at) => blob(m, 'gold', at, 5));
  rounds(each(3), near, far, (at) => blob(m, 'stone', at, 4));
  rounds(each(3), near, far, (at) => blob(m, 'berry', at, 5));
  rounds(each(3), near, far, (at) => {
    herd(m, 'dryo', at, 4);
    clearing(m, at, 2);
  });
  if (isles) {
    return s.taken;
  }
  // wild protos follow whoever finds them
  rounds(1, (near + far) / 2, far, (at) => {
    herd(m, 'proto', at, 3);
    clearing(m, at, 2);
  });
  rounds(1, near, far, (at) => {
    herd(m, 'pachy', at, 1);
    clearing(m, at, 2);
  });
  rounds(each(4), 26, far, (at) => {
    herd(m, 'wildRaptor', at, 2);
    clearing(m, at, 1);
  });
  return s.taken;
}

/**
 * Cuts a way through the forests from every start to the others and to its own sites, where there is none. It follows
 * the ways with the fewest trees on them.
 */
export function openWays(m: Draft, sites: readonly Point[]): void {
  const { N } = m;
  const trees = new Set<number>();
  const solid = new Set<number>();
  for (const t of m.things) {
    const i = t.z * N + t.x;
    if (t.t === 'tree') {
      trees.add(i);
    } else if (t.t === 'gold' || t.t === 'stone' || t.t === 'berry') {
      solid.add(i);
    }
  }
  const from = new Int32Array(N * N).fill(-1);
  const cost = new Int32Array(N * N).fill(1e9);
  const s = m.starts[0];
  const root = s.z * N + s.x;
  const cut = new Set<number>();
  const search = (start: number) => {
    // tiles in the order of the trees on the way to them
    let now = [start];
    let later: number[] = [];
    cost[start] = 0;
    while (now.length) {
      for (let q = 0; q < now.length; q++) {
        const i = now[q];
        const x = i % N;
        for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
          if (j < 0 || j >= N * N || m.ter[j] === TER.WATER) {
            continue;
          }
          const c = cost[i] + (trees.has(j) ? 1 : 0);
          if (c < cost[j]) {
            cost[j] = c;
            from[j] = i;
            // a deposit is a place to get to, not a way through
            if (!solid.has(j)) {
              (trees.has(j) ? later : now).push(j);
            }
          }
        }
      }
      now = later;
      later = [];
    }
  };
  search(root);
  for (const at of [...m.starts, ...sites]) {
    const i = at.z * N + at.x;
    if (cost[i] === 1e9 && isLand(m, i) && !solid.has(i)) {
      search(i); // another island
    }
  }
  const cleared = (i: number) => {
    if (trees.has(i)) {
      cut.add(i);
    }
  };
  for (const at of [...m.starts, ...sites]) {
    // in the middle of a deposit nobody can stand: go for the nearest piece of it
    let end = at.z * N + at.x;
    if (cost[end] === 1e9) {
      let best = 1e9;
      for (let b = -3; b <= 3; b++) {
        for (let a = -3; a <= 3; a++) {
          const j = (at.z + b) * N + at.x + a;
          if (inside(m, at.x + a, at.z + b) && solid.has(j) && cost[j] < best) {
            best = cost[j];
            end = j;
          }
        }
      }
    }
    for (let i = end; i >= 0; i = from[i]) {
      cleared(i);
    }
  }
  if (cut.size) {
    m.things = m.things.filter((t) => t.t !== 'tree' || !cut.has(t.z * N + t.x));
  }
}
