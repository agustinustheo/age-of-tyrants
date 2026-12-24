// The players and what stands on the map when a battle begins.
import { aiInit } from './ai/mind.ts';
import type { StartId, UnitId } from './data/ids.ts';
import { DIFFICULTY } from './data/rules.ts';
import type { UnitStats } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { addBuilding, addRes, addUnit } from './entities.ts';
import { isAnimal } from './map/types.ts';
import { applyTech } from './rules.ts';
import { plainStats } from './stats.ts';
import type { BattleConfig, Player, ResourceType, SeatConfig } from './types.ts';
import type { World } from './world.ts';

const START: Record<StartId, readonly [f: number, w: number, g: number, s: number]> = {
  standard: [200, 200, 100, 200],
  high: [1000, 1000, 600, 500],
  tyrant: [6000, 6000, 5000, 4000],
};
const AMOUNT: Record<ResourceType, number> = {
  tree: 100,
  berry: 125,
  gold: 800,
  stone: 350,
  fish: 250,
  carcass: 0,
  relic: 0,
};

/** Player 0 owns the animals. It has no sight, stock, market or score, so those are left out. */
export function nature(): Player {
  const us = {} as Record<UnitId, UnitStats>;
  for (const k of Object.keys(UNITS) as UnitId[]) {
    us[k] = plainStats(UNITS[k]);
  }
  const gaia: Partial<Player> & Pick<Player, 'id'> = {
    id: 0,
    name: 'Gaia',
    faction: 'iron',
    color: '#d9d2bd',
    team: 99,
    res: {} as Player['res'],
    m: {} as Player['m'],
    techs: new Set(),
    age: 0,
    dead: false,
    us,
    bs: {} as Player['bs'],
  };
  return gaia as Player;
}

export function newPlayer(cfg: BattleConfig, seat: SeatConfig, id: number): Player {
  const [f, w, g, s] = START[cfg.start || 'standard'];
  const extra = seat.ai ? DIFFICULTY[seat.ai].start : 0;
  const tiles = cfg.size * cfg.size;
  return {
    id,
    name: seat.name,
    faction: seat.faction,
    color: seat.color,
    team: seat.team ?? id,
    aiLevel: seat.ai || null,
    ai: null,
    res: { f: f + extra, w: w + extra, g: g + extra, s },
    age: 0,
    techs: new Set(),
    pop: 0,
    cap: 0,
    dead: false,
    vis: new Uint8Array(tiles),
    exp: new Uint8Array(tiles),
    stat: { kills: 0, lost: 0, razed: 0, gathered: 0, trained: 0, converted: 0 },
    alarm: 0,
    market: { f: 100, w: 100, s: 130 },
    // computeStats fills these in
    us: {} as Player['us'],
    bs: {} as Player['bs'],
    names: {},
    m: {} as Player['m'],
  };
}

export function populate(world: World): void {
  const m = world.map;
  m.starts.forEach((s, i) => {
    const p = i + 1;
    const tc = addBuilding(world, 'tc', p, s.x - 2, s.z - 2, true);
    for (let k = 0; k < 4; k++) {
      addUnit(world, 'villager', p, s.x - 1.5 + k, s.z + 3.2);
    }
    addUnit(world, 'flanker', p, s.x + 3.4, s.z + 1);
    if (world.cfg.start === 'tyrant') {
      for (const a of ['age1', 'age2', 'age3'] as const) {
        applyTech(world, world.players[p], a);
      }
    }
    if (world.players[p].aiLevel) {
      aiInit(world.players[p], tc);
    }
  });
  for (const t of m.things) {
    if (isAnimal(t)) {
      addUnit(world, t.t, t.owner || 0, t.x + 0.5, t.z + 0.5);
    } else {
      addRes(world, t.t, t.x, t.z, AMOUNT[t.t]);
    }
  }
}
