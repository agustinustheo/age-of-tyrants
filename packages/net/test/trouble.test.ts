// Things that go wrong between friends, one at a time.
import { afterEach, expect, test, vi } from 'vitest';
import { type Message, readFromRelay, readToRelay } from '../src/index.ts';
import { reloadAll, takePiece } from '../src/match/repair.ts';
import { squeeze, unsqueeze } from '../src/match/squeeze.ts';
import type { Seated } from './support/table.ts';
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

const names = ['Ana', 'Bo', 'Cy', 'Dee'];
/** Friends in a battle that has just begun. */
async function battle(n: number, loss = 0, seed = 5): Promise<[Table, Seated[]]> {
  const table = new Table(0.1, loss, seed);
  const P = names.slice(0, n).map((name, i) => {
    const p = table.seat(name, `key ${name}`, i ? null : { map: 'plains', seed: 3 });
    p.m.who.ready = true;
    return p;
  });
  await table.go(6);
  P[0].m.start();
  await table.go(6);
  expect(P.every((p) => p.m.playing)).toBe(true);
  return [table, P];
}
/** Everything that goes over the air. */
function listen(table: Table): string[] {
  const heard: string[] = [];
  const carry = table.air.carry.bind(table.air);
  table.air.carry = (from, text) => {
    heard.push(text);
    carry(from, text);
  };
  return heard;
}
const spoil = (p: Seated, f: (m: Extract<Message, { t: 'S' }>) => unknown) => {
  const hear = p.link.hear;
  p.link.hear = (from, m) => {
    const s = m as Message;
    hear?.(from, s.t === 'S' ? (f(s) ?? s) : s);
  };
};

test.each(Array.from({ length: 24 }, (_, i) => i + 1))(
  'every line of talk arrives once, whoever hosts, seed %i',
  async (seed) => {
    const [table, [a, b, c, d]] = await battle(4, 0.2, seed);
    const said: string[] = [];
    let n = 0;
    const say = (p: Seated) => {
      const text = `${p.m.who.name} ${++n}`;
      said.push(`${p.m.slot}:${text}`);
      p.m.order(['say', text]);
    };
    for (let i = 0; i < 12; i++) {
      say(b);
      say(c);
      await table.go(0.15);
    }
    // Dee does not hear the last turns of the old host
    table.air.loss = 0;
    const { hear } = d.link;
    d.link.hear = null;
    say(b);
    await table.go(0.3);
    d.link.hear = hear;
    table.air.loss = 0.2;
    table.close(a);
    table.forget(a);
    for (let i = 0; i < 12; i++) {
      say(b);
      say(c);
      say(d);
      await table.go(0.15);
    }
    await table.go(25);
    for (const p of [b, c, d]) {
      expect(p.says.toSorted(), p.m.who.name).toEqual(said.toSorted());
    }
    expect(agree([b, c, d])).toBeGreaterThan(0);
  },
);

test('nobody hears a secret, and nobody can take a seat with what they hear', async () => {
  const table = new Table(0.05, 0, 9);
  const heard = listen(table);
  const a = table.seat('Ana', 'secret of Ana', { map: 'plains', seed: 3 });
  const b = table.seat('Bo', 'secret of Bo', null);
  await table.go(3);
  b.m.me({ ready: true });
  await table.go(1);
  a.m.start();
  await table.go(3);
  b.link.id = 'p20';
  await table.go(4);
  expect(a.m.lob?.seats[1].p).toBe('p20');
  expect(heard.join()).not.toContain('secret');

  // someone else in the room, who has heard all of it
  b.link.on = false;
  await table.go(1);
  const thief = table.air.link('p66');
  const greetings = heard.filter((t) => t.startsWith('{"t":"hi"') && t.includes(b.m.tag));
  expect(greetings.length).toBeGreaterThan(1);
  for (const text of greetings) {
    thief.send(JSON.parse(text));
  }
  await table.go(2);
  expect(a.m.lob?.seats[1].p).toBe('p20');
  // nor can they call themselves the host
  const lob = JSON.parse(heard.findLast((t) => t.startsWith('{"t":"lob"')) ?? '');
  lob.h = 'p66';
  lob.e += 5;
  lob.seats[1].p = 'p66';
  thief.send(lob);
  await table.go(1);
  b.link.on = true;
  b.link.id = 'p21';
  await table.go(4);
  expect(b.m.lob?.h).toBe(a.link.id);
  expect(a.m.lob?.seats[1].p).toBe('p21');
});

test('when the host leaves the room, the next one can start the battle', async () => {
  const table = new Table(0.05, 0, 9);
  const a = table.seat('Ana', 'ka', { map: 'plains', seed: 3 });
  const b = table.seat('Bo', 'kb', null);
  await table.go(3);
  a.m.leave();
  table.close(a);
  table.forget(a);
  await table.go(9);
  expect(b.m.host).toBe(true);
  expect(b.m.lob?.seats).toHaveLength(1);
  b.m.computer();
  expect(b.m.why()).toBeNull();
  b.m.start();
  await table.go(2);
  expect(b.m.playing).toBe(true);
});

test('a second page in the same seat is told so', async () => {
  const [table, [a, b]] = await battle(2);
  const twin = table.seat('Bo', 'key Bo', null);
  await table.go(25);
  expect(twin.m.refused).toMatch(/another tab/);
  expect(twin.m.playing).toBe(false);
  expect(b.m.refused).toBeNull();
  expect(a.m.lob?.seats[1].p).toBe(b.link.id);
});

