// The only place that decides whether a room may be opened, or be brought back after a restart. A check of who has paid
// would go here. Those who join a room never pass through it.
import type { Refusal } from '@tyrants/net/relay';

export interface Opening {
  /** Rooms there are now, and the most there may be. */
  rooms: number;
  most: number;
  /** The room was open before the server started again. */
  again: boolean;
}

export function mayOpen({ rooms, most }: Opening): Refusal | null {
  return rooms < most ? null : 'busy';
}
