// What there is to find on vast land: places where a second town pays, a treasure that everyone can fight for, and
// something wherever there would be nothing for a long walk. Everyone gets as much, at about the same distance from home.
import { cos, hypot, sin, sq } from '../../exact.ts';
import type { Point, Spot } from '../../types.ts';
import { clearing, herd } from '../spots.ts';
import { blob, free, near } from '../things.ts';
import type { Draft, ResourceThing } from '../types.ts';
import { isLand, TER } from '../types.ts';
import type { Ground } from './ground.ts';
import type { Isle, Sketch } from './sketch.ts';
import { NEVER, squareAt } from './walks.ts';

/** Places for another town that everyone gets, and tiles from its middle to what lies around it. */
const TOWNS = 2;
const AROUND = 7;
/** Free tiles around the middle, for a town center and the first houses. */
const SQUARE = 5;

/** Tiles from home within which nobody misses anything. */
const HOME = 14;
/** Nobody should walk further than this over land without coming to something. */
const EMPTY = 15;
/** A find this close to the others would not fill anything. */
const CLOSE = 9;
/** What is further away is far, and no longer measured. */
const FAR = 40;
/** What fills the gaps, in turns. */
const FILLS = ['gold', 'dryo', 'stone', 'proto', 'berry', 'wildRaptor'] as const;
const MOST_FILLS = 12;

