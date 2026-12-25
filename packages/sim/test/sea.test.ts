// Battles between boats: every kind has one that beats it, and computer players use a fleet as a fleet.
import { describe, expect, test } from 'vitest';
import { hasFleet, shipWishes } from '../src/ai/fleet.ts';
import { rest } from '../src/ai/hands.ts';
import type { Turn } from '../src/ai/turn.ts';
import { DIFFICULTY } from '../src/data/rules.ts';
import type { TechId, UnitId } from '../src/index.ts';
import { World } from '../src/index.ts';
import { run } from './support/field.ts';
import { coast, duel, type Coast } from './support/sea.ts';

const LATE: readonly TechId[] = ['galley2', 'galley3', 'arrow1', 'arrow2', 'arrow3', 'careen'];

describe('ships that cost the same', () => {
  const lead = (a: UnitId, b: UnitId, techs?: readonly TechId[]) =>
    [1, 2, 3].reduce((n, seed) => {
      const [x, y] = duel(a, b, seed, techs);
      return n + (x - y) / 3;
    }, 0);

  test.each([
    ['galley', 'fireShip'],
    ['fireShip', 'tideRider'],
    ['tideRider', 'galley'],
    ['galley', 'cannonGalleon'],
    ['fireShip', 'cannonGalleon'],
    ['tideRider', 'cannonGalleon'],
    ['fireShip', 'marshRanger'],
  ] as const)('%s beats %s', (a, b) => {
    expect(lead(a, b)).toBeGreaterThan(0.05);
  });

  test('upgrades make a galley better, but a fire ship still beats a tide rider', () => {
    expect(lead('galley', 'fireShip', LATE)).toBeGreaterThan(0.3);
    expect(lead('fireShip', 'tideRider', LATE)).toBeGreaterThan(0.2);
  });
});

/** The turn of the computer player, as far as its fleet looks at it. */
function turnOf({ w }: Coast): Turn {
  const [, p] = w.players;
  if (!p.ai) {
    throw new Error('not a computer');
  }
  const units = w.units.filter((u) => u.owner === 1 && !u.dead);
  const blds = w.blds.filter((b) => b.owner === 1);
  return {
    world: w,
    p,
    ai: p.ai,
    D: DIFFICULTY.hard,
    hands: rest(w, p.ai, DIFFICULTY.hard),
    units,
    blds,
    done: blds,
    building: [],
    villagers: units.filter((u) => u.type === 'villager'),
    abroad: [],
    fishers: [],
    home: p.ai.home,
    tc: blds[0],
    threat: null,
    saving: false,
    reserved: {},
    noLand: true,
    naval: true,
  };
}

const alive = (us: readonly { dead?: unknown }[]) => us.filter((u) => !u.dead).length;

describe('the fleet of a computer player', () => {
  test('comes together to help a boat that fishes', () => {
    const c = coast();
    const own = c.ships('galley', 1, 6, 5);
    const [boat] = c.ships('fishingShip', 1, 1, 17);
    const raiders = c.ships('galley', 2, 2, 20);
    c.w.exec(2, ['smart', raiders.map((u) => u.id), boat.x, boat.z, boat.id]);
    run(c.w, 60);
    expect(alive(raiders)).toBe(0);
    expect(alive(own)).toBeGreaterThanOrEqual(5);
  });

  test('sails home from a fleet that is far stronger', () => {
    const c = coast();
    const own = c.ships('galley', 1, 3, 22);
    const many = c.ships('galley', 2, 12, 33);
    c.w.hash();
    run(c.w, 7);
    const home = own.filter((u) => !u.dead && u.ord?.t === 'move');
    expect(home.length).toBeGreaterThanOrEqual(2);
    expect(c.w.players[1].ai?.fleet?.step).toBe('home');
    expect(alive(many)).toBe(12);
  });

  test('looks for a fight when it is strong enough, and one ship scouts', () => {
    const c = coast();
    const own = c.ships('galley', 1, 12, 6);
    const p = c.w.players[1];
    p.age = 1;
    const known = () => p.exp.reduce((n, k) => n + k, 0);
    const before = known();
    let hunted = false;
    let scouted = false;
    run(c.w, 150, () => {
      hunted ||= p.ai?.fleet?.step === 'hunt';
      scouted ||= p.ai?.fleet?.scout !== undefined;
    });
    expect(hunted).toBe(true);
    expect(scouted).toBe(true);
    expect(known()).toBeGreaterThan(before + 1500);
    expect(alive(own)).toBe(12);
  });

  test('brings a broken ship to the dock, where villagers mend it', () => {
    const c = coast();
    c.ships('galley', 1, 4, 14);
    const [hurt] = c.ships('galley', 1, 1, 14);
    hurt.hp = hurt.max * 0.2;
    c.w.players[1].res.w = 2000;
    c.w.players[1].res.g = 1000;
    let best = 0;
    run(c.w, 110, () => {
      best = Math.max(best, hurt.hp / hurt.max);
    });
    expect(best).toBeGreaterThan(0.9);
  });

  test('builds what beats the ships it has seen', () => {
    const c = coast();
    c.w.players[1].age = 2;
    const t = turnOf(c);
    expect(hasFleet(t)).toBe(true);
    const favourite = (foes: Partial<Record<UnitId, number>>) => {
      t.ai.fleet = { step: 'rest', x: 0, z: 0, t: 0, foes };
      return shipWishes(t).sort((a, b) => b[1] - a[1])[0][0];
    };
    expect(favourite({ galley: 6 })).toBe('tideRider');
    expect(favourite({ tideRider: 6 })).toBe('fireShip');
    expect(favourite({ skylancer: 6 })).toBe('galley');
  });

  test('goes on from a save as if nothing had happened', () => {
    const c = coast();
    c.ships('galley', 1, 7, 6);
    c.ships('tideRider', 2, 3, 24);
    run(c.w, 30);
    expect(c.w.players[1].ai?.fleet).toBeDefined();
    const text = JSON.stringify(c.w.save());
    const save = JSON.parse(text);
    const again = new World(save.cfg, save);
    c.w.reload(JSON.parse(text));
    run(c.w, 60);
    run(again, 60);
    expect(again.sum()).toBe(c.w.sum());
  });
});
