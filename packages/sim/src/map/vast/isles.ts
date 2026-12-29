// Shattered Isles: every island grows from a crooked spine, tile by tile, until it is as large as it should be. So they
// all have shapes of their own, with bays and capes, and those people start on are the same size to the tile.
import { cos, hypot, sin } from '../../exact.ts';
import type { Point } from '../../types.ts';
import type { Disc, Draft } from '../types.ts';
import type { Drawing } from './coast.ts';
import { blank, middleOf, patches } from './coast.ts';
import type { Isle, Sketch } from './sketch.ts';
import { findHomes } from './homes.ts';
import { coastNoise, winding } from './strokes.ts';
import { gridOf } from './walks.ts';

/** Tiles of sea around the edge of the map. */
const RIM = 4;
/** Free tiles around a start that no bay reaches. */
const TOWN = 15;
/** Half the width of the shallows that join two islands. */
const WADE = 3.3;

/** How the islands lie to each other. */
type Plan = 'apart' | 'pairs' | 'joined';

interface Seed extends Isle {
  spine: Disc[];
  tiles: number;
  /** Players who start here. */
  homes: number[];
  /** What it has grown to. */
  grown: number[];
}

const planFor = (m: Draft, k: number): Plan => {
  if (m.players < 4) {
    return k < 0.12 * (m.players - 1) ? 'joined' : 'apart';
  }
  return k < 0.56 ? 'apart' : m.players !== 5 && k < 0.82 ? 'pairs' : 'joined';
};

/** A crooked row of discs around a point, no longer than `long` tiles. */
function spineAt(
  m: Draft,
  at: Point,
  r: number,
  long: number,
  heading = m.R() * Math.PI * 2,
): Disc[] {
  const n = long > r * 0.5 ? 3 : 2;
  const bend = (m.R() - 0.5) * 2.2;
  const shift = 0.2 + m.R() * 0.6;
  return Array.from({ length: n }, (_, i) => {
    const s = (i / (n - 1) - shift) * long;
    const a = heading + (bend * s) / Math.max(20, long);
    return { x: at.x + cos(a) * s, z: at.z + sin(a) * s, r: r * (0.55 + m.R() * 0.4) };
  });
}

const offSpine = (spine: readonly Disc[], x: number, z: number): number =>
  spine.reduce((d, b) => Math.min(d, hypot(x - b.x, z - b.z) - b.r), 1e9);

/** Grows all islands at once. False when one has no room. */
function grow(m: Draft, seeds: Seed[], strait: number, bays: number): boolean {
  const { N } = m;
  const own = new Int16Array(N * N).fill(-1);
  const height = new Float32Array(N * N);
  const noise = coastNoise(m, m.R() * 700);
  const bounds = seeds.map(({ spine }) => {
    const cx = spine.reduce((a, b) => a + b.x, 0) / (spine.length || 1);
    const cz = spine.reduce((a, b) => a + b.z, 0) / (spine.length || 1);
    const bound = Math.max(...spine.map((b) => hypot(b.x - cx, b.z - cz) + b.r)) + 1e-6;
    return { cx, cz, bound, spine };
  });
  for (let z = RIM; z < N - RIM; z++) {
    const rowOff = z * N;
    const zEdge = Math.min(z, N - 1 - z);
    for (let x = RIM; x < N - RIM; x++) {
      const rough = noise(x, z, 0.034, 2);
      const fine = noise(x, z, 0.1, 2);
      const edge = Math.min(x, N - 1 - x, zEdge) - RIM;
      if (edge < 3 + fine * 10 + rough * 22) {
        continue;
      }
      let best = 1e9;
      let next = 1e9;
      let k = -1;
      for (let i = 0; i < bounds.length; i++) {
        const sb = bounds[i];
        if (Math.max(Math.abs(x - sb.cx), Math.abs(z - sb.cz)) - sb.bound >= next) {
          continue;
        }
        let d = next;
        for (const b of sb.spine) {
          d = Math.min(d, hypot(x - b.x, z - b.z) - b.r);
        }
        if (d < best) {
          next = best;
          best = d;
          k = i;
        } else if (d < next) {
          next = d;
        }
      }
      if (next - best < Math.max(5.5, strait + fine * 9 + rough * 20)) {
        continue;
      }
      const idx = rowOff + x;
      own[idx] = k;
      // small islands have small bays
      const size = Math.min(1, seeds[k].tiles / 900);
      let h = best + (rough * bays * 2 + fine * 13) * (0.35 + 0.65 * size);
      for (const p of seeds[k].homes) {
        const d = hypot(x - m.starts[p].x, z - m.starts[p].z);
        if (d < TOWN) {
          h = -60 + d;
        }
      }
      height[idx] = h;
    }
  }
  const seen = new Uint8Array(N * N);
  return seeds.every((s, k) => {
    // the land rises out of the sea from its highest place, always over the highest ground beside it
    const rows: number[][] = [];
    const add = (i: number, level: number) => {
      if (own[i] === k && !seen[i]) {
        seen[i] = 1;
        const r = Math.max(0, Math.min(1023, Math.round((height[i] + 64) * 6)));
        (rows[level > r ? level : r] ??= []).push(i);
      }
    };
    const first = s.homes.length ? m.starts[s.homes[0]] : s;
    add(Math.round(first.z) * N + Math.round(first.x), 0);
    for (let level = 0; level < 1024 && s.grown.length < s.tiles; level++) {
      const list = rows[level];
      for (let q = 0; list && q < list.length && s.grown.length < s.tiles; q++) {
        const i = list[q];
        s.grown.push(i);
        add(i - 1, level);
        add(i + 1, level);
        add(i - N, level);
        add(i + N, level);
      }
    }
    return s.grown.length >= s.tiles;
  });
}

