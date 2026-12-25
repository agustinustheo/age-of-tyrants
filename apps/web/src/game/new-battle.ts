// Who plays in a new battle against computers, from the choices on the setup screen.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { battleColors, FACTIONS, landFor, LEADERS, rng } from '@tyrants/sim';
import type { Options } from '../page/storage.ts';
import { listOf } from '../watch/names.ts';

/** The factions of the computer players. The seed decides, so the setup screen can already say who comes. */
function othersIn(o: Options): FactionId[] {
  const chance = rng(o.seed);
  const free = (Object.keys(FACTIONS) as FactionId[]).filter((f) => f !== o.faction);
  return Array.from(
    { length: o.foes },
    () => free.splice(Math.floor(chance() * free.length), 1)[0],
  );
}

/** How many computer players fight beside the player. When the sides cannot be even, the player's has one more. */
const alliesIn = (o: Options): number =>
  o.teams === 'even' && o.foes > 1 ? Math.ceil((o.foes + 1) / 2) - 1 : 0;

/** Who fights whom, in words. */
export function sidesOf(o: Options): string {
  const names = othersIn(o).map((f) => LEADERS[f]);
  const n = alliesIn(o);
  return `${listOf(['You', ...names.slice(0, n)])} against ${listOf(names.slice(n))}.`;
}

export function newBattle(o: Options): BattleConfig {
  const foes = othersIn(o);
  const [mine, ...theirs] = battleColors([o.faction, ...foes]);
  const allies = alliesIn(o);
  /** Side of computer player i. The player is on side 1. */
  const team = (i: number): number => (i < allies ? 1 : allies ? 2 : i + 2);
  return {
    map: o.map,
    ...landFor(o.size, o.foes),
    seed: o.seed,
    players: [
      { name: 'You', faction: o.faction, color: mine, team: 1, ai: null },
      ...foes.map((f, i) => ({
        name: LEADERS[f],
        faction: f,
        color: theirs[i],
        team: team(i),
        ai: o.diff,
      })),
    ],
    start: o.start,
    speed: o.speed,
    popCap: 150,
  };
}
