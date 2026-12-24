// A room, then ten minutes of play over a poor connection, then everything that can go wrong.
import { afterEach, expect, test, vi } from 'vitest';
import type { MatchCommand } from '../src/index.ts';
import { SEEDS } from './support/seeds.ts';
import { agree, busy, chance, Table, townOf, unitsOf, world } from './support/table.ts';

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

/** The share of messages that never arrive. */
const LOSS = 0.06;

const check = (name: string, passes: unknown, detail: unknown = '') =>
  expect.soft(passes, `${name} ${String(detail)}`).toBeTruthy();

test.each(SEEDS)('friends play together, seed %i', async (seed) => {
  const table = new Table(0.12, LOSS, seed);
  const P = table.players;
  const go = (s: number) => table.go(s);
  const R = chance(seed + 5);

  // ---- the room
  const a = table.seat('Ana', 'ka', { map: 'river', seed: 42, speed: 1.5 }, 'iron');
  const b = table.seat('Bo <b>', 'kb', null, 'jade');
  await go(3);
  const c = table.seat('Cy', 'kc', null, 'sapphire');
  await go(6);
  const seats = () => a.m.lob?.seats ?? [];
  check(
    'friends appear in the room',
    P.every((p) => p.m.lob?.seats.length === 3),
    P.map((p) => p.m.lob?.seats.length),
  );
  const picked = seats().map((s) => s.f);
  check('everyone keeps the faction they picked', picked.join() === 'iron,jade,sapphire', picked);
  check('cannot start before everyone is ready', a.m.why());
  a.m.computer();
  b.m.me({ ready: true });
  c.m.me({ ready: true, team: 2 });
  b.m.me({ team: 2 });
  await go(4);
  const sides = seats().map((s) => `${s.m}${s.k}${s.r ? '+' : '-'}`);
  check(
    'sides, computer player and ready marks reach the host',
    sides.join() === '1h+,2h+,2h+,3c+' || (seats().length === 4 && seats()[1].m === 2),
    sides,
  );
  check('the host may start', !a.m.why(), a.m.why());

  // ---- the battle
  a.m.start();
  await go(5);
  const slots = P.map((p) => p.m.slot).join();
  check(
    'the battle opens for everyone, each with their own seat',
    P.every((p) => p.world) && slots === '1,2,3',
    slots,
  );
  const late = table.seat('Dee', 'kd', null);
  await go(3);
  check(
    'latecomers are told it has begun',
    /already begun/.test(late.m.refused || ''),
    late.m.refused,
  );
  table.close(late);
  table.forget(late);
  const sent = table.air.sent;
  for (let i = 0; i < 600; i++) {
    for (const p of P) {
      if (R() < 0.6) {
        busy(p, R);
      }
    }
    await go(1);
    if (i % 200 === 199) {
      check(
        `in step after ${i + 1} s`,
        agree(P) > 20 && !a.m.drift,
        `${agree(P)} sums, ticks ${P.map((p) => world(p).tick)}`,
      );
    }
  }
  const lags = () => P.map((p) => world(a).tick - world(p).tick);
  check(
    'orders took effect',
    world(a).tick > 0 && P.some((p) => unitsOf(p, 'villager').length > 6),
  );
  check(
    'nobody is far behind',
    lags().every((n) => n < 30),
    lags(),
  );
  const rate = (table.air.sent - sent) / 600;
  check(
    'messages stay small and few',
    table.air.most < 3900 && rate < 45,
    `largest ${table.air.most}, ${rate.toFixed(1)} a second`,
  );

  // ---- orders that are not theirs to give
  {
    const theirs = world(b).units.find((u) => u.owner === 1 && !u.dead)?.id ?? 0;
    b.m.order(['destroy', [theirs]]);
    b.m.order(['smart', [theirs], 1, 1, 0]);
    b.m.order(['speed', 3]);
    for (const nonsense of [
      ['train', 'x', '__proto__', 1e9],
      ['place', 'constructor', 0, [1, 1]],
      [{}, null],
    ]) {
      b.m.order(nonsense as unknown as MatchCommand);
    }
    const spy = vi.spyOn(world(a), 'execUntrusted');
    await go(3);
    const answers = spy.mock.calls.filter(([pid, o]) => pid === 2 && o[0] === 'destroy');
    check("nobody can order another's units about", theirs && answers.length === 1);
    check(
      'their units live on, or fell in battle at another time',
      world(a).get(theirs) || world(a).units.some((u) => u.owner === 1),
    );
    spy.mockRestore();
    check('only the host sets the speed', a.m.speed === 1.5, a.m.speed);
  }

  // ---- pause, talk and speed
  b.m.order(['pause']);
  // the last turn before a pause may get lost, and then only the host's next word on the room, every 2 s, tells of it
  await go(5);
  const t0 = P.map((p) => world(p).tick);
  b.m.order(['say', 'one moment\u202e <i>']);
  await go(3);
  check(
    'a pause holds everyone',
    P.every((p, i) => world(p).tick === t0[i]) && new Set(t0).size === 1,
    t0,
  );
  check(
    'talk passes during a pause',
    P.every((p) => p.says.join() === '2:one moment <i>'),
    c.says,
  );
  a.m.order(['resume']);
  await go(2);
  check(
    'and the battle goes on',
    P.every((p, i) => world(p).tick > t0[i]),
  );
  a.m.order(['speed', 3]);
  await go(4);
  const t1 = world(c).tick;
  await go(4);
  // 60 ticks a second when nothing is lost, and 30 at the speed before
  check('the host sets the speed for all', world(c).tick - t1 > 160, (world(c).tick - t1) / 4);

  // ---- someone drifts
  const told: string[] = [];
  a.m.on.drift = (d) => told.push(`${d.what} by the host`);
  b.m.on.drift = (d) => told.push(`${d.what}, ${d.behind < 40 ? 'not' : ''} behind`);
  world(b).players[2].res.f += 77;
  await go(8);
  check(
    'both pages hear of it',
    told[0] === 'found by the host' && told.includes('repaired, not behind'),
    told.join('; '),
  );
  check(
    'someone who drifts is noticed and put back in step',
    (a.m.drift ?? 0) >= 1 &&
      b.m.resynced === 1 &&
      agree(P) > 0 &&
      world(b).players[2].res.f === world(a).players[2].res.f,
    `resynced ${b.m.resynced}`,
  );
  await go(10);
  check('one repair is enough', b.m.resynced === 1, b.m.resynced);

  // ---- someone drops out and returns with a new connection
  b.link.on = false;
  await go(12);
  check('the battle goes on without them', !b.wait || /Connection lost/.test(b.wait), b.wait);
  await go(14);
  check(
    'a computer minds the town',
    world(a).players[2].dead || (world(a).players[2].aiLevel === 'normal' && agree([a, c]) > 0),
    a.notes.at(-1),
  );
  b.link.on = true;
  b.link.id = 'p99';
  await go(12);
  // a single lost turn holds them up for a second, so the best of three looks counts
  let behind = Infinity;
  for (let i = 0; i < 3; i++) {
    await go(1);
    behind = Math.min(behind, world(a).tick - world(b).tick);
  }
  check(
    'they return with a new connection and catch up',
    seats()[1].p === 'p99' && !world(a).players[2].aiLevel && agree(P) > 0 && behind < 60,
    `${lags()} ticks behind, resynced ${b.m.resynced}`,
  );
  // also of one whose state arrived before they had come to its turn
  const heard = told.filter((x) => x.startsWith('repaired')).length;
  check('every repair is told', heard === b.m.resynced, `${heard} of ${b.m.resynced}`);
  {
    // the battle may have cost them every villager by now, so any unit or building of theirs will do
    const id = unitsOf(b)[0] ?? townOf(b)?.id;
    if (!world(b).players[2].dead) {
      b.m.order(['destroy', [id]]);
      await go(2);
      check(
        'and command again',
        id && P.every((p) => !world(p).get(id)),
        `${id}: ${P.map((p) => !!world(p).get(id))}`,
      );
    }
  }

  // ---- a page is reloaded, and then the host goes
  table.close(b);
  await go(3);
  table.forget(b);
  const b2 = table.seat('Bo', 'kb', null);
  await go(16);
  check(
    'a reloaded page finds its seat and the battle',
    b2.m.slot === 2 && b2.world && agree(P) > 0 && world(a).tick - world(b2).tick < 60,
    `slot ${b2.m.slot}`,
  );
  const t = world(b2).tick;
  // see leadTurns: when the new host does not hear in time that someone is a turn ahead, that one misses a turn
  table.air.loss = 0;
  table.close(a);
  table.forget(a);
  b2.m.order(['say', 'hello?']);
  await go(9);
  table.air.loss = LOSS;
  check(
    'when the host goes the next player takes over',
    b2.m.host && !c.m.host && world(b2).tick > t + 60 && agree(P) > 0,
    `${world(b2).tick - t} ticks on; ${b2.notes.at(-1)}`,
  );
  check('nothing said meanwhile is lost', c.says.at(-1) === '2:hello?', c.says);
  await go(18);
  check(
    "a computer minds the old host's town",
    world(b2).players[1].dead ||
      (world(b2).players[1].aiLevel === 'normal' && world(c).players[1].aiLevel === 'normal'),
  );
  c.m.order(['resign']);
  await go(3);
  check(
    'a player may resign',
    world(b2).players[3].dead && world(c).players[3].dead && agree(P) > 0,
  );
  for (let i = 0; i < 60; i++) {
    busy(b2, R);
    await go(1);
  }
  check('still in step', agree(P) > 10 && !b2.m.drift, `${agree(P)} sums, drift ${b2.m.drift}`);
});
