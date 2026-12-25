// Soldiers fight on land and ships fight at sea: whom they go for by themselves, and whom a computer player sends.
import { describe, expect, test } from 'vitest';
import type { Unit, UnitId, World } from '../src/index.ts';
import { UNITS } from '../src/index.ts';
import { targetOf } from '../src/stand.ts';
import { shipWishes } from '../src/ai/fleet.ts';
import { rest } from '../src/ai/hands.ts';
import { DIFFICULTY } from '../src/data/rules.ts';
import { idsOf, openField, run, toughen, X, Z } from './support/field.ts';
import { coast } from './support/sea.ts';

const DEEP = 4;
/** The sea begins here and goes on to the east. */
const SHORE = Math.floor(X) + 3;

/** Open ground with the sea beside it. */
function beach(): World {
  const w = openField();
  for (let z = 0; z < w.N; z++) {
    for (let x = SHORE; x < w.N; x++) {
      if (Math.hypot(x - X, z - Z) < 25) {
        w.map.ter[z * w.N + x] = DEEP;
      }
    }
  }
  w.nav.change();
  w.nav.regions();
  return w;
}

const put = (w: World, type: UnitId, owner: number, x: number, z = Z): Unit =>
  w.addUnit(type, owner, x, z);

/** A ship nobody can sink, with no weapon to answer. */
function hulk(w: World, type: UnitId, owner: number, x: number, z = Z): Unit {
  const u = put(w, type, owner, x, z);
  u.stance = 'passive';
  toughen([u]);
  return u;
}

/** Everyone `u` aimed at in the next seconds, in turn. */
function aims(w: World, u: Unit, seconds: number, each?: () => void): number[] {
  const seen: number[] = [];
  run(w, seconds, () => {
    const id = targetOf(u);
    if (id && seen.at(-1) !== id) {
      seen.push(id);
    }
    each?.();
  });
  return seen;
}

describe('soldiers on land', () => {
  test.each(['militia', 'flanker'] as const)('%s leaves a ship at sea alone', (type) => {
    const w = beach();
    const u = put(w, type, 1, SHORE - 1);
    hulk(w, 'galley', 2, SHORE + 4);
    expect(aims(w, u, 10)).toEqual([]);
    expect(Math.hypot(u.x - (SHORE - 1), u.z - Z)).toBeLessThan(0.5);
  });

  test('swordsmen strike a ship that is moored a step away, and let it go when it sails', () => {
    const w = beach();
    const u = put(w, 'militia', 1, SHORE - 2);
    const ship = hulk(w, 'transport', 2, SHORE + 0.8);
    expect(aims(w, u, 5)).toEqual([ship.id]);
    expect(ship.hp).toBeLessThan(ship.max);
    w.exec(2, ['move', [ship.id], SHORE + 3.5, Z, 'move', 'line']);
    run(w, 5);
    expect(targetOf(u)).toBe(0);
    expect(u.ord).toBeNull();
  });

  test('an army that marches along the shore passes a ship and turns to the enemy on land', () => {
    const w = beach();
    const u = put(w, 'militia', 1, SHORE - 1, Z - 14);
    hulk(w, 'galley', 2, SHORE + 3, Z - 6);
    const foe = hulk(w, 'militia', 2, SHORE - 2, Z + 8);
    w.exec(1, ['move', [u.id], SHORE - 1, Z + 14, 'amove', 'line']);
    expect(aims(w, u, 30)).toEqual([foe.id]);
  });

  test.each(['militia', 'villager', 'shaman'] as const)(
    '%s walks out of the range of a ship it cannot strike',
    (type) => {
      const w = beach();
      const u = put(w, type, 1, SHORE - 1);
      toughen([u]);
      const ship = put(w, 'galley', 2, SHORE + 3);
      ship.stance = 'stand';
      run(w, 15);
      expect(u.hp).toBeLessThan(u.max);
      expect(Math.hypot(u.x - ship.x, u.z - ship.z)).toBeGreaterThan(w.S(ship).range);
      const { hp } = u;
      run(w, 5);
      expect(u.hp).toBe(hp);
    },
  );

  test('who has to hold a place stays under fire, and who marches goes on', () => {
    const w = beach();
    const guard = put(w, 'militia', 1, SHORE - 1);
    guard.stance = 'stand';
    const walker = put(w, 'militia', 1, SHORE - 1, Z - 12);
    toughen([guard, walker]);
    const ship = put(w, 'galley', 2, SHORE + 3);
    ship.stance = 'stand';
    w.exec(1, ['move', [walker.id], SHORE - 1, Z + 12, 'amove', 'line']);
    run(w, 35);
    expect(Math.hypot(guard.x - (SHORE - 1), guard.z - Z)).toBeLessThan(0.6);
    expect(Math.hypot(walker.x - (SHORE - 1), walker.z - Z - 12)).toBeLessThan(1);
  });

  test('archers shoot at a ship in range, but not while there is a fight on land', () => {
    const w = beach();
    const u = put(w, 'archer', 1, SHORE - 1);
    const ship = hulk(w, 'galley', 2, SHORE + 3);
    expect(aims(w, u, 4)).toEqual([ship.id]);
    const foe = hulk(w, 'militia', 2, SHORE - 6, Z + 1);
    run(w, 2);
    expect(targetOf(u)).toBe(foe.id);
    expect(aims(w, u, 5)).toEqual([foe.id]);
  });

  test('archers do not run along the shore after a ship', () => {
    const w = beach();
    const u = put(w, 'archer', 1, SHORE - 1);
    const ship = hulk(w, 'galley', 2, SHORE + 3);
    run(w, 2);
    w.exec(2, ['move', [ship.id], SHORE + 5, Z + 20, 'move', 'line']);
    let far = 0;
    run(w, 18, () => {
      far = Math.max(far, Math.hypot(u.x - SHORE + 1, u.z - Z));
    });
    expect(far).toBeLessThan(8);
    expect(targetOf(u)).toBe(0);
  });

  test('an order counts as it was given', () => {
    const w = beach();
    const u = put(w, 'militia', 1, SHORE - 5);
    const ship = hulk(w, 'galley', 2, SHORE + 4);
    hulk(w, 'militia', 2, SHORE - 7);
    w.exec(1, ['smart', [u.id], ship.x, ship.z, ship.id]);
    run(w, 1);
    expect(u.ord).toMatchObject({ t: 'attack', id: ship.id });
    run(w, 1);
    expect(targetOf(u)).toBe(ship.id);
  });
});

