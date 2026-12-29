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

let lastKey = '';
let lastMap: GameMap | null = null;

function cloneMap(m: GameMap): GameMap {
  return {
    N: m.N,
    kind: m.kind,
    seed: m.seed,
    ter: m.ter.slice(),
    hgt: m.hgt.slice(),
    starts: m.starts.map((s) => ({ x: s.x, z: s.z })),
    things: m.things.map((t) => ({ ...t })),
  };
}

/** Without `land` the map is the one this seed has always given. */
export function generateMap(
  kind: MapId,
  N: number,
  players: number,
  seed: number,
  land?: LandRules,
): GameMap {
  const key = `${kind}:${N}:${players}:${seed}:${land ?? ''}`;
  if (key === lastKey && lastMap) {
    return cloneMap(lastMap);
  }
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
  let made: GameMap;
  if (m.vast) {
    const hgt = layVast(m);
    made = { N, ter: m.ter, hgt, starts: m.starts, things: m.things, kind, seed };
  } else {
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
    made = { N, ter: m.ter, hgt, starts: m.starts, things: m.things, kind, seed };
  }
  lastKey = key;
  lastMap = made;
  return cloneMap(made);
}
