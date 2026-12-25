// A player who is attacked calls their allies. Where the attack is and how long the next call has to wait are worked out
// here from the battle itself, so an order holds nothing but the call. Computer allies answer at once: see ai/rescue.ts.
import { answerCall } from './ai/rescue.ts';
import { raidOn } from './raid.ts';
import { DT } from './time.ts';
import type { Player } from './types.ts';
import type { World } from './world.ts';

/** Seconds of battle from one call to the next. */
export const CALL_WAIT = 40;

export const alliesOf = (world: World, p: Player): Player[] =>
  world.players.filter((q) => q.id && q !== p && !q.dead && q.team === p.team);

/** Seconds until this player may call again. */
export function callWait(world: World, p: Player): number {
  if (p.called === undefined) {
    return 0;
  }
  return Math.max(0, Math.min(CALL_WAIT, CALL_WAIT - (world.tick - p.called) * DT));
}

/** The order. A reason when it cannot be done. */
export function callAllies(world: World, p: Player, dry: boolean): string | null {
  const allies = alliesOf(world, p);
  if (!allies.length) {
    return 'Unavailable';
  }
  const wait = Math.ceil(callWait(world, p));
  if (wait) {
    return `You can call again in ${wait} second${wait === 1 ? '' : 's'}.`;
  }
  const raid = raidOn(world, p);
  if (!raid) {
    return 'Nobody is attacking your land.';
  }
  if (!dry) {
    p.called = world.tick;
    const answers = allies.flatMap((q) => (q.ai ? [answerCall(world, q, q.ai, p, raid)] : []));
    world.ev.push({ t: 'call', p: p.id, x: raid.x, z: raid.z, answers });
  }
  return null;
}
