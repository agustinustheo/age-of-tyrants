// The one object that knows of all rooms: how many there are, who has asked too much, and, when they are shown to
// everyone, which are open. It sleeps unless a room opens or closes, or a stranger tries a code.
// Nothing of it may live in memory alone, because an object that sleeps forgets that.
import { DurableObject } from 'cloudflare:workers';
import type { OpenRoom, Refusal } from '@tyrants/net/relay';
import {
  AT_ONCE,
  Bucket,
  type BucketState,
  mayOpen,
  OPENINGS,
  type Rate,
  WRONG,
} from '@tyrants/rooms';
import { ASKER, type Env, readSettings } from './env.ts';
import { hangUp, newSocket, refuse, tell } from './say.ts';

/** Milliseconds between two calls of a room to say that it is still there, and after which one without is forgotten. */
export const RENEW = 3_600_000;
const FORGET = 2.5 * RENEW;
/** Most rooms in the list, and max KV keys pruned per prefix in one alarm. */
const SHOWN = 40;
const PAGE = 500;

/** What is kept of a room. */
interface Known {
  seen: number;
  /** For the list, or null when it is not shown. */
  open: OpenRoom | null;
}

const RATES = { open: OPENINGS, wrong: WRONG } satisfies Record<string, Rate>;
type Asked = keyof typeof RATES;

export class Lobby extends DurableObject<Env> {
  private get kv(): SyncKvStorage {
    return this.ctx.storage.kv;
  }

  private rooms(): [key: string, room: Known][] {
    return [...this.kv.list<Known>({ prefix: 'room ' })];
  }

  private bucket(what: Asked, asker: string): Bucket {
    return new Bucket(...RATES[what], this.kv.get<BucketState>(`${what} ${asker}`));
  }

  /** Counts one more. False when there have been too many. */
  private take(what: Asked, asker: string): boolean {
    const b = this.bucket(what, asker);
    const may = b.take();
    if (may) {
      this.kv.put(`${what} ${asker}`, b.state);
    }
    return may;
  }

  // ---- what the rooms ask and tell
  /** May this room be opened? `again`: it was there before, and someone has shown their pass to it. */
  async open(code: string, asker: string, again: boolean): Promise<Refusal | null> {
    if (!again && !this.take('open', asker)) {
      return 'many';
    }
    const { maxRooms } = readSettings(this.env);
    const no = mayOpen({ rooms: this.rooms().length, most: maxRooms, again });
    if (!no) {
      this.kv.put(`room ${code}`, { seen: Date.now(), open: null } satisfies Known);
    }
    await this.clean();
    return no;
  }

  /** A stranger tries a code. False when they have tried too many wrong ones. */
  async knock(asker: string, wrong: boolean): Promise<boolean> {
    if (this.bucket('wrong', asker).empty) {
      return false;
    }
    if (wrong) {
      this.take('wrong', asker);
      await this.clean();
    }
    return true;
  }

  /** A room is still there, and maybe wants to be in the list. */
  async known(code: string, open: OpenRoom | null): Promise<void> {
    this.kv.put(`room ${code}`, { seen: Date.now(), open } satisfies Known);
    this.show();
    await this.clean();
  }

  async closed(code: string): Promise<void> {
    this.kv.delete(`room ${code}`);
    this.show();
  }

  // ---- the list
  override async fetch(q: Request): Promise<Response> {
    const asker = q.headers.get(ASKER) ?? '';
    const { urls } = readSettings(this.env);
    if (this.ctx.getWebSockets(asker).length >= AT_ONCE) {
      return refuse('many', urls);
    }
    const { ours, answer } = newSocket();
    this.ctx.acceptWebSocket(ours, [asker]);
    tell(ours, { rooms: this.listing() });
    return answer;
  }

  private listing(): OpenRoom[] {
    return this.rooms()
      .flatMap(([, { open }]) => open ?? [])
      .slice(0, SHOWN);
  }

  private show(): void {
    const watching = this.ctx.getWebSockets();
    if (watching.length) {
      const text = JSON.stringify({ rooms: this.listing() });
      watching.forEach((ws) => tell(ws, text));
    }
  }

  /** The page says once why it has come, which is known already. More than that nobody has to say here. */
  override async webSocketMessage(ws: WebSocket): Promise<void> {
    const said = Number(ws.deserializeAttachment() ?? 0) + 1;
    ws.serializeAttachment(said);
    if (said > 5) {
      hangUp(ws, 1008);
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    hangUp(ws, 1000);
  }

  // ---- forgetting
  private async clean(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null) {
      await this.ctx.storage.setAlarm(Date.now() + RENEW);
    }
  }

  private prune<T>(prefix: string, expired: (v: T) => boolean): boolean {
    let seen = 0;
    let deleted = 0;
    for (const [key, value] of this.kv.list<T>({ prefix, limit: PAGE })) {
      seen++;
      if (expired(value)) {
        this.kv.delete(key);
        deleted++;
      }
    }
    return seen === PAGE && deleted > 0;
  }

  override async alarm(): Promise<void> {
    const now = Date.now();
    let more = this.prune<Known>('room ', ({ seen }) => now - seen > FORGET);
    for (const what of Object.keys(RATES) as Asked[]) {
      more = this.prune<BucketState>(`${what} `, (b) => new Bucket(...RATES[what], b).full) || more;
    }
    if (more) {
      await this.ctx.storage.setAlarm(Date.now() + 1000);
      return;
    }
    for (const _ of this.kv.list({ limit: 1 })) {
      await this.clean();
    }
  }
}
