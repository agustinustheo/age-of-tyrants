// Who has nobody left to fight stays in the battle only while they can get somebody, or win without. spec/ has the proof;
// here the rule meets the orders of the game.
import { expect, test } from 'vitest';
import { canGoOn } from '../src/beaten.ts';
import type { BuildingId, FactionId, UnitId } from '../src/index.ts';
import { unlockedUnits, World } from '../src/index.ts';

type Purse = Partial<Record<'f' | 'w' | 'g' | 's', number>>;
interface Kingdom {
  has?: readonly BuildingId[];
  /** Begun, not finished. */
  sites?: readonly BuildingId[];
  units?: readonly UnitId[];
  res?: Purse;
}
const RICH: Purse = { f: 9000, w: 9000, g: 9000, s: 9000 };
const BOATS: readonly UnitId[] = ['fishingShip', 'transport'];

/** A battle in the last age where these players have only what is said here. Player 1 keeps the usual start. */
function battle(
  teams: readonly number[],
  kingdoms: Record<number, Kingdom>,
  faction: FactionId = 'iron',
): World {
  const w = new World({
    map: 'plains',
    size: 120,
    seed: 5,
    start: 'high',
    players: teams.map((team, i) => ({
      name: `p${i + 1}`,
      faction,
      color: '#fff',
      team,
      ai: null,
    })),
  });
  for (const p of w.players) {
    p.age = 3;
  }
  for (const [id, k] of Object.entries(kingdoms)) {
    give(w, Number(id), k);
  }
  return w;
}

function give(w: World, id: number, { has = [], sites = [], units = [], res = RICH }: Kingdom) {
  const at = w.map.starts[id - 1];
  const mine = [...w.blds, ...w.units].filter((e) => e.owner === id);
  w.exec(id, ['destroy', mine.map((e) => e.id)]);
  w.units = w.units.filter((u) => !u.dead);
  has.forEach((b, i) => w.addBuilding(b, id, Math.floor(at.x) + (i % 4) * 6 - 9, at.z + 6, true));
  sites.forEach((b, i) => w.addBuilding(b, id, Math.floor(at.x) + i * 6 - 9, at.z - 9, false));
  units.forEach((u) => w.addUnit(u, id, at.x, at.z));
  Object.assign(w.players[id].res, { f: 0, w: 0, g: 0, s: 0 }, res);
}

/** Two seconds, long enough for the rules of victory to look twice. */
function play(w: World): World {
  for (let i = 0; i < 40; i++) {
    w.step();
  }
  return w;
}
const ends = (k: Kingdom) => play(battle([1, 2], { 2: k })).over;
const BEATEN = { team: 1, why: 'conquest' };

test.each<[string, Kingdom]>([
  ['nothing', {}],
  ['towers, walls and camps', { has: ['tower', 'gate', 'mining', 'lumber', 'mill'] }],
  ['workshops and houses', { has: ['market', 'blacksmith', 'university', 'house', 'farm'] }],
  ['a Barracks and room for nobody', { has: ['barracks', 'tower', 'mining'] }],
  ['a town that cannot pay for a villager', { has: ['tc'], res: { f: 49, w: 90, g: 9 } }],
  ['a Barracks that nobody is left to finish', { has: ['house'], sites: ['barracks'] }],
  ['a Wonder that nobody is left to finish', { sites: ['wonder'] }],
  ['boats without weapons', { units: ['fishingShip', 'transport'] }],
])('who has only %s is beaten', (_, k) => {
  expect(ends(k)).toMatchObject(BEATEN);
});

test.each<[string, Kingdom]>([
  ['a villager', { units: ['villager'], res: {} }],
  ['a Shaman', { units: ['shaman'], res: {} }],
  ['a Galley', { units: ['galley'], res: {} }],
  ['a Town Center and 50 food', { has: ['tc'], res: { f: 50 } }],
  ['a Castle', { has: ['castle'] }],
  ['a Barracks and a House', { has: ['barracks', 'house'] }],
  ['a Wonder', { has: ['wonder'], res: {} }],
  ['a Market to buy food', { has: ['tc', 'market'], res: { g: 500 } }],
  ['a boat that fishes for the town', { has: ['tc', 'dock'], units: ['fishingShip'], res: {} }],
])('who has %s goes on', (_, k) => {
  expect(ends(k)).toBeNull();
});

test('a villager who is paid for still comes', () => {
  const w = battle([1, 2], { 2: { has: ['tc'], res: { f: 50 } } });
  const homes = w.blds.filter((b) => b.owner === 2).map((b) => b.id);
  w.exec(2, ['train', homes, 'villager', 1]);
  expect(w.players[2].res.f).toBe(0);
  expect(play(w).over).toBeNull();
});

