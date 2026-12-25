// The rules of rooms: who may open one, who may go in, and how much anyone may ask. Both servers follow them.
export { home, sameSite } from './asker.ts';
export {
  Allowance,
  AT_ONCE,
  Bucket,
  type BucketState,
  Buckets,
  CONNECTS,
  EMPTY,
  HELLO,
  LONGEST,
  OPENINGS,
  PLACES,
  type Rate,
  REMEMBER,
  SILENCE,
  tooLong,
  WATCHERS,
  WRONG,
} from './limits.ts';
export { mayOpen, type Opening } from './open.ts';
export { type Coming, entry, type Guest, Room, samePass } from './room.ts';
export { BadSetting, readOrigins, readPublicUrl, type Settings, whole, yes } from './settings.ts';
