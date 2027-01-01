// When nobody left can build up again, nobody can force an end either: two who never meet would go on for ever. So a
// countdown runs, and who has the most left wins. spec/Hunt.tla shows that every battle ends with it.
import { expect, test } from 'vitest';
import { canGrow } from '../src/beaten.ts';
import type { Age, BuildingId, UnitId } from '../src/index.ts';
import { readSave, World } from '../src/index.ts';
import { everySecond } from '../src/step.ts';

interface Kingdom {
  age?: Age;
  has?: readonly BuildingId[];
  /** Begun, not finished. */
  sites?: readonly BuildingId[];
  units?: readonly UnitId[];
  /** As much of everything. */
  goods?: number;
}

/** A battle where the players have only what is said here, in the last age if nothing else is said. */
function battle(kingdoms: readonly Kingdom[], teams = kingdoms.map((_, i) => i + 1)): World {
  const w = new World({
    map: 'plains',
    size: 120,
    seed: 5,
    start: 'high',
    players: kingdoms.map((_, i) => ({
      name: `p${i + 1}`,
      faction: 'iron',
      color: '#fff',
      team: teams[i],
      ai: null,
    })),
  });
  kingdoms.forEach(({ age = 3, has = [], sites = [], units = [], goods = 0 }, i) => {
    const id = i + 1;
    const at = w.map.starts[i];
    const mine = [...w.blds, ...w.units].filter((e) => e.owner === id);
    w.exec(id, ['destroy', mine.map((e) => e.id)]);
    w.units = w.units.filter((u) => !u.dead);
    w.players[id].age = age;
    Object.assign(w.players[id].res, { f: goods, w: goods, g: goods, s: goods });
    has.forEach((b, k) =>
      w.addBuilding(b, id, Math.floor(at.x) + (k % 4) * 6 - 9, Math.floor(at.z) + 6, true),
    );
    sites.forEach((b) => w.addBuilding(b, id, Math.floor(at.x), Math.floor(at.z) - 9, false));
    units.forEach((u) => w.addUnit(u, id, at.x, at.z));
  });
  w.ev = [];
  return w;
}

/** Lets only the rules of victory look, this many times. */
function wait(w: World, seconds: number): World {
  for (let i = 0; i < seconds && !w.over; i++) {
    everySecond(w);
  }
  return w;
}
const told = (w: World) => w.ev.filter((e) => e.t === 'standoff').map((e) => e.on);

test('a lone flyer and a few soldiers who never meet: the soldiers win after five minutes', () => {
  const w = battle([{ units: ['militia', 'militia'] }, { units: ['skyback'] }]);
  for (let i = 0; i < 20 * 300; i++) {
    w.step();
  }
  expect(w.over).toBeNull();
  expect(w.standoff).toBe(1);
  for (let i = 0; i < 20; i++) {
    w.step();
  }
  expect(w.over).toMatchObject({ team: 1, why: 'standoff' });
  expect(w.players[2].dead).toBe(false);
});

test.each<[string, boolean, Kingdom]>([
  ['a villager in the Fang Age', true, { age: 2, units: ['villager'] }],
  ['a villager and a town', true, { age: 0, has: ['tc'], units: ['villager'] }],
  [
    'a town that can pay for a villager',
    true,
    { age: 0, has: ['tc'], goods: 50, units: ['militia'] },
  ],
  ['a villager before the Fang Age', false, { age: 1, units: ['villager'] }],
  ['a town that cannot pay', false, { has: ['tc'], goods: 49, units: ['militia'] }],
  ['a Barracks that still trains', false, { has: ['barracks', 'house'], goods: 9000 }],
])('can %s grow? %s', (_, grows, k) => {
  const w = battle([k, { units: ['militia'] }]);
  expect(canGrow(w, w.players[1])).toBe(grows);
  // the other one must not win at once by having a town or the age for it
  w.players[2].age = k.has?.includes('tc') ? 3 : w.players[1].age;
  wait(w, 2);
  expect(w.over).toBeNull();
  expect(w.standoff > 0).toBe(!grows);
});

test('a relic that pays for a villager stops it, and it starts again in full', () => {
  const has: BuildingId[] = ['tc', 'market', 'shrine'];
  const w = wait(battle([{ units: ['militia'] }, { has, units: ['shaman'] }]), 100);
  expect(w.standoff).toBe(201);
  const shrine = w.blds.find((b) => b.type === 'shrine' && b.owner === 2);
  if (!shrine) {
    throw new Error('no shrine');
  }
  shrine.relics = 1;
  wait(w, 1);
  expect(w.standoff).toBe(0);
  shrine.relics = 0;
  w.players[2].res.g = 0;
  wait(w, 1);
  expect(w.standoff).toBe(300);
  expect(told(w)).toEqual([true, false, true]);
});

test('an ally who can grow is enough', () => {
  const w = battle(
    [{ units: ['militia'] }, { units: ['militia'] }, { units: ['villager'] }],
    [1, 2, 2],
  );
  expect(wait(w, 400).over).toBeNull();
  expect(w.standoff).toBe(0);
});

test('walls, herds and sites do not win it', () => {
  const walls: BuildingId[] = ['palisade', 'wall', 'gate', 'wall'];
  const w = battle([
    { has: walls, sites: ['house', 'barracks'], units: ['militia', 'proto', 'proto'] },
    { units: ['militia', 'militia'] },
  ]);
  expect(wait(w, 400).over).toMatchObject({ team: 2, why: 'standoff' });
});

test('of two with as much left, the one with more kills wins', () => {
  const w = battle([{ units: ['militia'] }, { units: ['skyback'] }]);
  w.players[2].stat.kills = 1;
  expect(wait(w, 400).over).toMatchObject({ team: 2, why: 'standoff' });
});

test('a Wonder that stands wins first', () => {
  const w = battle([{ units: ['militia', 'militia'] }, { has: ['wonder'] }]);
  expect(wait(w, 400).over).toMatchObject({ team: 2, why: 'wonder' });
});

test('a saved battle keeps the time that is left', () => {
  const w = wait(battle([{ units: ['militia'] }, { units: ['skyback'] }]), 100);
  const save = readSave(JSON.parse(JSON.stringify(w.save())));
  if (typeof save === 'string') {
    throw new Error(save);
  }
  expect(new World(save.cfg, save).standoff).toBe(201);
  expect(readSave({ ...save, standoff: 'soon' })).toBe('damaged');
  // most battles never get there, and their saves say nothing of it
  expect('standoff' in battle([{ units: ['villager'] }, { units: ['villager'] }]).save()).toBe(
    false,
  );
});
