// What makes the largest maps worth their size: places where a second town pays, a treasure in the middle that everyone
// can fight for, and something to find wherever there would be nothing for a long walk.
import { cos, hypot, sin } from '../exact.ts';
import type { Spot } from '../types.ts';
import type { Search } from './spots.ts';
import { clearing, herd, ownPlace } from './spots.ts';
import { blob, free } from './things.ts';
import { nearestStart } from './types.ts';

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

/**
 * Gold, stone and berries around open ground, as many places for everyone and at the same distance from home: the first
 * between near and the middle of the player's land, the last at its far end. Returns how many each player has.
 */
export function placeTowns(s: Search, near: number, far: number): number {
  const { m } = s;
  for (let i = 0; i < TOWNS; i++) {
    const d = near + ((far - near) * i) / (TOWNS - 1) + m.R() * 4;
    for (let k = 0; k < m.starts.length; k++) {
      const p = (k + i) % m.starts.length;
      const at = ownPlace(s, p, d, AROUND);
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
          s.taken.push({ x, z, p });
        }
      });
      clearing(m, at, SQUARE);
    }
  }
  return TOWNS;
}

/** The richest find of all, with a relic and the most raptors: in the middle, or on both sides of the river there. */
export function placeCrown(s: Search): void {
  const { m } = s;
  if (m.kind === 'fjord') {
    return; // the island in the lake is rich enough
  }
  const c = m.N / 2;
  const aside = m.kind === 'river' ? 17 : 0;
  for (const side of aside ? [1, -1] : [1]) {
    const x = c - sin(m.spin) * aside * side;
    const z = c + cos(m.spin) * aside * side;
    const at = openNear(s, x, z);
    if (!at) {
      continue;
    }
    const n = aside ? 8 : 14;
    m.things.push({ t: 'relic', x: at[0], z: at[1] });
    clearing(m, at, 2);
    blob(m, 'gold', [at[0] + 4, at[1]], n);
    blob(m, 'stone', [at[0] - 4, at[1]], n >> 1);
    herd(m, 'wildRaptor', [at[0], at[1] + 4], 3);
    herd(m, 'wildRaptor', [at[0], at[1] - 5], 3);
    clearing(m, at, 6);
    s.taken.push({ x: at[0], z: at[1], p: nearestStart(m, at[0], at[1]).p });
  }
}

/** The place closest to a point where a treasure has room, on land that players start on. */
function openNear({ m, land }: Search, x: number, z: number): Spot | null {
  const home = m.starts[0];
  let best: Spot | null = null;
  let d = 24;
  for (let b = Math.floor(z - 24); b <= z + 24; b++) {
    for (let a = Math.floor(x - 24); a <= x + 24; a++) {
      const e = hypot(a - x, b - z);
      if (e < d && free(m, a, b, 5) && land[b * m.N + a] === land[home.z * m.N + home.x]) {
        d = e;
        best = [a, b];
      }
    }
  }
  return best;
}

/**
 * Puts something at the emptiest place in everyone's land, and again until no land is empty for long. All get the same
 * in each round, also those who have less to fill.
 */
export function fillEmpty(s: Search): void {
  const { m, land } = s;
  const { N } = m;
  /** Tiles from here to the nearest find or home. */
  const off = new Float32Array(N * N).fill(FAR);
  const owner = new Uint8Array(N * N);
  const seen = (x: number, z: number, less: number) => {
    const r = less + FAR;
    for (let b = Math.max(0, Math.floor(z - r)); b < Math.min(N, z + r); b++) {
      for (let a = Math.max(0, Math.floor(x - r)); a < Math.min(N, x + r); a++) {
        const i = b * N + a;
        off[i] = Math.min(off[i], hypot(a - x, b - z) - less);
      }
    }
  };
  for (const t of s.taken) {
    seen(t.x, t.z, 0);
  }
  for (const e of m.extra) {
    seen(e.x, e.z, e.r);
  }
  for (const h of m.starts) {
    seen(h.x, h.z, HOME);
  }
  for (let i = 0; i < N * N; i++) {
    owner[i] = nearestStart(m, i % N, (i / N) | 0).p;
  }
  for (let k = 0; k < MOST_FILLS; k++) {
    const places = m.starts.map((home, p) => {
      let best: Spot | null = null;
      let d = CLOSE;
      for (let z = 4; z < N - 4; z++) {
        for (let x = 4; x < N - 4; x++) {
          const i = z * N + x;
          if (
            off[i] > d &&
            owner[i] === p &&
            land[i] === land[home.z * N + home.x] &&
            free(m, x, z, 2)
          ) {
            d = off[i];
            best = [x, z];
          }
        }
      }
      return { best, d };
    });
    if (places.every((q) => q.d < EMPTY)) {
      return;
    }
    const kind = FILLS[k % FILLS.length];
    places.forEach(({ best: at }, p) => {
      if (!at) {
        return;
      }
      if (kind === 'gold' || kind === 'stone' || kind === 'berry') {
        blob(m, kind, at, 5);
      } else {
        herd(m, kind, at, kind === 'wildRaptor' ? 2 : 4);
        clearing(m, at, 2);
      }
      s.taken.push({ x: at[0], z: at[1], p });
      seen(at[0], at[1], 0);
    });
  }
}
