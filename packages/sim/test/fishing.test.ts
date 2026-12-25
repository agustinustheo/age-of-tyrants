// Villagers fish from the shore: how they are told to, where they stand, and where the catch goes.
import { expect, test } from 'vitest';
import {
  landFor,
  rectDist,
  World,
  type Building,
  type DifficultyId,
  type FactionId,
  type GameEvent,
  type MapId,
  type Resource,
  type Unit,
} from '../src/index.ts';

const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) {
    throw new Error('nothing there');
  }
  return v;
};

/** Plays s seconds, or until f says so. */
const run = (w: World, s: number, f?: () => unknown): boolean => {
  for (let i = 0; i < s * 20; i++) {
    w.step();
    if (f?.()) {
      return true;
    }
    w.ev.length = 0;
  }
  return false;
};

const start = (map: MapId = 'plains', faction: FactionId = 'iron', seed = 5): World => {
  const w = new World({
    map,
    // a small dry map has a pond beside every home
    ...landFor('small', 1),
    seed,
    start: 'high',
    players: [
      { name: 'One', faction, color: '#fff', ai: null },
      { name: 'Two', faction: 'jade', color: '#000', ai: null },
    ],
  });
  w.players[1].exp.fill(1);
  // room for a few more people
  const home = w.map.starts[0];
  const spot = must(
    [...Array(400).keys()]
      .map((i): [number, number] => [
        (home.x | 0) - 10 + (i % 20),
        (home.z | 0) - 10 + ((i / 20) | 0),
      ])
      .find(([x, z]) => w.canPlace('house', x, z, 0, 1)),
  );
  w.addBuilding('house', 1, spot[0], spot[1], true);
  return w;
};

const far = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const rect = (r: Resource) => ({ x0: r.x - 0.5, z0: r.z - 0.5, x1: r.x + 0.5, z1: r.z + 0.5 });
const off = (u: Unit, r: Resource) => rectDist(u.x, u.z, rect(r));
const men = (w: World) => w.units.filter((u) => u.owner === 1 && u.type === 'villager');
const ids = (list: readonly { id: number }[]) => list.map((e) => e.id);
const fishes = (u: Unit, r?: Resource): boolean =>
  u.ord?.t === 'gather' && u.ord.res === 'fish' && (!r || u.ord.id === r.id);
const town = (w: World) => must(w.blds.find((b) => b.owner === 1 && b.type === 'tc'));
/** The shoals of the pond near home, closest first. */
const shoals = (w: World) =>
  w.ress
    .filter((r) => r.type === 'fish' && far(r, town(w)) < 22)
    .sort((a, b) => far(a, town(w)) - far(b, town(w)));
const send = (w: World, us: readonly Unit[], r: Resource, queue = false) =>
  w.exec(1, ['smart', ids(us), r.x, r.z, r.id, 'line', queue]);
/** A spot for a building close to a shoal. */
const beside = (w: World, r: Resource, type: 'mill' | 'dock'): [number, number] => {
  let best: [number, number] = [0, 0];
  let m = 1e9;
  for (let z = Math.floor(r.z) - 7; z < r.z + 7; z++) {
    for (let x = Math.floor(r.x) - 7; x < r.x + 7; x++) {
      const d = far({ x: x + 1, z: z + 1 }, r);
      if (d < m && w.canPlace(type, x, z, 0, 1)) {
        m = d;
        best = [x, z];
      }
    }
  }
  expect(m).toBeLessThan(8);
  return best;
};

/** A shoal in the middle of water too wide to fish from land. */
const deepShoal = (w: World): Resource => {
  const N = w.N;
  for (const r of w.ress) {
    if (r.type === 'fish') {
      const dry = [-2, -1, 0, 1, 2].some((z) =>
        [-2, -1, 0, 1, 2].some((x) => {
          const i = (Math.floor(r.z) + z) * N + Math.floor(r.x) + x;
          return w.map.ter[i] !== 4;
        }),
      );
      if (!dry) {
        return r;
      }
    }
  }
  throw new Error('no deep shoal');
};

