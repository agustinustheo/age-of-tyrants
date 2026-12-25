// Every formation does what its text says, standing and on the march.
import { describe, expect, test } from 'vitest';
import type { FormationId, Unit, UnitId } from '../src/index.ts';
import { UNITS } from '../src/index.ts';
import type { World } from '../src/index.ts';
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

type Blaster = [type: UnitId, upgraded: boolean];
const BLASTERS: Blaster[] = [
  ['skybomber', false],
  ['skybomber', true],
  ['spinethrower', false],
  ['powderback', false],
  ['stormQuetzal', false],
];
const TRIES = 6;

/** Sends one blast at somebody in the middle of a group and counts whom it hurts, a few times. */
function blast(
  form: FormationId,
  n: number,
  [type, upgraded]: Blaster,
  o: { seconds: number; unit?: UnitId },
): { mean: number; most: number } {
  const hits: number[] = [];
  for (let k = 0; k < TRIES; k++) {
    const w = openField();
    if (upgraded) {
      w.players[2].us[type].splash = (UNITS[type].splash ?? 0) + 0.5;
    }
    const us = crowd(w, o.unit ?? 'archer', n, X - 16, Z);
    toughen(us);
    for (const u of us) {
      u.stance = 'passive';
    }
    send(w, us, X + 14, Z, form);
    run(w, o.seconds + k);
    const cx = us.reduce((s, u) => s + u.x, 0) / n;
    const cz = us.reduce((s, u) => s + u.z, 0) / n;
    const far = (u: Unit) => Math.hypot(u.x - cx, u.z - cz);
    const t = [...us].sort((a, b) => far(a) - far(b))[k];
    const b = w.addUnit(type, 2, t.x, t.z + (UNITS[type].domain === 'air' ? 2 : 5));
    toughen([b]);
    w.exec(2, ['smart', [b.id], t.x, t.z, t.id]);
    const whole = us[0].max;
    for (let i = 0; i < 400 && us.every((u) => u.hp === whole); i++) {
      w.step();
    }
    hits.push(us.filter((u) => u.hp < whole).length);
  }
  return { mean: hits.reduce((a, b) => a + b, 0) / TRIES, most: Math.max(...hits) };
}

describe('spread', () => {
  test.each(BLASTERS)(
    'standing, a blast of a %s (upgraded: %s) hits hardly anyone else',
    (...b) => {
      for (const n of [12, 30, 60]) {
        const { mean, most } = blast('stagger', n, b, { seconds: 42 });
        expect(mean).toBeGreaterThanOrEqual(1);
        expect(mean).toBeLessThanOrEqual(1.5);
        expect(most).toBeLessThanOrEqual(2);
      }
    },
  );

  test.each(BLASTERS)('on the march, a blast of a %s (upgraded: %s) hits few', (...b) => {
    for (const n of [12, 30]) {
      const { mean, most } = blast('stagger', n, b, { seconds: 16 });
      expect(mean).toBeLessThanOrEqual(2);
      expect(most).toBeLessThanOrEqual(3);
    }
  });

  test.each(['flanker', 'tyrantRider', 'spinethrower'] as const)('it holds for %s too', (unit) => {
    const { most } = blast('stagger', 12, ['skybomber', false], { seconds: 60, unit });
    expect(most).toBeLessThanOrEqual(2);
  });

  test('in a line the same bomb hits a crowd', () => {
    const { mean } = blast('line', 30, ['skybomber', false], { seconds: 42 });
    expect(mean).toBeGreaterThan(8);
  });

  test('ninety archers still fit on a screen or two', () => {
    const w = openField();
    const us = crowd(w, 'archer', 90, X - 12, Z);
    send(w, us, X + 12, Z, 'stagger');
    run(w, 45);
    const zs = us.map((u) => u.z);
    const xs = us.map((u) => u.x);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(33);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(18);
  });

  test('in a forest everybody finds a place of their own', () => {
    const w = openField();
    for (let i = 0; i < 160; i++) {
      const x = Math.floor(X + 2 + ((i * 7) % 20));
      const z = Math.floor(Z - 10 + ((i * 13) % 21));
      if (w.nav.pass(x, z, 0, -1) && (x * 3 + z * 5) % 4 === 0) {
        w.addRes('tree', x, z, 100);
      }
    }
    w.nav.regions();
    const us = crowd(w, 'archer', 30, X - 12, Z);
    send(w, us, X + 11, Z, 'stagger');
    run(w, 60);
    const near = us.map((u) =>
      Math.min(...us.filter((v) => v !== u).map((v) => Math.hypot(u.x - v.x, u.z - v.z))),
    );
    expect(Math.min(...near)).toBeGreaterThan(1.2);
    expect(us.filter((u) => u.ord)).toEqual([]);
  });
});

