// Water on the maps of new battles: on small dry maps everyone has the same pond near home, and villagers can fish
// anywhere. What the larger maps have instead is in varied.test.ts.
import { expect, test } from 'vitest';
import {
  generateMap,
  landFor,
  MAP_SIZES,
  MAPS,
  Nav,
  TER,
  World,
  type GameMap,
  type MapId,
  type MapSizeId,
  type Point,
} from '../src/index.ts';

const KINDS = Object.keys(MAPS) as MapId[];
const DRY: readonly MapId[] = ['plains', 'dunes'];
const SIZES = Object.keys(MAP_SIZES) as MapSizeId[];
const FOES = [1, 2, 3, 4, 5];
const SEEDS = Array.from({ length: 12 }, (_, i) => 3 + i * 6007);

interface Case {
  name: string;
  m: GameMap;
  nav: Nav;
}

/** Every size, number of players and seed of a map, with what is solid at the start. */
function* cases(kind: MapId, sizes = SIZES): Generator<Case> {
  for (const size of sizes) {
    for (const foes of FOES) {
      // the larger ones take longer
      for (const seed of size === 'small' ? SEEDS : SEEDS.slice(0, 6)) {
        const l = landFor(size, foes);
        const m = generateMap(kind, l.size, foes + 1, seed, l.land);
        const nav = new Nav(m.N, m.ter);
        for (const t of m.things) {
          if (['tree', 'gold', 'stone', 'berry'].includes(t.t)) {
            nav.block[t.z * m.N + t.x] = 1;
          }
        }
        nav.regions();
        yield { name: `${kind} ${size} ${foes + 1} players seed ${seed}`, m, nav };
      }
    }
  }
}

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const shoalsOf = (m: GameMap): Point[] => m.things.filter((t) => t.t === 'fish');
/** Somebody who can walk about can fish this tile. */
const fromLand = (nav: Nav, { x, z }: Point): boolean => {
  for (let b = -1; b <= 1; b++) {
    for (let a = -1; a <= 1; a++) {
      if (!nav.pocket(x + a, z + b, 0)) {
        return true;
      }
    }
  }
  return false;
};

/** The deep tiles joined to this one. */
function body(m: GameMap, at: Point, seen = new Set<number>()): Point[] {
  const open = [at.z * m.N + at.x];
  const out: Point[] = [];
  seen.add(open[0]);
  for (let i = open.pop(); i !== undefined; i = open.pop()) {
    const [x, z] = [i % m.N, Math.floor(i / m.N)];
    out.push({ x, z });
    for (const [a, b] of [
      [x + 1, z],
      [x - 1, z],
      [x, z + 1],
      [x, z - 1],
    ]) {
      const k = b * m.N + a;
      if (a >= 0 && b >= 0 && a < m.N && b < m.N && !seen.has(k) && m.ter[k] === TER.WATER) {
        seen.add(k);
        open.push(k);
      }
    }
  }
  return out;
}

test.each(DRY)('%s: on a small map everyone has the same pond, as far from home', (kind) => {
  for (const { name, m, nav } of cases(kind, ['small'])) {
    const homes = m.starts.map((s) => {
      const near = shoalsOf(m).filter((f) => far(f, s) < 22);
      const ponds = near.map((f) => body(m, f)).filter((b) => b.length === 32);
      expect(ponds.length, `${name}: a pond near home`).toBeGreaterThan(0);
      const pond = ponds.sort((a, b) => middle(a, s) - middle(b, s))[0];
      const shoals = shoalsOf(m).filter((f) => pond.some((t) => t.x === f.x && t.z === f.z));
      expect(shoals.length, `${name}: shoals`).toBe(6);
      const land = nav.compAt(s.x, s.z, 0);
      for (const f of shoals) {
        const spot = { x0: f.x, z0: f.z, x1: f.x + 1, z1: f.z + 1 };
        expect(nav.touches(spot, 0, land), `${name}: reached from home`).toBe(true);
      }
      for (const t of pond) {
        const edge = Math.min(t.x, t.z, m.N - 1 - t.x, m.N - 1 - t.z);
        expect(edge, `${name}: away from the border`).toBeGreaterThan(3);
      }
      return middle(pond, s);
    });
    expect(Math.min(...homes), `${name}: ${homes}`).toBeGreaterThan(12);
    expect(Math.max(...homes), `${name}: ${homes}`).toBeLessThan(17);
    expect(Math.max(...homes) - Math.min(...homes), `${name}: ${homes}`).toBeLessThan(1.5);
  }
});

