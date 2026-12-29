// What happens over hours, and that no object needs what it had in memory: here they forget it after every event.
import type { ToRelay } from '@tyrants/net/relay';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Cloud, FakePage } from './fake.ts';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    readonly ctx: unknown;
    readonly env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));
const { default: worker, BattleRoom, Lobby } = await import('../../src/main.ts');

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
let cloud: Cloud;
const setUp = (vars: Record<string, string> = {}) => {
  cloud = new Cloud({ ROOMS: BattleRoom, LOBBY: Lobby }, vars);
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2027, 0, 1) });
  setUp();
});
afterEach(() => vi.useRealTimers());

const page = (first: ToRelay) => FakePage.open(cloud, worker as never, first);
const ad = (more = {}) => ({ ad: { host: 'Ana', map: 'river', n: 2, now: 'begun', ...more } });
/** The signs of life of pages that say nothing else. */
const signs = (...pages: FakePage[]) => ({
  ms: 10_000,
  do: () => pages.filter((p) => !p.closed).forEach((p) => p.send({ b: 1 })),
});
const pair = async () => {
  const a = await page({ open: 1 });
  const code = a.all.c ?? '';
  const b = await page({ join: code });
  return { a, b, code };
};

test('a room that slept knows its guests, its host and how it is', async () => {
  const { a, b, code } = await pair();
  expect(a.all.p).toEqual([a.all.i, b.all.i]);
  a.send(ad());
  await cloud.rest();
  b.send({ d: 'hello' });
  await cloud.rest();
  expect(a.got).toEqual(['hello']);
  expect(b.got).toEqual([]);
  // only the host may say this
  b.send(ad({ now: 'open' }));
  await cloud.rest();
  expect((await page({ ask: code })).all.is).toBe('begun');
  expect((await page({ join: code })).all.no).toBe('begun');
  // the host goes, and what it said stays for the one who takes over
  a.close(1000);
  await cloud.rest();
  expect(b.all.p).toEqual([b.all.i]);
  expect((await page({ ask: code })).all.is).toBe('begun');
  b.send(ad({ now: 'open' }));
  await cloud.rest();
  expect((await page({ ask: code })).all.is).toBe('open');
});

test('messages of a battle write nothing', async () => {
  const { a, b } = await pair();
  a.send(ad({ run: true }));
  await cloud.rest();
  const before = cloud.writes;
  for (let i = 0; i < 200; i++) {
    a.send({ d: i });
    b.send({ d: i });
    vi.setSystemTime(Date.now() + 100);
    await cloud.rest();
    // they need this only because the room forgets much sooner than at Cloudflare that they have just spoken
    signs(a, b).do();
  }
  expect(b.got).toHaveLength(200);
  expect(cloud.writes).toBe(before);
});

test('a battle may last all day, with few writes', async () => {
  const { a, b, code } = await pair();
  a.send(ad({ run: true }));
  await cloud.rest();
  const before = cloud.writes;
  await cloud.pass(12 * HOUR, signs(a, b));
  expect([a.closed, b.closed]).toEqual([0, 0]);
  expect((await page({ ask: code })).all.is).toBe('begun');
  // a look every ten minutes, and a word to the lobby every hour
  expect(cloud.writes - before).toBeLessThan(12 * 10);
});

test('a room without a battle ends after three hours', async () => {
  const { a, b, code } = await pair();
  a.send(ad({ run: true }));
  await cloud.pass(5 * HOUR, signs(a, b));
  a.send(ad()); // paused, or over
  await cloud.pass(2.9 * HOUR, signs(a, b));
  expect([a.closed, b.closed]).toEqual([0, 0]);
  await cloud.pass(0.2 * HOUR, signs(a, b));
  expect([a.all.no, b.all.no]).toEqual(['idle', 'idle']);
  expect(a.closed && b.closed).toBeTruthy();
  expect((await page({ join: code })).all.no).toBe('over');
  // after another hour nothing is left of it
  await cloud.pass(1.1 * HOUR);
  expect(cloud.room(code).stored.size).toBe(0);
  await cloud.pass(3 * HOUR);
  expect([...cloud.objects.values()].every((o) => o.stored.size === 0)).toBe(true);
  expect([...cloud.objects.values()].every((o) => o.alarmAt === null)).toBe(true);
});

