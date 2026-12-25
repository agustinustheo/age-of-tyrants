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