/** How far each unit is to the front of the middle, and to the right, for a group that went along x. */
const places = (us: readonly Unit[]) => {
  const middle = (l: number[]) => (Math.min(...l) + Math.max(...l)) / 2;
  const x = middle(us.map((u) => u.x));
  const z = middle(us.map((u) => u.z));
  return us.map((u) => ({ u, ahead: u.x - x, aside: u.z - z }));
};

function army(w: World): Unit[] {
  const us = [
    ...crowd(w, 'spinethrower', 3, X - 10, Z),
    ...crowd(w, 'archer', 10, X - 14, Z),
    ...crowd(w, 'militia', 16, X - 17, Z),
  ];
  for (const u of us) {
    u.stance = 'passive';
  }
  return us;
}

for (const [when, seconds] of [
  ['when it arrives', 60],
  ['on the march', 32],
] as const) {
  test(`line: fighters in front, archers behind them, siege at the rear, ${when}`, () => {
    const w = openField();
    const us = army(w);
    send(w, us, X + 14, Z, 'line');
    run(w, seconds);
    const at = places(us);
    const of = (t: UnitId) => at.filter((p) => p.u.type === t).map((p) => p.ahead);
    expect(Math.min(...of('militia'))).toBeGreaterThan(Math.max(...of('archer')));
    expect(Math.min(...of('archer'))).toBeGreaterThan(Math.max(...of('spinethrower')));
  });

  test(`box: fighters outside, archers and siege inside, ${when}`, () => {
    const w = openField();
    const us = army(w);
    send(w, us, X + 14, Z, 'box');
    run(w, seconds);
    const ring = (p: { ahead: number; aside: number }) =>
      Math.max(Math.abs(p.ahead), Math.abs(p.aside));
    const at = places(us);
    const mean = (f: (u: Unit) => boolean) => {
      const l = at.filter((p) => f(p.u)).map(ring);
      return l.reduce((a, b) => a + b, 0) / l.length;
    };
    expect(mean((u) => u.type === 'militia')).toBeGreaterThan(
      mean((u) => u.type === 'spinethrower') * 1.6,
    );
  });

  test(`flank: two wings with a wide gap, each with every kind of unit, ${when}`, () => {
    const w = openField();
    const us = army(w);
    send(w, us, X + 14, Z, 'flank');
    run(w, seconds);
    const at = places(us);
    const left = at.filter((p) => p.aside < 0);
    const right = at.filter((p) => p.aside > 0);
    const gap = Math.min(...right.map((p) => p.aside)) - Math.max(...left.map((p) => p.aside));
    expect(gap).toBeGreaterThan(5);
    for (const wing of [left, right]) {
      expect(new Set(wing.map((p) => p.u.type)).size).toBe(3);
    }
  });
}

test.each(['line', 'box', 'stagger', 'flank'] as const)(
  '%s: everybody arrives, stands beside the others and stays there',
  (form) => {
    const w = openField();
    const us = army(w);
    send(w, us, X + 12, Z, form);
    run(w, 65);
    expect(us.filter((u) => u.ord)).toEqual([]);
    expect(overlaps(us)).toBe(0);
    expect(restless(w, us, 15)).toBeLessThan(0.01);
  },
);

test('a queue of points is walked in formation, at the pace of the slowest', () => {
  const w = openField();
  const us = [...crowd(w, 'flanker', 6, X - 12, Z), ...crowd(w, 'militia', 12, X - 14, Z)];
  send(w, us, X, Z, 'line');
  w.exec(1, ['move', idsOf(us), X, Z - 14, 'move', 'line', true]);
  run(w, 24);
  const xs = us.map((u) => u.x);
  const zs = us.map((u) => u.z);
  expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(7);
  expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(5);
});

test('a battle saved on the march goes on as it would have', () => {
  const play = (save: boolean) => {
    const w = openField();
    const us = army(w);
    send(w, us, X + 14, Z, 'stagger');
    run(w, 9);
    if (save) {
      w.reload(JSON.parse(JSON.stringify(w.save())));
    }
    run(w, 60);
    return w.units.map((u) => ({ x: u.x, z: u.z }));
  };
  const as = play(false);
  // the paths are not saved, so nobody stands on the very same spot
  play(true).forEach((p, i) => {
    expect(Math.hypot(p.x - as[i].x, p.z - as[i].z)).toBeLessThan(0.2);
  });
});
