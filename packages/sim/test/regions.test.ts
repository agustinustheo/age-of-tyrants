// Two shortcuts that must never change an answer: regions that grow when a tree falls, and the squares behind the search
// for resources.
import { expect, test } from 'vitest';
import { landFor, Nav, World, type MapId, type Resource } from '../src/index.ts';

const begin = (map: MapId): World =>
  new World({
    map,
    ...landFor('small', 1),
    seed: 4,
    popCap: 150,
    start: 'standard',
    players: (['iron', 'jade'] as const).map((faction, i) => ({
      name: `P${i}`,
      faction,
      color: '#fff',
      ai: null,
    })),
  });

/** The same regions, whatever their numbers. */
function alike(a: Nav, b: Nav): boolean {
  return ([0, 1, 2] as const).every((d) => {
    const names = new Map<number, number>([[0, 0]]);
    const taken = new Set<number>([0]);
    return a.comp[d].every((c, i) => {
      const other = b.comp[d][i];
      if (!names.has(c)) {
        if (taken.has(other)) {
          return false;
        }
        names.set(c, other);
        taken.add(other);
      }
      return names.get(c) === other && a.size[d][c] === b.size[d][other];
    });
  });
}

test.each<MapId>(['isles', 'fjord'])(
  '%s: regions stay right as trees fall and houses rise',
  (map) => {
    const w = begin(map);
    let n = 7;
    const chance = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 60; round++) {
      const trees = w.ress.filter((r) => r.type === 'tree');
      for (let k = 0; k < 1 + chance() * 12; k++) {
        // some beside each other, so that a wood opens up
        const at = Math.floor(chance() * trees.length);
        for (const r of trees.slice(at, at + 3)) {
          w.removeRes(r);
        }
      }
      if (round % 9 === 8) {
        const s = w.map.starts[round % 2];
        w.addBuilding('house', 1 + (round % 2), s.x + 6 + (round % 5), s.z - 7, true);
      }
      w.nav.regions();
      const fresh = new Nav(w.N, w.map.ter);
      fresh.block.set(w.nav.block);
      fresh.gate.set(w.nav.gate);
      fresh.regions();
      expect(alike(w.nav, fresh), `round ${round}`).toBe(true);
    }
  },
);

test('the nearest resource is the one a look at all of them finds', () => {
  const w = begin('fjord');
  let n = 11;
  const chance = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 400; k++) {
    const x = -4 + chance() * (w.N + 8);
    const z = -4 + chance() * (w.N + 8);
    const most = [6, 26, 60, w.N][k % 4];
    const type = (['tree', 'gold', 'berry', 'fish'] as const)[k % 4];
    // whole numbers, so that many are as far
    const far = (r: Resource) =>
      r.type === type ? Math.ceil(Math.hypot(r.x - x, r.z - z)) : Infinity;
    let best: Resource | null = null;
    let m = most;
    for (const r of w.ress) {
      if (far(r) < m) {
        m = far(r);
        best = r;
      }
    }
    expect(w.finds.nearest(x, z, most, far)?.id).toBe(best?.id);
    if (best && k % 3 === 0) {
      w.removeRes(best);
    }
  }
});
