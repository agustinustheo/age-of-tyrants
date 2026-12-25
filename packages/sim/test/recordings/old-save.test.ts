import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { savedTrace } from '../support/saved.ts';

test('a battle saved by the JavaScript game loads and goes on as recorded', () => {
  const text = readFileSync(new URL('../fixtures/old-save-trace.json', import.meta.url), 'utf8');
  expect(savedTrace()).toEqual(JSON.parse(text));
});