test('a click on a shoal sends a villager to the bank, and the catch goes to the town center', () => {
  const w = start();
  const [shoal] = shoals(w);
  const [u] = men(w);
  expect(w.exec(1, ['smart', [u.id], shoal.x, shoal.z, shoal.id], true)).toBe('gather');
  expect(send(w, [u], shoal)).toBe('gather');
  expect(u.ord).toMatchObject({ t: 'gather', res: 'fish', id: shoal.id });
  const strokes: GameEvent[] = [];
  expect(
    run(w, 60, () => {
      strokes.push(...w.ev.filter((e) => e.t === 'work'));
      return (u.carry?.n ?? 0) > 3;
    }),
  ).toBe(true);
  // what the page draws and plays it from
  expect(u.carry).toMatchObject({ k: 'f', r: 'fish' });
  expect(strokes.length).toBeGreaterThan(1);
  expect(strokes.every((e) => e.t === 'work' && e.k === 'fish')).toBe(true);
  expect(off(u, shoal)).toBeLessThan(1.5);
  expect(w.nav.pass(u.x, u.z, 0, -1)).toBe(true);
  const look = Math.atan2(shoal.x - u.x, shoal.z - u.z) - u.dir;
  expect(Math.cos(look)).toBeGreaterThan(0.95);

  const before = w.players[1].res.f;
  expect(run(w, 60, () => w.players[1].res.f > before)).toBe(true);
  expect(w.players[1].res.f).toBeCloseTo(before + 10, 1);
  expect(
    rectDist(u.x, u.z, { x0: town(w).tx, z0: town(w).tz, x1: town(w).tx + 4, z1: town(w).tz + 4 }),
  ).toBeLessThan(1);
  // and back to the same shoal
  expect(run(w, 60, () => (u.carry?.n ?? 0) > 1)).toBe(true);
  expect(fishes(u, shoal)).toBe(true);
});

test.each(['mill', 'dock'] as const)(
  'those who build a %s by the water fish and bring the catch there',
  (type) => {
    const w = start();
    const [shoal] = shoals(w);
    // nothing else to do near the pond, not even what the animals leave behind
    for (const b of w.units.filter((u) => u.type !== 'villager')) {
      w.kill(b);
    }
    w.step();
    for (const r of [...w.ress]) {
      if (r.type === 'berry' || r.type === 'carcass') {
        w.removeRes(r);
      }
    }
    const [a, b] = men(w);
    const at = beside(w, shoal, type);
    expect(w.exec(1, ['place', type, 0, at, [a.id, b.id]])).toBeNull();
    const site = must(w.blds.find((q) => q.type === type));
    expect(run(w, 90, () => site.done)).toBe(true);
    run(w, 1);
    expect(fishes(a) && fishes(b)).toBe(true);
    const before = w.players[1].res.f;
    const trips = () => (w.players[1].res.f - before) / 10;
    let closest = 1e9;
    const D = (u: Unit) =>
      rectDist(u.x, u.z, { x0: site.tx, z0: site.tz, x1: site.tx + site.w, z1: site.tz + site.d });
    const got = run(w, 90, () => {
      closest = Math.min(closest, D(a));
      return trips() >= 4;
    });
    expect(got).toBe(true);
    expect(closest).toBeLessThan(1);
    expect(far(a, town(w))).toBeGreaterThan(5);
  },
);

test('villagers, boats and soldiers in one group: each does what they can', () => {
  const w = start();
  const [shoal] = shoals(w);
  const V = men(w).slice(0, 2);
  const boat = w.addUnit('fishingShip', 1, shoal.x, shoal.z);
  const guard = must(w.units.find((u) => u.owner === 1 && u.type === 'flanker'));
  w.hash();
  send(w, [guard, ...V, boat], shoal);
  expect(V.every((u) => fishes(u, shoal)) && fishes(boat, shoal)).toBe(true);
  expect(guard.ord?.t).toBe('move');
});

test('many at one shoal spread along the bank and all get to work', () => {
  // a pond with a wide bank by its first shoal
  const w = start('plains', 'iron', 7);
  const [shoal] = shoals(w);
  const home = town(w);
  for (let i = 0; i < 4; i++) {
    w.addUnit('villager', 1, home.x + i * 0.4, home.z + 3);
  }
  w.hash();
  const V = men(w);
  expect(V.length).toBe(8);
  send(w, V, shoal);
  const busy = new Set<number>();
  run(w, 60, () => {
    for (const u of V) {
      if (u.busy) {
        busy.add(u.id);
      }
    }
    return busy.size === 8;
  });
  expect(busy.size).toBe(8);
  const spots = V.flatMap((u) =>
    u.ord?.t === 'gather' && u.ord.fx !== undefined
      ? [`${u.ord.fx.toFixed(1)}/${u.ord.fz?.toFixed(1)}`]
      : [],
  );
  expect(new Set(spots).size).toBeGreaterThanOrEqual(Math.min(spots.length, 5));
});

