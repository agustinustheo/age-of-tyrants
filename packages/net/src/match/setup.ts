// From a room to a battle.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { FACTIONS, landFor, LEADERS, PLAYER_COLORS } from '@tyrants/sim';
import type { RoomSettings, Seat } from '../messages/match.ts';

/** A new battle gets the newest land. One that runs already keeps the land it has. */
export const newLand = (room: Pick<RoomSettings, 'size'> & { seats: readonly Seat[] }): Land =>
  landFor(room.size, room.seats.length - 1);

type Land = Pick<BattleConfig, 'size' | 'land'>;

/** The players and settings of a room as the setup of a battle: seat 1 is player 1 and so on. */
export function setupOf(
  room: RoomSettings & { seats: readonly Seat[] },
  land: Land = newLand(room),
): BattleConfig {
  const used = new Set<string>();
  const color = (f: FactionId) => {
    let c = FACTIONS[f].color;
    if (used.has(c)) {
      c = PLAYER_COLORS.find((q) => !used.has(q)) || c;
    }
    used.add(c);
    return c;
  };
  return {
    map: room.map,
    ...land,
    seed: room.seed,
    start: room.start,
    speed: room.speed,
    popCap: 150,
    players: room.seats.map((s) => ({
      name: s.k === 'c' ? LEADERS[s.f] : (s.n ?? ''),
      faction: s.f,
      color: color(s.f),
      team: s.m,
      ai: s.k === 'c' ? (s.d ?? 'easy') : null,
    })),
  };
}
