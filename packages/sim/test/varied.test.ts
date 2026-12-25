// The maps of Standard and Large battles: every seed draws a land of its own, and it is fair all the same.
import { expect, test } from 'vitest';
import { generateMap, landFor, MAPS, Nav, TER, type GameMap, type MapId } from '../src/index.ts';
import { NEVER, Reach } from '../src/map/vast/walks.ts';
import type { MapSizeId } from '../src/index.ts';
import { coastsDiffer, median, offRing, pairs, startsDiffer } from './support/variety.ts';

const KINDS = Object.keys(MAPS) as MapId[];
const WET = ['river', 'isles', 'fjord'] as const;
const DRY = ['plains', 'dunes'] as const;

const draw = (kind: MapId, size: MapSizeId, players: number, seed: number): GameMap => {
  const l = landFor(size, players - 1);
  return generateMap(kind, l.size, players, seed, l.land);
};
const some = (kind: MapId, players: number, n: number): GameMap[] =>
  Array.from({ length: n }, (_, k) => draw(kind, 'standard', players, 11 + k * 6007));
/** What the one who is worst off has, as a share of what the best has. */
const share = (list: readonly number[]): number => Math.min(...list) / Math.max(1, ...list);

test.each(KINDS)('%s: whatever the plan, nobody is much worse off', (kind) => {
  let poor = 0;
  let all = 0;
  for (const size of ['standard', 'large'] as const) {
    for (const players of [2, 3, 4, 5, 6]) {
      for (let seed = 1; seed <= 6; seed++) {
        const name = `${kind} ${size} ${players} players seed ${seed}`;
        const m = draw(kind, size, players, seed * 7919);
        const reach = new Reach(m);
        const land = m.starts.map(() => 0);
        const own = m.starts.map(() => ({ gold: 0, stone: 0, food: 0, wood: 0 }));
        for (let i = 0; i < reach.grid.n ** 2; i++) {
          const c = reach.at(i);
          if (c.d < NEVER) {
            land[c.p]++;
          }
        }
        for (const t of m.things) {
          const kind =
            t.t === 'gold' || t.t === 'stone'
              ? t.t
              : t.t === 'tree'
                ? 'wood'
                : t.t === 'berry' || t.t === 'dryo' || t.t === 'proto' || t.t === 'pachy'
                  ? 'food'
                  : null;
          const far = m.starts.map((_, p) => reach.from(p, t.x, t.z));
          far.forEach((d, p) => {
            // what lies between two is there for both
            if (kind && d < (kind === 'wood' ? 34 : 60) && d < Math.min(...far) + 10) {
              own[p][kind]++;
            }
          });
        }
        // to the closest enemy, over the water where there is no way on foot
        const foe = m.starts.map((s, p) =>
          Math.min(
            ...m.starts.map((q, k) =>
              k === p ? NEVER : Math.min(reach.from(k, s.x, s.z), Math.hypot(q.x - s.x, q.z - s.z)),
            ),
          ),
        );
        expect(Math.min(...own.map((o) => o.wood)), `${name}: trees near home`).toBeGreaterThan(90);
        expect(Math.min(...foe), `${name}: tiles to the closest enemy`).toBeGreaterThan(m.N * 0.2);
        for (const [what, list, least] of [
          ['land', land, 0.6],
          ['closest enemy', foe, 0.68],
          ['gold', own.map((o) => o.gold), 0.5],
          ['stone', own.map((o) => o.stone), 0.5],
          ['food', own.map((o) => o.food), 0.5],
        ] as const) {
          all++;
          poor += share(list) < least ? 1 : 0;
          expect(share(list), `${name}: ${what} ${list.join()}`).toBeGreaterThan(least * 0.8);
        }
      }
    }
  }
  expect(poor, `of ${all}`).toBeLessThanOrEqual(all * 0.02);
});

test.each(WET)('%s: each seed has a coast of its own, and nobody starts on a ring', (kind) => {
  for (const players of [2, 4, 6]) {
    const maps = some(kind, players, 9);
    const coasts = [...pairs(maps)].map(([a, b]) => coastsDiffer(a, b));
    expect(Math.min(...coasts), `${players} players: the two most alike`).toBeGreaterThan(0.25);
    expect(median(coasts), `${players} players`).toBeGreaterThan(0.45);
    expect(median(maps.map(offRing)), `${players} players: starts`).toBeGreaterThan(0.02);
  }
});

