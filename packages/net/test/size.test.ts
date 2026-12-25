// The size of the map: the host chooses, everyone gets the same land, and a strange one is not believed.
import { landFor, World, type BattleConfig } from '@tyrants/sim';
import { afterEach, expect, test, vi } from 'vitest';
import type { Message } from '../src/index.ts';
import { agree, Table, world, type Seated } from './support/table.ts';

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
    expect(world(p).N).toBe(160);
  }
  expect(world(b).map).toEqual(world(a).map);
  expect(agree(table.players)).toBeGreaterThan(0);
});

// The land each page knows is a number, and the pages from before it said so knew land 4.
const LAST: Pick<BattleConfig, 'size' | 'land'> = { size: 98, land: 4 };

/** Changes what this player's page says. */
const says = (p: Seated, change: (m: Message) => Message): void => {
  const send = p.link.send.bind(p.link);
  p.link.send = (m) => send(change(structuredClone(m)));
};

test('someone with an older page is not taken into a battle their page cannot show', async () => {
  const table = new Table(0.05, 0, 5);
  const a = table.seat('Ana', 'ka', { map: 'plains', size: 'standard', seed: 12 });
  const b = table.seat('Bo', 'kb', null);
  says(b, ({ v: _, ...m }: Message & { v?: number }) => m as Message);
  b.m.me({ ready: true });
  await table.go(3);
  expect(a.m.why()).toMatch(/^Bo has an older version/);
  a.m.start();
  await table.go(2);
  expect(a.m.w).toBeNull();
  // the small map is the same in both
  a.m.set({ size: 'small' });
  await table.go(2);
  expect(a.m.why()).toBeNull();
  a.m.start();
  await table.go(6);
  expect(world(b).cfg).toMatchObject(landFor('small', 1));
  expect(agree(table.players)).toBeGreaterThan(0);
});

test('a host with an older page gives everyone the older map', async () => {
  const table = new Table(0.05, 0, 6);
  const a = table.seat('Ana', 'ka', { map: 'dunes', size: 'standard', seed: 13 });
  const b = table.seat('Bo', 'kb', null);
  a.m.on.begin = (cfg) => (a.world = new World({ ...cfg, ...LAST }));
  a.m.why = () => null;
  says(a, (m) => {
    if (m.t === 'lob') {
      m.seats = m.seats.map(({ v: _, ...s }) => s);
      m.cfg &&= { ...m.cfg, ...LAST };
    }
    return m;
  });
  b.m.me({ ready: true });
  await table.go(3);
  a.m.start();
  await table.go(8);
  expect(world(b).cfg).toMatchObject(LAST);
  expect(agree(table.players)).toBeGreaterThan(0);
});

test('nobody plays on land that only the page of the host knows', async () => {
  const table = new Table(0.05, 0, 7);
  const a = table.seat('Ana', 'ka', { map: 'dunes', size: 'standard', seed: 14 });
  const b = table.seat('Bo', 'kb', null);
  b.m.me({ ready: true });
  await table.go(3);
  expect(b.m.refused).toBeNull();
  says(a, (m) => {
    if (m.t === 'lob' && m.cfg) {
      Object.assign(m.cfg, { land: 99 });
    }
    return m;
  });
  a.m.start();
  await table.go(3);
  expect(b.m.w).toBeNull();
  expect(b.m.refused).toMatch(/^The host has a newer version/);
});
