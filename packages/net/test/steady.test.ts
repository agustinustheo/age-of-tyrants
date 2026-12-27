// Two friends whose villagers work by themselves and whose town centers keep training see the same battle.
import { afterEach, expect, test, vi } from 'vitest';
import { agree, type Seated, Table, townOf, unitsOf, world } from './support/table.ts';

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

/** Room for a house near home. */
const spotFor = (p: Seated): [number, number] => {
  const T = townOf(p);
  if (T) {
    for (let r = 4; r < 14; r++) {
      for (let x = -r; x <= r; x++) {
        if (world(p).canPlace('house', T.tx + x, T.tz + r, 0, p.m.slot)) {
          return [T.tx + x, T.tz + r];
        }
      }
    }
  }
  throw new Error('no room');
};

test('steady work and repeat training over a poor line', async () => {
  const table = new Table(0.1, 0.05, 21);
  const a = table.seat('Ana', 'ka', { map: 'isles', seed: 31, speed: 3 });
  const b = table.seat('Bo', 'kb', null, 'sapphire');
  await table.go(3);
  b.m.me({ ready: true });
  await table.go(2);
  a.m.start();
  await table.go(3);
  a.m.order(['steady', 'balanced']);
  b.m.order(['steady', 'w']);
  for (const p of [a, b]) {
    const T = townOf(p);
    p.m.order(['repeat', [T?.id ?? 0], 'villager', true]);
    p.m.order(['place', 'house', 0, spotFor(p), unitsOf(p, 'villager').slice(0, 1)]);
  }
  await table.go(25);
  expect(world(a).players[b.m.slot].plan?.focus).toBe('w');
  const V = unitsOf(a, 'villager');
  a.m.order(['stop', V.slice(0, 2)]);
  b.m.order(['steady', 'f']);
  await table.go(20);
  expect(unitsOf(a, 'villager').length).toBeGreaterThan(5);
  expect(world(a).players[1].stat.gathered).toBeGreaterThan(100);
  expect(agree([a, b])).toBeGreaterThan(10);
  // a repair sends everything along
  const w = world(b);
  w.players[b.m.slot].res.w += 999;
  await table.go(20);
  expect(world(b).players[b.m.slot].plan).toEqual(world(a).players[b.m.slot].plan);
  expect(world(b).players[b.m.slot].res).toEqual(world(a).players[b.m.slot].res);
  a.m.sums.clear();
  await table.go(5);
  expect(agree([a, b])).toBeGreaterThan(0);
});

test('whoever switches it off, host or guest, has villagers who stand', async () => {
  const table = new Table(0.05, 0.05, 7);
  const a = table.seat('Ana', 'ka', { map: 'plains', seed: 12, speed: 3 });
  const b = table.seat('Bo', 'kb', null, 'sapphire');
  await table.go(3);
  b.m.me({ ready: true });
  await table.go(2);
  a.m.start();
  await table.go(3);
  const busy = (p: Seated) =>
    [a, b].map(
      (seen) =>
        world(seen).units.filter((u) => u.owner === p.m.slot && u.type === 'villager' && u.ord)
          .length,
    );
  for (const p of [a, b]) {
    p.m.order(['steady', 'f']);
  }
  await table.go(6);
  for (const p of [a, b]) {
    expect(Math.min(...busy(p))).toBeGreaterThan(2);
    p.m.order(['steady', null]);
  }
  await table.go(6);
  for (const p of [a, b]) {
    expect(busy(p)).toEqual([0, 0]);
    expect(world(p).players[p.m.slot].plan?.focus).toBeUndefined();
  }
  expect(agree([a, b])).toBeGreaterThan(0);
});
