import { expect, test } from 'vitest';
import { squeeze, unsqueeze } from '../src/index.ts';

test('a saved state packs and unpacks', async () => {
  const s = JSON.stringify({ a: 'Zoë, 你好', n: [...Array(5000).keys()] });
  expect(await unsqueeze(await squeeze(s))).toBe(s);
});
