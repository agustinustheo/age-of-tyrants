// Buildings that keep training: each orders the next one when it can pay for it and there is room, and waits quietly
// otherwise.
import { amount, costKeys } from './data/cost.ts';
import type { UnitId } from './data/ids.ts';
import { NEXT_AGE } from './data/rules.ts';
import { unlockedUnits } from './data/select.ts';
import { UNITS } from './data/units.ts';
import { train } from './production.ts';
import { can, researching, tCost, techOk, unitOk } from './rules.ts';
import { hint } from './steady.ts';
import type { Building, Player } from './types.ts';
import type { World } from './world.ts';

/** Ticks between two looks at what can be paid. */
const LOOK = 10;

/** These buildings go on training this unit, or stop. One building repeats one unit. */
export function setRepeat(
  world: World,
  p: Player,
  ids: readonly number[],
  type: UnitId,
  on: boolean,
  dry: boolean,
): string | null {
  const at = ids
    .map((i) => world.getBuilding(i))
    .filter((b) => b !== undefined)
    .filter((b) => b.owner === p.id && b.done && unlockedUnits(p.faction, b.type).includes(type));
  if (!at.length) {
    return 'Unavailable';
  }
  const why = on ? unitOk(p, type) : null;
  if (!why && !dry) {
    for (const b of at) {
      b.rep = on ? type : b.rep === type ? undefined : b.rep;
      b.due = undefined;
    }
  }
  return why;
}

/** Repeat training leaves the price of the next age alone, or no longer. */
export function setSaving(world: World, p: Player, on: boolean, dry: boolean): string | null {
  const id = NEXT_AGE[p.age];
  if (on && (!id || researching(world, p, id))) {
    return 'Unavailable';
  }
  const why = on && id ? techOk(world, p, id) : null;
  if (!why && !dry) {
    p.plan = { ...p.plan, save: on ? 1 : undefined, told: { ...p.plan?.told, ready: undefined } };
  }
  return why;
}

/** Called on every tick for everyone who plays themselves. */
export function trainAgain(world: World, p: Player): void {
  if (p.ai || (world.tick + p.id) % LOOK) {
    return;
  }
  const { plan } = p;
  const next = NEXT_AGE[p.age];
  const left = { ...p.res };
  if (plan?.save && next) {
    if (can(p, tCost(p, next)) && !plan.told?.ready) {
      plan.told = { ...plan.told, ready: 1 };
      world.ev.push({ t: 'hint', p: p.id, what: 'ready' });
    }
    const price = tCost(p, next);
    for (const k of costKeys(price)) {
      left[k] -= amount(price, k);
    }
  }
  const waiting: Building[] = [];
  let coming = 0;
  for (const b of world.blds) {
    if (b.owner !== p.id) {
      continue;
    }
    for (const q of b.q) {
      coming += q.k === 'u' ? UNITS[q.id].pop : 0;
    }
    if (b.rep && b.done && !b.q.length) {
      b.due ??= world.tick;
      waiting.push(b);
    }
  }
  // who has waited longest goes first, and the others do not eat up its price: or cheap units would always win
  waiting.sort((a, b) => (a.due ?? 0) - (b.due ?? 0) || a.id - b.id);
  for (const b of waiting) {
    const type = b.rep;
    if (!type) {
      continue;
    }
    if (p.pop + coming + UNITS[type].pop > p.cap) {
      if (p.cap < (world.cfg.popCap || 200)) {
        hint(world, p, 'houses');
      }
      continue;
    }
    const { cost } = p.us[type];
    const pays = costKeys(cost).every((k) => left[k] >= amount(cost, k));
    for (const k of costKeys(cost)) {
      left[k] -= amount(cost, k);
    }
    if (pays && !train(world, p.id, b.id, type)) {
      coming += UNITS[type].pop;
      b.due = undefined;
    }
  }
}
