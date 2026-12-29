import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { landFor, readSave, World, type BattleConfig } from '../src/index.ts';
import { crowd, idsOf, openField, run, send, X, Z } from './support/field.ts';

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

test('battles on every kind of land pass, and only what an older game cannot open gets a newer format', () => {
  const start = (land: Pick<BattleConfig, 'size' | 'land'>) =>
    new World({
      map: 'isles',
      ...land,
      seed: 3,
      players: [
        { name: 'You', faction: 'iron', color: '#c62f1f', ai: null },
        { name: 'Mother Ossuary', faction: 'pale', color: '#744096', ai: 'hard' },
      ],
    });
  expect(start({ size: 80 }).save().v).toBe(2);
  expect(start({ size: 98, land: 2 }).save().v).toBe(3);
  const small = JSON.parse(JSON.stringify(start(landFor('small', 1)).save()));
  expect(small.v).toBe(4);
  expect(readSave(small)).toBe(small);
  expect(start({ size: 98, land: 4 }).save().v).toBe(4);
  const w = start(landFor('large', 1));
  const ai = w.players[2].ai;
  if (ai) {
    ai.ferries = [{ ship: 5, crew: [6, 7], x: 3, z: 4, step: 'sail', t: 9 }];
    ai.muster = 7;
    ai.fleet = {
      step: 'hunt',
      x: 3,
      z: 4,
      t: 9,
      scout: 5,
      mend: [{ id: 6, t: 8 }],
      seen: { x: 9, z: 9, n: 3, t: 8 },
      foes: { galley: 2, fireShip: 1 },
      met: 8,
    };
  }
  const save = JSON.parse(JSON.stringify(w.save()));
  expect(readSave(save)).toBe(save);
  expect(save.v).toBe(5);
  const again = new World(save.cfg, save);
  expect(again.sum()).toBe(w.sum());
  save.players[2].ai.fleet.foes = { galley: 'many' };
  expect(readSave(save)).toBe('damaged');
  save.players[2].ai.fleet.foes = { submarine: 2 };
  expect(readSave(save)).toBe('newer');
  delete save.players[2].ai.fleet;
  save.players[2].ai.ferries[0].crew = 'all';
  expect(readSave(save)).toBe('damaged');
});

test('a battle saved while a group marches and siege weapons take their places passes', () => {
  const w = openField();
  const us = [...crowd(w, 'archer', 9, X - 12, Z), ...crowd(w, 'spinethrower', 5, X - 12, Z + 8)];
  const b = w.addBuilding('barracks', 2, Math.floor(X), Math.floor(Z) + 6, true);
  send(w, us.slice(0, 9), X + 12, Z, 'stagger');
  w.exec(1, ['smart', idsOf(us.slice(9)), b.x, b.z, b.id]);
  run(w, 4);
  const save = JSON.parse(JSON.stringify(w.save()));
  expect(save.units[0].ord.way.length).toBeGreaterThan(0);
  expect(save.units[10].spot.id).toBe(b.id);
  expect(readSave(save)).toBe(save);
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
  expect(readSave({ v: 6 })).toBe('newer');
  expect(readSave(changed('cfg.map', 'moon'))).toBe('newer');
  expect(readSave(changed('cfg.land', 6))).toBe('newer');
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
  ['a way that leads nowhere', changed('units.0.ord', { t: 'move', x: 5, z: 5, way: [[1, null]] })],
  [
    'a way without end',
    changed('units.0.ord', { t: 'move', x: 5, z: 5, way: Array(401).fill([1, 1]) }),
  ],
  ['a place that is not one', changed('units.0.spot', { x: 'here', z: 5, id: 1 })],
  ['HTML in a colour', changed('cfg.players.0.color', '"><script>alert(1)</script>')],
  ['HTML in a number', changed('players.1.stat.trained', '<b>9</b>')],
  ['HTML where nobody looks', changed('units.0.note', '<img src=x>')],
  ['a countdown of nobody', changed('hold', { '9relics': 20 })],
  ['a __proto__ key', JSON.parse(text.replace('"hold":{}', '"hold":{"__proto__":{"polluted":1}}'))],
  ['a constructor key', JSON.parse(text.replace('"hold":{}', '"hold":{"constructor":1}'))],
  ['a prototype key', JSON.parse(text.replace('"hold":{}', '"hold":{"prototype":1}'))],
])('%s is not a battle', (_, save) => {
  expect(readSave(save)).toBe('damaged');
});
