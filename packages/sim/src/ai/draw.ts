// Long battles in which nobody gets the better of the other, above all across the sea: a computer player on vast land
// then saves for a Wonder, so that somebody has to win.
import { bCost, bldOk, can } from '../rules.ts';
import { startBuilding } from './town.ts';
import type { Turn } from './turn.ts';
import { count, isMilitary } from './turn.ts';

/** Seconds of battle and attacks after which it no longer believes in conquest. */
const LONG = 3600;
const WAVES = 6;

export function endDraw(t: Turn): void {
  const { world, p, ai } = t;
  if (
    !world.limits.vast ||
    t.D.bands || // the easiest one leaves the time to its opponent
    world.time < LONG ||
    ai.wave < WAVES ||
    p.age < 3 ||
    count(t, 'wonder') ||
    bldOk(world, p, 'wonder')
  ) {
    return;
  }
  const cost = bCost(p, 'wonder');
  if (can(p, cost)) {
    startBuilding(t, 'wonder', t.home, 6, 24);
  } else if (!t.threat || t.units.filter(isMilitary).length >= 20) {
    t.saving = true;
    t.reserved = cost;
  }
}
