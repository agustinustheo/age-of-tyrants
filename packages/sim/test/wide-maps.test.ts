// Maps with room to explore: everyone can be reached, everyone has as much to find, and there is more of it.
import { expect, test } from 'vitest';
import {
  generateMap,
  landFor,
  MAP_SIZE,
  MAP_SIZES,
  MAPS,
  Nav,
  type GameMap,
  type MapId,
  type MapSizeId,
  type Opponents,
  type Thing,
} from '../src/index.ts';

const KINDS = Object.keys(MAPS) as MapId[];
const FOES: readonly Opponents[] = [1, 2, 3, 4, 5];
const WIDE: readonly MapSizeId[] = ['standard', 'large'];
const SEEDS = Array.from({ length: 5 }, (_, i) => 1 + i * 7919);

const make = (kind: MapId, size: MapSizeId, foes: number, seed: number): GameMap => {
  const l = landFor(size, foes);
  return generateMap(kind, l.size, foes + 1, seed, l.land);
};

/** The map with everything solid on it, as a battle begins. */
function walk(m: GameMap): Nav {
  const nav = new Nav(m.N, m.ter);
  for (const t of m.things) {
    if (['tree', 'gold', 'stone', 'berry'].includes(t.t)) {
      nav.block[t.z * m.N + t.x] = 1;
    }
  }
  nav.regions();
  return nav;
}

const at = (nav: Nav, t: { x: number; z: number }): number => nav.compAt(t.x, t.z, 0);
const beside = (nav: Nav, t: Thing, region: number): boolean =>
  nav.touches({ x0: t.x, z0: t.z, x1: t.x + 1, z1: t.z + 1 }, 0, region);

test('small is the size there always was, and the others have 3 and 4 times the land', () => {
  expect(landFor('small', 3)).toEqual({ size: MAP_SIZE[3], land: 3 });
  for (const foes of FOES) {
    const small = MAP_SIZE[foes] ** 2;
    expect(MAP_SIZES.standard.tiles[foes] ** 2 / small).toBeCloseTo(3, 1);
    expect(MAP_SIZES.large.tiles[foes] ** 2 / small).toBeCloseTo(4, 1);
  }
});

test.each(KINDS)('%s: nobody is cut off, and everyone has as much to find', (map) => {
  const poor: string[] = [];
  for (const size of WIDE) {
    for (const foes of FOES) {
      for (const seed of SEEDS) {
        const name = `${map} ${size} ${foes + 1} players seed ${seed}`;
        const m = make(map, size, foes, seed);
        const nav = walk(m);
        const homes = m.starts.map((s) => at(nav, s));
        expect(homes.every(Boolean), `${name}: everyone stands on open ground`).toBe(true);
        const apart = new Set(homes).size;
        // an island for each, or one for two, or all of them joined by shallows
        const lands = map === 'isles' ? [1, (foes + 1) / 2, foes + 1] : [1];
        expect(lands, `${name}: lands`).toContain(apart);
        expect(
          homes.every((h) => homes.filter((o) => o === h).length === homes.length / apart),
          `${name}: as many on each`,
        ).toBe(true);

        // what is closer to home than to anyone else and within walking distance
        const own = m.starts.map(() => ({ gold: 0, stone: 0, berry: 0, food: 0 }));
        for (const t of m.things) {
          const d = m.starts.map((s) => Math.hypot(s.x - t.x, s.z - t.z));
          const kind = t.t === 'dryo' || t.t === 'proto' || t.t === 'pachy' ? 'food' : t.t;
          if (kind !== 'food' && kind !== 'gold' && kind !== 'stone' && kind !== 'berry') {
            continue;
          }
          // what lies on a border is there for both sides
          const reach = Math.min(...d) + 10;
          d.forEach((far, p) => {
            if (far < reach && beside(nav, t, homes[p])) {
              own[p][kind]++;
            }
          });
        }
        for (const k of ['gold', 'stone', 'berry', 'food'] as const) {
          const n = own.map((o) => o[k]);
          if (Math.min(...n) < Math.max(...n) * 0.5) {
            poor.push(`${name}: ${k} ${n.join()}`);
          }
        }
      }
    }
  }
  // a base may lose a find to a lake or the edge of the map, but not often
  expect(poor.length, poor.join('\n')).toBeLessThanOrEqual(
    WIDE.length * FOES.length * SEEDS.length * 4 * 0.03,
  );
});

test('isles: where shallows join the islands, the sea is still in one piece', () => {
  for (const size of WIDE) {
    for (const foes of FOES) {
      for (const seed of SEEDS) {
        const name = `${size} ${foes + 1} players seed ${seed}`;
        // ships sail over shallows, so every coast is on the same sea
        const seas = walk(make('isles', size, foes, seed)).size[1].filter((tiles) => tiles > 40);
        expect(seas.length, `${name}: seas`).toBe(1);
      }
    }
  }
});

const FINDS = [['gold'], ['stone'], ['berry'], ['tree'], ['dryo', 'proto', 'pachy']];

test.each(KINDS)('%s: more land means more to find', (kind) => {
  const count = (size: MapSizeId, foes: number): number[] => {
    const all = SEEDS.flatMap((seed) => make(kind, size, foes, seed).things);
    return FINDS.map((types) => all.filter((t) => types.includes(t.t)).length);
  };
  for (const foes of FOES) {
    const small = count('small', foes);
    count('standard', foes).forEach((n, i) => {
      const what = FINDS[i].join();
      // islands that lie apart leave no more room for trees than one land they all share
      const least = kind === 'isles' && what === 'tree' ? 1 : 1.15;
      expect(n / small[i], `${what} with ${foes + 1} players`).toBeGreaterThan(least);
    });
  }
});

test('the same seed gives the same map', () => {
  for (const kind of KINDS) {
    expect(make(kind, 'standard', 3, 5)).toEqual(make(kind, 'standard', 3, 5));
  }
});
