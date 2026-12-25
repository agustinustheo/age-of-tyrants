// People who only watch: they see the same battle, and the players notice nothing.
import { afterEach, expect, test, vi } from 'vitest';
import type { Seated } from './support/table.ts';
import { agree, busy, chance, Table, world } from './support/table.ts';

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
async function battle(n = 2, loss = 0, seed = 5): Promise<[Table, Seated[]]> {
  const table = new Table(0.1, loss, seed);
  const P = names.slice(0, n).map((name, i) => {
    const p = table.seat(name, `key ${name}`, i ? null : { map: 'plains', seed: 3, speed: 2 });
    p.m.who.ready = true;
    return p;
  });
  await table.go(6);
  P[0].m.start();
  await table.go(3);
  expect(P.every((p) => p.m.playing)).toBe(true);
  return [table, P];
}
/** Someone opens the link to watch. */
const viewer = (table: Table, name = 'Vi'): Seated =>
  table.seat(name, `key ${name}`, null, 'iron', true);

/** The players do this and that for s seconds. */
async function fight(table: Table, P: Seated[], R: () => number, s: number): Promise<void> {
  for (let i = 0; i < s * 2; i++) {
    for (const p of P) {
      if (p.m.playing) {
        busy(p, R);
      }
    }
    await table.go(0.5);
  }
}
/** The same battle, compared as soon as both have come to the same turn. */
function same(a: Seated, b: Seated): boolean {
  return agree([a, b]) > 0;
}

test('the battle is the same with and without someone who watches, who sees the same', async () => {
  const run = async (watched: boolean) => {
    const [table, P] = await battle(3);
    table.air.steady = true;
    const R = chance(77);
    await fight(table, P, R, 20);
    const v = watched ? viewer(table) : null;
    await fight(table, P, R, 30);
    if (v) {
      expect(v.m.playing).toBe(true);
      expect(P[0].m.pos - v.m.pos).toBeLessThan(12);
      expect(same(P[0], v)).toBe(true);
      expect(v.m.slot).toBe(0);
      expect(P.every((p) => p.m.lob?.seats.length === 3)).toBe(true);
      expect(P[2].m.lob?.w.map((x) => x.n)).toEqual(['Vi']);
      expect(P.every((p) => !p.m.resynced && !p.m.drift)).toBe(true);
    }
    // the numbers of the orders come from the clock
    const turns = [...P[1].m.log.values()].map((t) => ({
      ...t,
      c: t.c.map((c) => c.toSpliced(1, 1)),
    }));
    return { turns, sums: [...P[1].m.sums] };
  };
  const without = await run(false);
  vi.restoreAllMocks();
  const seen = await run(true);
  expect(seen.sums).toEqual(without.sums);
  expect(seen.turns).toEqual(without.turns);
}, 60_000);

test('whoever watches is nearly silent', async () => {
  const [table, P] = await battle();
  const v = viewer(table);
  await fight(table, P, chance(3), 5);
  let sent = 0;
  const { send } = v.link;
  v.link.send = (...a) => {
    sent++;
    send.apply(v.link, a);
  };
  await fight(table, P, chance(4), 30);
  expect(v.m.playing && same(P[0], v)).toBe(true);
  expect(sent).toBe(0);
}, 60_000);

test('with messages that get lost, after a lost connection and after a long sleep', async () => {
  const [table, P] = await battle(2, 0.08, 11);
  const R = chance(5);
  const v = viewer(table);
  await fight(table, P, R, 15);
  expect(v.m.playing).toBe(true);
  // the connection breaks for a moment
  v.link.on = false;
  await fight(table, P, R, 6);
  v.link.on = true;
  v.link.id = 'p99';
  await fight(table, P, R, 12);
  expect(P[0].m.pos - v.m.pos).toBeLessThan(20);
  expect(P[0].m.lob?.w.map((x) => x.p)).toEqual(['p99']);
  expect(same(P[0], v)).toBe(true);
  // the phone is locked for minutes, and turns of the host are forgotten
  v.link.on = false;
  await fight(table, P, R, 130);
  v.link.on = true;
  v.link.id = 'p100';
  await fight(table, P, R, 45); // lost pieces come with the next round
  expect(P[0].m.pos - v.m.pos).toBeLessThan(20);
  expect(same(P[0], v)).toBe(true);
  expect(P.every((p) => !p.m.drift && !p.m.resynced)).toBe(true);
}, 90_000);

