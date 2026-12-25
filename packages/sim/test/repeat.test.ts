// Buildings that keep training.
import { expect, test } from 'vitest';
import type { GameEvent } from '../src/index.ts';
import { landFor, World } from '../src/index.ts';

const mk = (): World =>
  new World({
    map: 'plains',
    ...landFor('standard', 1),
    seed: 8,
    popCap: 60,
    players: ['iron' as const, 'jade' as const].map((f) => ({
      name: f,
      faction: f,
      color: '#fff',
      ai: null,
    })),
  });
const run = (w: World, s: number): GameEvent[] => {
  const out: GameEvent[] = [];
  for (let i = 0; i < s * 20; i++) {
    w.step();
    out.push(...w.ev);
    w.ev.length = 0;
  }
  return out;
};
const build = (w: World, type: 'tc' | 'house' | 'barracks' | 'stable', x = 0, z = 0) => {
  const T = w.blds.find((b) => b.owner === 1 && b.type === 'tc');
  if (!T) {
    throw new Error('no town');
  }
  if (type === 'tc') {
    return T;
  }
  for (const r of w.ress.filter((e) => Math.hypot(e.x - T.x - x, e.z - T.z - z) < 4)) {
    w.removeRes(r);
  }
  return w.addBuilding(type, 1, T.tx + x, T.tz + z, true);
};
const count = (w: World, type: string) =>
  w.units.filter((u) => u.owner === 1 && u.type === type).length;
const trained = (es: readonly GameEvent[]) => es.filter((e) => e.t === 'trained' && e.p === 1);
const isLoud = (e: GameEvent) => e.t === 'refused' || e.t === 'housed';

test('it trains one after the other, waits quietly, and stops', () => {
  const w = mk();
  const T = build(w, 'tc');
  build(w, 'house', 8, 0);
  build(w, 'house', 8, 4);
  w.players[1].res.f = 110;
  run(w, 1);
  expect(w.exec(1, ['repeat', [T.id], 'villager', true])).toBeNull();
  run(w, 1);
  expect(T.q).toHaveLength(1); // one at a time, so it does not hoard
  expect(w.players[1].res.f).toBe(60);
  const poor = run(w, 80);
  expect(trained(poor)).toHaveLength(2);
  expect(poor.some(isLoud)).toBe(false);
  w.players[1].res.f = 500;
  run(w, 22);
  expect(count(w, 'villager')).toBe(7);
  w.exec(1, ['repeat', [T.id], 'villager', false]);
  run(w, 45);
  expect(count(w, 'villager')).toBe(8); // the one that was begun
  expect(T.q).toHaveLength(0);
});

test('without room it waits quietly, and says once that houses are missing', () => {
  const w = mk();
  const T = build(w, 'tc');
  w.players[1].res.f = 5000;
  w.exec(1, ['repeat', [T.id], 'villager', true]);
  const news = run(w, 200);
  expect(w.players[1].pop).toBe(w.players[1].cap);
  expect(T.q).toHaveLength(0);
  expect(news.some(isLoud)).toBe(false);
  expect(news.filter((e) => e.t === 'hint' && e.what === 'houses')).toHaveLength(1);
  build(w, 'house', 8, 0);
  run(w, 25);
  expect(w.players[1].pop).toBeGreaterThan(5);
  expect(T.q).toHaveLength(1);
});

test('several buildings share, use their flags, and what the player orders comes first', () => {
  const w = mk();
  const a = build(w, 'barracks', 8, 0);
  const b = build(w, 'barracks', 8, 6);
  for (let i = 0; i < 3; i++) {
    build(w, 'house', -5, i * 3);
  }
  Object.assign(w.players[1].res, { f: 3000, g: 3000 });
  run(w, 1);
  const T = build(w, 'tc');
  w.exec(1, ['rally', [a.id, b.id], T.x, T.z + 9, 0]);
  w.exec(1, ['repeat', [a.id, b.id], 'militia', true]);
  run(w, 1);
  expect(a.q).toHaveLength(1);
  expect(b.q).toHaveLength(1);
  w.exec(1, ['train', [a.id], 'militia', 2]);
  expect(a.q).toHaveLength(3);
  run(w, 45);
  const men = w.units.filter((u) => u.owner === 1 && u.type === 'militia');
  expect(men.length).toBeGreaterThan(3);
  expect(Math.hypot(men[0].x - T.x, men[0].z - T.z - 9)).toBeLessThan(3);
});

test('cheap units do not starve the dear ones', () => {
  const w = mk();
  const p = w.players[1];
  w.exec(1, ['repeat', [build(w, 'tc').id], 'villager', true]);
  const s = build(w, 'stable', 8, 0);
  for (let i = 0; i < 4; i++) {
    build(w, 'house', -5, i * 3);
  }
  p.res.f = 0;
  w.exec(1, ['repeat', [s.id], 'flanker', true]);
  for (let i = 0; i < 40; i++) {
    p.res.f += 12;
    run(w, 5);
  }
  expect(count(w, 'flanker')).toBeGreaterThan(2);
  expect(count(w, 'villager')).toBeGreaterThan(5);
});

test('who saves for the next age keeps its price', () => {
  const w = mk();
  const p = w.players[1];
  const T = build(w, 'tc');
  run(w, 1);
  expect(w.exec(1, ['save', true])).toBe('Needs two buildings of the current age');
  build(w, 'house', 8, 0);
  build(w, 'barracks', 8, 6);
  run(w, 1);
  p.res.f = 400;
  w.exec(1, ['repeat', [T.id], 'villager', true]);
  expect(w.exec(1, ['save', true])).toBeNull();
  run(w, 30);
  expect(p.res.f).toBe(400);
  p.res.f = 540;
  const news = run(w, 30);
  expect(p.res.f).toBe(540);
  expect(news.filter((e) => e.t === 'hint' && e.what === 'ready')).toHaveLength(1);
  p.res.f = 560;
  run(w, 1);
  expect(p.res.f).toBe(510); // what is left over may go
  expect(w.exec(1, ['research', T.id, 'age1'])).toBeNull();
  expect(p.plan?.save).toBeUndefined();
  p.res.f = 100;
  run(w, 110);
  expect(p.age).toBe(1);
  run(w, 30);
  expect(count(w, 'villager')).toBeGreaterThan(5);
});
