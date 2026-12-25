// Attacks across a wide sea. A few at a time only feed the defenders, so a computer player waits for an army, and those who
// fly and swim strike when the transports are about to land.
import { UNITS } from '../data/units.ts';
import { hypot } from '../exact.ts';
import type { Ferry, Unit } from '../types.ts';
import type { World } from '../world.ts';
import type { Turn } from './turn.ts';
import { isMilitary } from './turn.ts';

/** Fewest who set out, in each age. */
const LEAST = [14, 20, 28, 36] as const;
/** Size of the first army of those who wait for all of that. */
const LARGE = 22;
/** Part of that which is enough when there is no room for more. */
export const FULL = 0.6;
/** Part of them who fight on: who flees across the sea is lost as well. */
export const STAY = 0.25;
/** Soldiers on foot it trains for a landing: those from the barracks, and those from the range. */
export const FOOT = [6, 6, 12, 14] as const;
/** Soldiers without a ship of their own who stay to guard the town. */
export const GUARDS = 5;
/** Tiles from the shore at which the others set out, and seconds they wait for the transports at most. */
const CLOSE = 24;
const PATIENCE = { start: 45, trip: 170 };

export const invades = (t: Turn): boolean => t.world.limits.vast && t.noLand && t.naval;

/** How many can strike: those who cross by themselves, and those the transports can take. */
export function strikers(t: Turn, force: readonly Unit[], army: readonly Unit[]): number {
  const seats = t.units.filter((u) => u.type === 'transport').length * 12;
  const foot = army.filter((u) => UNITS[u.type].domain === 'land').length - GUARDS;
  return force.length + Math.max(0, Math.min(seats, foot));
}

/** Those with a smaller army in mind set out with fewer. */
export const leastForce = (t: Turn): number =>
  Math.round(LEAST[t.p.age] * Math.min(1, t.D.army / LARGE));

/** Whether the enemy has too few left at home to stop these. */
export function surelyWins(t: Turn, force: readonly Unit[]): boolean {
  const guards = t.world.units.filter(
    (u) => u.owner === t.ai.foe && isMilitary(u) && UNITS[u.type].domain !== 'water',
  );
  return force.length >= LEAST[0] && force.length > guards.length * 1.3;
}

/** Transports with soldiers, on their way. */
export const landings = (world: World, ferries: readonly Ferry[] = []): Ferry[] =>
  ferries.filter((f) => {
    const u = world.getUnit(f.crew[0]);
    return !!u && isMilitary(u);
  });

/** Calls the transports, and says when it is time for the others to go. */
export function strikesNow(t: Turn): boolean {
  const { world, ai } = t;
  if (!t.units.some((u) => u.type === 'transport')) {
    return true;
  }
  ai.muster ??= world.time;
  const under = landings(world, ai.ferries);
  const late = world.time - ai.muster;
  const near = under.every((f) => {
    const ship = world.getUnit(f.ship);
    return !ship || (f.step === 'sail' && hypot(ship.x - f.x, ship.z - f.z) < CLOSE);
  });
  return under.length ? near || late > PATIENCE.trip : late > PATIENCE.start;
}

/** Its own town is attacked: it forgets the call, unless somebody sailed already. */
export function callOff(t: Turn): void {
  if (!landings(t.world, t.ai.ferries).length) {
    delete t.ai.muster;
  }
}
