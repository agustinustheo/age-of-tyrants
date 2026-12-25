// Seeded random maps. Pure data, no rendering.
import type { MapId } from '../data/ids.ts';
import type { LandRules } from '../data/land.ts';
import { landRules } from '../data/land.ts';
import { keepWaysFree, layGround, placeLandmarks, placeStarts, raiseHills } from './land.ts';
import { noise2, rng } from './random.ts';
import { openWays, placeSites } from './sites.ts';
import { placeBases, placeFish, placeForests, placeIslands, placeNeutral } from './things.ts';
import type { Draft, GameMap } from './types.ts';
import { layVast } from './vast/layout.ts';
import { digHomePonds, placeHomePonds, stockWaters } from './water.ts';

/** Without `land` the map is the one this seed has always given. */
export function generateMap(
  kind: MapId,
  N: number,
  players: number,
  seed: number,
  land?: LandRules,
): GameMap {
  const R = rng(seed);
  const m: Draft = {
    kind,
    seed,
    N,
    players,
    R,
    F: noise2(seed & 0xffff),
    G: noise2((seed >>> 3) + 77),
    ter: new Uint8Array(N * N),
    used: new Uint8Array(N * N),
    spin: R() * Math.PI * 2,
    starts: [],
    things: [],
    extra: [],
    oases: [],
    homes: [],
    ...landRules(land),
  };
  if (m.vast) {
    const hgt = layVast(m);
    return { N, ter: m.ter, hgt, starts: m.starts, things: m.things, kind, seed };
  }
  placeStarts(m);
  if (m.fish) {
    placeHomePonds(m);
  }
  placeLandmarks(m);
  layGround(m);
  digHomePonds(m);
  const hgt = raiseHills(m);
  keepWaysFree(m);
  placeBases(m);
  if (m.wide) {
    placeIslands(m);
    const sites = placeSites(m);
    placeForests(m);
    openWays(m, [...sites, ...m.extra.map((e) => ({ x: Math.round(e.x), z: Math.round(e.z) }))]);
  } else {
    placeNeutral(m);
    placeForests(m);
  }
  if (m.fish) {
    stockWaters(m);
  } else {
    placeFish(m);
  }
  return { N, ter: m.ter, hgt, starts: m.starts, things: m.things, kind, seed };
}
