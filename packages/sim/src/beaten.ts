// Who is beaten: a kingdom with nobody left who can fight, no way to win, and no way to get anybody. The rule was checked
// with TLA+ against every kind of kingdom there can be: spec/README.md says how. Nobody hangs on without hope, and nobody
// falls who could still fight. When nobody left can grow again, a countdown ends the battle: see everySecond in step.ts.
import { BUILDINGS } from './data/buildings.ts';
import { amount, costKeys } from './data/cost.ts';
import type { UnitId } from './data/ids.ts';
import { unlockedUnits } from './data/select.ts';
import type { Cost } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { bCost, can, hasBuilding, unitOk } from './rules.ts';
import type { Building, Player } from './types.ts';
import type { World } from './world.ts';

/** Anyone but animals and the boats without weapons. A villager defends themself, and a shaman turns enemies. */
const fights = (type: UnitId): boolean =>
  UNITS[type].cat !== 'animal' && type !== 'fishingShip' && type !== 'transport';

/** Can this player still fight, win, or get somebody who does? */
export function canGoOn(world: World, p: Player): boolean {
  if (world.units.some((u) => u.owner === p.id && fights(u.type))) {
    return true;
  }
  const usable = usableOf(world, p);
  if (usable.some((b) => b.type === 'wonder') || holdsRelics(world, p)) {
    return true;
  }
  return canTrain(world, p, usable, fights);
}

/**
 * Can this player build up again, as far as a Wonder? That takes villagers, and a Town Center or the age to build one.
 * While anybody can, they can bring the battle to an end: spec/Hunt.tla.
 */
export function canGrow(world: World, p: Player): boolean {
  const usable = usableOf(world, p);
  const villagers = world.units.some((u) => u.owner === p.id && u.type === 'villager');
  return villagers
    ? p.age >= BUILDINGS.tc.age || usable.some((b) => b.type === 'tc')
    : canTrain(world, p, usable, (t) => t === 'villager');
}

/** What stands, and what is begun while somebody can finish it: an ally's villagers can too. */
function usableOf(world: World, p: Player): Building[] {
  const { units, players } = world;
  const helped = units.some((u) => u.type === 'villager' && players[u.owner].team === p.team);
  return world.blds.filter((b) => b.owner === p.id && (b.done || helped));
}

/** Can this player still get one of these, with what is left and without villagers? */
function canTrain(
  world: World,
  p: Player,
  usable: readonly Building[],
  wanted: (type: UnitId) => boolean,
): boolean {
  // without a house, a Town Center or a Castle there is room for nobody
  if (!usable.some((b) => world.S(b).pop)) {
    return false;
  }
  const sells = usable.some((b) => b.type === 'market');
  const res = means(world, p);
  const gets = (purse: Player['res']) =>
    usable.some((b) =>
      unlockedUnits(p.faction, b.type).some(
        (t) => wanted(t) && !unitOk(p, t) && affords(p, purse, p.us[t].cost, sells),
      ),
    );
  if (gets(res)) {
    return true;
  }
  // fishing brings food without end, but a boat that is not there yet has to be paid for first
  const boats = world.units.some((u) => u.owner === p.id && u.type === 'fishingShip');
  const { cost } = p.us.fishingShip;
  return (
    usable.some((b) => b.type === 'dock') &&
    (boats || affords(p, res, cost, sells)) &&
    gets({ ...res, f: Infinity, w: res.w - (boats ? 0 : amount(cost, 'w')) })
  );
}

/** What a player without villagers can still lay hands on. A relic brings gold without end. */
function means(world: World, p: Player): Player['res'] {
  const res = { ...p.res };
  const back = (cost: Cost, part: number) => {
    for (const k of costKeys(cost)) {
      res[k] += amount(cost, k) * part;
    }
  };
  for (const b of world.blds) {
    if (b.owner === p.id) {
      // what is in training can be called off, and a site torn down
      for (const q of b.q) {
        back(q.c, 1);
      }
      if (!b.done) {
        back(bCost(p, b.type), 1 - b.prog);
      }
      if (b.relics) {
        res.g = Infinity;
      }
    }
  }
  return res;
}

