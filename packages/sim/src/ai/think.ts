// The computer player. It works through the same rules a person has: it pays, queues and waits like everyone.
import { DIFFICULTY } from '../data/rules.ts';
import { hypot } from '../exact.ts';
import type { Mind, Player } from '../types.ts';
import type { World } from '../world.ts';
import { commandArmy, fetchRelics, pickFoe } from './army.ts';
import {
  balanceMarket,
  buildHouse,
  planNextAge,
  researchSomething,
  trainVillagers,
} from './economy.ts';
import { employFishers, employVillagers } from './gatherers.ts';
import { buildTown, sendBuildersToSites } from './town.ts';
import type { Turn } from './turn.ts';

/** One decision. How often it comes depends on the difficulty. */
export function think(world: World, p: Player): void {
  const ai = p.ai;
  if (!ai) {
    return;
  }
  const t = look(world, p, ai);
  trainVillagers(t);
  buildHouse(t);
  planNextAge(t);
  buildTown(t);
  sendBuildersToSites(t);
  employVillagers(t);
  employFishers(t);
  balanceMarket(t);
  researchSomething(t);
  commandArmy(t);
  fetchRelics(t);
}

function look(world: World, p: Player, ai: Mind): Turn {
  ai.n++;
  const units = world.units.filter((u) => u.owner === p.id && !u.dead);
  const blds = world.blds.filter((b) => b.owner === p.id);
  const done = blds.filter((b) => b.done);
  const tc = done.find((b) => b.type === 'tc');
  if (tc) {
    ai.home = { x: tc.x, z: tc.z };
  }
  if (ai.n % 25 === 1) {
    pickFoe(world, p, ai);
  }
  const { home, threat } = ai;
  const close =
    threat && world.tick - threat.t < 200 && hypot(threat.x - home.x, threat.z - home.z) < 30;
  const kind = world.map.kind;
  return {
    world,
    p,
    ai,
    D: DIFFICULTY[p.aiLevel ?? 'normal'],
    units,
    blds,
    done,
    building: blds.filter((b) => !b.done),
    villagers: units.filter((u) => u.type === 'villager' && !u.inside),
    fishers: units.filter((u) => u.type === 'fishingShip'),
    home,
    tc,
    threat: close ? threat : null,
    saving: false,
    reserved: {},
    noLand: !ai.reach,
    naval: kind === 'isles' || kind === 'river' || kind === 'fjord',
  };
}
