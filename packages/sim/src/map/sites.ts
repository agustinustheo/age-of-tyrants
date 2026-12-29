// What there is to find on a map with room to explore. Everyone gets the same sites at about the same distance from
// home, and richer ones lie where the land of two players meets.
import { hypot, sq } from '../exact.ts';
import type { Point, Spot } from '../types.ts';
import { blob, free } from './things.ts';
import type { Draft } from './types.ts';
import { inside, isLand, TER } from './types.ts';
import type { Search } from './spots.ts';
import { borderPlace, clearing, herd, ownPlace, pieces } from './spots.ts';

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
  const { N, ter } = m;
  const S = N * N;
  /** 1 = tree, 2 = solid deposit. */
  const kind = new Uint8Array(S);
  for (const t of m.things) {
    const i = t.z * N + t.x;
    if (t.t === 'tree') {
      kind[i] = 1;
    } else if (t.t === 'gold' || t.t === 'stone' || t.t === 'berry') {
      kind[i] = 2;
    }
  }
  const from = new Int32Array(S).fill(-1);
  const cost = new Int32Array(S).fill(1e9);
  const s = m.starts[0];
  const root = s.z * N + s.x;
  const cut = new Set<number>();
  const N1 = N - 1;
  const SN = S - N;
  const search = (start: number) => {
    // tiles in the order of the trees on the way to them
    let now = [start];
    let later: number[] = [];
    cost[start] = 0;
    const visit = (i: number, ci: number, j: number) => {
      if (ter[j] === TER.WATER) return;
      const k = kind[j];
      const c = ci + (k === 1 ? 1 : 0);
      if (c < cost[j]) {
        cost[j] = c;
        from[j] = i;
        if (k !== 2) (k === 1 ? later : now).push(j);
      }
    };
    while (now.length) {
      for (let q = 0; q < now.length; q++) {
        const i = now[q];
        const x = i % N;
        const ci = cost[i];
        if (x > 0) visit(i, ci, i - 1);
        if (x < N1) visit(i, ci, i + 1);
        if (i >= N) visit(i, ci, i - N);
        if (i < SN) visit(i, ci, i + N);
      }
      now = later;
      later = [];
    }
  };
  search(root);
  for (const at of [...m.starts, ...sites]) {
    const i = at.z * N + at.x;
    if (cost[i] === 1e9 && isLand(m, i) && kind[i] !== 2) {
      search(i); // another island
    }
  }
  for (const at of [...m.starts, ...sites]) {
    // in the middle of a deposit nobody can stand: go for the nearest piece of it
    let end = at.z * N + at.x;
    if (cost[end] === 1e9) {
      let best = 1e9;
      for (let b = -3; b <= 3; b++) {
        for (let a = -3; a <= 3; a++) {
          const j = (at.z + b) * N + at.x + a;
          if (inside(m, at.x + a, at.z + b) && kind[j] === 2 && cost[j] < best) {
            best = cost[j];
            end = j;
          }
        }
      }
    }
    for (let i = end; i >= 0; i = from[i]) {
      if (kind[i] === 1) {
        cut.add(i);
      }
    }
  }
  if (cut.size) {
    m.things = m.things.filter((t) => t.t !== 'tree' || !cut.has(t.z * N + t.x));
  }
}
