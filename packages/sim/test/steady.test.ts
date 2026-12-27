// Villagers who work by themselves, by what the player chose.
import { describe, expect, test } from 'vitest';
import type { Building, Focus, GameEvent, Resource, ResourceKey, Unit } from '../src/index.ts';
import { landFor, readSave, World, type MapId, type ResourceType } from '../src/index.ts';

const MAPS: MapId[] = ['plains', 'river', 'isles', 'dunes', 'fjord'];
const SECOND = 20;

const mk = (map: MapId = 'plains', seed = 5): World => {
  const w = new World({
    map,
    ...landFor('standard', 1),
    seed,
    players: ['iron' as const, 'jade' as const].map((f) => ({
      name: f,
      faction: f,
      color: '#fff',
      ai: null,
    })),
  });
  // nothing wild gets in the way
  for (const u of w.units.filter((x) => x.type === 'proto' && !x.owner)) {
    u.dead = true;
  }
  w.units = w.units.filter((u) => !u.dead);
  return w;
};
/** Plays s seconds and returns what happened. */
const run = (w: World, s: number, each?: () => void): GameEvent[] => {
  const out: GameEvent[] = [];
  for (let i = 0; i < s * SECOND; i++) {
    w.step();
    out.push(...w.ev);
    w.ev.length = 0;
    each?.();
  }
  return out;
};
const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) {
    throw new Error('nothing there');
  }
  return v;
};
const home = (w: World): Building => must(w.blds.find((b) => b.owner === 1 && b.type === 'tc'));
const crew = (w: World): Unit[] => w.units.filter((u) => u.owner === 1 && u.type === 'villager');
const on = (w: World, k: ResourceKey): Unit[] =>
  crew(w).filter((u) => {
    const res = u.ord?.t === 'gather' ? u.ord.res : null;
    return res && (res === 'tree' ? 'w' : res === 'gold' ? 'g' : res === 'stone' ? 's' : 'f') === k;
  });
const nearest = (w: World, type: ResourceType): Resource => {
  const { x, z } = home(w);
  return must(
    w.ress
      .filter((r) => r.type === type)
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0],
  );
};
/** More villagers in front of the town center. */
const more = (w: World, n: number): Unit[] => {
  const { x, z } = home(w);
  const out = Array.from({ length: n }, (_, i) =>
    w.addUnit('villager', 1, x - 3 + (i % 7), z + 3.4 + Math.floor(i / 7) * 0.6),
  );
  w.hash();
  return out;
};
/** A finished building of player 1 beside the town center. */
const built = (w: World, type: 'house' | 'mill', x: number, z: number): Building => {
  const T = home(w);
  clear(w, (r) => Math.hypot(r.x - T.x - x, r.z - T.z - z) < 4);
  return w.addBuilding(type, 1, T.tx + x, T.tz + z, true);
};
const clear = (w: World, drop: (r: Resource) => boolean): void => {
  for (const r of w.ress.filter(drop)) {
    w.removeRes(r);
  }
  w.ev.length = 0;
};
const isFood = (r: Resource) => ['berry', 'fish', 'carcass'].includes(r.type);
const noHerds = (w: World): void => {
  w.units = w.units.filter((u) => !['dryo', 'pachy', 'proto'].includes(u.type));
  w.hash();
};

describe.each(MAPS)('on %s', (map) => {
  test('everyone finds work close to home and the stock grows', () => {
    const w = mk(map);
    more(w, 8);
    w.exec(1, ['steady', 'balanced']);
    run(w, 5);
    expect(crew(w).filter((u) => !u.ord)).toHaveLength(0);
    const before = w.players[1].stat.gathered;
    const T = home(w);
    let far = 0;
    run(w, 115, () => {
      far = Math.max(far, ...crew(w).map((u) => Math.hypot(u.x - T.x, u.z - T.z)));
    });
    expect(far).toBeLessThan(26);
    expect(w.players[1].stat.gathered - before).toBeGreaterThan(350);
    expect(on(w, 'f').length).toBeGreaterThan(3);
    expect(on(w, 'w').length).toBeGreaterThan(2);
    expect(crew(w).filter((u) => !u.ord).length).toBeLessThan(2);
  });

  test('a save in the middle goes on the same way', () => {
    const w = mk(map, 6);
    more(w, 6);
    for (const z of [-4, 0, 4]) {
      built(w, 'house', 9, z);
    }
    w.exec(1, ['steady', 'f']);
    w.exec(1, ['repeat', [home(w).id], 'villager', true]);
    w.exec(1, ['stop', [crew(w)[0].id]]);
    run(w, 40);
    const text = JSON.stringify(w.save());
    const save = readSave(JSON.parse(text));
    if (typeof save === 'string') {
      throw new Error(save);
    }
    const again = new World(save.cfg, save);
    w.reload(JSON.parse(text));
    expect(again.players[1].plan).toEqual(w.players[1].plan);
    expect(home(again).rep).toBe('villager');
    run(w, 60);
    run(again, 60);
    expect(again.sum()).toBe(w.sum());
    expect(crew(again).length).toBeGreaterThan(10);
  });
});

