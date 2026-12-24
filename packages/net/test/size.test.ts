// The size of the map: the host chooses, everyone gets the same land, and a strange one is not believed.
import { landFor } from '@tyrants/sim';
import { afterEach, expect, test, vi } from 'vitest';
import { agree, Table, world } from './support/table.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

test('the size the host chooses reaches everyone', async () => {
  const table = new Table(0.05, 0, 4);
  const a = table.seat('Ana', 'ka', { map: 'isles', seed: 11, speed: 3 });
  const b = table.seat('Bo', 'kb', null);
  await table.go(3);
  expect(b.m.lob?.size).toBe('standard');
  b.m.set({ size: 'small' });
  a.m.set({ size: '__proto__' });
  await table.go(2);
  expect(a.m.lob?.size).toBe('standard');
  a.m.set({ size: 'large' });
  b.m.me({ ready: true });
  await table.go(2);
  expect(b.m.lob?.size).toBe('large');
  a.m.start();
  await table.go(12);
  for (const p of [a, b]) {
    expect(world(p).cfg).toMatchObject(landFor('large', 1));
    expect(world(p).N).toBe(113);
  }
  expect(world(b).map).toEqual(world(a).map);
  expect(agree(table.players)).toBeGreaterThan(0);
});