test.each(DRY)('%s: homes and water lie elsewhere on each map', (kind) => {
  for (const players of [2, 4, 6]) {
    const maps = some(kind, players, 9);
    const starts = [...pairs(maps)].map(([a, b]) => startsDiffer(a, b));
    expect(median(starts), `${players} players`).toBeGreaterThan(0.07);
    expect(median(maps.map(offRing)), `${players} players: starts`).toBeGreaterThan(0.03);
    // few ponds, not as many everywhere, and never one by each home
    const ponds = maps.map((m) => waters(m).length);
    expect(new Set(ponds).size, `${players} players: ${ponds}`).toBeGreaterThan(1);
    expect(Math.max(...ponds), `${players} players: ${ponds}`).toBeLessThan(12);
    for (const m of maps) {
      const deep = m.ter.filter((t) => t === TER.WATER).length / m.ter.length;
      expect(deep, `${players} players seed ${m.seed}`).toBeLessThan(0.05);
    }
  }
});

test('isles: often an island in the middle, and often none', () => {
  let middle = 0;
  let all = 0;
  const plans = new Set<number>();
  for (const players of [2, 3, 4, 6]) {
    for (const m of some('isles', players, 12)) {
      const c = Math.floor(m.N / 2);
      const nav = new Nav(m.N, m.ter);
      nav.regions();
      const homes = m.starts.map((s) => nav.compAt(s.x, s.z, 0));
      let land = 0;
      for (let z = c - 14; z <= c + 14; z++) {
        for (let x = c - 14; x <= c + 14; x++) {
          const id = nav.compAt(x, z, 0);
          land += id && !homes.includes(id) ? 1 : 0;
        }
      }
      all++;
      middle += land > 60 ? 1 : 0;
      if (players === 4) {
        plans.add(new Set(homes).size);
      }
    }
  }
  expect(middle / all).toBeGreaterThan(0.2);
  expect(middle / all).toBeLessThan(0.85);
  // one land joined by shallows, two islands for two each, and four islands
  expect([...plans].sort()).toEqual([1, 2, 4]);
});

test.each(WET)('%s: one water for all fleets, with a coast near every home', (kind) => {
  for (const size of ['standard', 'large'] as const) {
    for (const players of [2, 4, 6]) {
      for (let seed = 1; seed <= 4; seed++) {
        const name = `${size} ${players} players seed ${seed}`;
        const m = draw(kind, size, players, seed * 104_729);
        // ships sail over shallows too
        const [sea] = waters(m, true).sort((a, b) => b.length - a.length);
        expect(sea.length / m.ter.length, `${name}: room for fleets`).toBeGreaterThan(0.05);
        const far = m.starts.map((s) =>
          Math.min(...sea.map((i) => Math.hypot((i % m.N) - s.x, Math.floor(i / m.N) - s.z))),
        );
        const list = `${name}: ${far.map(Math.round).join()}`;
        expect(Math.max(...far) / m.N, list).toBeLessThan(0.24);
        expect((Math.max(...far) - Math.min(...far)) / m.N, list).toBeLessThan(0.16);
      }
    }
  }
});

/** Every body of water of more than a few tiles. */
function waters(m: GameMap, shallow = false): number[][] {
  const wet = (i: number) => m.ter[i] === TER.WATER || (shallow && m.ter[i] === TER.SHALLOW);
  const seen = new Set<number>();
  const out: number[][] = [];
  m.ter.forEach((_, s) => {
    if (seen.has(s) || !wet(s)) {
      return;
    }
    seen.add(s);
    const body = [s];
    for (const i of body) {
      const x = i % m.N;
      for (const k of [x ? i - 1 : -1, x < m.N - 1 ? i + 1 : -1, i - m.N, i + m.N]) {
        if (k >= 0 && k < m.ter.length && !seen.has(k) && wet(k)) {
          seen.add(k);
          body.push(k);
        }
      }
    }
    if (body.length > 8) {
      out.push(body);
    }
  });
  return out;
}
