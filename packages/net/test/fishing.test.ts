// Two friends send villagers to fish, and both computers see the same battle all along.
import { afterEach, expect, test, vi } from 'vitest';
import { agree, Table, townOf, unitsOf, world, type Seated } from './support/table.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const shoals = (p: Seated) => {
  const T = townOf(p);
  return world(p)
    .ress.filter((r) => r.type === 'fish')
    .map((r) => ({ r, d: T ? Math.hypot(r.x - T.x, r.z - T.z) : 0 }))
    .sort((a, b) => a.d - b.d)
    .map(({ r }) => r);
};
const fishers = (p: Seated, owner: number) =>
  world(p).units.filter(
    (u) => u.owner === owner && u.busy && u.ord?.t === 'gather' && u.ord.res === 'fish',
  ).length;

test('two players fish and stay in step', async () => {
  const table = new Table(0.08, 0.03, 9);
  const a = table.seat('Ana', 'ka', { map: 'river', seed: 77, speed: 3 });
  const b = table.seat('Bo', 'kb', null, 'sapphire');
  await table.go(3);
  b.m.me({ ready: true });
  await table.go(2);
  a.m.start();
  await table.go(3);
  expect(world(b).cfg).toEqual(world(a).cfg);
  expect(world(a).cfg.land).toBe(5);
  for (const p of [a, b]) {
    // the river is known once somebody has been there
    const [first, second] = shoals(p);
    const V = unitsOf(p, 'villager');
    p.m.order(['move', V, first.x, first.z, 'move', 'line', false]);
    p.m.order(['smart', V.slice(0, 2), first.x, first.z, first.id, 'line', true]);
    p.m.order(['smart', V.slice(2), second.x, second.z, second.id, 'line', true]);
  }
  let both = 0;
  for (let i = 0; i < 40; i++) {
    await table.go(1);
    both = Math.max(both, Math.min(fishers(a, a.m.slot), fishers(a, b.m.slot)));
  }
  expect(both).toBeGreaterThan(1);
  expect(agree([a, b])).toBeGreaterThan(10);
  expect(world(a).players[a.m.slot].res).toEqual(world(b).players[a.m.slot].res);
});

test('a host with an older page keeps the land of their battle for everyone', async () => {
  const table = new Table(0.05, 0, 4);
  const a = table.seat('Ana', 'ka', { map: 'plains', seed: 11, speed: 3 });
  const b = table.seat('Bo', 'kb', null);
  await table.go(3);
  b.m.me({ ready: true });
  await table.go(2);
  const { hear } = b.link;
  b.link.hear = (from, m) => {
    const lobby = m as { t?: string; cfg?: Record<string, unknown> | null };
    if (lobby.t === 'lob' && lobby.cfg) {
      lobby.cfg.land = 2;
    }
    hear?.(from, m);
  };
  a.m.start();
  await table.go(3);
  expect(world(b).cfg.land).toBe(2);
});
