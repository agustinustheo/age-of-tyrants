import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readSave, World } from '../src/index.ts';

const text = readFileSync(new URL('fixtures/old-save.json', import.meta.url), 'utf8');
/** The old save with one thing in it changed. */
const changed = (path: string, value: unknown): unknown => {
  const save = JSON.parse(text);
  const keys = path.split('.');
  const last = keys.pop() ?? '';
  const at = keys.reduce((o, k) => o[k], save);
  at[last] = value;
  return save;
};

test('real battles pass, from the first tick on', () => {
  const old = JSON.parse(text);
  expect(readSave(old)).toBe(old);
  const w = new World({
    map: 'isles',
    size: 80,
    seed: 3,
    players: [
      { name: 'You', faction: 'iron', color: '#c62f1f', ai: null },
      { name: 'Mother Ossuary', faction: 'pale', color: '#744096', ai: 'hard' },
    ],
  });
  expect(typeof readSave(JSON.parse(JSON.stringify(w.save())))).toBe('object');
});

test('the first format, which kept less, still passes', () => {
  const save = JSON.parse(text);
  save.v = 1;
  for (const k of ['rng', 'over', 'remap', 'projs', 'when', 'cam']) {
    delete save[k];
  }
  for (const p of save.players) {
    for (const k of ['lv', 'pop', 'cap', 'alarm']) {
      delete p[k];
    }
  }
  expect(readSave(save)).toBe(save);
  const w = new World(save.cfg, save);
  w.step();
  expect(w.units.length).toBeGreaterThan(50);
});

test('a later format, or names this version does not know, come from a newer game', () => {
  expect(readSave({ v: 3 })).toBe('newer');
  expect(readSave(changed('cfg.map', 'moon'))).toBe('newer');
  expect(readSave(changed('cfg.players.0.faction', 'rust'))).toBe('newer');
  expect(readSave(changed('units.0.type', 'robot'))).toBe('newer');
  expect(readSave(changed('blds.0.type', 'silo'))).toBe('newer');
  expect(readSave(changed('players.1.techs', ['steam']))).toBe('newer');
});

test.each([
  ['nothing', null],
  ['a list', []],
  ['an empty record', {}],
  ['no config', changed('cfg', undefined)],
  ['a gigantic map', changed('cfg.size', 1e6)],
  ['a player too many', changed('players', [{}, {}])],
  ['no units', changed('units', undefined)],
  ['a unit nowhere', changed('units.0.x', null)],
  ['a unit of nobody', changed('units.0.owner', 9)],
  ['a building off the map', changed('blds.0.tx', 5000)],
  ['half a resource', changed('ress.0', [1, 'tree'])],
  ['an age that does not exist', changed('players.1.age', 7)],
  ['a clock that is text', changed('time', '<img src=x onerror=alert(1)>')],
  ['HTML in a colour', changed('cfg.players.0.color', '"><script>alert(1)</script>')],
  ['HTML in a number', changed('players.1.stat.trained', '<b>9</b>')],
  ['HTML where nobody looks', changed('units.0.note', '<img src=x>')],
  ['a countdown of nobody', changed('hold', { '9relics': 20 })],
])('%s is not a battle', (_, save) => {
  expect(readSave(save)).toBe('damaged');
});