test('nobody moves without the choice, or when it is taken back', () => {
  const w = mk();
  run(w, 10);
  expect(crew(w).every((u) => !u.ord)).toBe(true);
  expect(w.save().players[1]).not.toHaveProperty('plan.focus');
  w.exec(1, ['steady', 'w']);
  run(w, 3);
  expect(on(w, 'w').length).toBeGreaterThan(1);
  w.exec(1, ['steady', null]);
  const [v] = crew(w);
  w.exec(1, ['stop', [v.id]]);
  run(w, 60);
  expect(v.ord).toBeNull();
});

test('when it is taken back, everyone stops, also who was sent, and again when it is chosen again', () => {
  const w = mk();
  more(w, 4);
  const [sent] = crew(w);
  const tree = nearest(w, 'tree');
  w.exec(1, ['smart', [sent.id], tree.x, tree.z, tree.id]);
  w.exec(1, ['steady', 'balanced']);
  run(w, 30);
  expect(crew(w).every((u) => u.ord)).toBe(true);
  expect(sent.auto).toBeUndefined();
  const load = crew(w).map((u) => u.carry?.n ?? 0);
  w.exec(1, ['steady', null]);
  expect(crew(w).map((u) => u.carry?.n ?? 0)).toEqual(load);
  run(w, 60);
  expect(crew(w).every((u) => !u.ord && !u.auto)).toBe(true);
  w.exec(1, ['smart', [sent.id], tree.x, tree.z, tree.id]);
  run(w, 5);
  expect(crew(w).filter((u) => u.ord)).toEqual([sent]);
  w.exec(1, ['steady', null]);
  run(w, 5);
  expect(crew(w).every((u) => !u.ord)).toBe(true);
  w.exec(1, ['steady', 'balanced']);
  run(w, 3);
  expect(crew(w).every((u) => u.ord)).toBe(true);
});

test('taken back while the bell rings, they still go to shelter, and stand there afterwards', () => {
  const w = mk();
  w.exec(1, ['steady', 'balanced']);
  run(w, 20);
  w.exec(1, ['bell']);
  w.exec(1, ['steady', null]);
  run(w, 30);
  expect(crew(w).every((u) => u.inside)).toBe(true);
  w.exec(1, ['bell']);
  run(w, 30);
  expect(crew(w).every((u) => !u.inside && !u.ord)).toBe(true);
});

test('an order from the player stands, whatever they choose later', () => {
  const w = mk();
  const [a, b] = crew(w);
  w.exec(1, ['steady', 'w']);
  run(w, 3);
  const gold = nearest(w, 'gold');
  w.players[1].exp.fill(1);
  w.exec(1, ['smart', [a.id, b.id], gold.x, gold.z, gold.id]);
  more(w, 16);
  run(w, 5);
  w.exec(1, ['steady', 'f']);
  run(w, 100);
  for (const u of [a, b]) {
    expect(u.ord).toMatchObject({ t: 'gather', res: 'gold' });
  }
});

test('who is told to stop or to go somewhere stays there for a while, and then works again', () => {
  const w = mk();
  const T = home(w);
  const [a, b] = crew(w);
  w.exec(1, ['steady', 'balanced']);
  run(w, 5);
  w.exec(1, ['stop', [a.id]]);
  w.exec(1, ['move', [b.id], T.x + 7, T.z + 7, 'move']);
  run(w, 28);
  expect(a.ord).toBeNull();
  expect(b.ord).toBeNull();
  expect(Math.hypot(b.x - T.x, b.z - T.z)).toBeGreaterThan(7);
  run(w, 20);
  expect(a.ord).not.toBeNull();
  expect(b.ord).not.toBeNull();
});

