// Before the Fang Age nobody can build a Town Center, so a side that loses its last one is beaten.
import { expect, test } from 'vitest';
import type { Age, GameEvent, StartId } from '../src/index.ts';
import { World } from '../src/index.ts';

/** Sets up players by their teams, all in one age. */
function battle(teams: readonly number[], age: Age, start: StartId = 'high'): World {
  const w = new World({
    map: 'plains',
    size: 120,
    seed: 5,
    start,
    players: teams.map((team, i) => ({
      name: `p${i + 1}`,
      faction: 'iron',
      color: '#fff',
      team,
      ai: null,
    })),
  });
  for (const p of w.players) {
    p.age = age;
  }
  return w;
}

function raze(w: World, ...owners: number[]): void {
  for (const owner of owners) {
    const ids = w.blds.filter((b) => b.type === 'tc' && b.owner === owner).map((b) => b.id);
    w.exec(owner, ['destroy', ids]);
  }
}

/** Plays two seconds, long enough for the rules of victory to look twice. */
function play(w: World): GameEvent[] {
  const news: GameEvent[] = [];
  for (let i = 0; i < 40; i++) {
    w.step();
    news.push(...w.ev);
    w.ev.length = 0;
  }
  return news;
}

const dead = (w: World) => w.players.filter((p) => p.dead).map((p) => p.id);

test.each([0, 1] as const)('the last Town Center decides the battle in age %i', (age) => {
  const w = battle([1, 2], age);
  play(w);
  expect(w.over).toBeNull();
  raze(w, 2);
  expect(play(w)).toContainEqual({ t: 'defeat', p: 2, why: 'town' });
  expect(w.over).toMatchObject({ team: 1, why: 'town' });
  expect(w.units.some((u) => u.owner === 2)).toBe(false);
});

test.each([2, 3] as const)('a town can be built again in age %i', (age) => {
  const w = battle([1, 2], age);
  raze(w, 2);
  play(w);
  expect(w.over).toBeNull();
  expect(dead(w)).toEqual([]);
});

test('an ally with a town keeps the side in the battle', () => {
  const w = battle([1, 1, 2, 2], 1);
  raze(w, 3);
  play(w);
  expect(dead(w)).toEqual([]);
  raze(w, 4);
  play(w);
  expect(dead(w)).toEqual([3, 4]);
  expect(w.over).toMatchObject({ team: 1, why: 'town' });
});

test('an ally in the Fang Age keeps the side in the battle too', () => {
  const w = battle([1, 1, 2, 2], 1);
  w.players[4].age = 2;
  raze(w, 3, 4);
  play(w);
  expect(dead(w)).toEqual([]);
});

test('the others fight on when one of three falls', () => {
  const w = battle([1, 2, 3], 1);
  raze(w, 2);
  play(w);
  expect(dead(w)).toEqual([2]);
  expect(w.over).toBeNull();
});

test('when nobody has a town left, they fight to the last', () => {
  const w = battle([1, 2], 1);
  raze(w, 1, 2);
  play(w);
  expect(dead(w)).toEqual([]);
  w.exec(2, ['resign']);
  play(w);
  expect(w.over).toMatchObject({ team: 1, why: 'conquest' });
});
