// Long battles in which nobody gets the better of the other, above all across the sea: a computer player on vast land
// then saves for a Wonder, so that somebody has to win.
import { amount } from '../data/cost.ts';
import { bCost, bldOk, can } from '../rules.ts';
import { deal } from './economy.ts';
import { startBuilding } from './town.ts';
import type { Turn } from './turn.ts';
import { count, isMilitary } from './turn.ts';

/** Seconds of battle after which it no longer believes in conquest. */
const LONG = 3600;

const believes = (t: Turn): boolean =>
  !t.world.limits.vast ||
  t.D.bands === true || // the easiest one leaves the time to its opponent
  t.world.time < LONG ||
  t.p.age < 3 ||
  count(t, 'wonder') > 0 ||
  !!bldOk(t.world, t.p, 'wonder');

/** Keeps the price of a Wonder back. */
export function saveForWonder(t: Turn): void {
  if (!believes(t) && (!t.threat || t.units.filter(isMilitary).length >= 20)) {
    t.saving = true;
    t.reserved = bCost(t.p, 'wonder');
  }
}

/** Builds it, or buys what is still missing with what it has too much of. */
export function endDraw(t: Turn): void {
  const { p } = t;
  if (believes(t)) {
    return;
  }
  const cost = bCost(p, 'wonder');
  if (can(p, cost)) {
    startBuilding(t, 'wonder', t.home, 6, 24);
    return;
  }
  if (!t.done.some((b) => b.type === 'market')) {
    return;
  }
  for (const k of ['f', 'w', 's'] as const) {
    const more = p.res[k] - amount(cost, k);
    if (more < 0 && p.res.g > amount(cost, 'g') + 150) {
      deal(t, k, true);
    } else if (more > 300 && p.res.g < amount(cost, 'g') + 150) {
      deal(t, k, false);
    }
  }
}
