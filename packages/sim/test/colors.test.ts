import { expect, test } from 'vitest';
import type { FactionId } from '../src/index.ts';
import { battleColors, FACTIONS } from '../src/index.ts';

const all = Object.keys(FACTIONS) as FactionId[];

test('everyone keeps the color of their faction unless someone before them looks alike', () => {
  expect(battleColors(['iron', 'jade', 'sapphire'])).toEqual(
    (['iron', 'jade', 'sapphire'] as const).map((f) => FACTIONS[f].color),
  );
  const [jade, ivory] = battleColors(['jade', 'ivory']);
  expect(jade).toBe(FACTIONS.jade.color);
  expect(ivory).not.toBe(FACTIONS.ivory.color);
  expect(battleColors(['ivory', 'jade'])[0]).toBe(FACTIONS.ivory.color);
});

test('no two players of a battle share a color', () => {
  for (let k = 0; k < all.length; k++) {
    const turned = [...all.slice(k), ...all.slice(0, k)];
    expect(new Set(battleColors(turned)).size).toBe(all.length);
    expect(new Set(battleColors(Array<FactionId>(6).fill(all[k]))).size).toBe(6);
  }
});

test('a seat without a faction has no color yet', () => {
  expect(battleColors(['iron', null, 'iron'])[1]).toBeNull();
});
