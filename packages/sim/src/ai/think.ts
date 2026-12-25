// The computer player. It works through the same rules a person has: it pays, queues and waits like everyone.
import { DIFFICULTY } from '../data/rules.ts';
import { hypot } from '../exact.ts';
import type { Mind, Player, Point, Unit } from '../types.ts';
import { DT } from '../time.ts';
import type { World } from '../world.ts';
import { commandArmy, fetchRelics, pickFoe, raiseArmy } from './army.ts';
import { endDraw, saveForWonder } from './draw.ts';
import {
  balanceMarket,
  buildHouse,
  planNextAge,
  saveForAge,
  researchSomething,
  trainVillagers,
} from './economy.ts';
import { employFishers, employSettlers, employVillagers } from './gatherers.ts';
import { manageFleet } from './fleet.ts';
import type { JobId } from './hands.ts';
import { doJobs, rest } from './hands.ts';
import { QUIET } from './mind.ts';
import { manageFerries } from './overseas.ts';
import { watchAllies } from './guard.ts';
import { helpAllies } from './rescue.ts';
import { buildTown, sendBuildersToSites } from './town.ts';
import type { Turn } from './turn.ts';

/** Everything it does, most wanted first. An attack on its town goes before all of it. */
const JOBS: readonly (readonly [JobId, (t: Turn) => void])[] = [
  ['aid', watchAllies],
  ['aid', helpAllies],
  ['villagers', trainVillagers],
  ['houses', buildHouse],
  ['age', planNextAge],
  ['wonder', endDraw],
  ['town', buildTown],
  ['sites', sendBuildersToSites],
  ['work', employVillagers],
  ['settlers', employSettlers],
  ['boats', employFishers],
  ['market', balanceMarket],
  ['research', researchSomething],
  ['train', raiseArmy],
  ['army', commandArmy],
  ['fleet', manageFleet],
  ['relics', fetchRelics],
  ['ferries', manageFerries],
];

/** One decision. How often it comes depends on the difficulty. */
export function think(world: World, p: Player): void {
  const ai = p.ai;
  if (!ai) {
    return;
  }
  const t = look(world, p, ai);
  saveForAge(t);
  saveForWonder(t);
  doJobs(t, JOBS);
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
  const D = DIFFICULTY[p.aiLevel ?? 'normal'];
  // it takes a moment to see the alarm, to look there and to choose who goes
  const close =
    threat &&
    world.tick - threat.t < QUIET &&
    (world.tick - (threat.since ?? threat.t)) * DT >= D.react &&
    hypot(threat.x - home.x, threat.z - home.z) < 30;
  const kind = world.map.kind;
  const workers = units.filter((u) => u.type === 'villager' && !u.inside);
  const abroad = new Set(world.limits.wide && !ai.reach ? awayFrom(world, home, workers) : []);
  return {
    world,
    p,
    ai,
    D,
    hands: rest(world, ai, D),
    units,
    blds,
    done,
    building: blds.filter((b) => !b.done),
    villagers: abroad.size ? workers.filter((u) => !abroad.has(u)) : workers,
    abroad: [...abroad],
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

/** Those who are on other land than home. */
function awayFrom(world: World, home: Point, us: readonly Unit[]): Unit[] {
  const { nav } = world;
  const q = nav.nearest(home.x, home.z + 3, 0, 0, -1, 10);
  const land = q ? nav.compAt(q[0], q[1], 0) : 0;
  return us.filter((u) => {
    const c = nav.compAt(u.x, u.z, 0);
    return land > 0 && c > 0 && c !== land && !nav.pocket(u.x, u.z, 0);
  });
}
