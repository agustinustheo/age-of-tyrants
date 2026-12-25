// Calling the allies for help: the order, and what the caller and the allies hear of it.
import type { EventOf } from '@tyrants/sim';
import { alliesOf, callWait, raidOn } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import { answerLines } from './answers.ts';
import type { Battle } from './game.ts';

/** Milliseconds a call may take to come back from the others in a match. */
const ECHO = 3000;
/** When this page last sent a call to the others. */
let sent = -ECHO;

/** This player still plays, and has an ally who does. */
export const hasAllies = (g: Battle): boolean =>
  !g.show && !g.w.players[g.me].dead && alliesOf(g.w, g.w.players[g.me]).length > 0;

/** They are attacked, and the last call was long enough ago. */
export const mayCall = (g: Battle): boolean =>
  hasAllies(g) && !callWait(g.w, g.w.players[g.me]) && !!raidOn(g.w, g.w.players[g.me]);

/** How to see where it happens, for the end of a message. A phone has no keys. */
export const howToLook = (more = ''): string =>
  matchMedia('(pointer: coarse)').matches
    ? 'Tap the red circle on the map to look.'
    : `Press Space to look${more}.`;

export function callAllies(g: Battle): void {
  const now = performance.now();
  if (!hasAllies(g) || (g.net && now - sent < ECHO)) {
    return;
  }
  const r = g.cmd(['call']);
  if (typeof r === 'string') {
    g.say(r, 'no');
  } else if (g.net) {
    sent = now;
  } else {
    g.drain(); // the answers are here at once, also in a pause
  }
}

export function tellCall(g: Battle, e: EventOf<'call'>): void {
  const { w, me, ui } = g;
  const caller = w.players[e.p];
  if (e.p === me) {
    play('call');
    ui.ping(e.x, e.z);
    const people = alliesOf(w, caller).filter((q) => !q.ai);
    for (const line of answerLines(
      e.answers,
      people.map((q) => q.name),
      (i) => w.players[i].name,
    )) {
      ui.log(line);
    }
  } else if (!w.players[me].dead && !w.foe(me, e.p)) {
    play('call');
    g.alarm = { t: 'alarm', p: me, x: e.x, z: e.z, b: false };
    ui.ping(e.x, e.z);
    ui.log(`${caller.name} calls for help! ${howToLook()}`, true);
  }
}
