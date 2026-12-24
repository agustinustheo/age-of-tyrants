import { expect, test } from 'vitest';
import {
  isCode,
  newCode,
  readFromRelay,
  readMessage,
  readToRelay,
  readTurn,
} from '../src/index.ts';

test('messages that make no sense are ignored', () => {
  for (const m of [null, 1, 'x', [], {}, { t: 'x' }, { t: 'T' }, { t: 'T', n: 'a', c: [] }]) {
    expect(readMessage(m)).toBeNull();
  }
  expect(readMessage({ t: 'lob', e: 1, h: 'p1', seats: Array(7).fill({}) })).toBeNull();
  expect(readMessage({ t: 'S', n: 1, to: [2], i: 5, z: 4, d: 'x' })).toBeNull();
  expect(readToRelay('{nonsense')).toBeNull();
  expect(readToRelay('null')).toBeNull();
  expect(readToRelay('[1]')).toBeNull();
  expect(readFromRelay('{')).toBeNull();
});

test('what is out of range falls back to something sensible', () => {
  expect(
    readMessage({
      t: 'lob',
      e: 1,
      h: 'p1',
      map: '__proto__',
      size: 'constructor',
      seed: -4,
      start: 'x',
      speed: 9,
      seats: [{ k: 'h', p: 'p1', g: 'g', n: ' A\u202eB ', f: 'constructor', m: 99, r: 1 }],
    }),
  ).toMatchObject({
    map: 'plains',
    size: 'small',
    seed: 7,
    start: 'standard',
    speed: 1.5,
    begun: false,
    seats: [{ n: 'AB', f: 'iron', m: 1, r: true }],
  });
  expect(readTurn({ n: 3, k: 99, s: 7, c: [[1, 2, 'stop', []], 'x', [1, 2, 3]] })).toEqual({
    t: 'T',
    n: 3,
    k: 4,
    s: 1.5,
    c: [[1, 2, 'stop', []]],
  });
});

test('codes', () => {
  expect(isCode(newCode())).toBe(true);
  expect(isCode('../x')).toBe(false);
});