test('the players never wait for a slow one', async () => {
  const [table, P] = await battle();
  const v = viewer(table);
  await table.go(6);
  expect(v.m.playing).toBe(true);
  // this page does nothing at all, but its connection stays
  const { tick } = v.m;
  v.m.tick = () => {};
  const from = P[0].m.pos;
  await fight(table, P, chance(9), 30);
  expect((P[0].m.pos - from) / 30).toBeGreaterThan(9.5); // 10 turns a second at double speed
  expect(P.every((p) => !p.wait)).toBe(true);
  v.m.tick = tick;
  await table.go(12);
  expect(P[0].m.pos - v.m.pos).toBeLessThan(20);
  expect(same(P[0], v)).toBe(true);
}, 60_000);

test('the host leaves, and those who watch go on with the next one', async () => {
  const [table, [a, b, c]] = await battle(3);
  const v = viewer(table);
  const R = chance(21);
  await fight(table, [a, b, c], R, 10);
  expect(v.m.playing).toBe(true);
  a.m.leave();
  table.close(a);
  table.forget(a);
  await fight(table, [b, c], R, 40);
  const host = [b, c].find((p) => p.m.host);
  expect(host).toBeDefined();
  expect(v.m.host).toBe(false);
  expect(v.m.lob?.h).toBe(host?.link.id);
  expect(same(b, v) && same(c, v)).toBe(true);
  expect(host?.m.lob?.w.map((x) => x.n)).toEqual(['Vi']);
  // and someone new can still come in
  const u = viewer(table, 'Una');
  await fight(table, [b, c], R, 12);
  expect(u.m.playing && same(b, u)).toBe(true);
}, 60_000);

test('someone who watches never becomes the host, and hears that everyone has left', async () => {
  const [table, P] = await battle();
  const v = viewer(table);
  await table.go(6);
  for (const p of P) {
    p.m.leave();
    table.close(p);
    table.forget(p);
  }
  await table.go(5);
  expect(v.wait).toBe('Waiting for the players…');
  await table.go(30);
  expect(v.m.host).toBe(false);
  expect(v.wait).toBe('Everyone has left this battle.');
}, 60_000);

test('it watches from the room into the battle, back to the room and into the next', async () => {
  const table = new Table(0.05, 0, 9);
  const a = table.seat('Ana', 'ka', { map: 'plains', seed: 3, speed: 3 });
  const b = table.seat('Bo', 'kb', null);
  const v = viewer(table);
  await table.go(3);
  expect(a.m.lob?.seats).toHaveLength(2);
  expect(b.m.lob?.w.map((x) => x.n)).toEqual(['Vi']);
  expect(a.notes.at(-1)).toBe('Vi is watching.');
  b.m.me({ ready: true });
  await table.go(2);
  a.m.start();
  await table.go(4);
  expect(v.m.playing && same(a, v)).toBe(true);
  expect(a.m.service.copy).toBeNull(); // nobody needed one
  b.m.order(['resign']);
  await table.go(4);
  expect(world(v).over?.team).toBe(world(a).over?.team);
  a.m.again();
  b.m.again();
  await table.go(3);
  expect(v.m.playing).toBe(true); // still looks at the end
  b.m.me({ ready: true });
  await table.go(2);
  a.m.start();
  await table.go(5);
  expect(v.m.seed).toBe(a.m.seed);
  expect(world(v).tick).toBeGreaterThan(50);
  expect(same(a, v)).toBe(true);
}, 60_000);

test('while it is paused someone can come in', async () => {
  const [table, P] = await battle();
  P[1].m.order(['pause']);
  await table.go(3);
  const v = viewer(table);
  await table.go(6);
  expect(v.m.playing).toBe(true);
  expect(v.m.paused).toBeTruthy();
  expect(v.m.pos).toBe(P[0].m.pos);
  P[1].m.order(['resume']);
  await table.go(10);
  expect(same(P[0], v)).toBe(true);
}, 60_000);

