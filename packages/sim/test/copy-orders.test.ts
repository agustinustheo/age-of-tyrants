// An exact copy of a battle: whoever goes on from it plays the very same battle as the one it was taken from.
import { expect, test } from 'vitest';
import { readCopy, World } from '../src/index.ts';
import { battle, steps, viaText } from './support/copies.ts';

test.each(['small', 'standard'] as const)('orders of a person do the same in both, %s', (size) => {
  const w = new World(battle('river', 9, 3, 1, size));
  let c = viaText(w);
  let s = 5;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const mine = w.units.filter((u) => u.owner === 1 && !u.dead).map((u) => u.id);
    const own = w.blds.filter((b) => b.owner === 1);
    const some = mine.filter(() => R() < 0.4);
    const at = [R() * w.N, R() * w.N] as const;
    const to = w.ress[(R() * w.ress.length) | 0];
    const orders = [
      ['train', own.map((b) => b.id), 'villager', 2],
      ['move', some, ...at, 'move', 'line', R() < 0.3],
      ['smart', some, to.x, to.z, to.id, 'line', R() < 0.3],
      ['move', some, ...at, 'patrol', 'wedge', false],
      ['steady', 'balanced'],
      ['bell'],
      ['stop', some],
      ['destroy', mine.length > 12 ? some.slice(0, 1) : []],
    ];
    const order = orders[(R() * orders.length) | 0];
    for (const x of [w, c]) {
      x.execUntrusted(1, order);
    }
    // also with orders given and not yet carried out
    if (i % 25 === 0) {
      c = viaText(w);
    }
    const n = (R() * 60) | 0;
    steps(w, n);
    steps(c, n);
    expect(c.sum(), `order ${i} ${JSON.stringify(order)}`).toBe(w.sum());
  }
});

test('what is no copy of this battle is refused', () => {
  const w = new World(battle('plains', 6, 2));
  steps(w, 300);
  const good = () => JSON.parse(JSON.stringify(w.copy()));
  expect(readCopy(good(), w)).not.toBeNull();
  const bad: ((c: ReturnType<typeof good>) => unknown)[] = [
    () => null,
    () => 'x',
    () => w.save(),
    (c) => ({ ...c, more: 1 }),
    (c) => ({ ...c, players: c.players.slice(1) }),
    (c) => ({ ...c, cfg: { ...c.cfg, size: 60 } }),
    (c) => ({ ...c, units: [{ ...c.units[0], type: '<img src=x onerror=alert(1)>' }] }),
    (c) => ({ ...c, more: { ...c.more, vis: [[], [], [0, 5]] } }),
    (c) => ({ ...c, more: { ...c.more, paths: [[1, [[null, 2]]]] } }),
    (c) => ({ ...c, more: { ...c.more, names: [[1, 2]] } }),
    (c) => ({ ...c, more: { ...c.more, old: { comp: [[1, 2]], changed: true, opened: [] } } }),
    (c) => ({ ...c, more: { ...c.more, fields: [{ goal: 1, steps: '9' }] } }),
  ];
  for (const f of bad) {
    expect(readCopy(f(good()), w), String(f)).toBeNull();
  }
  expect(readCopy(good(), new World(battle('plains', 6, 3)))).toBeNull();
});
