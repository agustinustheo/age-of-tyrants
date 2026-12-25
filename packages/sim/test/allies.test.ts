// Computers on one side fight together: they agree on an enemy and a moment, join each other and a person, and help
// whoever is in danger. In everyone for themselves none of this happens.
import { expect, test } from 'vitest';
import type { DifficultyId, MapId, Mind, Point, SeatConfig, Unit, UnitId } from '../src/index.ts';
import { DIFFICULTY, findPlace, landFor, readSave, World } from '../src/index.ts';
import { watchHands } from './support/hands.ts';

const FACTIONS = ['iron', 'jade', 'sky', 'frost'] as const;
type Seat = DifficultyId | null;

function battle(
  levels: Seat[],
  o: { map?: MapId; seed?: number; teams?: number[]; size?: 'small' | 'standard' } = {},
): World {
  const w = new World({
    map: o.map ?? 'plains',
    ...landFor(o.size ?? 'small', levels.length - 1),
    seed: o.seed ?? 5,
    popCap: 150,
    players: levels.map((ai, i): SeatConfig => ({
      name: `P${i + 1}`,
      faction: FACTIONS[i],
      color: '#fff',
      ai,
      team: (o.teams ?? [1, 1, 2, 2])[i],
    })),
  });
  for (const u of w.units.filter((u) => u.type === 'flanker' || u.type === 'wildRaptor')) {
    w.kill(u);
  }
  w.step();
  return w;
}
const town = (w: World, p: number): Point => w.map.starts[p - 1];
const mind = (w: World, p: number): Mind => {
  const { ai } = w.players[p];
  if (!ai) {
    throw new Error(`Player ${p} is a person`);
  }
  return ai;
};
function put(w: World, type: UnitId, p: number, n: number, at: Point): Unit[] {
  const us = Array.from({ length: n }, (_, i) =>
    w.addUnit(type, p, at.x + (i % 6) * 0.7 - 2, at.z + 5 + Math.floor(i / 6) * 0.7),
  );
  w.hash();
  return us;
}
function run(w: World, s: number, until?: () => unknown): boolean {
  for (let i = 0; i < s * 20; i++) {
    w.step();
    w.ev.length = 0;
    if (until?.()) {
      return true;
    }
  }
  return false;
}
/** Has fought before, so that it may set out at any time, with an army at home. */
function arm(w: World, p: number, n: number): Unit[] {
  const ai = mind(w, p);
  Object.assign(ai, { wave: 1, rest: 0, target: n, plan: { kind: 'push', size: 1 } });
  w.players[p].age = 1;
  return put(w, 'militia', p, n, town(w, p));
}
/** An enemy army stands in this town and has just struck. */
function raid(w: World, by: number, on: number, n: number): Unit[] {
  const at = town(w, on);
  const us = put(w, 'militia', by, n, { x: at.x + 6, z: at.z });
  const strike = () => {
    const b = w.blds.find((b) => b.owner === on && b.type === 'tc');
    if (b) {
      b.lastHit = w.tick;
      b.hp = b.max;
    }
  };
  strike();
  return us;
}
const copy = (w: World): World => {
  const save = JSON.parse(JSON.stringify(w.save()));
  expect(readSave(save)).toBe(save);
  return new World(save.cfg, save);
};

test('two allies agree, gather on two sides of one town and strike in the same moment', () => {
  let sides = 0;
  let agreed = 0;
  for (const seed of [5, 6, 7, 8]) {
    const w = battle(['brutal', 'brutal', null, null], { seed });
    const armies = [arm(w, 1, 16), arm(w, 2, 16)];
    if (!run(w, 30, () => mind(w, 1).pact && mind(w, 2).pact)) {
      continue; // one of them did not feel like it
    }
    agreed++;
    const [a, b] = [mind(w, 1).pact, mind(w, 2).pact];
    expect(a?.foe).toBe(b?.foe);
    expect(a?.since).toBe(b?.since);
    const foe = town(w, a?.foe ?? 0);
    const fights = (p: number) => {
      const { attack, plan } = mind(w, p);
      return attack && !plan?.step;
    };
    const struck = [0, 0];
    expect(
      run(w, 200, () => {
        for (const i of [0, 1]) {
          struck[i] ||= fights(i + 1) ? w.time : 0;
        }
        return struck[0] && struck[1];
      }),
    ).toBe(true);
    expect(Math.abs(struck[0] - struck[1])).toBeLessThan(30);
    const angle = armies.map((us) => {
      const live = us.filter((u) => !u.dead);
      const mid = (k: 'x' | 'z') => live.reduce((s, u) => s + u[k] / live.length, 0);
      return Math.atan2(mid('x') - foe.x, mid('z') - foe.z);
    });
    const turn = Math.abs(angle[0] - angle[1]);
    sides += Number(Math.min(turn, 2 * Math.PI - turn) > 0.9);
    // and after that they march on the same town
    expect(mind(w, 1).foe).toBe(mind(w, 2).foe);
  }
  expect(agreed).toBeGreaterThan(2);
  expect(sides).toBeGreaterThan(1);
});

test('nobody is talked into a first attack before its time, or with hardly any army', () => {
  const w = battle(['brutal', 'brutal', null, null]);
  arm(w, 1, 16);
  arm(w, 2, 16);
  Object.assign(mind(w, 2), { wave: 0, rest: 500 });
  expect(run(w, 80, () => mind(w, 2).pact ?? mind(w, 2).attack)).toBe(false);
  const v = battle(['brutal', 'brutal', null, null]);
  arm(v, 1, 16);
  arm(v, 2, 30)
    .slice(4)
    .forEach((u) => v.kill(u));
  expect(run(v, 60, () => mind(v, 2).pact)).toBe(false);
});