/** Shallows from one island to another, with a sandbank to rest on when it is far. */
function join(m: Draft, d: Drawing, a: readonly number[], b: readonly number[]): void {
  const { N } = m;
  const rim = (list: readonly number[]) =>
    list.filter((i) => !d.wet[i] && [i - 1, i + 1, i - N, i + N].some((j) => d.wet[j]));
  let from = a[0];
  let to = b[0];
  let least = 1e9;
  const others = rim(b).filter((_, k) => k % 2 === 0);
  for (const i of rim(a).filter((_, k) => k % 2 === 0)) {
    for (const j of others) {
      const e = hypot((i % N) - (j % N), ((i / N) | 0) - ((j / N) | 0));
      if (e < least) {
        least = e;
        from = i;
        to = j;
      }
    }
  }
  const [x, z] = [from % N, (from / N) | 0];
  const [dx, dz] = [(to % N) - x, ((to / N) | 0) - z];
  const sway = (m.R() - 0.5) * least * 0.35;
  for (let s = 0; s <= least; s++) {
    const k = s / Math.max(1, least);
    const off = sin(k * Math.PI) * sway;
    const cx = x + dx * k - (dz / Math.max(1, least)) * off;
    const cz = z + dz * k + (dx / Math.max(1, least)) * off;
    const dry = least > 17 && Math.abs(k - 0.5) * least < 3;
    for (let v = -5; v <= 5; v++) {
      for (let u = -5; u <= 5; u++) {
        const e = hypot(u, v);
        const i = Math.round(cz + v) * N + Math.round(cx + u);
        if (e < WADE + (m.F(cx * 0.3 + u, cz * 0.3 + v, 1) - 0.5) && d.wet[i]) {
          d.ford[i] = 1;
          if (dry && e < 2.6) {
            d.wet[i] = 0;
          }
        }
      }
    }
  }
}

