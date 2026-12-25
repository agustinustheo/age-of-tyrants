// The rooms of this server: which there are, and which there were. The rules are in @tyrants/rooms.
import { createHmac } from 'node:crypto';
import type { OpenRoom, Refusal } from '@tyrants/net/relay';
import { newCode } from '@tyrants/net/relay';
import { type Coming, entry, type Guest, mayOpen, REMEMBER, Room, samePass } from '@tyrants/rooms';

export type { Guest, Room } from '@tyrants/rooms';

/** Most codes to remember. */
const MOST_OVER = 5000;

export class Rooms<G extends Guest> {
  readonly all = new Map<string, Room<G>>();
  private readonly over = new Map<string, number>();
  private readonly most: number;
  private readonly secret: string | null;

  constructor(most: number, secret: string | null) {
    this.most = most;
    this.secret = secret;
  }

  private mayOpen(again: boolean): Refusal | null {
    return mayOpen({ rooms: this.all.size, most: this.most, again });
  }

  /** Opens a room and gives it a code that nobody has used lately. */
  open(): Room<G> | Refusal {
    const no = this.mayOpen(false);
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
    const r = new Room<G>(code);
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
    return !!pass && (!this.secret || samePass(this.passTo(code), pass));
  }

  /** How a room is for someone who wants to go in. */
  how(code: string, coming: Coming = {}): 'open' | Refusal {
    const how = entry(this.all.get(code), { ...coming, over: this.over.has(code), pass: false });
    return how === 'again' ? 'missing' : how;
  }

  /** The room for someone who wants to go in, or why not. It never makes a new one for a code nobody has opened. */
  join(
    code: string,
    { back, watch, pass = '' }: Coming & { pass?: string } = {},
  ): Room<G> | Refusal {
    const r = this.all.get(code);
    const how = entry(r, {
      over: this.over.has(code),
      back,
      watch,
      pass: !r && this.isPass(code, pass),
    });
    if (how === 'again') {
      return this.mayOpen(true) ?? this.add(code);
    }
    return how === 'open' ? (r ?? 'missing') : how;
  }

  /**
   * Someone has gone. `left`: for good, not because their connection broke. When the last player leaves, the room is
   * over. The answer are those who still watched it.
   */
  leave(r: Room<G>, g: G, left: boolean): G[] {
    r.leave(g);
    return left && !g.watches && !r.players.length ? this.end(r) : [];
  }

  private end(r: Room<G>): G[] {
    this.all.delete(r.code);
    this.over.set(r.code, Date.now());
    return [...r.guests];
  }

  listing(): OpenRoom[] {
    const open: OpenRoom[] = [];
    for (const { listed } of this.all.values()) {
      if (listed && open.push(listed) >= 40) {
        break;
      }
    }
    return open;
  }

  /** Closes the rooms no player has come back to. The answer are those who still watched one. */
  sweep(now = Date.now()): G[] {
    const left: G[] = [];
    for (const r of this.all.values()) {
      if (r.deserted(now)) {
        left.push(...this.end(r));
      }
    }
    for (const [code, t] of this.over) {
      if (now - t <= REMEMBER && this.over.size <= MOST_OVER) {
        break;
      }
      this.over.delete(code);
    }
    return left;
  }
}
