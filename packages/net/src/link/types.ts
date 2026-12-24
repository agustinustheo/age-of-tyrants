// How players reach each other. Every way in looks the same to a match.
import type { Message } from '../messages/match.ts';
import type { Ad, OpenRoom } from '../messages/relay.ts';

/** A connection to one room. */
export interface Link {
  /** This connection's id in the room. It changes when the connection is made again. */
  readonly id: string | null;
  /** Ids of everyone in the room, this one included. */
  peers(): string[];
  /** Is it connected now? */
  up(): boolean;
  /** To everyone else in the room. It may get lost. Low messages let others go first. */
  send(m: Message, low?: boolean): void;
  /** Set by the match: a message has come in. */
  hear: ((from: string, m: unknown) => void) | null;
  close(): void;
}

/** A link as the page uses it. */
export interface RoomConnection extends Link {
  /** Addresses that friends on the same network can open. */
  readonly urls: readonly string[];
  /** Puts the room in the list of open battles, or takes it off. */
  advertise(ad: Ad | null): void;
}

/** A way to find and enter rooms. */
export interface Hub {
  kind: 'server' | 'room';
  games: OpenRoom[];
  onGames: (() => void) | null;
  /** Call this often. now is in milliseconds. */
  pump(now: number): void;
  enter(code: string): Promise<RoomConnection | null>;
}
