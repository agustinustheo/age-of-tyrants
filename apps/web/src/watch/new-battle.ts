// Who fights in a battle to watch, from the choices on the setup screen.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { FACTIONS, landFor, PLAYER_COLORS } from '@tyrants/sim';
import type { WatchOptions } from '../page/storage.ts';
import { seatNames } from './names.ts';

export const isRandom = (f: FactionId | 'random'): f is 'random' => f === 'random';

/** The color of each seat. The second of a faction gets one that nobody has. */
export function seatColors(factions: readonly (FactionId | 'random')[]): (string | null)[] {
  const used = new Set<string>();
  const first = factions.map((f) => {
    if (isRandom(f) || used.has(FACTIONS[f].color)) {
      return null;
    }
    used.add(FACTIONS[f].color);
    return FACTIONS[f].color;
  });
  return first.map((c, i) => {
    if (c || isRandom(factions[i])) {
      return c;
    }
    const free = PLAYER_COLORS.find((q) => !used.has(q)) ?? FACTIONS[factions[i]].color;
    used.add(free);
    return free;
  });
}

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
  const colors = seatColors(factions);
  return {
    map: o.map,
    ...landFor(o.size, o.players - 1),
    seed,
    players: seats.map((s, i) => ({
      name: names[i],
      faction: factions[i],
      color: colors[i] ?? '#ffffff',
      team: s.side,
      ai: s.level,
    })),
    start: o.start,
    popCap: 150,
  };
}
