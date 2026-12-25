// The largest land: something to find everywhere, places for more towns, and long marches that take no longer to think
// about than short ones.
import { expect, test } from 'vitest';
import {
  FACTIONS,
  generateMap,
  landFor,
  MAPS,
  World,
  type FactionId,
  type MapId,
  type MapSizeId,
  type Spot,
  type Thing,
} from '../src/index.ts';

const KINDS = Object.keys(MAPS) as MapId[];
const make = (kind: MapId, size: MapSizeId, foes: number, seed: number) => {
  const l = landFor(size, foes);
  return generateMap(kind, l.size, foes + 1, seed, l.land);
};
const off = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

test.each(KINDS)('%s: nobody walks for long without coming to something', (kind) => {
  for (const size of ['standard', 'large'] as const) {
    for (const foes of [1, 3, 5]) {
      for (const seed of [3, 4711]) {
        const m = make(kind, size, foes, seed);
        const finds = [...m.starts, ...m.things.filter((t) => t.t !== 'tree')];
        let land = 0;
        let empty = 0;
        for (let z = 6; z < m.N - 6; z += 3) {
          for (let x = 6; x < m.N - 6; x += 3) {
            // shallows and the ground under trees do not count
            if (m.ter[z * m.N + x] < 3) {
              land++;
              empty += finds.some((t) => off(t, { x, z }) < 20) ? 0 : 1;
            }
          }
        }
        expect(empty / land, `${kind} ${size} ${foes + 1} players seed ${seed}`).toBeLessThan(0.03);
      }
    }
  }
});

test.each(KINDS)('%s: everyone has places for more towns', (kind) => {
  for (const size of ['standard', 'large'] as const) {
    for (const foes of [1, 2, 3, 5]) {
      const m = make(kind, size, foes, 7);
      const of = (t: Thing['t']) => m.things.filter((k) => k.t === t);
      const stone = of('stone');
      m.starts.forEach((home, p) => {
        const near = of('gold').filter(
          (g) =>
            off(g, home) > 20 &&
            m.starts.every((s) => off(g, s) >= off(g, home)) &&
            stone.some((s) => off(s, g) < 18),
        );
        // two that lie apart
        const places: Thing[] = [];
        for (const g of near) {
          if (places.every((q) => off(q, g) > 12)) {
            places.push(g);
          }
        }
        expect(
          places.length,
          `${kind} ${size} player ${p + 1} of ${foes + 1}`,
          // on an island there is room for one, and the others are across the water
        ).toBeGreaterThanOrEqual(kind === 'isles' ? 1 : 2);
      });
    }
  }
});

const battle = (kind: MapId, foes = 1, ai: 'hard' | null = null): World =>
  new World({
    map: kind,
    ...landFor('large', foes),
    seed: 5,
    popCap: 150,
    start: 'standard',
    players: Array.from({ length: foes + 1 }, (_, i) => ({
      name: `P${i}`,
      faction: 'iron' as const,
      color: '#fff',
      ai,
    })),
  });

/** Soldiers beside the home of player 1, sent to the home of player 2 at the other end of the map. */
function march(w: World, n: number): { ids: number[]; to: Spot } {
  const [from, to] = w.map.starts;
  const spot = w.nav.nearest(from.x, from.z + 8, 0) ?? [from.x, from.z + 8];
  const ids = Array.from({ length: n }, () => w.addUnit('flanker', 1, spot[0], spot[1]).id);
  // nobody fights: this is about the way
  for (const u of w.units.filter((u) => u.owner === 2 || !u.owner)) {
    w.kill(u);
  }
  w.step();
  const goal = w.nav.nearest(to.x, to.z + 8, 0, w.nav.compAt(spot[0], spot[1], 0)) ?? spot;
  expect(w.exec(1, ['move', ids, goal[0], goal[1], 'move', 'line', false])).toBeNull();
  return { ids, to: goal };
}

test.each<MapId>(['fjord', 'river', 'dunes'])(
  '%s: forty soldiers cross the whole map, and no tick has to look for all their ways',
  (kind) => {
    const w = battle(kind);
    const { ids, to } = march(w, 40);
    let most = 0;
    let first = 0;
    let last = 0;
    for (let i = 0; i < 20 * 260 && !last; i++) {
      w.step();
      w.ev.length = 0;
      most = Math.max(most, 7000 - w.budget);
      const there = ids.filter((id) => {
        const u = w.units.find((u) => u.id === id);
        return u && Math.hypot(u.x - to[0], u.z - to[1]) < 14;
      }).length;
      first ||= there ? w.time : 0;
      last = there === ids.length ? w.time : 0;
    }
    expect(last, 'all arrive').toBeGreaterThan(0);
    expect(last - first, 'together').toBeLessThan(25);
    // one search may begin with the last of what a tick has
    expect(most, 'tiles looked at in one tick').toBeLessThan(13_000);
  },
);

test('someone who loads the battle in the middle of a march stays in step with someone who starts again from it', () => {
  const a = battle('fjord', 1, 'hard');
  march(a, 30);
  for (let i = 0; i < 300; i++) {
    a.step();
  }
  const text = JSON.stringify(a.save());
  a.reload(JSON.parse(text));
  const b = battle('fjord', 1, 'hard');
  for (let i = 0; i < 40; i++) {
    b.step();
  }
  b.reload(JSON.parse(text));
  for (let i = 0; i < 1500; i++) {
    a.step();
    b.step();
    if (i % 50 === 0) {
      expect(b.sum(), `tick ${i}`).toBe(a.sum());
    }
  }
});

test('after an hour in which nobody won, a computer player builds a Wonder', () => {
  const wonders = (time: number): number => {
    const w = battle('isles', 1, 'hard');
    const p = w.players[1];
    p.age = 3;
    p.res = { f: 2000, w: 1500, g: 1500, s: 1500 };
    w.time = time;
    for (let i = 0; i < 100; i++) {
      w.step();
    }
    return w.blds.filter((b) => b.owner === 1 && b.type === 'wonder').length;
  };
  expect(wonders(3700)).toBe(1);
  expect(wonders(1700)).toBe(0);
});

test('computer players spread their attacks instead of all marching on the first one', () => {
  for (const kind of ['plains', 'dunes'] as const) {
    const players = [0, 1, 2, 3].map(() => ({
      name: 'x',
      faction: Object.keys(FACTIONS)[0] as FactionId,
      color: '#fff',
      ai: 'hard' as const,
    }));
    const w = new World({
      map: kind,
      ...landFor('standard', 3),
      seed: 3,
      popCap: 150,
      start: 'standard',
      players,
    });
    for (let i = 0; i < 1200; i++) {
      w.step();
    }
    const foes = w.players.slice(1).map((p) => p.ai?.foe);
    expect(new Set(foes).size, `${kind} ${foes.join()}`).toBeGreaterThan(2);
  }
});
