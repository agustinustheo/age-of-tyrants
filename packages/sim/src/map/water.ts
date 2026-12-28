// Water worth fishing, for land with fish along the shores: a pond near everyone's home on the dry maps, and shoals that
// villagers can reach from the bank in every water.
import { cos, hypot, sin, sq } from '../exact.ts';
import type { Point, Rect, Spot } from '../types.ts';
import type { Disc, Draft, Thing } from './types.ts';
import { inside, isLand, TER } from './types.ts';

/** Tiles from a start to the middle of its pond. */
const AWAY = 15;
/** Tiles of deep and of shallow water in it, and shoals. */
const DEEP = 32;
const SHALLOWS = 30;
const HOME_SHOALS = 6;
/** Free tiles between such a pond and what others put down: more on the side of the town, for a mill and a dock. */
const NEAR_BANK = 3.6;
const FAR_BANK = 1.6;

/** Up to this many deep tiles it is a pond. */
const POND = 120;
/** Shoals are at least this far apart. */
const APART = 2;
/** Tiles of shore, and of open water, for each shoal in a larger water. */
const SHORE = 10;
const OPEN = 40;
/** Land smaller than this is a rock or shut in by trees. */
const GROUND = 40;

const SIDES: readonly Spot[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Picks the places of the ponds. All lie in the same direction as seen from their start, so that no one has it better,
 * and beside the way to the neighbours.
 */
export function placeHomePonds(m: Draft): void {
  if (m.kind !== 'plains' && m.kind !== 'dunes') {
    return;
  }
  const neighbour = Math.PI / 2 - Math.PI / Math.max(2, m.players);
  const turn = (neighbour + 0.56 + m.R() * 0.3) * (m.R() < 0.5 ? 1 : -1);
  const c = m.N / 2;
  for (const s of m.starts) {
    const L = hypot(c - s.x, c - s.z) || 1;
    const [a, b] = [(c - s.x) / L, (c - s.z) / L];
    m.homes.push({
      x: s.x + (a * cos(turn) - b * sin(turn)) * AWAY,
      z: s.z + (a * sin(turn) + b * cos(turn)) * AWAY,
      r: 4.4,
    });
  }
}

/** Digs them, each in a shape of its own but all of the same size, and keeps the banks free. */
export function digHomePonds(m: Draft): void {
  m.homes.forEach((h, i) => dig(m, h, m.starts[i]));
  // trees like to stand near water
  m.oases.push(...m.homes);
}

/** The tiles of a pond somewhere around 0, 0: the first DEEP of them are deep. */
function shapePond(m: Draft): Spot[] {
  // three basins in a bent row
  const a = m.R() * Math.PI * 2;
  const bend = (m.R() < 0.5 ? 1 : -1) * (0.5 + m.R() * 0.8);
  const basin = (along: number, turn: number, r: number): Disc => ({
    x: cos(a + turn) * along,
    z: sin(a + turn) * along,
    r,
  });
  const basins = [
    basin(0, 0, 1.7),
    basin(2.1 + m.R(), bend * 0.5, 0.9 + m.R() * 0.8),
    basin(-1.8 - m.R(), -bend * 0.5, 0.7 + m.R() * 0.7),
  ];
  const rough = m.R() * 900;
  const height = (x: number, z: number): number =>
    Math.min(...basins.map((b) => hypot(x - b.x, z - b.z) - b.r)) +
    (m.F(x * 0.27 + rough, z * 0.27 + 67, 2) - 0.5) * 3.4;

  // the water rises from the deepest place, always over the lowest ground beside it
  const wet: Spot[] = [];
  const seen = new Set(['0,0']);
  const edge: { at: Spot; y: number }[] = [{ at: [0, 0], y: 0 }];
  while (wet.length < DEEP + SHALLOWS) {
    let low = 0;
    edge.forEach((e, i) => {
      if (e.y < edge[low].y) {
        low = i;
      }
    });
    const [{ at }] = edge.splice(low, 1);
    wet.push(at);
    for (const [p, q] of SIDES) {
      const next: Spot = [at[0] + p, at[1] + q];
      if (!seen.has(next.join())) {
        seen.add(next.join());
        edge.push({ at: next, y: height(...next) });
      }
    }
  }
  return wet;
}

function dig(m: Draft, h: Disc, home: Point): void {
  const { N } = m;
  const shape = shapePond(m);
  const middle = (k: 0 | 1): number => shape.slice(0, DEEP).reduce((n, at) => n + at[k], 0) / DEEP;
  const x0 = Math.round(h.x);
  const z0 = Math.round(h.z);
  // no other water here, so that the pond keeps its size
  for (let z = z0 - 11; z <= z0 + 11; z++) {
    for (let x = x0 - 11; x <= x0 + 11; x++) {
      if (inside(m, x, z) && hypot(x - h.x, z - h.z) < 11 && m.ter[z * N + x] >= TER.SAND) {
        m.ter[z * N + x] = TER.GRASS;
      }
    }
  }

  const dx = Math.round(h.x - middle(0));
  const dz = Math.round(h.z - middle(1));
  const wet = new Set<number>();
  shape.forEach(([x, z], n) => {
    const i = (dz + z) * N + dx + x;
    wet.add(i);
    m.ter[i] = n < DEEP ? TER.WATER : TER.SHALLOW;
  });

  for (let z = z0 - 13; z <= z0 + 13; z++) {
    for (let x = x0 - 13; x <= x0 + 13; x++) {
      const i = z * N + x;
      if (!inside(m, x, z) || wet.has(i)) {
        continue;
      }
      let d = 1e9;
      for (const w of wet) {
        d = Math.min(d, hypot((w % N) - x, ((w / N) | 0) - z));
      }
      if (d < 1.2 + m.F(x * 0.4, z * 0.4, 1) * 0.9) {
        m.ter[i] = TER.SAND;
      }
      const near = hypot(x - home.x, z - home.z) < hypot(h.x - home.x, h.z - home.z) + 1;
      if (d < (near ? NEAR_BANK : FAR_BANK)) {
        m.used[i] = 1;
      }
    }
  }
}

/** One body of deep water. */
interface Water {
  /** Tiles where villagers can fish from land, and those too far out for them. */
  shore: Spot[];
  open: Spot[];
}

const SOLID: readonly Thing['t'][] = ['tree', 'gold', 'stone', 'berry'];

/** Numbers the pieces of ground one can walk on, shallows included, with the tiles in each. */
function grounds(m: Draft): { piece: Int32Array; size: number[] } {
  const { N } = m;
  const shut = new Uint8Array(N * N);
  for (const t of m.things) {
    if (SOLID.includes(t.t)) {
      shut[t.z * N + t.x] = 1;
    }
  }
  const piece = new Int32Array(N * N);
  const size = [0];
  for (let s = 0; s < N * N; s++) {
    if (!piece[s] && !shut[s] && m.ter[s] !== TER.WATER) {
      const id = size.length;
      size.push(
        flood(
          m,
          s,
          piece,
          id,
          (i) => !shut[i] && m.ter[i] !== TER.WATER,
          () => undefined,
        ),
      );
    }
  }
  return { piece, size };
}

/** Marks everything joined to tile s, and counts it. */
function flood(
  m: Draft,
  s: number,
  mark: Int32Array,
  id: number,
  joins: (i: number) => boolean,
  each: (x: number, z: number) => void,
): number {
  const { N } = m;
  const open = [s];
  let n = 0;
  mark[s] = id;
  for (let i = open.pop(); i !== undefined; i = open.pop()) {
    const x = i % N;
    const z = (i / N) | 0;
    n++;
    each(x, z);
    for (const [a, b] of SIDES) {
      const j = (z + b) * N + x + a;
      if (inside(m, x + a, z + b) && !mark[j] && joins(j)) {
        mark[j] = id;
        open.push(j);
      }
    }
  }
  return n;
}

function waters(m: Draft): Water[] {
  const { N } = m;
  const { piece, size } = grounds(m);
  const seen = new Int32Array(N * N);
  const out: Water[] = [];
  const canFish = (x: number, z: number, least: number): boolean => {
    for (let b = -1; b <= 1; b++) {
      for (let a = -1; a <= 1; a++) {
        if (inside(m, x + a, z + b)) {
          const p = piece[(z + b) * N + x + a];
          if (p && size[p] >= least) {
            return true;
          }
        }
      }
    }
    return false;
  };
  for (let s = 0; s < N * N; s++) {
    if (seen[s] || m.ter[s] !== TER.WATER) {
      continue;
    }
    const tiles: Spot[] = [];
    flood(
      m,
      s,
      seen,
      1,
      (i) => m.ter[i] === TER.WATER,
      (x, z) => {
        if (x > 1 && z > 1 && x < N - 2 && z < N - 2) {
          tiles.push([x, z]);
        }
      },
    );
    // a pond among trees has no way in until someone cuts one
    const least = tiles.some(([x, z]) => canFish(x, z, GROUND)) ? GROUND : 1;
    const water: Water = { shore: [], open: [] };
    for (const at of tiles) {
      (canFish(at[0], at[1], least) ? water.shore : water.open).push(at);
    }
    if (tiles.length) {
      out.push(water);
    }
  }
  return out;
}

/** Up to n of these places, picked by chance and spread as far as there is room. */
function spread(
  m: Draft,
  places: readonly Spot[],
  n: number,
  wide: number,
  blocked: Uint8Array,
): Spot[] {
  const mixed = places.filter(([x, z]) => !blocked[z * m.N + x]);
  for (let i = mixed.length - 1; i > 0; i--) {
    const k = Math.floor(m.R() * (i + 1));
    [mixed[i], mixed[k]] = [mixed[k], mixed[i]];
  }
  const out: Spot[] = [];
  for (let gap = wide; gap >= APART; gap -= 0.5) {
    const g2 = gap * gap;
    for (const at of mixed) {
      if (out.length >= n) {
        return out;
      }
      if (out.every(([a, b]) => sq(a - at[0]) + sq(b - at[1]) >= g2)) {
        out.push(at);
      }
    }
  }
  return out;
}

/** Where a dock would fit, as the rules for building one see it. */
function dockPlaces(m: Draft, h: Disc): Rect[] {
  const out: Rect[] = [];
  for (let z = Math.round(h.z) - 9; z <= h.z + 7; z++) {
    for (let x = Math.round(h.x) - 9; x <= h.x + 7; x++) {
      if (!inside(m, x - 2, z - 2) || !inside(m, x + 4, z + 4)) {
        continue;
      }
      let water = 0;
      let land = 0;
      let sea = 0;
      for (let b = -1; b <= 3; b++) {
        for (let a = -1; a <= 3; a++) {
          const i = (z + b) * m.N + x + a;
          if (a >= 0 && b >= 0 && a < 3 && b < 3) {
            water += isLand(m, i) ? 0 : 1;
          } else if (m.ter[i] === TER.WATER) {
            sea++;
          } else {
            land++;
          }
        }
      }
      if (water > 5 && land > 3 && sea > 3) {
        out.push({ x0: x, z0: z, x1: x + 2, z1: z + 2 });
      }
    }
  }
  return out;
}

const within = ([x, z]: Spot, r: Rect): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** The shoals of a pond near home: as many for everyone, and none where they would leave no room for a dock. */
function stockHome(m: Draft, h: Disc, water: Water, blocked: Uint8Array): Spot[] {
  const docks = dockPlaces(m, h);
  let best: Spot[] = [];
  for (let k = 0; k < 12 && best.length < HOME_SHOALS; k++) {
    const dock = docks[Math.floor(m.R() * docks.length)];
    const places = dock ? water.shore.filter((at) => !within(at, dock)) : water.shore;
    const shoals = spread(m, places, HOME_SHOALS, 4, blocked);
    if (shoals.length > best.length) {
      best = shoals;
    }
  }
  return best;
}

/** Shoals in every water: most near the edge, for villagers, and some far out, for boats. */
export function stockWaters(m: Draft): void {
  const { N } = m;
  const area = sq(N / 96);
  // vast land has fishing grounds out at sea already
  const shoals = m.things.filter((t) => t.t === 'fish').map((t): Spot => [t.x, t.z]);
  const blocked = new Uint8Array(N * N);
  const add = (list: Spot[], push = true) => {
    for (const at of list) {
      for (let b = Math.max(0, at[1] - 1); b <= Math.min(N - 1, at[1] + 1); b++) {
        blocked.fill(1, b * N + Math.max(0, at[0] - 1), b * N + Math.min(N - 1, at[0] + 1) + 1);
      }
      if (push) shoals.push(at);
    }
  };
  add(shoals, false);
  const there = shoals.length;
  for (const water of waters(m)) {
    const { shore, open } = water;
    const n = shore.length + open.length;
    const home = m.homes.find((h) =>
      [...shore, ...open].some(([x, z]) => hypot(x - h.x, z - h.z) < 3),
    );
    if (home) {
      add(stockHome(m, home, water, blocked));
    } else if (n <= POND) {
      const few = Math.max(3, Math.min(6, Math.round(n / 7)));
      let best: Spot[] = [];
      for (let k = 0; k < 6 && best.length < few; k++) {
        const found = spread(m, shore, few, 5, blocked);
        best = found.length > best.length ? found : best;
      }
      add(best);
    } else {
      add(spread(m, shore, Math.round(shore.length / SHORE), 7, blocked));
      const deep = Math.round(Math.min(open.length / OPEN, 48 * area));
      add(spread(m, open, deep, 5, blocked));
    }
  }
  for (const [x, z] of shoals.slice(there)) {
    m.used[z * N + x] = 1;
    m.things.push({ t: 'fish', x, z });
  }
}