export function sketchIsles(m: Draft, fate: number): Sketch | null {
  const { N, R, players: n } = m;
  const plan = planFor(m, fate);
  const S = N * N;
  // seas between fewer people are not as wide
  const share = Math.min(0.128, 0.37 / n);
  const size = Math.round(share * S);
  const r = Math.sqrt(size / Math.PI);
  const strait = 8 + R() * 5;

  // 1. where the islands lie: single ones, or as many places for two
  const couples = plan === 'pairs';
  const lands = couples ? n / 2 : n;
  const reach = couples ? r * 1.35 : r;
  const grid = gridOf(N, 4, () => true);
  const places: number[] = [];
  for (let i = 0; i < grid.n * grid.n; i++) {
    const x = ((i % grid.n) + 0.5) * 4;
    const z = (((i / grid.n) | 0) + 0.5) * 4;
    if (Math.min(x, z, N - x, N - z) > reach * 0.72 + RIM) {
      places.push(i);
    }
  }
  const found = findHomes(grid, lands, R, { places, apart: reach * 1.62 + strait });
  if (!found || found.cost > 0.35) {
    return null;
  }
  const seeds: Seed[] = [];
  m.starts = [];
  for (const at of found.homes) {
    const seed: Seed = {
      ...at,
      r,
      tiles: size * (couples ? 2 : 1),
      rank: 'home',
      homes: [],
      grown: [],
      spine: [],
    };
    if (couples) {
      // two homes at both ends of a long island
      const a = roomiest(m, found.homes, at);
      const half = Math.max(22, r * (0.86 + R() * 0.14));
      for (const side of [1, -1]) {
        const to = {
          x: Math.round(at.x + cos(a) * half * side),
          z: Math.round(at.z + sin(a) * half * side),
        };
        seed.homes.push(m.starts.push(to) - 1);
        seed.spine.push({ ...to, r: r * 0.8 });
      }
      const off = (R() - 0.5) * r * 0.8;
      seed.spine.push({ x: at.x - sin(a) * off, z: at.z + cos(a) * off, r: r * 0.7 });
    } else {
      seed.homes.push(m.starts.push({ x: at.x, z: at.z }) - 1);
      seed.spine = [
        { x: at.x, z: at.z, r: r * 0.55 },
        ...spineAt(m, at, r * 0.85, r * (0.3 + R() * 1.3)),
      ];
    }
    seeds.push(seed);
  }
  if (m.starts.some((s) => Math.min(s.x, s.z, N - s.x, N - s.z) < TOWN + RIM)) {
    return null;
  }

  // 2. islands nobody starts on
  const bays = 11 + R() * 13;
  const wild = wildIsles(m, seeds, r, strait, plan === 'joined' && n < 4);
  if (!wild) {
    return null;
  }
  const all = [...seeds, ...wild];
  if (!grow(m, all, strait, bays)) {
    return null;
  }

  // 3. the drawing
  const d = blank(N);
  d.wet.fill(1);
  for (const s of all) {
    s.grown.forEach((i) => (d.wet[i] = 0));
  }
  // lakes that are not the sea would trap a fleet
  for (const lake of patches(N, (i) => !!d.wet[i])) {
    if (!lake.includes(0)) {
      lake.forEach((i) => (d.wet[i] = 0));
    }
  }
  if (plan === 'joined') {
    const middle = wild.find((s) => s.rank === 'middle');
    if (n < 4 && middle) {
      seeds.forEach((s) => join(m, d, s.grown, middle.grown));
    } else {
      seeds.forEach((s, i) => join(m, d, s.grown, seeds[(i + 1) % n].grown));
    }
  }
  rocks(m, d);
  return {
    drawing: d,
    isles: wild.map((s) => ({ ...middleOf(N, s.grown), r: s.r, rank: s.rank })),
    sea: true,
    joined: plan === 'joined',
  };
}

/** The direction in which a long island at this place has the most room. */
function roomiest(m: Draft, others: readonly Point[], at: Point): number {
  let best = 0;
  let room = -1;
  for (let k = 0; k < 8; k++) {
    const a = m.R() * Math.PI;
    const ends = [1, -1].map((s) => ({
      x: at.x + cos(a) * s * m.N * 0.2,
      z: at.z + sin(a) * s * m.N * 0.2,
    }));
    const free = Math.min(
      ...ends.map((e) =>
        Math.min(
          e.x,
          e.z,
          m.N - e.x,
          m.N - e.z,
          ...others.filter((o) => o !== at).map((o) => hypot(o.x - e.x, o.z - e.z) * 0.5),
        ),
      ),
    );
    if (free > room) {
      room = free;
      best = a;
    }
  }
  return best;
}

/**
 * One or two islands that all can fight for, and others that come in rounds: one for everybody at about the same distance
 * from their coast, of the same size.
 */
