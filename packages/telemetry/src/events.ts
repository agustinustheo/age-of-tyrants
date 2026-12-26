// Every event that is counted, with its properties. Keep docs/telemetry.md the same as this list.

/** What kind of battle it is. No names, no codes. */
export type BattleFacts = {
  /** Nobody plays in one that is watched. It has events of its own, so it never counts as a played battle. */
  mode: 'solo' | 'friends' | 'watch';
  map: string;
  size: number;
  faction: string;
  /** Everyone in the battle, and how many of them are people. */
  players: number;
  people: number;
  /** The hardest computer player, or 'none'. */
  difficulty: string;
  start: string;
};

export interface Events {
  /** The title screen is up. */
  game_loaded: { seconds: number; touch: boolean; screen: string };
  battle_started: BattleFacts & { seconds_to_open: number };
  /** A saved battle has been opened. */
  battle_loaded: BattleFacts & { seconds_to_open: number; minutes_in: number };
  /** The player saved by hand. */
  battle_saved: BattleFacts & { minutes_in: number };
  battle_finished: BattleFacts & {
    result: 'won' | 'lost' | 'left';
    /** How it was won or lost: conquest, town (the last Town Center fell too early to build another), wonder or relics. */
    why: string;
    /** Time in the battle, and minutes the player sat at it since it was opened. */
    minutes: number;
    minutes_played: number;
    /** Pictures a second: the usual, and in the slowest twentieth of the time. */
    fps: number;
    fps_low: number;
  };
  /** A battle of computer players only begins, or goes on from a save. `limit` is in minutes, 0 for none. */
  watch_started: BattleFacts & { seconds_to_open: number; minutes_in: number; limit: number };
  watch_finished: BattleFacts & {
    /** Seen to the end, or left before it. */
    result: 'over' | 'left';
    /** How it ended: conquest, town, wonder, relics or time. */
    why: string;
    minutes: number;
    minutes_watched: number;
    fps: number;
    fps_low: number;
  };
  /** The player has a seat in someone else's room. */
  room_joined: { players: number };
  /** They did not get into a room, or could not open one. */
  join_failed: {
    reason:
      | 'bad_code'
      /** No way to other players was found. */
      | 'no_server'
      /** What the server answers. 'lost' is no answer, 'away' and 'over' are rooms without anyone in them. */
      | 'missing'
      | 'over'
      | 'away'
      | 'full'
      | 'begun'
      /** As many people watch as may. */
      | 'crowded'
      | 'busy'
      | 'many'
      | 'site'
      | 'stopping'
      | 'today'
      | 'idle'
      | 'lost'
      /** Someone is there, but the host does not answer. */
      | 'no_answer'
      /** By the host: the room is full, begun or closed to them. */
      | 'refused';
  };
  /** The game told the player that something went wrong. */
  error_shown: { where: string };
}

export type EventName = keyof Events;
