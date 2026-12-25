// Playing together: the match, and the ways players reach each other.
export * from './messages/check.ts';
export { readCode, showCode } from './messages/code.ts';
export * from './messages/match.ts';
export * from './messages/relay.ts';
export { findHub } from './link/find.ts';
export { findServer, fullToday } from './link/socket.ts';
export type { Entry, Failure, Hub, Link, RoomConnection } from './link/types.ts';
export { Match, type Drift, type MatchEvents, type Who } from './match/match.ts';
export { locksOf, opens, sha256, tagOf } from './match/proof.ts';
export { behind, setupOf } from './match/setup.ts';
export { squeeze, unsqueeze } from './match/squeeze.ts';