test('a computer goes along when it sees the army of a person fight in a town', () => {
  let came = 0;
  for (const seed of [5, 6, 7, 8, 9]) {
    for (const foe of [3, 4]) {
      const w = battle([null, 'brutal', null, null], { seed });
      arm(w, 2, 14);
      Object.assign(mind(w, 2), { rest: 0, target: 20 }); // too few to go alone
      put(w, 'militia', 1, 8, town(w, foe));
      if (run(w, 5, () => mind(w, 2).attack)) {
        expect(mind(w, 2).foe).toBe(foe);
        came++;
      }
    }
  }
  expect(came).toBeGreaterThan(7);
});

test('help comes without a call when a town is in danger, and a call brings more', () => {
  const helps = (seat: Seat, n: number, calls = false, seed = 5) => {
    const w = battle([seat, 'brutal', null, null], { seed });
    put(w, 'militia', 2, 24, town(w, 2));
    raid(w, 3, 1, n);
    if (calls) {
      w.exec(1, ['call']);
      return mind(w, 2).aid?.[0]?.ids.length ?? 0;
    }
    run(w, 14, () => {
      const b = w.blds.find((b) => b.owner === 1 && b.type === 'tc');
      if (b) {
        b.lastHit = w.tick;
      }
      return mind(w, 2).aid;
    });
    expect(w.time).toBeGreaterThan(3); // it has to notice first
    return mind(w, 2).aid?.[0]?.ids.length ?? 0;
  };
  for (const seat of [null, 'brutal'] as const) {
    const n = helps(seat, 8);
    expect(n).toBeGreaterThan(5);
    expect(helps(seat, 8, true)).toBeGreaterThan(n);
    // what the ally can deal with is left to them
    expect(helps(seat, 2)).toBe(0);
  }
});

test('a side with far more soldiers goes on without a rest, and one that has just as many waits', () => {
  const sets = (enemies: number) => {
    const w = battle(['hard', 'hard', null, null]);
    for (const p of [1, 2]) {
      arm(w, p, 20);
      Object.assign(mind(w, p), { rest: 600, target: 60 });
    }
    for (const p of [3, 4]) {
      put(w, 'militia', p, enemies, town(w, p));
    }
    return run(w, 100, () => mind(w, 1).attack || mind(w, 2).attack);
  };
  expect(sets(4)).toBe(true);
  expect(sets(20)).toBe(false);
});

test('a computer player with a castle trains the champions of its faction first', () => {
  const w = battle(['hard', 'hard', 'hard', 'hard']); // Iron, Jade, Sky and Frost
  const best = ['tyrantRider', 'jadeCrest', 'stormQuetzal', 'frostclaw'] as const;
  for (const p of w.players.slice(1)) {
    const spot = findPlace(w, p, 'castle', town(w, p.id), 5, 20);
    if (!spot) {
      throw new Error('No place for a castle');
    }
    w.addBuilding('castle', p.id, spot[0], spot[1], true);
    put(w, 'militia', p.id, 16, town(w, p.id));
    p.age = 2;
    Object.assign(p.res, { f: 1500, w: 300, g: 1500 });
  }
  w.hash();
  run(w, 150);
  for (const [i, type] of best.entries()) {
    expect(w.units.filter((u) => u.owner === i + 1 && u.type === type).length).toBeGreaterThan(1);
  }
});

test('in everyone for themselves nobody plans with others', () => {
  const w = battle(['hard', 'brutal', 'hard', 'normal'], { teams: [1, 2, 3, 4], seed: 8 });
  run(w, 60 * 16, () => {
    for (const { ai } of w.players) {
      expect(ai?.pact ?? ai?.watch ?? ai?.joined ?? ai?.plan?.ask).toBeUndefined();
    }
  });
});

test('allies who work together have no more hands than before', () => {
  const levels = ['normal', 'hard', 'brutal', 'easy'] as const;
  const w = battle([...levels], { size: 'standard', seed: 3 });
  const hands = [1, 2, 3, 4].map((p) => watchHands(w, p));
  run(w, 60 * 20, () => hands.forEach((h) => void h.count()));
  for (const [i, level] of levels.entries()) {
    const r = hands[i].report();
    expect(r.busiest).toBeLessThanOrEqual(DIFFICULTY[level].apm);
    expect(r.instant).toBeLessThanOrEqual(2);
    expect(r.places).toBeLessThanOrEqual(1);
  }
});

test('an agreement is saved with the battle, and one that cannot be true is not believed', () => {
  const w = battle(['brutal', 'brutal', null, null]);
  arm(w, 1, 16);
  arm(w, 2, 16);
  expect(run(w, 60, () => mind(w, 2).pact)).toBe(true);
  const again = copy(w);
  expect(again.players[1].ai?.pact).toEqual(w.players[1].ai?.pact);
  w.reload(JSON.parse(JSON.stringify(w.save())));
  run(w, 90);
  run(again, 90);
  expect(again.sum()).toBe(w.sum());
  const save = JSON.parse(JSON.stringify(again.save()));
  save.players[1].ai.pact = { by: 1, since: 3, foe: 99, go: 1, strike: 2 };
  expect(readSave(save)).toBe('damaged');
  save.players[1].ai.pact = { by: 2, since: 3, foe: 3, go: 1, strike: 2 };
  save.players[1].ai.attack = 0;
  save.players[1].ai.watch = [{ to: 2, t: 'now', last: 3 }];
  expect(readSave(save)).toBe('damaged');
  delete save.players[1].ai.watch;
  // the others know nothing of it any more
  const odd = new World(save.cfg, save);
  run(odd, 5);
  expect(odd.players[1].ai?.pact?.since).not.toBe(3);
});
