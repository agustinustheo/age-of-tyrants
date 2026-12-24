// Seeded random maps. Pure data, no rendering.
import type { MapId } from '../data/ids.ts';
import { layGround, placeLandmarks, placeStarts, raiseHills } from './land.ts';
import { noise2, rng } from './random.ts';
import { placeBases, placeFish, placeForests, placeNeutral } from './things.ts';
import type { Draft, GameMap } from './types.ts';

export function generateMap(kind: MapId, N: number, players: number, seed: number): GameMap {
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
  };
  placeStarts(m);
  placeLandmarks(m);
  layGround(m);
  const hgt = raiseHills(m);
  placeBases(m);
  placeNeutral(m);
  placeForests(m);
  placeFish(m);
  return { N, ter: m.ter, hgt, starts: m.starts, things: m.things, kind, seed };
}
