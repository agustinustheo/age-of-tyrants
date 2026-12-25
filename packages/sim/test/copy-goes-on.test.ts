// An exact copy of a battle: whoever goes on from it plays the very same battle as the one it was taken from.
import { expect, test } from 'vitest';
import { World } from '../src/index.ts';
import { battle, steps, viaText } from './support/copies.ts';

test('two battles go on alike, and taking a copy changes nothing', () => {
  const cfg = battle('plains', 6, 4);
  const [plain, w] = [new World(cfg), new World(cfg)];
  let copies: World[] = [];
  for (let i = 0; i < 24; i++) {
    for (const x of [plain, w, ...copies]) {
      steps(x, 500 + i);
    }
    expect(w.sum()).toBe(plain.sum());
    for (const c of copies) {
      expect(c.sum(), `tick ${w.tick}`).toBe(w.sum());
    }
    copies = [...copies, viaText(w)].slice(-2);
  }
  expect(w.players.some((p) => p.stat?.kills > 5)).toBe(true);
});
