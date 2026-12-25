// What a computer player remembers between two decisions.
import { DIFFICULTY } from '../data/rules.ts';
import { hypot } from '../exact.ts';
import type { Mind, Player, Point } from '../types.ts';

/** Tiles around its town center in which an enemy is a threat to the town. */
const TOWN = 30;
/** Ticks without a hit after which a fight is over. */
export const QUIET = 200;

/** Someone struck one of its people or buildings at `at`. Fights far away do not count, and do not hide one at home. */
export function alarm(ai: Mind, at: Point, tick: number, by: number, p: number): void {
  if (hypot(at.x - ai.home.x, at.z - ai.home.z) >= TOWN) {
    return;
  }
  const was = ai.threat;
  const since = was && tick - was.t < QUIET ? (was.since ?? was.t) : tick;
  ai.threat = { x: at.x, z: at.z, t: tick, id: by, since, p };
}

export function aiInit(p: Player, home: Point): void {
  p.ai = {
    home: { x: home.x, z: home.z },
    wave: 0,
    target: DIFFICULTY[p.aiLevel ?? 'normal'].army * 0.6,
    attack: 0,
    threat: null,
    scoutT: 0,
    n: 0,
    foe: 0,
    reach: true,
    cd: {},
  };
}