describe('warships', () => {
  test('look for warships first, then swimmers, then boats, soldiers, docks and houses', () => {
    const w = beach();
    const u = put(w, 'galley', 1, SHORE + 3);
    toughen([u]);
    const house = w.addBuilding('house', 2, SHORE - 2, Math.floor(Z) + 3, true);
    house.hp = house.max = 1e6;
    const dock = w.addBuilding('dock', 2, SHORE, Math.floor(Z) + 5, true);
    dock.hp = dock.max = 1e6;
    const soldier = hulk(w, 'militia', 2, SHORE - 1);
    const boat = hulk(w, 'fishingShip', 2, SHORE + 7);
    const swimmer = hulk(w, 'marshRanger', 2, SHORE + 7, Z + 2);
    const warship = hulk(w, 'galley', 2, SHORE + 9, Z - 3);
    const order = [warship, swimmer, boat, soldier, dock];
    for (const next of order) {
      run(w, 2);
      expect(targetOf(u)).toBe(next.id);
      w.exec(2, ['destroy', [next.id]]);
    }
    run(w, 2);
    expect(targetOf(u)).toBe(house.id);
  });

  test.each(['galley', 'tideRider'] as const)(
    'a %s leaves a house for a warship that comes',
    (type) => {
      const w = beach();
      const u = put(w, type, 1, SHORE + 1);
      const house = w.addBuilding('house', 2, SHORE - 2, Math.floor(Z), true);
      house.hp = house.max = 1e6;
      w.exec(1, ['move', [u.id], SHORE + 1, Z, 'amove', 'line']);
      run(w, 3);
      expect(targetOf(u)).toBe(house.id);
      const foe = hulk(w, 'galley', 2, SHORE + 6);
      run(w, 1);
      expect(targetOf(u)).toBe(foe.id);
    },
  );

  test('a house stays the target when a player says so', () => {
    const w = beach();
    const u = put(w, 'galley', 1, SHORE + 2);
    const house = w.addBuilding('house', 2, SHORE - 2, Math.floor(Z), true);
    house.hp = house.max = 1e6;
    hulk(w, 'galley', 2, SHORE + 6);
    w.exec(1, ['smart', [u.id], house.x, house.z, house.id]);
    expect(aims(w, u, 8)).toEqual([house.id]);
  });

  test('the cannon galleon goes on shelling the shore beside a fight at sea', () => {
    const w = beach();
    const u = put(w, 'cannonGalleon', 1, SHORE + 5);
    const house = w.addBuilding('house', 2, SHORE - 2, Math.floor(Z), true);
    house.hp = house.max = 1e6;
    hulk(w, 'galley', 2, SHORE + 15);
    expect(aims(w, u, 8)).toEqual([house.id]);
  });

  test('do not look for soldiers their weapons cannot reach from the water', () => {
    const w = beach();
    const u = put(w, 'galley', 1, SHORE + 1);
    hulk(w, 'militia', 2, SHORE - 7);
    expect(aims(w, u, 6)).toEqual([]);
  });
});

