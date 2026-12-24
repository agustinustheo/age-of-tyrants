// One room: who is in it, and who may go in. It does not know the game. The host of a room tells it whether there is
// still a place.
import type { Ad, FromRelay, OpenRoom, Refusal } from '@tyrants/net/relay';
import { EMPTY, PLACES } from './limits.ts';

export interface Guest {
  /** Others see this one. */
  id: string;
  /** Only this one and the server know it. With it they replace their old connection. */
  secret: string;
}

export class Room<G extends Guest> {
  readonly code: string;
  /** Oldest first. */
  readonly guests = new Set<G>();
  /** How it is, as its host says, and who said so. Nobody else may, as long as that one is here. */
  ad: Ad | null = null;
  keeper: G | null = null;
  /** When the last one dropped out. */
  empty: number;

  constructor(code: string, empty = Date.now()) {
    this.code = code;
    this.empty = empty;
  }

  /** How it is for someone who wants to go in. `back`: they say that they have a seat. */
  how(back = false): 'open' | Refusal {
    if (this.guests.size >= PLACES) {
      return 'full';
    }
    if (back) {
      return 'open';
    }
    return this.guests.size ? (this.ad?.now ?? 'open') : 'away';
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
    if (!this.guests.size) {
      this.empty = Date.now();
    }
  }

  /** What a guest says about the room. False when it is not theirs to say. */
  tell(g: G, ad: Ad | null): boolean {
    if (this.keeper && this.keeper !== g) {
      return false;
    }
    this.keeper = g;
    this.ad = ad;
    return true;
  }

  /** Nobody has come back to it. */
  deserted(now: number): boolean {
    return !this.guests.size && now - this.empty > EMPTY;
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
    return { p: [...this.guests].map((g) => g.id) };
  }
}

/**
 * What becomes of someone who wants to go into a room. Nobody makes a new room with a code that no one has opened.
 * 'again': the room is gone, but they show that they were in it. It comes back if `mayOpen` allows it.
 * `over`: the code belonged to a room not long ago. `pass`: they have the real pass to it.
 */
export function entry(
  room: Room<Guest> | null | undefined,
  { over, back, pass }: { over: boolean; back: boolean; pass: boolean },
): 'open' | 'again' | Refusal {
  return room ? room.how(back) : pass ? 'again' : over ? 'over' : 'missing';
}

/** Compares two passes in a time that tells nothing about them. */
export function samePass(a: string, b: string): boolean {
  let differs = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) {
    differs |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return !differs;
}