test('those who come out of the town center find work, or go where the flag stands', () => {
  const w = mk();
  const T = home(w);
  built(w, 'house', 9, 0);
  w.players[1].res.f = 500;
  w.exec(1, ['steady', 'w']);
  w.exec(1, ['train', [T.id], 'villager', 1]);
  run(w, 25);
  expect(crew(w)).toHaveLength(5);
  expect(crew(w)[4].ord?.t).toBe('gather');
  expect(crew(w)[4].auto).toBeGreaterThan(0);
  const berry = nearest(w, 'berry');
  w.exec(1, ['rally', [T.id], berry.x, berry.z, berry.id]);
  w.exec(1, ['train', [T.id], 'villager', 1]);
  run(w, 25);
  expect(crew(w)[5].ord).toMatchObject({ t: 'gather', res: 'berry' });
  expect(crew(w)[5].auto).toBeUndefined();
});

test('two of three do what was chosen, and they follow a new choice', () => {
  const w = mk('river');
  w.players[1].exp.fill(1);
  more(w, 20);
  w.exec(1, ['steady', 'w']);
  run(w, 60);
  expect(on(w, 'w').length).toBeGreaterThanOrEqual(13);
  expect(on(w, 'f').length).toBeGreaterThan(2);
  w.exec(1, ['steady', 'g']);
  run(w, 75);
  expect(on(w, 'g').length).toBeGreaterThanOrEqual(12);
});

test('when one thing piles up they turn to what is short', () => {
  const w = mk();
  more(w, 16);
  Object.assign(w.players[1].res, { f: 3000, w: 20 });
  w.exec(1, ['steady', 'balanced']);
  run(w, 30);
  expect(on(w, 'w').length).toBeGreaterThan(on(w, 'f').length);
});

describe('building sites', () => {
  const site = (w: World, type: 'barracks' | 'house', builders: Unit[]): Building => {
    const T = home(w);
    for (let r = 6; r < 16; r++) {
      for (let x = T.tx - r; x < T.tx + r; x++) {
        const why = w.exec(1, ['place', type, 0, [x, T.tz + r], builders.map((u) => u.id)]);
        if (!why) {
          return must(w.blds.at(-1));
        }
      }
    }
    throw new Error('no room');
  };

  test('those who are free help, and builders go back to work', () => {
    const w = mk();
    w.players[1].res.w = 1000;
    const [a] = crew(w);
    w.exec(1, ['steady', 'balanced']);
    const b = site(w, 'barracks', [a]);
    run(w, 2);
    expect(crew(w).filter((u) => u.ord?.t === 'build')).toHaveLength(2);
    run(w, 60);
    expect(b.done).toBe(true);
    expect(crew(w).every((u) => u.ord?.t === 'gather')).toBe(true);
    expect(a.auto).toBeGreaterThan(0);
  });

  test('a site that was left gets somebody, but not one who follows an order', () => {
    const w = mk();
    w.players[1].res.w = 1000;
    const V = crew(w);
    const [a, b, c, d] = V;
    w.exec(1, ['steady', 'balanced']);
    run(w, 3);
    const tree = nearest(w, 'tree');
    w.exec(1, ['smart', [b.id, c.id], tree.x, tree.z, tree.id]);
    const house = site(w, 'house', [a]);
    w.exec(1, ['smart', [a.id], tree.x, tree.z, tree.id]);
    run(w, 40);
    expect(house.done).toBe(true);
    expect(d.ord).not.toBeNull();
    expect([a, b, c].every((u) => u.auto === undefined)).toBe(true);
  });
});

describe('danger', () => {
  test('nobody is sent where enemies stand', () => {
    const w = mk('plains', 6); // the tile beside the berries is free here
    more(w, 10);
    const berry = nearest(w, 'berry');
    for (let i = 0; i < 3; i++) {
      w.addUnit('militia', 2, berry.x + 1, berry.z + 1).stance = 'passive';
    }
    w.hash();
    run(w, 1);
    w.exec(1, ['steady', 'f']);
    run(w, 30, () => {
      for (const u of crew(w)) {
        if (u.ord?.t === 'gather') {
          const t = w.get(u.ord.id);
          expect(t && Math.hypot(t.x - berry.x, t.z - berry.z) < 6).toBeFalsy();
        }
      }
    });
    expect(crew(w).filter((u) => u.ord).length).toBeGreaterThan(9);
  });

  test('nobody goes back at once to where somebody was struck', () => {
    const w = mk('plains', 6); // the tile beside the berries is free here
    w.exec(1, ['steady', 'balanced']);
    const berry = nearest(w, 'berry');
    const foe = w.addUnit('militia', 2, berry.x + 1, berry.z + 1);
    const [v] = crew(w);
    [v.x, v.z] = [berry.x + 1.5, berry.z + 1.5];
    w.hash();
    run(w, 4);
    expect(w.players[1].plan?.danger?.length).toBeGreaterThan(0);
    w.kill(foe);
    more(w, 6);
    run(w, 20);
    const there = crew(w).filter(
      (u) => u.auto && u.ord?.t === 'gather' && u.ord.res === 'berry' && u !== v,
    );
    expect(there).toHaveLength(0);
    run(w, 60);
    more(w, 6);
    run(w, 5);
    expect(on(w, 'f').length).toBeGreaterThan(2);
  });

  test('the bell keeps them inside', () => {
    const w = mk();
    w.exec(1, ['steady', 'balanced']);
    run(w, 5);
    w.exec(1, ['bell']);
    run(w, 30);
    expect(crew(w).every((u) => u.inside)).toBe(true);
    w.exec(1, ['bell']);
    run(w, 3);
    expect(crew(w).every((u) => u.ord?.t === 'gather')).toBe(true);
  });
});