/** Resources, herds, raptors and relics for all, in rounds in which everyone gets one of a kind. */
export function spreadRiches(g: Ground, sketch: Sketch): void {
  const { m } = g;
  const n = m.starts.length;
  const isles = m.kind === 'isles';
  /** As many for each player as this makes of the usual number on a map of 96 by 96. */
  const each = (usual: number): number => Math.max(1, Math.ceil((usual * sq(m.N / 96)) / n - 0.15));
  const from = isles ? 13 : 22;
  const to = Math.max(from + 6, g.depth(isles ? 0.86 : 0.8));

  const rounds = (count: number, a: number, b: number, put: (at: Spot) => void) => {
    for (let i = 0; i < count; i++) {
      const d = a + m.R() * (b - a);
      for (let k = 0; k < n; k++) {
        const at = g.ownPlace((k + i) % n, d);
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

  const towns = isles ? 0 : placeTowns(g, from + 14, to);
  if (!isles) {
    placeCrown(g);
  }
  if (!isles || sketch.joined) {
    // from both sides of every border, or from none
    const borders = m.starts.map((_, p) => g.borderPlace(p));
    if (borders.every(Boolean)) {
      borders.forEach((at) => at && hoard(at));
    }
  }
  if (!isles) {
    for (let k = 0; k < 3; k++) {
      const at = g.borderPlace(Math.floor(m.R() * n));
      if (at) {
        relic(at);
      }
    }
    rounds(1, (from + to) / 2, to, relic);
  }
  rounds(each(m.kind === 'dunes' ? 8 : isles ? 6 : 4) - towns, from, to, (at) =>
    blob(m, 'gold', at, 5),
  );
  rounds(each(3) - towns, from, to, (at) => blob(m, 'stone', at, 4));
  rounds(each(3) - towns, from, to, (at) => blob(m, 'berry', at, 5));
  rounds(each(3), from, to, (at) => {
    herd(m, 'dryo', at, 4);
    clearing(m, at, 2);
  });
  if (!isles) {
    // wild protos follow whoever finds them
    rounds(1, (from + to) / 2, to, (at) => {
      herd(m, 'proto', at, 3);
      clearing(m, at, 2);
    });
    rounds(1, from, to, (at) => {
      herd(m, 'pachy', at, 1);
      clearing(m, at, 2);
    });
    rounds(each(4), 26, to, (at) => {
      herd(m, 'wildRaptor', at, 2);
      clearing(m, at, 1);
    });
  }
  fillEmpty(g, sketch.isles);
}

/**
 * Gold, stone and berries around open ground, as many places for everyone and at the same distance from home: the first
 * between near and the middle of the player's land, the last at its far end. Returns how many each player has.
 */
function placeTowns(g: Ground, near: number, far: number): number {
  const { m } = g;
  for (let i = 0; i < TOWNS; i++) {
    const d = near + ((far - near) * i) / (TOWNS - 1) + m.R() * 4;
    for (let k = 0; k < m.starts.length; k++) {
      const p = (k + i) % m.starts.length;
      const at = g.ownPlace(p, d, AROUND);
      if (!at) {
        continue;
      }
      const turn = m.R() * Math.PI * 2;
      (['gold', 'stone', 'berry'] as const).forEach((t, j) => {
        const a = turn + (j / 3) * Math.PI * 2;
        const x = Math.round(at[0] + cos(a) * AROUND);
        const z = Math.round(at[1] + sin(a) * AROUND);
        if (free(m, x, z)) {
          blob(m, t, [x, z], t === 'gold' ? 7 : 5);
          g.taken.push({ x, z, p });
        }
      });
      clearing(m, at, SQUARE);
    }
  }
  return TOWNS;
}

/** The richest find of all, with a relic and the most raptors, where everyone gets to it about as fast. */
function placeCrown(g: Ground): void {
  const { m } = g;
  const at = g.evenPlace();
  if (!at) {
    return;
  }
  m.things.push({ t: 'relic', x: at[0], z: at[1] });
  clearing(m, at, 2);
  blob(m, 'gold', [at[0] + 4, at[1]], 14);
  blob(m, 'stone', [at[0] - 4, at[1]], 7);
  herd(m, 'wildRaptor', [at[0], at[1] + 4], 3);
  herd(m, 'wildRaptor', [at[0], at[1] - 5], 3);
  clearing(m, at, 6);
}

/** What an island holds, by the tiles it needs. */
const CARGO: readonly (readonly [t: ResourceThing['t'], n: number, tiles: number])[] = [
  ['gold', 6, 24],
  ['tree', 9, 60],
  ['stone', 6, 90],
  ['berry', 5, 130],
  ['gold', 7, 190],
  ['tree', 14, 230],
  ['stone', 6, 420],
  ['gold', 8, 520],
  ['berry', 6, 600],
  ['tree', 22, 680],
  ['tree', 22, 860],
  ['gold', 7, 1100],
  ['tree', 24, 1300],
];

/** Fills the islands nobody starts on: the larger, the richer, and the one all can fight for has a guard. */
export function stockIsles(m: Draft, isles: readonly Isle[]): void {
  for (const e of isles) {
    const s = { x: Math.round(e.x), z: Math.round(e.z) };
    const tiles = e.r * e.r * Math.PI;
    const guarded = e.rank === 'middle' && tiles > 400;
    if (tiles > 110) {
      const q = near(m, s, 0, 3);
      if (q) {
        m.things.push({ t: 'relic', x: q[0], z: q[1] });
        clearing(m, q, 1);
        for (let k = 0; guarded && k < 3; k++) {
          m.things.push({ t: 'wildRaptor', x: q[0] + 1 + (k % 2), z: q[1] + 1 + (k >> 1) });
        }
      }
    }
    CARGO.filter(([, , least]) => tiles >= least).forEach(([t, n], k) => {
      const q = near(
        m,
        s,
        k ? Math.min(3, e.r * 0.3) : 0,
        Math.max(2, e.r * 0.85),
        tiles < 90 ? 0 : 1,
      );
      if (q && hypot(q[0] - s.x, q[1] - s.z) < e.r * 1.9) {
        blob(m, t, q, n);
      }
    });
    if (tiles > 500) {
      const q = near(m, s, 5, e.r * 0.8);
      if (q) {
        herd(m, 'dryo', q, 4);
      }
    }
  }
}

/** Where there is no pond by every town, there is more to pick and to hunt close to home. */
export function setTable(g: Ground): void {
  const { m } = g;
  m.starts.forEach((s, p) => {
    const berries = near(m, s, 13, 17, 1, nearHome(g, p));
    if (berries) {
      blob(m, 'berry', berries, 6);
    }
    const prey = near(m, s, 15, 20, 1, nearHome(g, p));
    if (prey) {
      herd(m, 'dryo', prey, 4);
    }
  });
}

/** Only what is no detour from home, for what lies beside it. */
export const nearHome =
  (g: Ground, p: number) =>
  (x: number, z: number): boolean => {
    const s = g.m.starts[p];
    return g.reach.from(p, x, z) < hypot(x - s.x, z - s.z) * 1.35 + 4;
  };

/**
 * Puts something at the emptiest place in everyone's land, and again until no land is empty for long. All get the same
 * in each round, also those who have less to fill.
 */
function fillEmpty(g: Ground, isles: readonly Isle[]): void {
  const { m, land, reach } = g;
  const { N } = m;
  /** Tiles from here to the nearest find or home. */
  const off = new Float32Array(N * N).fill(FAR);
  const seen = (x: number, z: number, less: number) => {
    const r = less + FAR;
    for (let b = Math.max(0, Math.floor(z - r)); b < Math.min(N, z + r); b++) {
      for (let a = Math.max(0, Math.floor(x - r)); a < Math.min(N, x + r); a++) {
        const i = b * N + a;
        off[i] = Math.min(off[i], hypot(a - x, b - z) - less);
      }
    }
  };
  for (const t of g.taken) {
    seen(t.x, t.z, 0);
  }
  for (const e of isles) {
    seen(e.x, e.z, e.r);
  }
  for (const h of m.starts) {
    seen(h.x, h.z, HOME);
  }
  const owner = new Int8Array(reach.grid.n * reach.grid.n);
  for (let i = 0; i < owner.length; i++) {
    const c = reach.at(i);
    owner[i] = c.d < NEVER ? c.p : -1;
  }
  const homes = m.starts.map((h) => land[h.z * N + h.x]);
  for (let k = 0; k < MOST_FILLS; k++) {
    const places = m.starts.map(() => ({ at: null as Spot | null, d: CLOSE }));
    for (let z = 4; z < N - 4; z++) {
      for (let x = 4; x < N - 4; x++) {
        const i = z * N + x;
        const p = owner[squareAt(reach.grid, x, z)];
        if (p >= 0 && off[i] > places[p].d && land[i] === homes[p] && free(m, x, z, 2)) {
          places[p] = { at: [x, z], d: off[i] };
        }
      }
    }
    if (places.every((q) => q.d < EMPTY)) {
      return;
    }
    const kind = FILLS[k % FILLS.length];
    places.forEach(({ at }, p) => {
      if (!at) {
        return;
      }
      if (kind === 'gold' || kind === 'stone' || kind === 'berry') {
        blob(m, kind, at, 5);
      } else {
        herd(m, kind, at, kind === 'wildRaptor' ? 2 : 4);
        clearing(m, at, 2);
      }
      g.taken.push({ x: at[0], z: at[1], p });
      seen(at[0], at[1], 0);
    });
  }
}

/** Fishing grounds out at sea, as far from one coast as from the next: worth a boat, and worth guarding. */
export function placeBanks(m: Draft): void {
  const { N, R } = m;
  const wanted = Math.round((1 + R() * 2.4) * (N / 187));
  const out: Point[] = [];
  const fish: Point[] = [];
  for (let k = 0; k < 900 && out.length < wanted; k++) {
    const x = 7 + Math.floor(R() * (N - 14));
    const z = 7 + Math.floor(R() * (N - 14));
    const d = m.starts.map((s) => hypot(s.x - x, s.z - z)).sort((a, b) => a - b);
    const open = [-6, 0, 6].every((b) => [-6, 0, 6].every((a) => !isLand(m, (z + b) * N + x + a)));
    if (
      !open ||
      d[0] < N * 0.17 ||
      (d[1] ?? d[0]) - d[0] > 9 + k * 0.02 ||
      out.some((o) => hypot(o.x - x, o.z - z) < N * 0.2)
    ) {
      continue;
    }
    out.push({ x, z });
    for (let i = 0, put = 0; i < 40 && put < 7; i++) {
      const a = x + Math.round((R() - 0.5) * 9);
      const b = z + Math.round((R() - 0.5) * 9);
      const t = b * N + a;
      if (m.ter[t] === TER.WATER && fish.every((f) => hypot(f.x - a, f.z - b) >= 2)) {
        m.used[t] = 1;
        fish.push({ x: a, z: b });
        m.things.push({ t: 'fish', x: a, z: b });
        put++;
      }
    }
  }
}
