// Who plays in a new battle against computers, from the choices on the setup screen.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { battleColors, FACTIONS, landFor, LEADERS } from '@tyrants/sim';
import type { Options } from '../page/storage.ts';

export function newBattle(o: Options): BattleConfig {
  const foes = (Object.keys(FACTIONS) as FactionId[])
    .filter((f) => f !== o.faction)
    .sort(() => Math.random() - 0.5)
    .slice(0, o.foes);
  const [mine, ...theirs] = battleColors([o.faction, ...foes]);
  /** Side of opponent i. The player is on side 1. */
  const team = (i: number): number => {
    if (o.teams === 'ally' && o.foes > 1) {
      return i === 0 ? 1 : 2;
    }
    return o.teams === 'one' ? 2 : i + 2;
  };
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