describe('when food runs out', () => {
  const hungry = (focus: 'balanced' | 'f' | 'w', wood: number, mill = true) => {
    const w = mk();
    noHerds(w);
    clear(w, isFood);
    more(w, 6);
    if (mill) {
      built(w, 'mill', -6, 0);
    }
    w.players[1].res.w = wood;
    w.exec(1, ['steady', focus]);
    const news = run(w, 40);
    return { w, farms: w.blds.filter((b) => b.type === 'farm'), news };
  };

  test('they lay out farms and leave the player some wood', () => {
    const { w, farms, news } = hungry('f', 400);
    expect(farms.length).toBeGreaterThan(2);
    expect(farms.filter((b) => b.done && b.wk).length).toBeGreaterThan(1);
    expect(w.players[1].res.w).toBeGreaterThanOrEqual(40);
    expect(news.some((e) => e.t === 'refused')).toBe(false);
  });

  test('Balanced leaves more', () => {
    const w = mk();
    noHerds(w);
    clear(w, (r) => isFood(r) || r.type === 'tree');
    built(w, 'mill', -6, 0);
    w.players[1].res.w = 290;
    w.exec(1, ['steady', 'balanced']);
    run(w, 40);
    expect(w.blds.filter((b) => b.type === 'farm')).toHaveLength(2);
    expect(w.players[1].res.w).toBe(170);
  });

  test('they lay out none when something else was chosen, and say so once', () => {
    const { w, farms, news } = hungry('w', 1000);
    expect(farms).toHaveLength(0);
    const later = run(w, 120);
    const said = [...news, ...later].filter((e) => e.t === 'hint' && e.what === 'food');
    expect(said.length).toBeLessThan(2);
  });

  test('without a mill they say what is missing', () => {
    const { farms, news } = hungry('f', 400, false);
    expect(farms).toHaveLength(0);
    expect(news.filter((e) => e.t === 'hint' && e.what === 'food')).toHaveLength(1);
  });

  test('a worked out farm is sown again', () => {
    const { w, farms } = hungry('f', 400);
    const farm = must(farms.find((b) => b.done && b.wk));
    farm.food = 1;
    w.players[1].res.w = 200;
    run(w, 20);
    expect(farm.food).toBeGreaterThan(100);
  });
});

