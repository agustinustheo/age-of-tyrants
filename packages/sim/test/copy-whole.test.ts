// An exact copy of a battle: whoever goes on from it plays the very same battle as the one it was taken from.
import { expect, test } from 'vitest';
import { World } from '../src/index.ts';
import { battle, differences, steps, viaText } from './support/copies.ts';

test.each([
  ['plains', 3, 4],
  ['river', 5, 3],
  ['isles', 8, 3],
  ['dunes', 2, 2],
  ['fjord', 4, 3, 'standard'],
  ['plains', 7, 2, 'large'],
] as const)(
  'nothing is missing from a copy, %s',
  (map, seed, players, size?: 'standard' | 'large') => {
    const w = new World(battle(map, seed, players, 0, size));
    for (let i = 0; i < 40; i++) {
      steps(w, 397);
      expect(differences(w, viaText(w)), `tick ${w.tick}`).toEqual([]);
    }
    expect(w.units.length).toBeGreaterThan(40);
  },
);

test('a copy stays in step when a tree falls and a dock is laid in the same window', () => {
  const w = new World(battle('isles', 4, 2));
  const tree = w.ress.find((r) => r.type === 'tree');
  if (!tree) throw new Error('expected a tree');
  w.removeRes(tree);
  let dock: [number, number] | null = null;
  for (let z = 1; z < w.N - 3 && !dock; z++) {
    for (let x = 1; x < w.N - 3 && !dock; x++) {
      let ok = true;
      for (let dz = 0; dz < 3 && ok; dz++) {
        for (let dx = 0; dx < 3 && ok; dx++) {
          const i = (z + dz) * w.N + (x + dx);
          if ((w.map.ter[i] !== 3 && w.map.ter[i] !== 4) || w.occ[i]) {
            ok = false;
          }
        }
      }
      if (ok) {
        dock = [x, z];
      }
    }
  }
  if (!dock) throw new Error('expected a water spot for a dock');
  w.addBuilding('dock', 1, dock[0], dock[1], false);
  const copy = viaText(w);
  steps(w, 6);
  steps(copy, 6);
  expect(differences(w, copy)).toEqual([]);
});