const middle = (pond: readonly Point[], from: Point): number =>
  far(
    {
      x: pond.reduce((n, t) => n + t.x, 0) / pond.length,
      z: pond.reduce((n, t) => n + t.z, 0) / pond.length,
    },
    from,
  );

test.each(KINDS)(
  '%s: every water has shoals that villagers reach, and none on top of each other',
  (kind) => {
    let poor = 0;
    let ponds = 0;
    for (const { name, m, nav } of cases(kind)) {
      const shoals = shoalsOf(m);
      const taken = new Set<number>();
      for (const f of shoals) {
        expect(m.ter[f.z * m.N + f.x], `${name}: in deep water`).toBe(TER.WATER);
        taken.add(f.z * m.N + f.x);
      }
      expect(taken.size).toBe(shoals.length);
      for (const f of shoals) {
        for (let b = -1; b <= 1; b++) {
          for (let a = -1; a <= 1; a++) {
            expect(taken.has((f.z + b) * m.N + f.x + a), `${name}: apart`).toBe(!a && !b);
          }
        }
      }
      const seen = new Set<number>();
      for (let i = 0; i < m.N * m.N; i++) {
        if (m.ter[i] !== TER.WATER || seen.has(i)) {
          continue;
        }
        const water = body(m, { x: i % m.N, z: Math.floor(i / m.N) }, seen);
        const inner = water.filter((t) => t.x > 1 && t.z > 1 && t.x < m.N - 2 && t.z < m.N - 2);
        const shore = inner.filter((t) => fromLand(nav, t));
        const n = shore.filter((t) => taken.has(t.z * m.N + t.x)).length;
        if (shore.length) {
          ponds++;
          // a drop of water beside another may leave the fish to that one
          if (shore.length > 2) {
            expect(n, `${name}: stocked`).toBeGreaterThan(0);
          }
          if (shore.length >= 12) {
            expect(n, `${name}: ${shore.length} tiles of shore`).toBeGreaterThanOrEqual(3);
          }
          poor += n < 3 && shore.length > 6 ? 1 : 0;
        }
        if (inner.length > 400 && inner.length - shore.length > 200) {
          const deep = inner.length - shore.length;
          const out = inner.filter((t) => taken.has(t.z * m.N + t.x)).length - n;
          expect(out, `${name}: ${deep} tiles of open water`).toBeGreaterThan(deep / 130);
        }
      }
    }
    expect(poor, `of ${ponds}`).toBeLessThanOrEqual(ponds * 0.03);
  },
);

test.each(DRY)(
  '%s: a dock and a mill fit beside the pond, and everyone keeps a full base',
  (kind) => {
    for (const size of ['small'] as const) {
      for (const foes of [1, 3, 5]) {
        for (const seed of SEEDS.slice(0, 4)) {
          const name = `${size} ${foes + 1} players seed ${seed}`;
          const w = new World({
            map: kind,
            ...landFor(size, foes),
            seed,
            players: Array.from({ length: foes + 1 }, (_, i) => ({
              name: `P${i}`,
              faction: 'iron',
              color: '#fff',
              ai: null,
            })),
          });
          w.map.starts.forEach((s, i) => {
            w.players[i + 1].exp.fill(1);
            const shoals = w.ress.filter((r) => r.type === 'fish' && far(r, s) < 22);
            let docks = 0;
            let mills = 0;
            let plots = 0;
            for (let z = s.z - 24; z < s.z + 24; z++) {
              for (let x = s.x - 24; x < s.x + 24; x++) {
                const at = { x: x + 1, z: z + 1 };
                const near = shoals.filter((r) => far(r, at) < 5.5).length;
                docks += near && w.canPlace('dock', x, z, 0, i + 1) ? 1 : 0;
                mills += near > 1 && w.canPlace('mill', x, z, 0, i + 1) ? 1 : 0;
                plots += far(at, s) < 18 && w.canPlace('farm', x, z, 0, i + 1) ? 1 : 0;
              }
            }
            expect(docks, `${name}: docks`).toBeGreaterThan(1);
            expect(mills, `${name}: mills`).toBeGreaterThan(4);
            expect(plots, `${name}: room for a town`).toBeGreaterThan(250);
            const count = (type: string, d: number) =>
              w.ress.filter((r) => r.type === type && far(r, s) < d).length;
            expect(count('berry', 13), `${name}: berries`).toBeGreaterThanOrEqual(6);
            expect(count('gold', 18), `${name}: gold`).toBeGreaterThanOrEqual(7);
            expect(count('stone', 19), `${name}: stone`).toBeGreaterThanOrEqual(5);
            expect(count('tree', 20), `${name}: wood`).toBeGreaterThan(50);
          });
        }
      }
    }
  },
);
