// From a room to a battle.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { FACTIONS, LEADERS, MAP_SIZE, opponents, PLAYER_COLORS } from '@tyrants/sim';
import type { RoomSettings, Seat } from '../messages/match.ts';

/** The players and settings of a room as the setup of a battle: seat 1 is player 1 and so on. */
export function setupOf(room: RoomSettings & { seats: readonly Seat[] }): BattleConfig {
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
    size: MAP_SIZE[opponents(room.seats.length - 1)],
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
