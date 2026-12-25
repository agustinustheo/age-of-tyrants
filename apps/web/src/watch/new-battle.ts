// Who fights in a battle to watch, from the choices on the setup screen.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { battleColors, FACTIONS, landFor } from '@tyrants/sim';
import type { WatchOptions } from '../page/storage.ts';
import { seatNames } from './names.ts';

export const isRandom = (f: FactionId | 'random'): f is 'random' => f === 'random';

/** The color of each seat. Whoever may be any faction has none yet. */
export const seatColors = (factions: readonly (FactionId | 'random')[]): (string | null)[] =>
  battleColors(factions.map((f) => (isRandom(f) ? null : f)));

/** There is someone to fight. */
export const hasFoes = (o: WatchOptions): boolean =>
  new Set(o.seats.slice(0, o.players).map((s) => s.side)).size > 1;

export function battleToWatch(
  o: WatchOptions,
  seed: number,
  chance: () => number = Math.random,
): BattleConfig {
  const seats = o.seats.slice(0, o.players);
  const taken = new Set(seats.map((s) => s.faction));
  const free = (Object.keys(FACTIONS) as FactionId[]).filter((f) => !taken.has(f));
  const factions = seats.map(({ faction }) =>
    isRandom(faction) ? (free.splice(Math.floor(chance() * free.length), 1)[0] ?? 'iron') : faction,
  );
  const names = seatNames(factions);
  const colors = battleColors(factions);
  return {
    map: o.map,
    ...landFor(o.size, o.players - 1),
    seed,
    players: seats.map((s, i) => ({
      name: names[i],
      faction: factions[i],
      color: colors[i],
      team: s.side,
      ai: s.level,
    })),
    start: o.start,
    popCap: 150,
  };
}
