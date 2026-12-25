import { UNIT_MODELS } from '@tyrants/models';
import { expect, test } from 'vitest';
import { unitOf } from '../src/view/unit.ts';
import { isWoman, modelFor, plainName } from '../src/view/women.ts';

const ids = Array.from({ length: 4000 }, (_, i) => i + 1);

test('about half are women, and neighbours do not take turns', () => {
  const women = ids.filter(isWoman).length / ids.length;
  expect(women).toBeGreaterThan(0.47);
  expect(women).toBeLessThan(0.53);
  const same = ids.filter((i) => isWoman(i) === isWoman(i + 1)).length / ids.length;
  expect(same).toBeGreaterThan(0.45);
  expect(same).toBeLessThan(0.55);
  let run = 0;
  let longest = 0;
  for (const i of ids) {
    run = i > 1 && isWoman(i) === isWoman(i - 1) ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  expect(longest).toBeLessThan(16);
});

test('the same unit is the same person in every version of the game', () => {
  const first = ids.slice(0, 32).map((i) => (isWoman(i) ? 'w' : 'm'));
  expect(first.join('')).toBe('mmmwwmwmmmwmwwmmwmwwwmwwwmwmwmww');
});

test('a woman has a model for everything a man does, and the same numbers', () => {
  const id = ids.find(isWoman) ?? 0;
  const man = ids.find((i) => !isWoman(i)) ?? 0;
  const work = UNIT_MODELS.filter((t) => t.startsWith('haul') || t.startsWith('fisher'));
  for (const t of [...work, 'villager', 'archer', 'skirmisher'] as const) {
    const plain = UNIT_MODELS.find((k) => k === plainName(t)) ?? t;
    expect(modelFor(plain, id)).toBe(`${plain}Woman`);
    expect(modelFor(plain, man)).toBe(plain);
    expect(unitOf(modelFor(plain, id))).toBe(unitOf(plain));
  }
  expect(modelFor('militia', id)).toBe('militia');
});
