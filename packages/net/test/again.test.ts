import { afterEach, expect, test, vi } from 'vitest';
import { agree, Table, world } from './support/table.ts';

vi.mock(import('../src/match/squeeze.ts'), async (original) => {
  const real = await original();
  const { track } = await import('./support/pending.ts');
  return {
    squeeze: (s) => track(real.squeeze(s)),
    unsqueeze: (s) => track(real.unsqueeze(s)),
  };
});
afterEach(() => {
  vi.restoreAllMocks();
});

test('the winner is the same for everyone, then back to the room and into a second battle', async () => {
  const table = new Table(0.05, 0, 9);
  const a = table.seat('Ana', 'ka', { map: 'plains', seed: 3, speed: 3 });
  const b = table.seat('Bo', 'kb', null);
  await table.go(3);
  b.m.me({ ready: true });
  await table.go(2);
  a.m.start();
  await table.go(4);
  b.m.order(['resign']);
  await table.go(4);
  expect(world(a).over).not.toBeNull();
  expect(world(b).over?.team).toBe(world(a).over?.team);

  a.m.again();
  await table.go(2);
  b.m.again();
  await table.go(3);
  expect(a.m.lob?.seats).toHaveLength(2);
  expect(a.m.lob?.cfg).toBeNull();
  expect(b.m.lob?.cfg).toBeNull();
  expect(a.m.why()).not.toBeNull();

  b.m.me({ ready: true });
  await table.go(2);
  a.m.start();
  await table.go(4);
  expect(a.m.playing && b.m.playing).toBe(true);
  expect(world(a).tick).toBeGreaterThan(50);
  expect(world(b).tick).toBeGreaterThan(50);
  expect(agree(table.players)).toBeGreaterThan(0);
});
