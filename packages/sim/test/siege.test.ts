// Many siege weapons on one target all get to shoot, and nobody is shut in or out by their own beasts.
import { describe, expect, test } from 'vitest';
import type { BuildingId, Unit, UnitId } from '../src/index.ts';
import { World } from '../src/index.ts';
import {
  crowd,
  idsOf,
  openField,
  overlaps,
  restless,
  run,
  send,
  toughen,
  X,
  Z,
} from './support/field.ts';

/** Sends a crowd at a building that never falls, and tells who struck it within a minute. */
function storm(type: UnitId, n: number, target: BuildingId) {
  const w = openField();
  const b = w.addBuilding(target, 2, Math.floor(X) + 9, Math.floor(Z) - 1, true);
  b.hp = b.max = 1e8;
  const us = crowd(w, type, n, X - 8, Z);
  toughen(us);
  w.exec(1, ['smart', idsOf(us), b.x, b.z, b.id]);
  const struck = new Set<Unit>();
  run(w, 60, () => {
    for (const u of us) {
      if (u.sw >= 0) {
        struck.add(u);
      }
    }
  });
  return { w, b, us, struck };
}

describe('everybody shoots', () => {
  test.each([
    ['spinethrower', 'barracks'],
    ['powderback', 'castle'],
    ['siegeWarden', 'castle'],
    ['archer', 'house'],
  ] as const)('%s at a %s', (type, target) => {
    for (const n of [4, 8, 14, 20]) {
      const { w, us, struck } = storm(type, n, target);
      expect(struck.size).toBe(n);
      expect(overlaps(us)).toBe(0);
      expect(restless(w, us, 10)).toBeLessThan(0.05);
    }
  });

  // these have to stand beside it: 4 and 8 fit, and as many more as there is room for
  test.each([
    ['breacher', 'castle', 12],
    ['breacher', 'barracks', 10],
    ['tyrantRider', 'barracks', 9],
  ] as const)('%s bites a %s from all sides, and the rest wait', (type, target, fit) => {
    for (const n of [4, 8, 14, 20]) {
      const { us, struck } = storm(type, n, target);
      expect(struck.size).toBeGreaterThanOrEqual(Math.min(n, fit));
      // nobody gives up
      expect(us.every((u) => u.ord?.t === 'attack')).toBe(true);
    }
  });

  test('who waits takes the place of one who falls', () => {
    const { w, us, struck } = storm('breacher', 18, 'barracks');
    const waiting = us.filter((u) => !struck.has(u));
    expect(waiting.length).toBeGreaterThan(3);
    for (const u of [...struck].slice(0, 3)) {
      w.kill(u);
    }
    let moved = 0;
    run(w, 40, () => {
      moved = Math.max(moved, waiting.filter((u) => u.sw >= 0).length);
    });
    expect(moved).toBeGreaterThanOrEqual(2);
  });

  test.each(['cannonGalleon', 'galley'] as const)('%s at a house on the shore', (type) => {
    const w = new World({
      map: 'isles',
      size: 96,
      seed: 3,
      start: 'tyrant',
      players: (['iron', 'sky'] as const).map((f) => ({
        name: f,
        faction: f,
        color: '#fff',
        ai: null,
      })),
    });
    w.units.length = 0;
    w.players[1].vis.fill(1);
    const sea = (x: number, z: number) => {
      let n = 0;
      for (let i = -6; i < 8; i++) {
        for (let j = -6; j < 8; j++) {
          n += w.nav.pass(x + i, z + j, 1, -1) ? 1 : 0;
        }
      }
      return n;
    };
    let at = [0, 0];
    let most = 0;
    for (let x = 6; x < 88; x++) {
      for (let z = 6; z < 88; z++) {
        if (w.nav.pass(x, z, 0, -1) && w.nav.pass(x + 1, z + 1, 0, -1) && sea(x, z) > most) {
          most = sea(x, z);
          at = [x, z];
        }
      }
    }
    const b = w.addBuilding('house', 2, at[0], at[1], true);
    b.hp = b.max = 1e8;
    const us: Unit[] = [];
    for (let r = 8; r < 40 && us.length < 14; r++) {
      for (let a = 0; a < 6.28 && us.length < 14; a += 0.1) {
        const x = b.x + Math.sin(a) * r;
        const z = b.z + Math.cos(a) * r;
        if (w.nav.pass(x, z, 1, -1) && us.every((u) => Math.hypot(u.x - x, u.z - z) > 2.4)) {
          us.push(w.addUnit(type, 1, x, z));
        }
      }
    }
    w.exec(1, ['smart', idsOf(us), b.x, b.z, b.id]);
    const struck = new Set<Unit>();
    run(w, 60, () => {
      for (const u of us) {
        if (u.sw >= 0) {
          struck.add(u);
        }
      }
    });
    expect(struck.size).toBe(14);
  });
});

