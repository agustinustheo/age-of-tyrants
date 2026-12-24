import { expect, test } from 'vitest';
import type { About, SaveInfo } from '../src/saves/record.ts';
import { freshName } from '../src/saves/record.ts';
import { dayAndTime, playTime, sides } from '../src/saves/words.ts';

test('when it was saved', () => {
  const now = new Date(2026, 2, 5, 14, 0).getTime();
  const day = (...d: [number, number, number, number, number]) =>
    dayAndTime(new Date(...d).getTime(), now);
  expect(day(2026, 2, 5, 13, 30)).toMatch(/^today at .*30/);
  expect(day(2026, 2, 4, 23, 59)).toMatch(/^yesterday at .*59/);
  expect(day(2026, 1, 28, 9, 5)).toMatch(/^February 28 at /);
  expect(day(2025, 11, 31, 9, 5)).toMatch(/^December 31, 2025 at /);
});

test('how long it was played', () => {
  expect([20, 60, 750, 3600, 3900, 7261].map(playTime)).toEqual([
    'less than a minute',
    '1 minute',
    '12 minutes',
    '1 hour',
    '1 hour 5 minutes',
    '2 hours 1 minute',
  ]);
});

const about: About = {
  map: 'plains',
  faction: 'iron',
  age: 1,
  time: 10,
  level: 'easy',
  others: [
    { name: 'A', faction: 'jade', ally: true },
    { name: 'B', faction: 'pale', ally: false },
    { name: 'C', faction: 'sky', ally: false },
  ],
};
test('who is in it', () => {
  expect(sides(about)).toBe(
    'With the Jade Dynasty against the Pale Covenant and the Skybound Order',
  );
  expect(sides({ ...about, others: about.others.slice(1, 2) })).toBe('Against the Pale Covenant');
  expect(sides({ ...about, others: [] })).toBe('');
});

test('a name that is still free', () => {
  const taken = ['Iron Dominion on Golden Steppe', 'Iron Dominion on Golden Steppe 2'];
  expect(freshName(about, [])).toBe(taken[0]);
  expect(freshName(about, taken.map((name) => ({ name })) as SaveInfo[])).toBe(
    'Iron Dominion on Golden Steppe 3',
  );
});