test('orders can be queued, and a town center can send new villagers to a shoal', () => {
  const w = start();
  const [first, second] = shoals(w);
  const [u] = men(w);
  w.exec(1, ['move', [u.id], town(w).x + 5, town(w).z + 5, 'move', 'line', false]);
  send(w, [u], first, true);
  expect(u.ord?.t).toBe('move');
  expect(run(w, 30, () => fishes(u, first))).toBe(true);

  w.exec(1, ['rally', [town(w).id], second.x, second.z, second.id]);
  w.exec(1, ['train', [town(w).id], 'villager', 1]);
  const known = new Set(ids(men(w)));
  expect(run(w, 40, () => men(w).length > known.size)).toBe(true);
  expect(fishes(must(men(w).find((v) => !known.has(v.id))), second)).toBe(true);

  // when that shoal is gone the next ones take another
  w.removeRes(second);
  w.exec(1, ['train', [town(w).id], 'villager', 1]);
  const n = men(w).length;
  run(w, 40, () => men(w).length > n);
  const last = must(men(w).at(-1));
  expect(fishes(last)).toBe(true);
});

test('when a shoal is empty they take the next, and stand idle after the last', () => {
  const w = start();
  const all = shoals(w);
  const [u] = men(w);
  for (const r of w.ress) {
    if (r.type === 'fish') {
      r.amt = 3;
    }
  }
  send(w, [u], all[0]);
  expect(run(w, 60, () => all[0].dead)).toBe(true);
  run(w, 1);
  expect(fishes(u)).toBe(true);
  expect(u.ord?.t === 'gather' && u.ord.id).not.toBe(all[0].id);
  const before = w.players[1].res.f;
  expect(run(w, 240, () => !u.ord)).toBe(true);
  expect(shoals(w).length).toBe(0);
  // everything it caught is home
  expect(w.players[1].res.f - before).toBeCloseTo(all.length * 3, 0);
});

test('a shoal too far out is for boats: villagers say so and go on with their work', () => {
  const w = start('river');
  const deep = deepShoal(w);
  const [u, v] = men(w);
  const tree = must(
    w.ress.filter((r) => r.type === 'tree').sort((a, b) => far(a, u) - far(b, u))[0],
  );
  send(w, [u], tree);
  const order = JSON.stringify(u.ord);
  expect(w.exec(1, ['smart', [u.id, v.id], deep.x, deep.z, deep.id], true)).toBe('refused');
  w.ev.length = 0;
  expect(send(w, [u, v], deep)).toBe('refused');
  const said = w.ev.filter((e) => e.t === 'refused');
  expect(said).toHaveLength(1);
  expect(said[0]).toMatchObject({ p: 1, why: expect.stringContaining('fishing boat') });
  expect(JSON.stringify(u.ord)).toBe(order);
  expect(v.ord).toBeNull();

  // a boat among them goes, and then there is nothing to complain about
  const boat = w.addUnit('fishingShip', 1, deep.x + 1, deep.z);
  w.ev.length = 0;
  expect(send(w, [boat, v], deep)).toBe('gather');
  expect(fishes(boat, deep)).toBe(true);
  expect(w.ev.some((e) => e.t === 'refused')).toBe(false);

  // someone trained for it says so too, unless there are fish near the shore close by
  for (const r of [...w.ress]) {
    if (r.type === 'fish' && r !== deep) {
      w.removeRes(r);
    }
  }
  const n = men(w).length;
  w.exec(1, ['rally', [town(w).id], deep.x, deep.z, deep.id]);
  w.exec(1, ['train', [town(w).id], 'villager', 1]);
  let heard = 0;
  run(w, 40, () => {
    heard += w.ev.filter((e) => e.t === 'refused').length;
    return men(w).length > n;
  });
  expect(heard).toBe(1);
  expect(men(w).at(-1)?.ord).toBeNull();
});

/** Taken in ten seconds by one of a kind at work. */
function catchOf(faction: FactionId, type: 'villager' | 'fishingShip', nets: boolean): number {
  const w = start('plains', faction);
  const [shoal] = shoals(w);
  if (nets) {
    w.players[1].techs.add('gillnets');
    w.reload(JSON.parse(JSON.stringify(w.save())));
  }
  const again = must(w.ress.find((r) => r.id === shoal.id));
  const u = type === 'villager' ? must(men(w)[0]) : w.addUnit('fishingShip', 1, again.x, again.z);
  w.hash();
  send(w, [u], again);
  expect(run(w, 60, () => u.busy)).toBe(true);
  const from = again.amt;
  run(w, 5);
  return from - again.amt;
}