test('gold from a relic pays for a Shaman', () => {
  const w = battle([1, 2], { 2: { has: ['shrine', 'house'], res: {} } });
  expect(canGoOn(w, w.players[2])).toBe(false);
  const shrine = w.blds.find((b) => b.owner === 2 && b.type === 'shrine');
  if (shrine) {
    shrine.relics = 1;
  }
  expect(canGoOn(w, w.players[2])).toBe(true);
});

test('an ally with villagers can still finish what is begun', () => {
  const w = play(battle([1, 2, 2], { 2: { sites: ['barracks', 'house'] } }));
  expect(w.players[2].dead).toBe(false);
  give(w, 3, {});
  expect(play(w).over).toMatchObject(BEATEN);
});

test('an ally can finish the Dock that feeds a town', () => {
  const k: Kingdom = { has: ['tc'], sites: ['dock'], res: {} };
  expect(play(battle([1, 2, 2], { 2: k })).players[2].dead).toBe(false);
  expect(play(battle([1, 2, 3], { 2: k })).players[2].dead).toBe(true);
});

test('when both sides have nothing left in the same second, the stronger one wins', () => {
  const w = play(battle([1, 2], { 1: { has: ['tower'] }, 2: { has: ['tower', 'mining'] } }));
  expect(w.over).toMatchObject({ team: 2, why: 'conquest' });
  expect(w.players.map((p) => p.dead)).toEqual([false, true, false]);
});

test.each(['iron', 'emerald', 'pale'] as const)('the rule agrees with the game: %s', (faction) => {
  const kinds = ['tc', 'house', 'castle', 'barracks', 'dock', 'shrine', 'market', 'mill'] as const;
  const purses: Purse[] = [
    {},
    { f: 60 },
    { w: 80 },
    { w: 110 },
    { g: 200 },
    { g: 420 },
    { f: 60, g: 30 },
    { f: 190, w: 130, s: 240 },
    { s: 900 },
    RICH,
  ];
  const w = battle([1, 2], { 2: {} }, faction);
  const p = w.players[2];
  const wrong: string[] = [];
  let on = 0;
  for (let set = 0; set < 1 << kinds.length; set++) {
    const has = kinds.filter((_, i) => set & (1 << i));
    for (const boat of [false, true]) {
      give(w, 2, { has, units: boat ? BOATS : [] });
      for (const res of purses) {
        Object.assign(p.res, { f: 0, w: 0, g: 0, s: 0 }, res);
        const says = canGoOn(w, p);
        on += says ? 1 : 0;
        if (says !== couldTrain(w, has, boat)) {
          wrong.push(`${has.join('+')} ${boat ? 'boat ' : ''}${JSON.stringify(res)}: ${says}`);
        }
      }
    }
  }
  expect(wrong).toEqual([]);
  expect(on).toBeGreaterThan(500);
});

/** Gives the real orders: to fish, to trade for each unit, and then to train it. */
function couldTrain(w: World, has: readonly BuildingId[], boat: boolean): boolean {
  const p = w.players[2];
  if (!has.some((b) => b === 'tc' || b === 'house' || b === 'castle')) {
    return false;
  }
  const trained = w.blds
    .filter((b) => b.owner === 2)
    .flatMap((b) => unlockedUnits(p.faction, b.type).map((u) => ({ at: b.id, u })));
  const gets = ({ at, u }: { at: number; u: UnitId }): boolean => {
    const before = { res: { ...p.res }, market: { ...p.market } };
    const { cost } = p.us[u];
    for (const k of ['f', 'w', 's'] as const) {
      while (p.res[k] - (cost[k] ?? 0) >= 100 && w.exec(2, ['trade', k, false]) === null);
    }
    for (const k of ['f', 'w'] as const) {
      while (p.res[k] < (cost[k] ?? 0) && w.exec(2, ['trade', k, true]) === null);
    }
    const ok = w.exec(2, ['train', [at], u, 1], true) === null;
    Object.assign(p.res, before.res);
    Object.assign(p.market, before.market);
    return ok;
  };
  const soldier = () => trained.some((t) => !BOATS.includes(t.u) && gets(t));
  if (soldier()) {
    return true;
  }
  const ship = trained.find((t) => t.u === 'fishingShip');
  if (!ship || (!boat && !gets(ship))) {
    return false;
  }
  // the shoals of a long afternoon, after paying for the boat
  p.res.w -= boat ? 0 : (p.us.fishingShip.cost.w ?? 0);
  p.res.f = 1e5;
  return soldier();
}
