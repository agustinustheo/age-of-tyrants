// Villagers, houses, the next age, trade and technologies.
import { amount } from '../data/cost.ts';
import type { Age, TechId } from '../data/ids.ts';
import { NEXT_AGE } from '../data/rules.ts';
import { TECHS } from '../data/techs.ts';
import { cancel, research, trade, train } from '../production.ts';
import type { TradeKey } from '../types.ts';
import { can, researching, tCost, techOk } from '../rules.ts';
import { act, CLICK, click, due, SEND } from './hands.ts';
import { startBuilding } from './town.ts';
import type { Turn } from './turn.ts';
import { afford, isMilitary } from './turn.ts';

/** Villagers it wants before it moves on from each age. */
const AGE_AT: Record<Age, number> = { 0: 16, 1: 25, 2: 38, 3: Infinity };

/** What to research, most wanted first. */
const GOALS: readonly TechId[] = [
  'loom',
  'axe1',
  'farm1',
  'wheelbarrow',
  'gold1',
  'forge1',
  'arrow1',
  'bard1',
  'mail1',
  'militia2',
  'bloodlines',
  'gillnets',
  'bones',
  'axe2',
  'farm2',
  'handcart',
  'archer2',
  'spear2',
  'skirm2',
  'flank2',
  'militia3',
  'arrow2',
  'forge2',
  'bard2',
  'mail2',
  'pad1',
  'thumbring',
  'squires',
  'husbandry',
  'harness',
  'talons',
  'galley2',
  'careen',
  'ballistics',
  'gold2',
  'masonry',
  'flak',
  'forge3',
  'arrow3',
  'bard3',
  'mail3',
  'militia4',
  'spear3',
  'archer3',
  'guard2',
  'lancer2',
  'dune2',
  'ram2',
  'spine2',
  'chemistry',
  'siegeEng',
  'conscription',
  'axe3',
  'farm3',
  'hoardings',
];

function villagersForAge(t: Turn): number {
  return Math.min(t.D.vills - 4, AGE_AT[t.p.age] * (t.D.vills < 30 ? 0.62 : 1));
}

export function trainVillagers(t: Turn): void {
  const { world, p, villagers: V } = t;
  const next = NEXT_AGE[p.age];
  const queued = () =>
    t.done.reduce((s, b) => s + b.q.filter((q) => q.id === 'villager').length, 0);
  for (const b of t.done) {
    if (
      b.type === 'tc' &&
      b.q.length < 2 &&
      V.length + t.abroad.length + queued() < t.D.vills &&
      !(
        next &&
        V.length >= villagersForAge(t) + (t.D.keen ? 9 : 3) &&
        techOk(world, p, next) === null &&
        !researching(world, p, next)
      ) &&
      can(p, p.us.villager.cost) &&
      click(t, b)
    ) {
      train(world, p.id, b.id, 'villager');
    }
  }
}

export function buildHouse(t: Turn): void {
  const { p } = t;
  if (
    p.cap - p.pop < 4 + p.age * 4 &&
    p.cap < (t.world.cfg.popCap || 200) &&
    t.building.filter((b) => b.type === 'house').length < 1 + p.age
  ) {
    startBuilding(t, 'house', t.home, 5, 15);
  }
}

/** The age it could move on to now if it had the price, or null. */
function ageAhead(t: Turn): TechId | null {
  const { world, p, tc } = t;
  const next = NEXT_AGE[p.age];
  return next &&
    tc &&
    !researching(world, p, next) &&
    t.villagers.length >= villagersForAge(t) &&
    !techOk(world, p, next)
    ? next
    : null;
}

/** Moves on to the next age. */
export function planNextAge(t: Turn): void {
  const { world, p, tc } = t;
  const next = ageAhead(t);
  if (!next || !tc || !can(p, tCost(p, next)) || !act(t, SEND)) {
    return;
  }
  // the next age goes before villagers
  if (!tc.q.some((q) => q.k === 't')) {
    while (tc.q.length) {
      cancel(world, p.id, tc.id, tc.q.length - 1);
    }
  }
  research(world, p.id, tc.id, next);
  t.saving = false;
  t.reserved = {};
}

/** Whether it saves for the next age, so that nothing else uses up the price. */
export function saveForAge(t: Turn): void {
  const { p } = t;
  const next = ageAhead(t);
  if (!next) {
    return;
  }
  t.saving = true;
  if (t.threat && t.units.filter(isMilitary).length < 8 + p.age * 6) {
    t.saving = false;
  }
  if (t.saving) {
    t.reserved = tCost(p, next);
  }
}

export function deal(t: Turn, k: TradeKey, buy: boolean): void {
  if (!trade(t.world, t.p.id, k, buy, true) && act(t, CLICK)) {
    trade(t.world, t.p.id, k, buy);
  }
}

export function balanceMarket(t: Turn): void {
  const { world, p, reserved } = t;
  if (!t.done.some((b) => b.type === 'market') || !due(t, 4)) {
    return;
  }
  /** Too poor for a camp where there is still wood and gold: it sells what lies around. */
  const broke = world.limits.wide && !t.saving && (p.res.w < 120 || p.res.g < 60);
  if (broke) {
    for (const k of ['s', 'f'] as const) {
      if (p.res[k] > 300 && p.res.g < 300) {
        deal(t, k, false);
      }
    }
    if (p.res.w < 120) {
      deal(t, 'w', true);
    }
  }
  for (const k of ['f', 'w', 's'] as const) {
    if (p.res[k] > 1100 + amount(reserved, k) && p.res.g < 900) {
      deal(t, k, false);
    }
    // with much gold and nothing left to cut or dig nearby, it lives off the market
    const low = world.limits.wide && k !== 's' && p.res.g > 1500 ? 500 : 100;
    if (p.res[k] < low + amount(reserved, k) && p.res.g > 420 + amount(reserved, 'g')) {
      deal(t, k, true);
    }
  }
}

export function researchSomething(t: Turn): void {
  const { world, p } = t;
  if (t.saving || !due(t, 3) || t.villagers.length <= 12) {
    return;
  }
  const own: TechId[] = [`ut_${p.faction}`, `elite_${p.faction}`];
  for (const id of [...GOALS, ...own]) {
    const T = TECHS[id];
    if (p.techs.has(id) || techOk(world, p, id)) {
      continue;
    }
    const line = T.line;
    if (line && !t.units.some((u) => u.type === line[0])) {
      continue;
    }
    const b = t.done.find((b) => b.type === T.at && b.q.length < 1);
    if (
      b &&
      afford(t, tCost(p, id), t.D.keen ? 1.15 : 1.35) &&
      !research(world, p.id, b.id, id, true)
    ) {
      if (click(t, b)) {
        research(world, p.id, b.id, id);
      }
      break;
    }
  }
}