test('someone who falls silent is gone, and an empty room waits a while', async () => {
  const { a, b, code } = await pair();
  // b's computer goes to sleep. a hears of it as soon as anybody speaks
  await cloud.pass(20_000, signs(a));
  a.send({ d: 1 });
  await cloud.rest();
  expect(a.all.p).toEqual([a.all.i]);
  expect(b.closed).not.toBe(0);
  a.close(1006);
  await cloud.pass(MINUTE);
  expect((await page({ join: code })).all.no).toBe('away');
  const back = await page({ join: code, back: true });
  expect(back.all.c).toBe(code);
  back.close(1006);
  await cloud.pass(2 * MINUTE);
  expect((await page({ join: code, back: true })).all.no).toBe('over');
  // those with a pass open it again
  expect((await page({ join: code, back: true, pass: 'forged' })).all.no).toBe('over');
  expect((await page({ join: code, back: true, pass: a.all.s })).all.c).toBe(code);
});

test('a room forgets its connections when its machine goes, but not that it is open', async () => {
  const { a, b, code } = await pair();
  a.send(ad({ run: true }));
  await cloud.rest();
  cloud.room(code).crash();
  expect(a.closed && b.closed).toBeTruthy();
  expect((await page({ join: code })).all.no).toBe('away');
  const a2 = await page({ join: code, back: true, was: a.all.k, pass: a.all.s });
  const b2 = await page({ join: code, back: true, was: b.all.k, pass: b.all.s });
  expect(a2.all.p).toEqual([a2.all.i, b2.all.i]);
});

test('a server holds so many rooms, and forgets those that vanished', async () => {
  setUp({ MAX_ROOMS: '2' });
  const first = await pair();
  const second = await page({ open: 1 });
  expect((await page({ open: 1 })).all.no).toBe('busy');
  second.close(4000);
  await cloud.rest();
  const third = await page({ open: 1 });
  expect(third.all.c).toBeTruthy();
  // one of them is lost without a word. The other goes on
  const lost = cloud.room(third.all.c ?? '');
  lost.crash();
  lost.stored.clear();
  lost.alarmAt = null;
  first.a.send(ad({ run: true }));
  await cloud.pass(4 * HOUR, signs(first.a, first.b));
  const lobby = cloud.objects.get('LOBBY lobby');
  expect([...(lobby?.stored.keys() ?? [])]).toEqual([`room ${first.code}`]);
});

test('wrong codes and new rooms are counted for each address', async () => {
  for (let i = 0; i < 20; i++) {
    expect((await page({ join: 'zzzzz' })).all.no).toBe('missing');
  }
  expect((await page({ join: 'zzzzz' })).all.no).toBe('many');
  expect((await page({ ask: 'zzzzz' })).all.no).toBe('many');
  await cloud.pass(10_000);
  expect((await page({ join: 'zzzzz' })).all.no).toBe('missing');
});

test('says so when the allowance of the day is used up', async () => {
  cloud.fault = new Error('Exceeded allowed volume of requests in Durable Objects free tier.');
  expect((await page({ open: 1 })).all.no).toBe('today');
  expect((await page({ join: 'abcde' })).all.no).toBe('today');
  cloud.fault = new Error('Durable Object reset because its code was updated.');
  expect((await page({ open: 1 })).all.no).toBe('stopping');
});

test('hibernation keeps speaking, pass joins serialize, and lobby prunes in batches', async () => {
  const { a, b, code } = await pair();
  await cloud.pass(10_000);
  [a, b].forEach((p) => p.send({ d: 1 }));
  await cloud.rest();
  cloud.room(code).sleep();
  await cloud.pass(10_000);
  a.send({ d: 'wake' });
  await cloud.rest();
  expect([a.closed, b.closed]).toEqual([0, 0]);
  [a, b].forEach((p) => p.close(4000));
  await cloud.rest();
  const res = await Promise.all([0, 1].map(() => page({ join: code, back: true, pass: a.all.s })));
  expect(res.map((r) => r.all.c)).toEqual([code, code]);
  const stored = cloud.objects.get('LOBBY lobby')?.stored;
  for (let i = 0; i < 650; i++) stored?.set(`wrong ip${i}`, { left: 19, at: Date.now() - HOUR });
  await cloud.pass(2 * HOUR);
  expect([...(stored?.keys() ?? [])].filter((k) => k.startsWith('wrong '))).toHaveLength(0);
});
