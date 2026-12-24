import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { locksOf, opens, sha256, tagOf } from '../src/index.ts';

test('the hash is SHA-256', () => {
  for (const s of [
    '',
    'abc',
    'Zoë 🦖',
    'x'.repeat(55),
    'x'.repeat(56),
    'x'.repeat(64),
    'y'.repeat(300),
  ]) {
    expect(sha256(s)).toBe(createHash('sha256').update(s).digest('hex'));
  }
});

test('only the step before opens a lock, and only until it is used', () => {
  const locks = locksOf('secret');
  const lock = locks.at(-1) ?? '';
  const shown = locks.at(-2) ?? '';
  expect(opens(shown, lock)).toBe(true);
  expect(opens(locks.at(-5) ?? '', lock)).toBe(true); // someone who missed a few steps
  expect(opens(lock, lock)).toBe(false);
  expect(opens(shown, shown)).toBe(false); // the lock it has become
  expect(opens(locksOf('other').at(-2) ?? '', lock)).toBe(false);
  expect(tagOf('secret')).not.toBe(tagOf('other'));
});
