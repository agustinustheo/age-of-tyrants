import type { FactionId } from '@tyrants/sim';
import { FACTIONS, landFor, World } from '@tyrants/sim';
import { expect, test } from 'vitest';
import { newBattle } from '../src/game/new-battle.ts';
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
  expect(teams({ teams: 'ally' })).toEqual([1, 1, 2, 2]);
  expect(teams({ teams: 'one' })).toEqual([1, 2, 2, 2]);
  expect(teams({ teams: 'ally', foes: 1 })).toEqual([1, 2]);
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
