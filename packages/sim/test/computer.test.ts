// The hands of a computer player: how much it does, how fast it answers, and what its level gives it.
import { expect, test } from 'vitest';
import type { DifficultyId, MapId, SeatConfig } from '../src/index.ts';
import { DIFFICULTY, DT, landFor, readSave, World } from '../src/index.ts';
import { watchHands } from './support/hands.ts';

const LEVELS = Object.keys(DIFFICULTY) as DifficultyId[];
const FACTIONS = ['iron', 'jade', 'sky', 'frost'] as const;

function battle(
  levels: (DifficultyId | null)[],
  o: { map?: MapId; seed?: number; teams?: number[] } = {},
) {
  return new World({
    map: o.map ?? 'plains',
    ...landFor('standard', levels.length - 1),
    seed: o.seed ?? 5,
    popCap: 150,
    players: levels.map((ai, i): SeatConfig => ({
      name: `P${i + 1}`,
      faction: FACTIONS[i],
      color: '#fff',
      ai,
      team: o.teams?.[i] ?? i + 1,
    })),
  });
}
function run(w: World, minutes: number, each?: () => void): void {
  for (let i = 0; i < minutes * 1200 && !w.over; i++) {
    w.step();
    w.ev.length = 0;
    each?.();
  }
}
test.each([
  ['easy', 'normal', 'plains'],
  ['hard', 'brutal', 'dunes'],
  ['normal', 'hard', 'isles'],
] as const)('%s and %s never do more in a minute than they may, on %s', (a, b, map) => {
  const w = battle([a, b], { map });
  const hands = [1, 2].map((p) => watchHands(w, p));
  run(w, 22, () => hands.forEach((h) => h.count()));
  for (const [i, level] of [a, b].entries()) {
    const r = hands[i].report();
    expect(r.busiest).toBeLessThanOrEqual(DIFFICULTY[level].apm);
    expect(r.busiest).toBeGreaterThan(DIFFICULTY[level].apm * 0.3); // and it is not asleep
    // one thing in one place at a time
    expect(r.instant).toBeLessThanOrEqual(2);
    expect(r.places).toBeLessThanOrEqual(1);
  }
});

test.each(LEVELS)('%s needs a moment before it answers an attack on its town', (level) => {
  const w = battle([null, level]);
  run(w, 1);
  const ai = w.players[2].ai;
  const home = ai?.home ?? { x: 0, z: 0 };
  // soldiers who stand away from the fight and do not see it
  const guards = Array.from({ length: 6 }, (_, i) => {
    const [x, z] = w.nav.nearest(home.x + 13, home.z - 3 + i, 0) ?? [home.x, home.z];
    return w.addUnit('militia', 2, x, z);
  });
  const [x, z] = w.nav.nearest(home.x - 9, home.z, 0) ?? [home.x, home.z];
  const raider = w.addUnit('royalGuard', 1, x, z);
  raider.max = raider.hp = 5000;
  const victim = w.units.find((u) => u.owner === 2 && u.type === 'villager');
  w.exec(1, ['smart', [raider.id], home.x, home.z, victim?.id ?? 0]);
  let struck = 0;
  let sent = 0;
  for (let i = 0; i < 60 / DT && !sent; i++) {
    w.step();
    if (ai?.threat) {
      struck ||= w.tick;
    }
    if (struck && guards.some((u) => u.ord?.t === 'amove')) {
      sent = w.tick;
    }
  }
  const { react, think } = DIFFICULTY[level];
  expect(struck).toBeGreaterThan(0);
  expect((sent - struck) * DT).toBeGreaterThanOrEqual(react);
  expect((sent - struck) * DT).toBeLessThanOrEqual(react + think * 3 + 0.1);
});

test('only Tyrant gets more than a person', () => {
  const w = battle([null, 'normal', 'hard', 'brutal']);
  const [, person, knight, warlord, tyrant] = w.players;
  expect(knight.res).toEqual(person.res);
  expect(warlord.res).toEqual(person.res);
  expect(tyrant.res.f).toBe(person.res.f + DIFFICULTY.brutal.start);
  // what a villager brings home counts the same, and training takes the same time
  const queue = [1, 2, 3, 4].map((p) => {
    w.players[p].ai = null;
    const tc = w.blds.find((b) => b.owner === p && b.type === 'tc');
    const before = w.players[p].res.w;
    const v = w.units.find((u) => u.owner === p && u.type === 'villager');
    if (tc && v) {
      v.carry = { k: 'w', n: 10 };
      v.ord = { t: 'deposit', id: tc.id };
      w.exec(p, ['train', [tc.id], 'villager', 1]);
    }
    return { p, tc, before };
  });
  run(w, 0.15);
  const got = queue.map(({ p, before }) => w.players[p].res.w - before);
  const trained = queue.map(({ tc }) => tc?.q[0]?.t ?? 0);
  expect(got.slice(0, 3)).toEqual([10, 10, 10]);
  expect(got[3]).toBeCloseTo(14);
  expect(trained[1]).toBeCloseTo(trained[0]);
  expect(trained[2]).toBeCloseTo(trained[0]);
  expect(trained[3]).toBeCloseTo(trained[0] * 1.4);
});

test('allies set out in the same moment only when they agreed on it, and attacks differ', () => {
  const w = battle(['hard', 'hard', 'hard', 'hard'], { teams: [1, 1, 2, 2], seed: 8 });
  const out: { p: number; t: number; n: number; on: boolean }[] = [];
  run(w, 30, () => {
    for (const { id, ai } of w.players.slice(1)) {
      if (ai && ai.wave > out.filter((o) => o.p === id).length) {
        // it agreed with the other one, goes along with an attack it sees, or strikes back at an empty town
        const on = !!ai.pact || ai.joined === w.time || ai.plan?.kind === 'counter';
        out.push({ p: id, t: w.time, n: ai.start ?? 0, on });
      }
    }
  });
  expect(out.length).toBeGreaterThan(5);
  expect(out.some((o) => o.on)).toBe(true);
  for (const [i, late] of out.entries()) {
    for (const first of out.slice(0, i)) {
      const allies = w.players[first.p].team === w.players[late.p].team && first.p !== late.p;
      if (allies && !late.on) {
        expect(late.t - first.t).toBeGreaterThanOrEqual(39);
      }
    }
  }
  expect(new Set(out.map((o) => o.n)).size).toBeGreaterThan(3);
});

test('a battle saved in the middle goes on the same, and one from before the hands opens', () => {
  const w = battle(['normal', 'hard'], { seed: 3 });
  run(w, 14);
  const save = JSON.parse(JSON.stringify(w.save()));
  expect(readSave(save)).toBe(save);
  const again = new World(save.cfg, structuredClone(save));
  w.reload(structuredClone(save)); // the way a battle between friends repairs itself
  run(w, 4);
  run(again, 4);
  expect(again.sum()).toBe(w.sum());

  for (const p of save.players) {
    for (const k of ['hands', 'plan', 'last', 'began', 'raider']) {
      delete p.ai?.[k];
    }
  }
  expect(readSave(save)).toBe(save);
  const old = new World(save.cfg, save);
  run(old, 2);
  expect(old.players[1].ai?.hands).toBeDefined();
  save.players[1].ai.hands = { left: 'many', t: 0 };
  expect(readSave(save)).toBe('damaged');
});
