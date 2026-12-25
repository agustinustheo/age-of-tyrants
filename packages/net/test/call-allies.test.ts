// Two friends and a computer on one side, over a line that loses messages: one of them is attacked and calls.
import { afterEach, expect, test, vi } from 'vitest';
import { callWait, World, type GameEvent } from '@tyrants/sim';
import type { MatchCommand } from '../src/index.ts';
import { SEEDS } from './support/seeds.ts';
import { agree, Table, townOf, world, type Seated } from './support/table.ts';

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

const CALL: MatchCommand = ['call'];

/** Ana and Bo with a computer against another computer, in the middle of an attack on Bo. */
async function attacked(seed: number, loss = 0.06): Promise<[Table, Seated, Seated]> {
  const table = new Table(0.12, loss, seed);
  const a = table.seat('Ana', 'ka', { map: 'plains', seed: 42, speed: 1.5 }, 'iron');
  await table.go(2);
  const b = table.seat('Bo', 'kb', null, 'jade');
  await table.go(4);
  a.m.computer();
  a.m.computer();
  a.m.me({ team: 1 });
  b.m.me({ team: 1, ready: true });
  await table.go(4);
  const seats = a.m.lob?.seats ?? [];
  seats[2].m = 1;
  seats[3].m = 2;
  a.m.changed();
  await table.go(4);
  a.m.start();
  await table.go(5);
  expect(world(b).cfg.players.map((p) => p.team)).toEqual([1, 1, 1, 2]);
  // the same scene for everyone, put in place on the same tick
  const tick = Math.max(world(a).tick, world(b).tick) + 40;
  for (const p of [a, b]) {
    const w = world(p);
    const { step } = w;
    w.step = () => {
      step.call(w);
      if (w.tick === tick) {
        const [mine, , ally] = [2, 1, 3].map((i) => w.map.starts[i - 1]);
        for (let i = 0; i < 16; i++) {
          w.addUnit('militia', 3, ally.x + (i % 4) * 0.7, ally.z + 5 + (i >> 2) * 0.7);
        }
        for (let i = 0; i < 6; i++) {
          w.addUnit('spearman', 4, mine.x + 5 + (i % 3) * 0.7, mine.z + (i >> 1) * 0.7);
        }
        w.hash();
      }
    };
  }
  await table.go(6);
  return [table, a, b];
}

const listen = (p: Seated): GameEvent[] => {
  const heard: GameEvent[] = [];
  const w = world(p);
  const { push } = w.ev;
  w.ev.push = (...e) => {
    heard.push(...e);
    return push.apply(w.ev, e);
  };
  return heard;
};

test.each(SEEDS)('everyone sees the same call and the same rescue, seed %i', async (seed) => {
  const [table, a, b] = await attacked(seed);
  expect(agree([a, b])).toBeGreaterThan(0);
  const heard = [a, b].map(listen);
  // twice in a hurry: only one counts. And one for a place of their own choice, from someone nobody attacks
  b.m.order(CALL);
  b.m.order(CALL);
  a.m.order(['call', 5, 5] as unknown as MatchCommand);
  await table.go(3);
  const calls = heard.map((ev) => ev.filter((e) => e.t === 'call'));
  expect(calls[0]).toHaveLength(1);
  expect(calls[1]).toEqual(calls[0]);
  const [call] = calls[0];
  const home = townOf(b);
  expect(call.p).toBe(b.m.slot);
  expect(Math.hypot(call.x - (home?.x ?? 0), call.z - (home?.z ?? 0))).toBeLessThan(12);
  // only the computer answers. Ana decides for herself, so her units have no new orders
  expect(call.answers).toHaveLength(1);
  expect(call.answers[0].p).toBe(3);
  expect(call.answers[0].n).toBeGreaterThan(4);
  for (const p of [a, b]) {
    const w = world(p);
    expect(callWait(w, w.players[2])).toBeGreaterThan(30);
    expect(w.players[1].called).toBeUndefined();
    expect(w.players[3].ai?.aid?.[0].to).toBe(2);
  }
  await table.go(60);
  expect(agree([a, b])).toBeGreaterThan(10);
  expect(a.m.drift ?? 0).toBe(0);
  expect(world(a).players[3].ai?.aid).toEqual(world(b).players[3].ai?.aid);
});

test('a page from before the call falls out of step and is put right again', async () => {
  const [table, a, b] = await attacked(SEEDS[0], 0);
  // Bo's page does not know the order
  const w = world(b);
  const { execUntrusted } = World.prototype;
  w.execUntrusted = (pid, c, dry) =>
    c[0] === 'call' ? 'Unavailable' : execUntrusted.call(w, pid, c, dry);
  const repairs: string[] = [];
  a.m.on.drift = (d) => repairs.push(d.what);
  b.m.on.drift = (d) => repairs.push(d.what);
  b.m.order(CALL);
  await table.go(20);
  expect(repairs).toEqual(['found', 'repaired']);
  expect(world(b).players[2].called).toBe(world(a).players[2].called);
  expect(agree([a, b])).toBeGreaterThan(0);
});
