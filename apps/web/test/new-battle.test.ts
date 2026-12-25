import type { FactionId } from '@tyrants/sim';
import { FACTIONS, landFor, World } from '@tyrants/sim';
import { expect, test } from 'vitest';
import { newBattle, sidesOf } from '../src/game/new-battle.ts';
import type { Options } from '../src/page/storage.ts';

const choices: Options = {
  faction: 'iron',
  map: 'plains',
  size: 'standard',
  foes: 3,
  diff: 'hard',
  start: 'standard',
  teams: 'ffa',
  speed: 1.5,
  seed: 7,
};
const teams = (o: Partial<Options>) => newBattle({ ...choices, ...o }).players.map((p) => p.team);

test('sides', () => {
  expect(teams({ teams: 'ffa' })).toEqual([1, 2, 3, 4]);
  expect(teams({ teams: 'even', foes: 1 })).toEqual([1, 2]);
  expect(teams({ teams: 'even', foes: 3 })).toEqual([1, 1, 2, 2]);
  expect(teams({ teams: 'even', foes: 5 })).toEqual([1, 1, 1, 2, 2, 2]);
});

test('with an odd number of players the extra one fights beside the player', () => {
  expect(teams({ teams: 'even', foes: 2 })).toEqual([1, 1, 2]);
  expect(teams({ teams: 'even', foes: 4 })).toEqual([1, 1, 1, 2, 2]);
});

test('the setup screen names those who really come, on their sides', () => {
  for (let seed = 1; seed < 40; seed++) {
    for (const foes of [1, 2, 3, 4, 5]) {
      const o: Options = { ...choices, teams: 'even', foes, seed };
      const { players } = newBattle(o);
      const [mine, theirs] = sidesOf(o).split(' against ');
      for (const p of players) {
        expect(p.team === 1 ? mine : theirs).toContain(p.name);
      }
    }
  }
  expect(sidesOf({ ...choices, teams: 'even' })).toMatch(/^You and .+ against .+ and .+\.$/);
});

test('every faction and colour appears once, and the battle can begin', () => {
  for (const faction of Object.keys(FACTIONS) as FactionId[]) {
    const cfg = newBattle({ ...choices, faction, foes: 5 });
    expect(new Set(cfg.players.map((p) => p.faction)).size).toBe(6);
    expect(new Set(cfg.players.map((p) => p.color)).size).toBe(6);
    expect(cfg.players.map((p) => p.ai)).toEqual([null, ...Array(5).fill('hard')]);
    expect(cfg).toMatchObject(landFor('standard', 5));
  }
  const w = new World(newBattle(choices));
  w.step();
  expect(w.players.length).toBe(5);
});