test('swimmers fight whoever is closest, on land and at sea', () => {
  for (const [ship, soldier] of [
    [4, 6],
    [6, 4],
  ]) {
    const w = beach();
    const u = put(w, 'riverReaper', 1, SHORE);
    const s = hulk(w, 'fishingShip', 2, SHORE + ship);
    const m = hulk(w, 'archer', 2, SHORE - soldier);
    run(w, 1);
    expect(targetOf(u)).toBe(ship < soldier ? s.id : m.id);
  }
});

describe('a computer player whose dock is shelled', () => {
  const raided = (own: UnitId, n: number, ships = 0) => {
    const c = coast();
    const tc = c.w.blds.find((b) => b.owner === 1 && b.type === 'tc');
    const at = c.w.nav.nearest(tc?.x ?? 0, (tc?.z ?? 0) + 4, 0) ?? [0, 0];
    const us = Array.from({ length: n }, (_, i) =>
      c.w.addUnit(own, 1, at[0] + (i % 4) * 0.5, at[1] + Math.floor(i / 4) * 0.5),
    );
    const fleet = ships ? c.ships('galley', 1, ships, 5) : [];
    const [raider] = c.ships('galley', 2, 1, 5);
    toughen([raider, ...us]);
    c.dock.hp = c.dock.max = 1e6;
    c.w.exec(2, ['smart', [raider.id], c.dock.x, c.dock.z, c.dock.id]);
    return { c, us, fleet, raider };
  };

  test('keeps its swordsmen in the town', () => {
    const { c, us } = raided('militia', 12);
    let threat = false;
    let sent = 0;
    run(c.w, 40, () => {
      threat ||= !!c.w.players[1].ai?.threat;
      sent = Math.max(sent, us.filter((u) => u.ord?.t === 'amove').length);
    });
    expect(threat).toBe(true);
    expect(sent).toBe(0);
  });

  test('sends its archers to the shore', () => {
    const { c, us, raider } = raided('archer', 12);
    run(c.w, 40);
    expect(us.filter((u) => targetOf(u) === raider.id).length).toBeGreaterThan(5);
    expect(raider.hp).toBeLessThan(raider.max);
  });

  test('sends its fleet', () => {
    const { c, fleet, raider } = raided('militia', 1, 4);
    let most = 0;
    run(c.w, 25, () => {
      most = Math.max(most, fleet.filter((u) => targetOf(u) === raider.id).length);
    });
    // one of them may be out as a scout
    expect(most).toBeGreaterThanOrEqual(3);
  });

  test('wants ships, when it has none', () => {
    const { c } = raided('militia', 1);
    const [, p] = c.w.players;
    p.age = 1;
    run(c.w, 15);
    expect(p.ai?.fleet?.foes).toMatchObject({ galley: 1 });
    if (!p.ai) {
      throw new Error('not a computer');
    }
    const units = c.w.units.filter((u) => u.owner === 1 && !u.dead);
    const wishes = shipWishes({
      world: c.w,
      p,
      ai: p.ai,
      D: DIFFICULTY.hard,
      hands: rest(c.w, p.ai, DIFFICULTY.hard),
      units,
      blds: [],
      done: [],
      building: [],
      villagers: [],
      abroad: [],
      fishers: [],
      home: p.ai.home,
      tc: undefined,
      threat: null,
      saving: false,
      reserved: {},
      noLand: true,
      naval: true,
    });
    expect(units.filter((u) => UNITS[u.type].domain === 'water')).toEqual([]);
    expect(wishes.length).toBeGreaterThan(0);
  });
});

test('a landing is a matter for the whole army', () => {
  const c = coast();
  const tc = c.w.blds.find((b) => b.owner === 1 && b.type === 'tc');
  const at = c.w.nav.nearest(tc?.x ?? 0, (tc?.z ?? 0) + 4, 0) ?? [0, 0];
  const us = Array.from({ length: 10 }, (_, i) =>
    c.w.addUnit('militia', 1, at[0] + (i % 5) * 0.5, at[1]),
  );
  const land = c.w.nav.compAt(at[0], at[1], 0);
  const beachhead = c.w.nav.nearest(c.dock.x, c.dock.z, 0, land) ?? [0, 0];
  const [ship] = c.ships('galley', 2, 1, 5);
  const foes = [0, 1, 2].map((i) =>
    c.w.addUnit('militia', 2, beachhead[0], beachhead[1] + i * 0.3),
  );
  toughen([ship, ...foes]);
  c.w.exec(2, ['smart', idsOf(foes), c.dock.x, c.dock.z, c.dock.id]);
  let most = 0;
  run(c.w, 40, () => {
    most = Math.max(most, us.filter((u) => foes.some((f) => f.id === targetOf(u))).length);
  });
  expect(most).toBeGreaterThan(5);
});