describe('when there is no wood to sow the farms again', () => {
  /** Seven farmers on farms that have given all they had, and hardly any stock. No tree is closer than this. */
  const fallow = (trees: number, focus: Focus | null) => {
    const w = mk();
    const T = home(w);
    noHerds(w);
    const away = (r: Resource) => Math.hypot(r.x - T.x, r.z - T.z);
    clear(w, (r) => isFood(r) || away(r) < (r.type === 'tree' ? trees : 9));
    built(w, 'mill', -6, 0);
    w.players[1].exp.fill(1);
    more(w, 3);
    const farms = crew(w).map((v, i) => {
      const x = T.tx - 6 + (i % 4) * 3;
      const farm = w.addBuilding('farm', 1, x, T.tz + 5 + Math.floor(i / 4) * 3, true);
      w.exec(1, ['smart', [v.id], farm.x, farm.z, farm.id]);
      return farm;
    });
    w.hash();
    run(w, 10);
    for (const f of farms) {
      f.food = 0.1;
    }
    Object.assign(w.players[1].res, { f: 15, w: 3 });
    run(w, 1);
    if (focus) {
      w.exec(1, ['steady', focus]);
    }
    return w;
  };
  const farmers = (w: World) =>
    crew(w).filter((u) => u.ord?.t === 'gather' && u.ord.res === 'farm').length;

  test.each([9, 19])('they cut wood, with the trees %i tiles away', (trees) => {
    const w = fallow(trees, 'balanced');
    run(w, 20);
    expect(farmers(w)).toBe(0);
    expect(on(w, 'w').length).toBeGreaterThan(5);
    run(w, 200);
    expect(farmers(w)).toBeGreaterThan(1); // and then they sow again
    expect(w.players[1].res.f).toBeGreaterThan(80);
  });

  test('whoever chose wood gets a stock of it before anybody farms', () => {
    const w = fallow(19, 'w');
    let most = 0;
    run(w, 180, () => {
      if (!farmers(w)) {
        most = Math.max(most, w.players[1].res.w);
      }
    });
    expect(most).toBeGreaterThan(150);
  });

  test('without the choice they wait, and whoever is sent to the trees stays there', () => {
    const w = fallow(9, null);
    const tree = nearest(w, 'tree');
    const sent = crew(w).slice(0, 3);
    w.exec(1, ['smart', sent.map((v) => v.id), tree.x, tree.z, tree.id]);
    const others = farmers(w);
    expect(others).toBeGreaterThan(2);
    run(w, 120);
    expect(farmers(w)).toBe(others);
    expect(sent.every((v) => v.ord?.t === 'gather' && v.ord.res === 'tree')).toBe(true);
  });

  test('whoever is led to the trees works there and not on a farm', () => {
    const w = fallow(19, 'balanced');
    for (const b of w.blds) {
      if (b.type === 'farm') {
        b.food = 100;
      }
    }
    const tree = nearest(w, 'tree');
    const [v] = crew(w);
    w.exec(1, ['move', [v.id], tree.x, tree.z, 'move']);
    run(w, 90);
    expect(v.ord).toMatchObject({ t: 'gather', res: 'tree' });
    run(w, 60);
    expect(v.ord).toMatchObject({ t: 'gather', res: 'tree' });
  });
});

test('nobody crosses the map, and a long way home is mentioned once', () => {
  const w = mk();
  const T = home(w);
  w.players[1].exp.fill(1);
  const away = (r: Resource) => Math.hypot(r.x - T.x, r.z - T.z);
  clear(w, (r) => r.type === 'tree' && away(r) < 12);
  more(w, 8);
  w.exec(1, ['steady', 'w']);
  const news = run(w, 200, () => {
    for (const u of crew(w)) {
      expect(Math.hypot(u.x - T.x, u.z - T.z)).toBeLessThan(32);
    }
  });
  expect(news.filter((e) => e.t === 'hint' && e.what === 'camp' && e.k === 'w')).toHaveLength(1);
});

test('boats go on fishing', () => {
  const w = mk('isles');
  w.players[1].exp.fill(1);
  const shoal = nearest(w, 'fish');
  const at = must(w.nav.nearest(shoal.x, shoal.z, 1, 0, -1, 20));
  const boat = w.addUnit('fishingShip', 1, ...at);
  w.hash();
  w.exec(1, ['steady', 'balanced']);
  run(w, 3);
  expect(boat.ord).toMatchObject({ t: 'gather', res: 'fish' });
});

test('a computer that minds the town does as it always did', () => {
  const w = mk();
  w.exec(1, ['steady', 'balanced']);
  w.execUntrusted(0, ['ai', 1, true]);
  run(w, 20);
  expect(crew(w).every((u) => u.auto === undefined)).toBe(true);
  w.execUntrusted(0, ['ai', 1, false]);
  more(w, 1);
  run(w, 3);
  expect(crew(w).at(-1)?.auto).toBeGreaterThan(0);
});

test('nonsense is refused', () => {
  const w = mk();
  for (const c of [
    ['steady', 'x'],
    ['steady'],
    ['steady', {}],
    ['repeat', 'x', 'villager', true],
    ['repeat', [home(w).id], '__proto__', true],
    ['repeat', [home(w).id], 'archer', true],
  ]) {
    expect(w.execUntrusted(1, c)).toBe('Unavailable');
  }
  const save = JSON.parse(JSON.stringify(w.save()));
  save.players[1].plan = { focus: 'everything' };
  expect(readSave(save)).toBe('newer');
  save.players[1].plan = { danger: [{ x: 'a' }] };
  expect(readSave(save)).toBe('damaged');
});
