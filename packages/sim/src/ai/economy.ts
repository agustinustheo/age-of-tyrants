// Villagers, houses, the next age, trade and technologies.
import { amount } from '../data/cost.ts';
import type { Age, TechId } from '../data/ids.ts';
import { TECHS } from '../data/techs.ts';
import { cancel, research, trade, train } from '../production.ts';
import { can, researching, tCost, techOk } from '../rules.ts';
import { startBuilding } from './town.ts';
import type { Turn } from './turn.ts';
import { afford, isMilitary } from './turn.ts';

const NEXT_AGE: Record<Age, TechId | null> = { 0: 'age1', 1: 'age2', 2: 'age3', 3: null };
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
        V.length >= villagersForAge(t) + 3 &&
        techOk(world, p, next) === null &&
        !researching(world, p, next)
      )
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

/** Moves on to the next age, or starts to save for it. */
export function planNextAge(t: Turn): void {
  const { world, p, tc } = t;
  const next = NEXT_AGE[p.age];
  if (!next || researching(world, p, next)) {
    return;
  }
  if (tc && t.villagers.length >= villagersForAge(t) && !techOk(world, p, next)) {
    // the next age goes before villagers
    if (tc.q.length && !tc.q.some((q) => q.k === 't') && can(p, tCost(p, next))) {
      while (tc.q.length) {
        cancel(world, p.id, tc.id, tc.q.length - 1);
      }
    }
    t.saving = !!research(world, p.id, tc.id, next);
  }
  if (t.threat && t.units.filter(isMilitary).length < 8 + p.age * 6) {
    t.saving = false;
  }
  if (t.saving) {
    t.reserved = tCost(p, next);
  }
}

export function balanceMarket(t: Turn): void {
  const { world, p, reserved } = t;
  if (!t.done.some((b) => b.type === 'market') || t.ai.n % 4 !== 0) {
    return;
  }
  /** Too poor for a camp where there is still wood and gold: it sells what lies around. */
  const broke = world.limits.wide && !t.saving && (p.res.w < 120 || p.res.g < 60);
  if (broke) {
    for (const k of ['s', 'f'] as const) {
      if (p.res[k] > 300 && p.res.g < 300) {
        trade(world, p.id, k, false);
      }
    }
    if (p.res.w < 120) {
      trade(world, p.id, 'w', true);
    }
  }
  for (const k of ['f', 'w', 's'] as const) {
    if (p.res[k] > 1100 + amount(reserved, k) && p.res.g < 900) {
      trade(world, p.id, k, false);
    }
    // with much gold and nothing left to cut or dig nearby, it lives off the market
    const low = world.limits.wide && k !== 's' && p.res.g > 1500 ? 500 : 100;
    if (p.res[k] < low + amount(reserved, k) && p.res.g > 420 + amount(reserved, 'g')) {
      trade(world, p.id, k, true);
    }
  }
}

export function researchSomething(t: Turn): void {
  const { world, p } = t;
  if (t.saving || t.ai.n % 3 !== 0 || t.villagers.length <= 12) {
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
    if (b && afford(t, tCost(p, id), 1.35) && !research(world, p.id, b.id, id)) {
      break;
    }
  }
}
