import { expect, test } from 'vitest';
import { keyOf, Limit } from '../src/limit.ts';

test('an error in every frame is sent three times, a minute apart, with how often it came', () => {
  const l = new Limit();
  const sent: [number, number][] = [];
  // ten minutes at 60 pictures a second
  for (let i = 0; i < 36_000; i++) {
    const n = l.allow('same', (i * 1000) / 60);
    if (n) {
      sent.push([Math.round(i / 60), n]);
    }
  }
  expect(sent.map(([s]) => s)).toEqual([0, 60, 120]);
  expect(sent[1][1]).toBeGreaterThan(3500);
});

test('one visit sends at most 25 reports', () => {
  const l = new Limit();
  let sent = 0;
  for (let i = 0; i < 500; i++) {
    sent += l.allow(`error ${i}`, i) ? 1 : 0;
  }
  expect(sent).toBe(25);
});

test('the same error at the same place has the same key', () => {
  const make = (m: string) => new Error(m);
  expect(keyOf(make('a'), 'frame')).toBe(keyOf(make('a'), 'frame'));
  expect(keyOf(make('a'), 'frame')).not.toBe(keyOf(make('b'), 'frame'));
  expect(keyOf(make('a'), 'frame')).not.toBe(keyOf(make('a'), 'click'));
});
