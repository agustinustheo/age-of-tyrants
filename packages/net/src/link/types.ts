// How players reach each other. Every way in looks the same to a match.
import type { Message } from '../messages/match.ts';
import type { Ad, OpenRoom, Refusal } from '../messages/relay.ts';

/** A connection to one room. */
export interface Link {
  /** This connection's id in the room. It changes when the connection is made again. */
  readonly id: string | null;
  /** Ids of everyone in the room, this one included. */
  peers(): string[];
  /** Is it connected now? */
  up(): boolean;
  /**
   * To everyone else in the room, or only to these where the way in can tell them apart. It may get lost. Low messages
   * let others go first.
   */
  send(m: Message, low?: boolean, to?: readonly string[]): void;
  /** Most characters of something large that go into one message. */
  readonly piece: number;
  /** Set by the match: a message has come in. */
  hear: ((from: string, m: unknown) => void) | null;
  /** Leaves for good. */
  close(): void;
}

/** Why someone could not get in. 'lost': nobody answered. */
export type Failure = Refusal | 'lost';

/** A link as the page uses it. */
export interface RoomConnection extends Link {
  readonly code: string;
  /** Addresses that friends can open. */
  readonly urls: readonly string[];
  /** Ids of everyone but those who only watch, as far as the way in can tell. */
  players(): string[];
  /** Set when the room cannot be reached again. */
  readonly gone: Failure | null;
  /** The host says how the room is. null: this player is not the host. */
  report(ad: Ad | null): void;
}

export type Entry = { link: RoomConnection } | { no: Failure };

/** A way to find and enter rooms. */
export interface Hub {
  kind: 'server' | 'room';
  games: OpenRoom[];
  /** Are open rooms shown to everyone? */
  listed: boolean;
  /** Can it be reached now? */
  up: boolean;
  /** `games` or `up` has changed. */
  onGames: (() => void) | null;
  /** Call this often. now is in milliseconds. */
  pump(now: number): void;
  /** Keep the list of rooms up to date, or stop doing so. */
  watch(on: boolean): void;
  open(): Promise<Entry>;
  /** 'back': for a seat this player already has. 'watch': only to watch. */
  enter(code: string, as?: 'back' | 'watch'): Promise<Entry>;
  /** How a room is, or null when that cannot be told. */
  ask(code: string): Promise<'open' | Refusal | null>;
}