/** Seconds until everybody is past x, or Infinity. */
function crossing(w: World, us: readonly Unit[], x: number, seconds = 60): number {
  let at = Infinity;
  let t = 0;
  run(w, seconds, () => {
    t += 0.05;
    if (at === Infinity && us.every((u) => u.x > x)) {
      at = t;
    }
  });
  return at;
}

const free = (type: UnitId, n: number): number => {
  const w = openField();
  const us = crowd(w, type, n, X - 10, Z);
  send(w, us, X + 10, Z, 'line');
  return crossing(w, us, X + 4);
};

/** A wall from north to south with a gate in the middle. */
function gate(w: World): void {
  for (let j = -20; j <= 20; j++) {
    if (Math.abs(j) > 1) {
      w.addBuilding('wall', 1, Math.floor(X), Math.floor(Z) + j, true);
    }
  }
  w.addBuilding('gate', 1, Math.floor(X), Math.floor(Z) - 1, true, 1);
}

const TROOPS: [UnitId, number][] = [
  ['militia', 20],
  ['flanker', 10],
  ['spinethrower', 4],
];

describe.each(TROOPS)('%s get past their own siege', (type, n) => {
  const alone = free(type, n);

  test.each([
    ['one row', 7, 'stand'],
    ['two rows', 14, 'stand'],
    ['two rows that shoot', 14, 'shoot'],
    ['two rows that come the other way', 14, 'come'],
  ] as const)('%s', (_, k, what) => {
    const w = openField();
    const beasts = crowd(w, 'spinethrower', k, what === 'come' ? X + 14 : X - 3, Z);
    send(w, beasts, X, Z, 'line');
    run(w, what === 'come' ? 0 : 20);
    if (what === 'shoot') {
      const b = w.addBuilding('barracks', 2, Math.floor(X) + 7, Math.floor(Z) + 9, true);
      b.hp = b.max = 1e8;
      w.exec(1, ['smart', idsOf(beasts), b.x, b.z, b.id]);
      run(w, 25);
    }
    if (what === 'come') {
      send(w, beasts, X - 14, Z, 'line');
    }
    const at = beasts.map((u) => [u.x, u.z]);
    const us = crowd(w, type, n, X - 10, Z);
    for (const u of us) {
      u.stance = 'passive';
    }
    send(w, us, X + 10, Z, 'line');
    expect(crossing(w, us, X + 4, 45)).toBeLessThan(alone + 2);
    if (what !== 'come') {
      // nobody shoved them
      expect(
        Math.max(...beasts.map((u, i) => Math.hypot(u.x - at[i][0], u.z - at[i][1]))),
      ).toBeLessThan(0.05);
    }
    run(w, 25);
    expect(overlaps(w.units)).toBe(0);
  });

  test('two of them in a gate', () => {
    const w = openField();
    gate(w);
    const beasts = [
      w.addUnit('spinethrower', 1, X, Z - 0.7),
      w.addUnit('spinethrower', 1, X, Z + 0.9),
    ];
    const us = crowd(w, type, n, X - 10, Z);
    send(w, us, X + 10, Z, 'line');
    expect(crossing(w, us, X + 4)).toBeLessThan(alone * 1.5);
    expect(Math.hypot(beasts[0].x - X, beasts[0].z - Z)).toBeLessThan(1);
    expect(restless(w, w.units, 5)).toBeLessThan(0.01);
  });
});

test('enemies in a gap still hold it', () => {
  const w = openField();
  for (let j = -20; j <= 20; j++) {
    if (Math.abs(j) > 1) {
      w.addBuilding('wall', 2, Math.floor(X), Math.floor(Z) + j, true);
    }
  }
  const guards = [-1.3, -0.78, -0.26, 0.26, 0.78, 1.3].flatMap((z) =>
    [0, 0.5].map((x) => w.addUnit('militia', 2, X + x, Z + z)),
  );
  const us = crowd(w, 'militia', 12, X - 8, Z);
  toughen([...guards, ...us]);
  for (const u of [...guards, ...us]) {
    u.stance = 'passive';
  }
  send(w, us, X + 10, Z, 'line');
  run(w, 25);
  expect(us.filter((u) => u.x > X + 1.5 && Math.abs(u.z - Z) < 20).length).toBe(0);
});

test('one after another, at the same point: each stands beside those before it', () => {
  const w = openField();
  const us: Unit[] = [];
  for (let i = 0; i < 20; i++) {
    const u = w.addUnit(i % 5 ? 'militia' : 'spinethrower', 1, X - 8, Z);
    us.push(u);
    send(w, [u], X, Z, 'line');
    run(w, 2);
  }
  run(w, 25);
  expect(us.filter((u) => u.ord)).toEqual([]);
  expect(overlaps(us)).toBe(0);
  expect(Math.max(...us.map((u) => Math.hypot(u.x - X, u.z - Z)))).toBeLessThan(6);
  expect(restless(w, us, 10)).toBeLessThan(0.01);
});