test('one who gives orders, plays the host or asks all the time achieves nothing', async () => {
  const [table, P] = await battle();
  const [a, b] = P;
  const v = viewer(table);
  await table.go(6);
  const { lob } = a.m;
  let copies = 0;
  const send = a.link.send.bind(a.link);
  a.link.send = (m, low, to) => {
    copies += m.t === 'V' && !m.i ? 1 : 0;
    send(m, low, to);
  };
  const lie = (d: unknown) => v.link.send(d as never);
  const seat = JSON.stringify(lob?.seats);
  const speed = a.m.speed;
  for (let i = 0; i < 60; i++) {
    lie({ t: 'C', c: [[Date.now() + i, 'resign']] });
    lie({ t: 'C', c: [[Date.now() + i, 'speed', 3]] });
    lie({ ...lob, h: v.link.id, e: 999 });
    lie({ t: 'T', n: a.m.top, k: 4, s: 3, c: [[1, 1, 'resign']] });
    lie({ t: 'L', c: [{ n: a.m.top, k: 4, s: 3, c: [[1, 1, 'resign']] }] });
    lie({ t: 'A', at: 0, top: 0, h: [16, 1] });
    lie({ t: 'SN', n: -1, miss: null });
    lie({ t: 'N', a: 0, b: 99 });
    lie({ t: 'S', n: 5, to: [1, 2], i: 0, z: 1, d: 'x' });
    lie({ t: 'V', n: 5, i: 0, z: 1, d: 'x' });
    lie({ t: 'hi', g: 'someone', n: 'Mallory', f: 'jade', m: 1, r: true, x: 'x' });
    lie({ t: 'bye' });
    lie({ t: 'W', n: 'Vi', at: -1 });
    await table.go(0.5);
  }
  expect(a.m.host).toBe(true);
  expect(b.m.lob?.h).toBe(a.link.id);
  expect(JSON.stringify(a.m.lob?.seats)).toBe(seat);
  expect(a.m.speed).toBe(speed);
  expect([world(a).over, world(b).over]).toEqual([null, null]);
  expect(P.every((p) => !p.m.resynced && !p.m.drift)).toBe(true);
  expect(copies).toBeLessThan(5);
  expect(same(a, b)).toBe(true);
}, 60_000);

test('someone who sees another battle than the players gets theirs again', async () => {
  const [table, P] = await battle();
  const v = viewer(table);
  await fight(table, P, chance(2), 6);
  world(v).players[1].res.w += 500;
  await fight(table, P, chance(8), 80);
  expect(P[0].m.pos - v.m.pos).toBeLessThan(12);
  const last = [...v.m.sums].at(-1);
  expect(last && P[0].m.sums.get(last[0])).toBe(last?.[1]);
}, 60_000);

test('a host from before anyone could watch is no trouble', async () => {
  const [table, P] = await battle();
  const send = P[0].link.send.bind(P[0].link);
  P[0].link.send = (m, low, to) => {
    if (m.t === 'lob') {
      const { w: _w, s: _s, ...old } = m;
      send(old as never, low, to);
    } else {
      send(m, low, to);
    }
  };
  const v = viewer(table);
  await table.go(5);
  expect(v.m.playing).toBe(false);
  expect(v.m.refused).toContain('older version');
  expect(same(P[0], P[1])).toBe(true);
}, 60_000);

test('a page that is too old for the map is told to load again', async () => {
  const [table, P] = await battle();
  const send = P[0].link.send.bind(P[0].link);
  P[0].link.send = (m, low, to) =>
    send(m.t === 'lob' && m.cfg ? { ...m, cfg: { ...m.cfg, land: 99 as never } } : m, low, to);
  const v = viewer(table);
  await table.go(5);
  expect(v.m.playing).toBe(false);
  expect(v.m.refused).toBe(
    'The host has a newer version of the game. Load this page again to watch.',
  );
}, 60_000);
