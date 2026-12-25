import type { UnitId } from '@tyrants/sim';
import { FACTIONS, TER, World } from '@tyrants/sim';
import { beforeEach, expect, test, vi } from 'vitest';
import type { WatchOptions } from '../src/page/storage.ts';
import { readOptions, readWatch, writeOptions, writeWatch } from '../src/page/storage.ts';
import { describe, placeName } from '../src/saves/record.ts';
import { openBattle } from '../src/saves/saves.ts';
import { allComputers } from '../src/watch/names.ts';
import { battleToWatch, hasFoes, seatColors } from '../src/watch/new-battle.ts';
import type { Eye } from '../src/watch/show.ts';
import { Scout } from '../src/watch/scout.ts';
import { LAST, Show, strongest } from '../src/watch/show.ts';

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  });
});

const options = (o: Partial<WatchOptions> = {}): WatchOptions => ({ ...readWatch(), ...o });
const battle = (o: Partial<WatchOptions> = {}, seed = 5) =>
  battleToWatch(options({ size: 'small', ...o }), seed, () => 0.4);
const eyeOf = (w: World): Eye => ({
  w: 1280,
  h: 720,
  tx: w.N / 2,
  tz: w.N / 2,
  zoom: 1,
  center(x, z) {
    this.tx = x;
    this.tz = z;
  },
});

/** Watches for so many seconds of battle, at a steady pace and as many pictures as a real one. */
function watch(w: World, show: Show, eye: Eye, seconds: number): void {
  for (let i = 0; i < seconds * 20; i++) {
    if (!show.timeUp && !w.over) {
      w.step();
      show.tick();
    }
    show.hear(w.ev);
    w.ev.length = 0;
    show.checkTime();
    show.frame(eye, 1 / 20);
  }
}

test('a battle is the same whether somebody watches it or not', () => {
  const cfg = battle({ players: 3, start: 'high' });
  const [alone, watched] = [new World(cfg), new World(cfg)];
  const show = new Show(watched);
  for (let i = 0; i < 20 * 240; i++) {
    alone.step();
    alone.ev.length = 0;
  }
  const eye = eyeOf(watched);
  watch(watched, show, eye, 80);
  show.follow(2, true);
  watch(watched, show, eye, 80);
  show.takeOver();
  watch(watched, show, eye, 80);
  expect(show.log.length).toBeGreaterThan(5);
  expect(JSON.stringify(watched.save())).toBe(JSON.stringify(alone.save()));
});

test('at the end of the time the highest score wins', () => {
  const w = new World(battle({ players: 2 }));
  const show = new Show(w, 30);
  const eye = eyeOf(w);
  watch(w, show, eye, 29);
  expect(show.outcome).toBeNull();
  watch(w, show, eye, 3);
  expect(show.outcome).toEqual({ team: strongest(w), why: 'time' });
  expect(w.time).toBeCloseTo(30);
  expect(show.director.shot?.story.kind).toBe('end');
  watch(w, show, eye, LAST);
  expect(show.over).toBeGreaterThan(LAST);
  expect(w.time).toBeCloseTo(30);
});

test('the viewer takes the camera by moving it, also in a pause, and gives it back', () => {
  const w = new World(battle({ players: 2 }));
  const show = new Show(w);
  const eye = eyeOf(w);
  watch(w, show, eye, 5);
  expect(show.watching.by).toBe('director');
  show.frame(eye, 0);
  eye.center(eye.tx + 4, eye.tz);
  show.frame(eye, 0);
  expect(show.watching.by).toBe('hand');
  const { tx } = eye;
  watch(w, show, eye, 2);
  expect(eye.tx).toBe(tx);
  show.direct();
  watch(w, show, eye, 2);
  expect(show.watching.by).toBe('director');
  expect(eye.tx).not.toBe(tx);
});

test('the fall of a followed player does not end the watching', () => {
  const w = new World(battle({ players: 3 }));
  const show = new Show(w);
  show.follow(2);
  show.hear([{ t: 'defeat', p: 2 }]);
  expect(show.watching).toEqual({ by: 'director' });
  expect(show.outcome).toBeNull();
});

