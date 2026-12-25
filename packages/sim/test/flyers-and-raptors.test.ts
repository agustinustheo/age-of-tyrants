// Who may strike a flyer, and when soldiers bother with a wild raptor.
import { expect, test } from 'vitest';
import type { Unit, UnitId } from '../src/index.ts';
import { UNITS, World } from '../src/index.ts';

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
  for (const p of [1, 2]) {
    w.players[p].vis.fill(1);
    w.players[p].exp.fill(1);
  }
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

const run = (w: World, seconds: number, until: () => unknown = () => false): boolean => {
  for (let i = 0; i < seconds * 20; i++) {
    w.step();
    if (until()) {
      return true;
    }
  }
  return false;
};

const kinds = (Object.keys(UNITS) as UnitId[]).filter(
  (k) => !['air', 'water'].includes(UNITS[k].domain) && UNITS[k].cat !== 'monk',
);
/** Bows, javelins and the archers on the back of a Siege Warden. */
const MAY: UnitId[] = ['archer', 'skirmisher', 'duneRunner', 'shadeAgent', 'siegeWarden'];

for (const kind of kinds) {
  test(`${kind} ${MAY.includes(kind) ? 'shoots at' : 'cannot touch'} a flyer that attacks it`, () => {
    const w = battle();
    const [x, z] = field(w);
    const wild = UNITS[kind].cat === 'animal';
    const strong = (u: Unit) => {
      u.hp = u.max = 5000;
      return u;
    };
    const on = [0, 1, 2].map((i) => strong(w.addUnit(kind, wild ? 0 : 1, x + i * 0.9, z)));
    const flyers = (['skyback', 'skylancer', 'skybomber'] as const).map((t, i) =>
      strong(w.addUnit(t, 2, x - 3, z + i - 1)),
    );
    // both sides are told to
    w.exec(2, ['smart', flyers.map((u) => u.id), on[0].x, on[0].z, on[0].id]);
    w.exec(1, ['smart', on.map((u) => u.id), x - 3, z, flyers[0].id]);
    run(w, 40);
    expect(on.some((u) => u.hp < u.max)).toBe(true);
    expect(flyers.some((u) => u.hp < u.max)).toBe(MAY.includes(kind));
  });
}

test('soldiers and towers leave a raptor alone until it hunts one of them', () => {
  const w = battle();
  const [x, z] = field(w);
  const raptor = w.addUnit('wildRaptor', 0, x, z);
  raptor.hp = raptor.max = 500;
  // beyond what it notices, within what they see
  const men = [0, 1, 2].map((i) => w.addUnit('archer', 1, x - 5.2, z + i * 0.5 - 0.5));
  const tower = w.addBuilding('tower', 1, Math.floor(x) + 5, Math.floor(z), true);
  const at = { x, z };
  const still = () => {
    raptor.x = at.x;
    raptor.z = at.z;
    raptor.wander = null;
    return raptor.foe || raptor.hp < raptor.max;
  };
  expect(run(w, 20, still)).toBe(false);
  expect(men.every((u) => !u.ord)).toBe(true);

  // it hunts someone else: still none of their business
  const other = w.addUnit('villager', 2, x + 0.5, z + 2);
  other.hp = other.max = 500;
  expect(run(w, 5, () => raptor.foe === other.id)).toBe(true);
  // they shoot at the enemy villager, who is kept from striking back, so nobody hurts the raptor
  other.cd = 9;
  run(w, 5, () => {
    other.cd = 9;
  });
  expect(other.hp).toBeLessThan(other.max);
  expect(raptor.hp).toBe(raptor.max);

  // now it is after one of theirs
  w.exec(2, ['destroy', [other.id]]);
  const own = w.addUnit('villager', 1, raptor.x + 1, raptor.z);
  own.hp = own.max = 500;
  expect(run(w, 15, () => raptor.hp < raptor.max)).toBe(true);
  expect(men.some((u) => u.ord?.t === 'attack' && u.ord.id === raptor.id) || tower.cd > 0).toBe(
    true,
  );
});

test('a raptor can still be attacked on purpose', () => {
  const w = battle();
  const [x, z] = field(w);
  const raptor = w.addUnit('wildRaptor', 0, x, z);
  const man = w.addUnit('archer', 1, x - 5.2, z);
  w.exec(1, ['smart', [man.id], x, z, raptor.id]);
  expect(run(w, 30, () => raptor.dead)).toBe(true);
});