function wildIsles(
  m: Draft,
  seeds: readonly Seed[],
  r: number,
  strait: number,
  must: boolean,
): Seed[] | null {
  const { N, R } = m;
  const out: Seed[] = [];
  const off = (x: number, z: number) => seeds.map((s) => offSpine(s.spine, x, z));
  const clear = (x: number, z: number, own: number, others: readonly Seed[]) =>
    Math.min(x, z, N - x, N - z) > own * 0.8 + RIM + 3 &&
    [...seeds, ...others].every((s) => offSpine(s.spine, x, z) > own * 0.55 + strait + 2);
  const plant = (at: Point, size: number, rank: Isle['rank']): Seed => ({
    ...at,
    r: size,
    rank,
    tiles: Math.round(size * size * Math.PI),
    homes: [],
    grown: [],
    spine: [{ ...at, r: size * 0.4 }, ...spineAt(m, at, size * 0.8, size * (0.2 + R() * 1.4))],
  });

  // the treasure: as far from one coast as from the next, but not always in the middle
  const many = must || R() < 0.7 ? 1 : R() < 0.6 ? 2 : 0;
  for (let k = 0; k < many * 3 && out.length < many; k++) {
    // a smaller one where there is no room for a large one
    const size = r * (many > 1 ? 0.32 : 0.3 + R() * 0.24) * (1 - 0.2 * Math.floor(k / many));
    let best: Point | null = null;
    let least = N * (seeds.length < 3 ? 0.07 : 0.11);
    for (let t = 0; t < 260; t++) {
      const x = N * (0.12 + R() * 0.76);
      const z = N * (0.12 + R() * 0.76);
      const d = off(x, z);
      const uneven = Math.max(...d) - Math.min(...d) + (seeds.length < 3 ? 0 : R() * 5);
      if (uneven < least && clear(x, z, size, out)) {
        least = seeds.length < 3 ? 0 : uneven; // between two any place will do
        best = { x, z };
      }
    }
    if (best) {
      out.push(plant(best, size, 'middle'));
    }
  }
  if (must && !out.length) {
    return null;
  }

  const rounds = 1 + Math.floor(R() * (seeds.length < 4 ? 3 : 2.3));
  for (let k = 0; k < rounds; k++) {
    const size = Math.max(3.6, N * (0.022 + R() * R() * 0.036));
    // for a long island with two homes there are two of each
    const wanted = seeds.flatMap((s, i) => s.homes.map(() => i));
    for (let t = 0; t < 3; t++) {
      const d = size + strait + 4 + R() * N * 0.13;
      const round: Seed[] = [];
      for (const i of wanted) {
        for (let q = 0; q < 130; q++) {
          const x = N * (0.04 + R() * 0.92);
          const z = N * (0.04 + R() * 0.92);
          const to = off(x, z);
          if (
            Math.abs(to[i] - d) < 5 + q * 0.04 &&
            Math.min(...to) === to[i] &&
            clear(x, z, size, [...out, ...round])
          ) {
            round.push(plant({ x, z }, size, 'own'));
            break;
          }
        }
      }
      if (round.length === wanted.length) {
        out.push(...round);
        break;
      }
    }
  }
  return out;
}

/** Skerries and sandbanks in the open sea, some alone and some in a row. */
function rocks(m: Draft, d: Drawing): void {
  const { N, R } = m;
  const groups = Math.round((N / 187) * (N / 187) * (3 + R() * 6));
  for (let g = 0; g < groups; g++) {
    const at = { x: R() * N, z: R() * N };
    const row = winding(
      R,
      at,
      R() * 7,
      6 + R() * 22,
      { swing: 0.6, long: 30 },
      () => 1,
      () => false,
    );
    const sand = R() < 0.4;
    for (let k = 0; k < row.length; k += 5 + Math.floor(R() * 5)) {
      const [x, z] = [Math.round(row[k].x), Math.round(row[k].z)];
      const size = sand ? 2 + R() * 1.6 : 0.6 + R() * 1.3;
      const room = Math.ceil(size) + 4;
      let free = x > room + 2 && z > room + 2 && x < N - room - 3 && z < N - room - 3;
      for (let v = -room; free && v <= room; v++) {
        for (let u = -room; free && u <= room; u++) {
          const i = (z + v) * N + x + u;
          free = !!d.wet[i] && !d.ford[i];
        }
      }
      if (!free) {
        continue;
      }
      for (let v = -4; v <= 4; v++) {
        for (let u = -4; u <= 4; u++) {
          if (hypot(u, v) < size + (R() - 0.5) * 0.8) {
            const i = (z + v) * N + x + u;
            if (sand) {
              d.ford[i] = 1;
            } else {
              d.wet[i] = 0;
            }
          }
        }
      }
    }
  }
}
