// Browsers and processors round some functions differently in the last digit, and then two players have two battles.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const SRC = new URL('../src/', import.meta.url);
/** These give the same everywhere. For everything else there is exact.ts, and a square is x * x. */
const SAFE = new Set(
  ['abs', 'ceil', 'floor', 'fround', 'imul', 'max', 'min', 'round', 'sign', 'sqrt', 'trunc'].concat(
    'PI',
  ),
);

test('the rules only use maths that is the same on every computer', () => {
  const risky: string[] = [];
  for (const name of readdirSync(SRC, { recursive: true, encoding: 'utf8' })) {
    if (!name.endsWith('.ts')) {
      continue;
    }
    const code = readFileSync(new URL(name, SRC), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    for (const [all, fn] of code.matchAll(/\bMath\.(\w+)|\*\*/g)) {
      if (!fn || !SAFE.has(fn)) {
        risky.push(`${name}: ${all}`);
      }
    }
  }
  expect(risky).toEqual([]);
});
