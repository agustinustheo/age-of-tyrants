// One room: who is in it, and who may go in. It does not know the game. The host of a room tells it whether there is
// still a place.
import type { Ad, FromRelay, OpenRoom, Refusal } from '@tyrants/net/relay';
import { EMPTY, PLACES, WATCHERS } from './limits.ts';

export interface Guest {
  /** Others see this one. */
  id: string;
  /** Only this one and the server know it. With it they replace their old connection. */
  secret: string;
  /** They only watch: they have no seat, the room does not stay open for them, and only the host hears them. */
  watches: boolean;
}

/** How someone wants to go in. */
export interface Coming {
  /** They say that they have a seat. */
  back?: boolean;
  watch?: boolean;
}

export class Room<G extends Guest> {
  readonly code: string;
  /** Oldest first. */
  readonly guests = new Set<G>();
  /** How it is, as its host says, and who said so. Nobody else may, as long as that one is here. */
  ad: Ad | null = null;
  keeper: G | null = null;
  /** When the last player dropped out. */
  empty: number;

  constructor(code: string, empty = Date.now()) {
    this.code = code;
    this.empty = empty;
  }

  /** Everyone but those who only watch. */
  get players(): G[] {
    return [...this.guests].filter((g) => !g.watches);
  }

  private get watchers(): G[] {
    return [...this.guests].filter((g) => g.watches);
  }

  /** How it is for someone who wants to go in. */
  how({ back, watch }: Coming = {}): 'open' | Refusal {
    const n = this.players.length;
    if (watch) {
      return !n ? 'away' : this.watchers.length >= WATCHERS ? 'crowded' : 'open';
    }
    if (n >= PLACES) {
      return 'full';
    }
    if (back) {
      return 'open';
    }
    return n ? (this.ad?.now ?? 'open') : 'away';
  }

  /** Who hears what this guest says. `to`: only these. The host alone hears those who watch. */
  hearers(g: G, to?: readonly string[]): G[] {
    if (g.watches) {
      return this.keeper ? [this.keeper] : [];
    }
    return [...this.guests].filter((other) => other !== g && (!to || to.includes(other.id)));
  }

  /** The older connections of someone who comes back. They may still seem to be here. */
  before(secret: string | undefined): G[] {
    return secret ? [...this.guests].filter((g) => g.secret === secret) : [];
  }

  leave(g: G): void {
    this.guests.delete(g);
    if (this.keeper === g) {
      this.keeper = null;
    }
    if (!g.watches && !this.players.length) {
      this.empty = Date.now();
    }
  }

  /** What a guest says about the room. False when it is not theirs to say. */
  tell(g: G, ad: Ad | null): boolean {
    if (g.watches || (this.keeper && this.keeper !== g)) {
      return false;
    }
    this.keeper = g;
    this.ad = ad;
    return true;
  }

  /** Nobody has come back to it. */
  deserted(now: number): boolean {
    return !this.players.length && now - this.empty > EMPTY;
  }

  /** As the list of open rooms shows it, or null when it does not. */
  get listed(): OpenRoom | null {
    return this.keeper && this.ad?.now === 'open' ? { code: this.code, ...this.ad } : null;
  }

  /** What someone hears when they come in. `urls` are addresses at which friends can open the game. */
  greeting(g: G, pass: string, urls: string[]): FromRelay {
    return { i: g.id, k: g.secret, c: this.code, s: pass, u: urls };
  }

  /** What everyone hears when somebody comes or goes. */
  get present(): FromRelay {
    const { watchers } = this;
    return {
      p: [...this.guests].map((g) => g.id),
      ...(watchers.length && { w: watchers.map((g) => g.id) }),
    };
  }
}

/**
 * What becomes of someone who wants to go into a room. Nobody makes a new room with a code that no one has opened.
 * 'again': the room is gone, but they show that they were in it. It comes back if `mayOpen` allows it. Those who only
 * watch wait for a player to bring it back.
 * `over`: the code belonged to a room not long ago. `pass`: they have the real pass to it.
 */
export function entry(
  room: Room<Guest> | null | undefined,
  { over, pass, ...how }: Coming & { over: boolean; pass: boolean },
): 'open' | 'again' | Refusal {
  if (room) {
    return room.how(how);
  }
  return pass ? (how.watch ? 'away' : 'again') : over ? 'over' : 'missing';
}

/** Compares two passes in a time that tells nothing about them. */
export function samePass(a: string, b: string): boolean {
  let differs = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) {
    differs |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return !differs;
}