/** Is this enough to pay, after selling at a Market what is left over and buying what is missing? See `trade`. */
function affords(p: Player, res: Player['res'], cost: Cost, sells: boolean): boolean {
  if (!sells) {
    return can({ res }, cost);
  }
  const fee = Math.max(0.05, p.m.fee);
  let gold = res.g - amount(cost, 'g');
  for (const k of ['f', 'w', 's'] as const) {
    let over = res[k] - amount(cost, k);
    let price = p.market[k];
    if (over === Infinity) {
      return true;
    }
    for (; over >= 100; over -= 100) {
      gold += Math.round(price * (1 - fee));
      price = Math.max(20, price - 3);
    }
    for (; over < 0; over += 100) {
      gold -= Math.round(price * (1 + fee));
      price = Math.min(900, price + 3);
    }
  }
  return gold >= 0;
}

/** Are all the relics of this map in the shrines of this player? One alone does not win a battle. */
export function holdsRelics(world: World, p: Player): boolean {
  const own = world.blds.reduce((s, b) => s + (b.owner === p.id ? b.relics : 0), 0);
  return own > 1 && own === allRelics(world);
}

const allRelics = (world: World): number =>
  world.blds.reduce((s, b) => s + b.relics, 0) +
  world.ress.filter((r) => r.type === 'relic').length +
  world.units.filter((u) => u.relic).length;

/**
 * A computer player gives up earlier: without villagers, a town that can train one, or six units. One that only minds the
 * town of somebody who has gone does not, because they may come back.
 */
const givesUp = (world: World, p: Player): boolean =>
  !!world.cfg.players[p.id - 1].ai &&
  !world.units.some((u) => u.owner === p.id && u.type === 'villager') &&
  (!hasBuilding(world, p, 'tc') || p.res.f < 50) &&
  world.units.filter((u) => u.owner === p.id).length < 6;

/** Who falls in this second, and why. Somebody always stays: when every side would fall, the strongest one wins. */
export function beaten(world: World): { p: Player; why?: 'town' }[] {
  const left = world.players.filter((p) => p.id && !p.dead);
  const fallen = left.filter((p) => !canGoOn(world, p) || givesUp(world, p));
  const rest = left.filter((p) => !fallen.includes(p));
  if (left.length && !rest.length) {
    const winner = strongest(world, left);
    return fallen.filter((p) => p.team !== winner).map((p) => ({ p }));
  }
  const towns = lostTowns(world, rest);
  return [...towns.map((p) => ({ p, why: 'town' as const })), ...fallen.map((p) => ({ p }))];
}

/**
 * Who is beaten because their side has no Town Center and nobody on it may build one yet. When that is true of every side
 * left, nobody is: then they fight to the last.
 */
function lostTowns(world: World, left: readonly Player[]): Player[] {
  const goesOn = new Set(
    left
      .filter(
        (p) =>
          p.age >= BUILDINGS.tc.age || world.blds.some((b) => b.owner === p.id && b.type === 'tc'),
      )
      .map((p) => p.team),
  );
  return goesOn.size ? left.filter((p) => !goesOn.has(p.team)) : [];
}

/**
 * The side with the most left, and of equal ones the one with more kills. Walls, herds and what was only begun do not
 * count: nobody wins a battle with a long fence.
 */
export function strongest(world: World, left: readonly Player[]): number {
  const { players } = world;
  const counted = [
    ...world.blds.filter((b) => b.done && !BUILDINGS[b.type].wall),
    ...world.units.filter((u) => UNITS[u.type].cat !== 'animal'),
  ];
  const sides = [...new Set(left.map((p) => p.team))].map((team) => ({
    team,
    has: counted.filter((e) => e.owner && players[e.owner].team === team).length,
    kills: left.reduce((s, p) => s + (p.team === team ? p.stat.kills : 0), 0),
  }));
  return sides.sort((a, b) => b.has - a.has || b.kills - a.kills)[0].team;
}
