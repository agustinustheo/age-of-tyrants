// From a room to a battle.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { FACTIONS, LEADERS, MAP_SIZE, opponents, PLAYER_COLORS } from '@tyrants/sim';
import type { RoomSettings, Seat } from '../messages/match.ts';

/** A short tag from a player's secret key. Others see this in place of the key itself. */
export const tagOf = (key: unknown): string => {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const c of String(key)) {
    const n = c.charCodeAt(0);
    a = Math.imul(a ^ n, 2654435761);
    b = Math.imul(b ^ n, 1597334677);
  }
  return ((a ^ (a >>> 15)) >>> 0).toString(36) + ((b ^ (b >>> 13)) >>> 0).toString(36);
};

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
