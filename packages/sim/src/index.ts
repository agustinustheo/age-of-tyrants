// The game rules. No DOM and no rendering: it runs in the page, in tests and on a server alike.
export * from './data/index.ts';
export * from './types.ts';
export * from './exact.ts';
export * from './time.ts';
export { rng, noise2, type Noise, type Random } from './map/random.ts';
export { TER, WATER_Y, type GameMap, type Thing } from './map/types.ts';
export { generateMap } from './map/generate.ts';
export { DOM, Nav, rectDist, type DomainIndex } from './path.ts';
export { findPlace } from './ai/town.ts';
export { readSave, type SaveFault } from './check-save.ts';
export { readCopy, type WorldCopy } from './copy.ts';
export { alliesOf, callWait, CALL_WAIT } from './call.ts';
export { raidOn, type Raid } from './raid.ts';
export { SAVE_FORMAT } from './save.ts';
export { FARM_LEAVES, FOCUSES } from './steady.ts';
export { World } from './world.ts';