test('a watched battle goes on from a save with its limit and its history', () => {
  const w = new World(battle({ players: 2 }));
  const show = new Show(w, 1800);
  watch(w, show, eyeOf(w), 40);
  const text = JSON.stringify({ ...w.save(), show: show.save() });
  const opened = openBattle(text);
  expect(allComputers(opened.world.cfg)).toBe(true);
  const next = new Show(opened.world, opened.show);
  expect(next.limit).toBe(1800);
  expect(next.history.rows).toEqual(show.history.rows);
  const about = describe(opened.world);
  expect(about.watched).toBe(true);
  expect(placeName(about)).toBe('Watched battle on Golden Steppe');
  // damaged or foreign notes are left out
  for (const film of [null, 'x', { limit: 'x', history: { rows: [[1]], marks: 3 } }, -5]) {
    const fresh = new Show(opened.world, film);
    expect(fresh.limit).toBe(0);
    expect(fresh.history.rows).toHaveLength(1);
  }
});

test('the choices are kept apart from those of a battle to play', () => {
  const mine = readOptions();
  writeOptions(mine);
  const before = kept.get('tyrants.opt');
  const o = options({ players: 6, limit: 30, map: 'isles' });
  o.seats[0] = { faction: 'jade', level: 'easy', side: 2 };
  writeWatch(o);
  expect(readWatch()).toEqual(o);
  expect(kept.get('tyrants.opt')).toBe(before);
  kept.set('tyrants.watch', '{"players":99,"limit":7,"map":"moon","seats":[{"side":"x"},3]}');
  expect(readWatch()).toMatchObject({ players: 4, limit: 90, map: 'plains' });
  expect(readWatch().seats).toHaveLength(6);
});

test('two to six computer players, each with a name and a colour of its own', () => {
  for (let players = 2; players <= 6; players++) {
    const cfg = battle({ players });
    expect(cfg.players).toHaveLength(players);
    expect(allComputers(cfg)).toBe(true);
    expect(new Set(cfg.players.map((p) => p.name)).size).toBe(players);
    expect(new Set(cfg.players.map((p) => p.color)).size).toBe(players);
    expect(new World(cfg).players).toHaveLength(players + 1);
  }
  const twins = options({ players: 3 });
  twins.seats.forEach((s) => (s.faction = 'iron'));
  const cfg = battleToWatch(twins, 1);
  expect(cfg.players.map((p) => p.name)).toEqual(
    ['', ' II', ' III'].map((n) => FACTIONS.iron.name + n),
  );
  expect(new Set(seatColors(['iron', 'iron', 'random'])).size).toBe(3);
});

test('a battle needs two sides', () => {
  const o = options({ players: 2 });
  expect(hasFoes(o)).toBe(true);
  o.seats[1].side = o.seats[0].side;
  expect(hasFoes(o)).toBe(false);
});

test('the captions know land from water', () => {
  const heard = (type: UnitId, ground: number): string => {
    const w = new World(battle({ players: 2, map: 'isles' }));
    w.units.length = 0;
    w.map.ter.fill(ground);
    w.occ.fill(0);
    w.nav.regions();
    const [x, z] = [w.N / 2, w.N / 2];
    for (let i = 0; i < 6; i++) {
      w.addUnit(type, 1, x - 12, z + i * 2);
      w.addUnit(type, 2, x + 12, z + i * 2);
    }
    const mine = w.units.filter((u) => u.owner === 1).map((u) => u.id);
    w.exec(1, ['move', mine, x + 12, z + 5, 'amove', 'line']);
    const scout = new Scout(w);
    const texts = new Set<string>();
    for (let i = 0; i < 20 * 25; i++) {
      w.step();
      if (i % 10 === 0) {
        scout.look().forEach((s) => s.heat && texts.add(s.text));
      }
    }
    return [...texts].join('; ');
  };
  const fleet = heard('galley', TER.WATER);
  expect(fleet).toMatch(/The fleet of .+ sails against /);
  expect(fleet).toMatch(/ at sea/);
  expect(fleet).not.toMatch(/march/);
  const flyers = heard('skyback', TER.WATER);
  expect(flyers).toMatch(/cross(es)? the water to /);
  expect(flyers).not.toMatch(/march|sail/);
  const army = heard('spearman', TER.GRASS);
  expect(army).toMatch(/march/);
  expect(army).not.toMatch(/sea|water|sail/);
});
