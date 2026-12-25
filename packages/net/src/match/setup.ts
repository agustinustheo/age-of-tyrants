// From a room to a battle.
import type { BattleConfig } from '@tyrants/sim';
import { battleColors, landFor, LEADERS } from '@tyrants/sim';
import { OLD_LAND } from '../messages/field.ts';
import type { Lobby, RoomSettings, Seat } from '../messages/match.ts';

/** A new battle gets the newest land. One that runs already keeps the land it has. */
export const newLand = (room: Pick<RoomSettings, 'size'> & { seats: readonly Seat[] }): Land =>
  landFor(room.size, room.seats.length - 1);

/** A person in the room whose page is too old for the land that a new battle would get. */
export const behind = (l: Pick<Lobby, 'size' | 'seats'>): Seat | undefined =>
  l.seats.find((s) => s.k === 'h' && (s.v ?? OLD_LAND) < (newLand(l).land ?? 0));

type Land = Pick<BattleConfig, 'size' | 'land'>;

/** The players and settings of a room as the setup of a battle: seat 1 is player 1 and so on. */
export function setupOf(
  room: RoomSettings & { seats: readonly Seat[] },
  land: Land = newLand(room),
): BattleConfig {
  const colors = battleColors(room.seats.map((s) => s.f));
  return {
    map: room.map,
    ...land,
    seed: room.seed,
    start: room.start,
    speed: room.speed,
    popCap: 150,
    players: room.seats.map((s, i) => ({
      name: s.k === 'c' ? LEADERS[s.f] : (s.n ?? ''),
      faction: s.f,
      color: colors[i],
      team: s.m,
      ai: s.k === 'c' ? (s.d ?? 'easy') : null,
    })),
  };
}