test('when the world cannot be made for a guest, the others play on', async () => {
  const table = new Table(0.05, 0, 9);
  const a = table.seat('Ana', 'ka', { map: 'plains', seed: 3 });
  const b = table.seat('Bo', 'kb', null);
  b.m.who.ready = true;
  b.broken = true;
  await table.go(3);
  a.m.start();
  await table.go(8);
  expect(b.failed).toBe(1);
  expect(b.m.playing).toBe(false);
  b.m.leave();
  await table.go(3);
  expect(world(a).tick).toBeGreaterThan(20);
  expect(world(a).players[2].aiLevel).toBe('normal');
});

test('when the world cannot be made for the host, everyone stays in the room', async () => {
  const table = new Table(0.05, 0, 9);
  const a = table.seat('Ana', 'ka', { map: 'plains', seed: 3 });
  const b = table.seat('Bo', 'kb', null);
  b.m.who.ready = true;
  await table.go(3);
  a.broken = true;
  a.m.start();
  await table.go(3);
  expect(a.failed).toBe(1);
  expect(a.m.lob?.cfg).toBeNull();
  expect(b.m.playing).toBe(false);
  a.broken = false;
  a.m.start();
  await table.go(3);
  expect(a.m.playing && b.m.playing).toBe(true);
});

test('a state that comes in broken is sent again', async () => {
  const [table, [a, b]] = await battle(2);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  let broken = 0;
  // the first two whole states are garbage, and so is every piece of them
  spoil(b, (m) => (b.m.spoilt < 2 ? (broken++, { ...m, d: 'AAAA' }) : null));
  world(b).players[2].res.f += 77;
  await table.go(30);
  expect(broken).toBeGreaterThan(1);
  expect(b.m.halt).toBe(false);
  expect(b.m.resynced).toBeGreaterThan(0);
  expect(agree([a, b])).toBeGreaterThan(0);
  expect(world(a).tick - world(b).tick).toBeLessThan(30);
});

test('a state that was on its way when the host left is asked for again', async () => {
  const [table, [a, b, c]] = await battle(3);
  let block = true;
  const { hear } = c.link;
  c.link.hear = (from, m) => {
    if (!block || (m as Message).t !== 'S') {
      hear?.(from, m);
    }
  };
  world(c).players[3].res.f += 77;
  await table.go(6);
  expect(c.m.halt).toBe(true);
  table.close(a);
  table.forget(a);
  block = false;
  await table.go(25);
  expect(b.m.host).toBe(true);
  expect(c.m.halt).toBe(false);
  expect(agree([b, c])).toBeGreaterThan(0);
  expect(world(b).tick - world(c).tick).toBeLessThan(30);
});

test('when the server starts again, everyone comes back with a new connection', async () => {
  const [table, P] = await battle(3);
  for (const [i, p] of P.entries()) {
    p.link.on = false;
    p.link.id = `q${i}`;
  }
  await table.go(3);
  const before = world(P[0]).tick;
  // guests first, the host last
  for (const p of P.toReversed()) {
    p.link.on = true;
    await table.go(1.5);
  }
  await table.go(12);
  expect(P.map((p) => p.m.host)).toEqual([true, false, false]);
  expect(P.every((p) => world(p).tick > before + 100)).toBe(true);
  expect(agree(P)).toBeGreaterThan(0);
  expect(P.every((p) => !p.wait)).toBe(true);
});

test('the page may tick a match as often as it likes: time stays the same', async () => {
  const [table, [a, b]] = await battle(2);
  const t0 = world(a).tick;
  await table.go(10);
  const once = world(a).tick - t0;
  // the worker and the frames of the page both tick, at times that hardly differ
  for (const p of [a, b]) {
    const { tick } = p.m;
    p.m.tick = (now, budget) => {
      for (const early of [0.02, 0.02, 0.011, 0]) {
        tick.call(p.m, now - early, budget);
      }
    };
  }
  const t1 = world(a).tick;
  await table.go(10);
  const often = world(a).tick - t1;
  expect(once).toBeGreaterThan(290);
  expect(Math.abs(often - once)).toBeLessThanOrEqual(4);
  expect(agree([a, b])).toBeGreaterThan(0);
});

test('relay parsers never throw, unsqueeze caps gzip bombs, and repair validates/chunks', async () => {
  const bad = { toString: 1, valueOf: 1 };
  expect(() => readToRelay(JSON.stringify({ ask: bad }))).not.toThrow();
  expect(() => readFromRelay(JSON.stringify({ rooms: [{ code: bad, host: bad }] }))).not.toThrow();
  await expect(unsqueeze(await squeeze('a'.repeat(33 * 1024 * 1024)))).rejects.toThrow(/large/i);
  const [, [a, b]] = await battle(2);
  (a.link as { piece: number }).piece = 200;
  reloadAll(a.m, world(a), a.m.pos, [b.m.slot]);
  await new Promise((r) => setTimeout(r, 80));
  expect(a.m.blob?.d.every((p) => p.length <= 200)).toBe(true);
  const d = await squeeze('{"format":1,"bad":true}');
  const badPiece = { t: 'S' as const, n: b.m.pos, to: [b.m.slot], i: 0, z: 1, d };
  await expect(takePiece(b.m, badPiece)).rejects.toThrow();
});