test('villagers fish at 0.6 a second and boats at 0.7, and what helps boats does not help villagers', () => {
  expect(catchOf('iron', 'villager', false)).toBeCloseTo(3, 1);
  expect(catchOf('iron', 'fishingShip', false)).toBeCloseTo(3.5, 1);
  expect(catchOf('sapphire', 'villager', false)).toBeCloseTo(3, 1);
  expect(catchOf('sapphire', 'fishingShip', false)).toBeCloseTo(3.5 * 1.25, 1);
  expect(catchOf('iron', 'villager', true)).toBeCloseTo(3, 1);
  expect(catchOf('iron', 'fishingShip', true)).toBeCloseTo(3.5 * 1.25, 1);
});

test('a battle saved while they fish goes on as it would have', () => {
  const w = start();
  const [shoal] = shoals(w);
  send(w, men(w), shoal);
  run(w, 35);
  const save = JSON.parse(JSON.stringify(w.save()));
  const again = new World(save.cfg, save);
  w.reload(JSON.parse(JSON.stringify(save)));
  run(w, 60);
  run(again, 60);
  expect(again.sum()).toBe(w.sum());
  expect(again.players[1].res.f).toBeGreaterThan(1040);
  expect(men(again).every((u) => fishes(u))).toBe(true);
});

test('in an old battle villagers can fish as well', () => {
  const w = new World({
    map: 'fjord',
    size: 80,
    seed: 5,
    players: [
      { name: 'One', faction: 'iron', color: '#fff', ai: null },
      { name: 'Two', faction: 'jade', color: '#000', ai: null },
    ],
  });
  w.players[1].exp.fill(1);
  const [u] = men(w);
  const shoal = must(
    w.ress
      .filter((r) => r.type === 'fish')
      .filter((r) => w.exec(1, ['smart', [u.id], r.x, r.z, r.id], true) === 'gather')
      .sort((a, b) => far(a, u) - far(b, u))[0],
  );
  send(w, [u], shoal);
  for (const v of w.units.filter((q) => !q.owner)) {
    w.kill(v); // some wild animals bite
  }
  const before = w.players[1].res.f;
  expect(run(w, 120, () => w.players[1].res.f > before)).toBe(true);
});

test.each<[MapId, DifficultyId]>([
  ['plains', 'normal'],
  ['dunes', 'easy'],
  ['dunes', 'hard'],
])('computer players fish on %s, %s, without a dock', (map, level) => {
  const w = new World({
    map,
    ...landFor('small', 1),
    seed: 22,
    players: ['One', 'Two'].map((name) => ({ name, faction: 'iron', color: '#fff', ai: level })),
  });
  const caught = [0, 0, 0];
  const last = new Map<number, number>();
  let strays = 0;
  run(w, 25 * 60, () => {
    for (const u of w.units) {
      if (u.type === 'villager' && u.owner) {
        const n = u.carry?.r === 'fish' ? u.carry.n : 0;
        caught[u.owner] += Math.max(0, n - (last.get(u.id) ?? 0));
        last.set(u.id, n);
        const home = w.map.starts[u.owner - 1];
        strays += u.busy && fishes(u) && far(u, home) > 26 ? 1 : 0;
      }
    }
    return caught[1] > 200 && caught[2] > 200;
  });
  expect(Math.min(caught[1], caught[2]), String(caught)).toBeGreaterThan(200);
  expect(strays).toBe(0);
  expect(w.blds.some((b: Building) => b.type === 'dock')).toBe(false);
});

test('an animal that fell between trees can still be taken', () => {
  const w = start();
  const [u] = men(w);
  const open = (x: number, z: number) => w.nav.pass(x, z, 0, -1);
  const tree = must(
    w.ress
      .filter((r) => r.type === 'tree' && open(r.x, r.z + 1))
      .filter((r) => !open(r.x, r.z - 1) && !open(r.x - 1, r.z) && !open(r.x + 1, r.z))
      .sort((a, b) => far(a, u) - far(b, u))[0],
  );
  const c = w.addRes('carcass', Math.floor(tree.x), Math.floor(tree.z), 100);
  c.z -= 0.4;
  send(w, [u], c);
  expect(run(w, 60, () => (u.carry?.n ?? 0) > 3 && u.carry?.r === 'carcass')).toBe(true);
});
