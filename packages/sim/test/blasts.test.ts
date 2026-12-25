// What a blast hurts, and what animals do about it.
import { expect, test } from 'vitest';
import type { Unit, UnitId } from '../src/index.ts';
import { World } from '../src/index.ts';

const battle = (): World => {
  const w = new World({
    map: 'plains',
    size: 88,
    seed: 5,
    start: 'tyrant',
    players: (['iron', 'sky'] as const).map((f) => ({
      name: f,
      faction: f,
      color: '#fff',
      ai: null,
    })),
  });
  // only what a test puts there
  w.units.length = 0;
  w.players[1].vis.fill(1);
  w.players[1].exp.fill(1);
  return w;
};

/** Open ground near the middle, with room around it. */
const field = (w: World): [number, number] => {
  for (let r = 0; r < 30; r++) {
    for (let x = 44 - r; x <= 44 + r; x++) {
      for (let z = 44 - r; z <= 44 + r; z++) {
        let open = true;
        for (let i = -9; i <= 9 && open; i++) {
          for (let j = -3; j <= 3 && open; j++) {
            open = w.nav.pass(x + i, z + j, 0, -1);
          }
        }
        if (open) {
          return [x + 0.5, z + 0.5];
        }
      }
    }
  }
  throw new Error('no open ground');
};

const run = (w: World, seconds: number, until: () => unknown): boolean => {
  for (let i = 0; i < seconds * 20; i++) {
    w.step();
    if (until()) {
      return true;
    }
  }
  return false;
};

const attack = (w: World, u: Unit, t: Unit) => w.exec(1, ['smart', [u.id], t.x, t.z, t.id]);

const BLASTERS: [UnitId, number][] = [
  ['spinethrower', 5],
  ['powderback', 6],
  ['skybomber', 5],
  ['stormQuetzal', 5],
];

for (const [type, far] of BLASTERS) {
  for (const animal of ['wildRaptor', 'dryo'] as const) {
    test(`${type} kills ${animal}`, () => {
      const w = battle();
      const [x, z] = field(w);
      const a = w.addUnit(animal, 0, x, z);
      const u = w.addUnit(type, 1, x - far, z);
      attack(w, u, a);
      expect(run(w, 90, () => a.dead)).toBe(true);
    });
  }

  // it survives the first blast, and may get too close to artillery for a second one
  test(`${type} hurts pachy`, () => {
    const w = battle();
    const [x, z] = field(w);
    const a = w.addUnit('pachy', 0, x, z);
    const u = w.addUnit(type, 1, x - far, z);
    attack(w, u, a);
    expect(run(w, 20, () => a.hp < a.max)).toBe(true);
  });
}

test('a blast hurts the animals around its target, but not the herd of who threw it', () => {
  const w = battle();
  const [x, z] = field(w);
  const foe = w.addUnit('spearman', 2, x, z);
  // prey, which nobody fights: only the blast can hurt it
  const prey = w.addUnit('dryo', 0, x + 0.5, z);
  const mine = w.addUnit('proto', 1, x, z + 0.5);
  const u = w.addUnit('skybomber', 1, x - 3, z);
  attack(w, u, foe);
  expect(run(w, 20, () => prey.dead)).toBe(true);
  expect(mine.hp).toBe(mine.max);
});

test('the stomp of a Tyrant Rider hurts a raptor beside the one it bites', () => {
  const w = battle();
  const [x, z] = field(w);
  const bitten = w.addUnit('wildRaptor', 0, x, z);
  const beside = w.addUnit('wildRaptor', 0, x + 0.5, z);
  bitten.hp = bitten.max = beside.hp = beside.max = 500;
  const u = w.addUnit('tyrantRider', 1, x - 3, z);
  attack(w, u, bitten);
  expect(run(w, 20, () => beside.hp < beside.max)).toBe(true);
});

test('a raptor runs from a bomber and turns on artillery', () => {
  for (const [type, hunts] of [
    ['skybomber', false],
    ['spinethrower', true],
  ] as const) {
    const w = battle();
    const [x, z] = field(w);
    const raptor = w.addUnit('wildRaptor', 0, x, z);
    raptor.hp = raptor.max = 500;
    const u = w.addUnit(type, 1, x - 6, z);
    attack(w, u, raptor);
    expect(run(w, 30, () => raptor.hp < raptor.max)).toBe(true);
    expect(raptor.foe === u.id).toBe(hunts);
    expect(!!raptor.run).toBe(!hunts);
    w.step();
    if (!hunts) {
      run(w, 10, () => false);
      expect(u.hp).toBe(u.max);
    }
  }
});
