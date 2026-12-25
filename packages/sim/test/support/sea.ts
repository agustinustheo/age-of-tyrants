// Battles on water: an open sea with nothing in it, and an island with a dock and ships.
import type { Building, TechId, Unit, UnitId } from '../../src/index.ts';
import { landFor, UNITS, World } from '../../src/index.ts';
import { canPlace } from '../../src/placement.ts';
import { applyTech } from '../../src/rules.ts';
import { idsOf, run } from './field.ts';

const DEEP = 4;

function openSea(): World {
  const w = new World({
    map: 'isles',
    size: 96,
    land: 3,
    seed: 5,
    start: 'standard',
    popCap: 400,
    players: [1, 2].map((i) => ({ name: `P${i}`, faction: 'iron', color: '#fff', ai: null })),
  });
  w.units.length = 0;
  w.blds.length = 0;
  w.ress.length = 0;
  w.map.ter.fill(DEEP);
  w.occ.fill(0);
  w.nav.regions();
  return w;
}

const priceOf = (type: UnitId): number =>
  Object.values(UNITS[type].cost).reduce((n, k) => n + (k ?? 0), 0);

/** Two fleets that cost the same. Returns the share that is left of each. */
export function duel(a: UnitId, b: UnitId, seed: number, techs: readonly TechId[] = []) {
  const w = openSea();
  w.R.at(seed * 7919);
  for (const p of [1, 2]) {
    w.players[p].age = techs.length ? 3 : 1;
    for (const id of techs) {
      applyTech(w, w.players[p], id);
    }
  }
  const put = (type: UnitId, owner: number, x: number) =>
    Array.from({ length: Math.round(1440 / priceOf(type)) }, (_, i) =>
      w.addUnit(
        type,
        owner,
        x + Math.floor(i / 5) * (owner === 1 ? -2 : 2),
        40 + (i % 5) * 2.4 + w.R() - 0.5,
      ),
    );
  const sides = [put(a, 1, 36), put(b, 2, 60)];
  const alive = (us: readonly Unit[]) => us.filter((u) => !u.dead);
  for (let t = 0; t < 15 && sides.every((us) => alive(us).length); t++) {
    sides.forEach((us, i) => {
      const [to] = alive(sides[1 - i]);
      const idle = alive(us).filter((u) => !u.ord);
      if (to && idle.length) {
        w.exec(i + 1, ['move', idsOf(idle), to.x, to.z, 'amove', 'line']);
      }
    });
    run(w, 10);
  }
  return sides.map((us) => alive(us).reduce((n, u) => n + u.hp / u.max, 0) / us.length);
}

export interface Coast {
  w: World;
  dock: Building;
  /** Puts ships into the water some tiles from the dock, on the way to the middle of the sea. */
  ships: (type: UnitId, owner: number, n: number, away: number) => Unit[];
  off: (u: { x: number; z: number }) => number;
}

/** The home of a computer player on an island, with a dock. The other player is a person who does nothing. */
export function coast(seed = 3): Coast {
  const w = new World({
    map: 'isles',
    ...landFor('standard', 1),
    seed,
    start: 'standard',
    popCap: 200,
    players: [
      { name: 'Computer', faction: 'iron', color: '#fff', ai: 'hard' },
      { name: 'Person', faction: 'iron', color: '#000', ai: null },
    ],
  });
  const tc = w.blds.find((b) => b.owner === 1);
  if (!tc) {
    throw new Error('no home');
  }
  let at: [number, number, number] | undefined;
  for (let z = 1; z < w.N - 5; z++) {
    for (let x = 1; x < w.N - 5; x++) {
      const d = Math.hypot(x - tc.x, z - tc.z);
      if (d > 14 && (!at || d < at[2]) && canPlace(w, 'dock', x, z, 0, 1, false)) {
        at = [x, z, d];
      }
    }
  }
  if (!at) {
    throw new Error('no room for a dock');
  }
  const dock = w.addBuilding('dock', 1, at[0], at[1], true);
  w.nav.regions();
  const [px, pz] = w.nav.nearest(dock.x, dock.z, 1) ?? [0, 0];
  const sea = w.nav.compAt(px, pz, 1);
  // the way out to sea: water that is further and further from the dock
  const [ox, oz] = [dock.x - tc.x, dock.z - tc.z];
  const l = Math.hypot(ox, oz);
  const ships: Coast['ships'] = (type, owner, n, away) =>
    Array.from({ length: n }, (_, i) => {
      const q = w.nav.nearest(
        dock.x + (ox / l) * (away + (i % 3) * 1.5),
        dock.z + (oz / l) * (away + (i % 3) * 1.5) + Math.floor(i / 3) * 1.5,
        1,
        sea,
      );
      if (!q) {
        throw new Error('no water');
      }
      return w.addUnit(type, owner, q[0], q[1]);
    });
  return { w, dock, ships, off: (u) => Math.hypot(u.x - dock.x, u.z - dock.z) };
}
