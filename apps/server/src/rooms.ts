// The rooms: which there are, who may open one, and who may go in. It does not know the game. The host of a room tells
// it whether there is still a place.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Ad, OpenRoom, Refusal } from '@tyrants/net/relay';
import { newCode } from '@tyrants/net/relay';

/** Most connections in a room: six seats, and some to spare for those who are coming back. */
const PLACES = 12;
/** Milliseconds a room waits for someone to come back when everybody has dropped out. */
const EMPTY = 90_000;
/** Milliseconds a code is remembered after its room has closed, and how many of them. */
const REMEMBER = 3_600_000;
const MOST_OVER = 5000;

export interface Guest {
  /** Others see this one. */
  id: string;
  /** Only this one and the server know it. With it they replace their old connection. */
  secret: string;
}

export interface Room<G extends Guest> {
  code: string;
  guests: Set<G>;
  /** How it is, as its host says, and who said so. Nobody else may, as long as that one is here. */
  ad: Ad | null;
  keeper: G | null;
  /** When the last one dropped out. */
  empty: number;
}

export interface Opening {
  /** Rooms there are now. */
  rooms: number;
  /** The room was open before the server started again. */
  again: boolean;
}

export class Rooms<G extends Guest> {
  readonly all = new Map<string, Room<G>>();
  private readonly over = new Map<string, number>();
  private readonly most: number;
  private readonly secret: string | null;

  constructor(most: number, secret: string | null) {
    this.most = most;
    this.secret = secret;
  }

  /**
   * The only place that decides whether a room may be opened, or be brought back after a restart. A check of who has
   * paid would go here. Those who join a room never pass through it.
   */
  private mayOpen({ rooms }: Opening): Refusal | null {
    return rooms < this.most ? null : 'busy';
  }

  /** Opens a room and gives it a code that nobody has used lately. */
  open(): Room<G> | Refusal {
    const no = this.mayOpen({ rooms: this.all.size, again: false });
    if (no) {
      return no;
    }
    let code: string;
    do {
      code = newCode();
    } while (this.all.has(code) || this.over.has(code));
    return this.add(code);
  }

  private add(code: string): Room<G> {
    const r: Room<G> = { code, guests: new Set(), ad: null, keeper: null, empty: Date.now() };
    this.all.set(code, r);
    this.over.delete(code);
    return r;
  }

  /** Shows that whoever has it was in this room. */
  passTo(code: string): string {
    return createHmac('sha256', this.secret ?? '')
      .update(code)
      .digest('base64url')
      .slice(0, 24);
  }

  /** Without a secret there is nothing to tell a real pass by, so that every pass will do. */
  private isPass(code: string, pass: string): boolean {
    const real = Buffer.from(this.passTo(code));
    const shown = Buffer.from(pass);
    return !this.secret || (real.length === shown.length && timingSafeEqual(real, shown));
  }

  /** How a room is for someone who wants to go in. `back`: they say that they have a seat. */
  how(code: string, back = false): 'open' | Refusal {
    const r = this.all.get(code);
    if (!r) {
      return this.over.has(code) ? 'over' : 'missing';
    }
    if (r.guests.size >= PLACES) {
      return 'full';
    }
    if (back) {
      return 'open';
    }
    return r.guests.size ? (r.ad?.now ?? 'open') : 'away';
  }

  /** The room for someone who wants to go in, or why not. It never makes a new one for a code nobody has opened. */
  join(code: string, { back = false, pass = '' } = {}): Room<G> | Refusal {
    if (!this.all.has(code) && pass && this.isPass(code, pass)) {
      return this.mayOpen({ rooms: this.all.size, again: true }) ?? this.add(code);
    }
    const how = this.how(code, back);
    return how === 'open' ? (this.all.get(code) ?? 'missing') : how;
  }

  /** Someone has gone. `left`: for good, not because their connection broke. */
  leave(r: Room<G>, g: G, left: boolean): void {
    r.guests.delete(g);
    if (r.keeper === g) {
      r.keeper = null;
    }
    if (!r.guests.size) {
      r.empty = Date.now();
      if (left) {
        this.end(r);
      }
    }
  }

  private end(r: Room<G>): void {
    this.all.delete(r.code);
    this.over.set(r.code, Date.now());
  }

  /** What a guest says about the room. False when it is not theirs to say. */
  tell(r: Room<G>, g: G, ad: Ad | null): boolean {
    if (r.keeper && r.keeper !== g) {
      return false;
    }
    r.keeper = g;
    r.ad = ad;
    return true;
  }

  listing(): OpenRoom[] {
    const open: OpenRoom[] = [];
    for (const r of this.all.values()) {
      if (r.keeper && r.ad?.now === 'open' && open.push({ code: r.code, ...r.ad }) >= 40) {
        break;
      }
    }
    return open;
  }

  /** Closes the rooms nobody has come back to. */
  sweep(now = Date.now()): void {
    for (const r of this.all.values()) {
      if (!r.guests.size && now - r.empty > EMPTY) {
        this.end(r);
      }
    }
    for (const [code, t] of this.over) {
      if (now - t <= REMEMBER && this.over.size <= MOST_OVER) {
        break;
      }
      this.over.delete(code);
    }
  }
}
