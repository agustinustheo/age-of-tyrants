// The way in through the room that claude.ai gives a published page. Anyone in a room may keep an object of their own up
// to date there, whereas only some may send events, so messages travel as a short numbered list in that object, and each
// stays long enough for everyone to have seen it.
import { isRecord, parseJson } from '../messages/check.ts';
import type { Message } from '../messages/match.ts';
import type { Ad, OpenRoom } from '../messages/relay.ts';
import { isCode, newCode } from '../messages/relay.ts';
import type { Entry, Hub, Link, RoomConnection } from './types.ts';

/** The parts of claude.ai's room that the game uses. */
export interface ClaudePeer {
  peer: string;
  /** The page in this very tab. */
  sameTab?: boolean;
  /** The object that page keeps up to date. */
  presence?: unknown;
}
export interface ClaudeRoom {
  name: string;
  connected(): boolean;
  peers(): ClaudePeer[];
  onPeers(heard: (change: { peers: ClaudePeer[] }) => void, lost?: () => void): () => void;
  presence(mine: object): Promise<unknown>;
  join(name: string): Promise<ClaudeRoom>;
  leave(): Promise<unknown>;
}
declare global {
  interface Window {
    /** Only on a page published on claude.ai. */
    claude?: { use?(what: 'room'): Promise<ClaudeRoom | null> };
  }
}

/** Leaves room for what is around a piece. */
const PIECE = 2600;
/** Most bytes of messages in the object at once. */
const ROOM_FOR = 3900;
const LONGEST = 3800;

/** A numbered message, its size, and when it was put up. */
interface Posted {
  e: [n: number, text: string];
  b: number;
  t: number;
}

const bytes = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).length;

class RoomLink implements RoomConnection {
  readonly code: string;
  readonly urls: readonly string[] = [];
  readonly gone = null;
  readonly piece = PIECE;
  hear: Link['hear'] = null;
  private readonly room: ClaudeRoom;
  private readonly hub: RoomHub;
  /** Waiting to be put up, and those that let the others go first. */
  private readonly out: string[] = [];
  private readonly low: string[] = [];
  private readonly shown: Posted[] = [];
  private n = 0;
  /** The last message read from each peer, and the last object seen. */
  private readonly seen = new Map<string, number>();
  private readonly was = new Map<string, unknown>();
  private dead = false;
  private lost = false;
  private readonly off: () => void;

  constructor(room: ClaudeRoom, code: string, hub: RoomHub) {
    this.room = room;
    this.code = code;
    this.hub = hub;
    this.off = room.onPeers(
      () => this.read(),
      () => {
        this.lost = true;
      },
    );
  }

  get id(): string | null {
    return this.room.peers().find((p) => p.sameTab)?.peer || null;
  }

  up(): boolean {
    return !this.lost && this.room.connected();
  }

  peers(): string[] {
    return this.room.peers().map((p) => p.peer);
  }

  /** Nobody can tell from here who only watches. */
  players(): string[] {
    return this.peers();
  }

  send(m: Message, low = false): void {
    (low ? this.low : this.out).push(JSON.stringify(m));
    if (this.out.length > 200) {
      this.out.shift();
    }
  }

  private read(): void {
    for (const p of this.room.peers()) {
      if (p.sameTab || this.was.get(p.peer) === p.presence) {
        continue;
      }
      this.was.set(p.peer, p.presence);
      const list = isRecord(p.presence) ? p.presence.o : undefined;
      if (!Array.isArray(list)) {
        continue;
      }
      let last = this.seen.get(p.peer) || 0;
      for (const e of list) {
        if (Array.isArray(e) && e[0] > last && typeof e[1] === 'string') {
          last = e[0];
          this.seen.set(p.peer, last);
          const m = parseJson(e[1]);
          if (m !== undefined) {
            this.hear?.(p.peer, m);
          }
        }
      }
    }
  }

  pump(now: number): void {
    if (this.dead) {
      return;
    }
    this.read();
    const W = this.shown;
    let moved = false;
    while (W.length && now - W[0].t > 1600) {
      W.shift();
      moved = true;
    }
    for (;;) {
      const q = this.out.length ? this.out : this.low;
      if (!q.length) {
        break;
      }
      const e: Posted['e'] = [this.n + 1, q[0]];
      const b = bytes(e) + 1;
      let used = W.reduce((a, w) => a + w.b, 40);
      while (W.length && used + b > ROOM_FOR && now - W[0].t > 140) {
        used -= W[0].b;
        W.shift();
        moved = true;
      }
      if (used + b > ROOM_FOR) {
        if (b > LONGEST) {
          q.shift();
          continue;
        }
        break;
      }
      this.n++;
      q.shift();
      W.push({ e, b, t: now });
      moved = true;
    }
    if (moved) {
      this.room.presence({ o: W.map((w) => w.e) }).catch(() => {});
    }
  }

  report(ad: Ad | null): void {
    this.hub.tell(ad?.now === 'open' ? { ...ad, code: this.code } : null);
  }

  close(): void {
    this.dead = true;
    this.hub.tell(null);
    this.off();
    this.room.leave().catch(() => {});
    this.hub.links.delete(this);
  }
}

class RoomHub implements Hub {
  readonly kind = 'room';
  games: OpenRoom[] = [];
  readonly listed = true;
  readonly up = true;
  onGames: (() => void) | null = null;
  readonly links = new Set<RoomLink>();
  private readonly room: ClaudeRoom;

  constructor(room: ClaudeRoom) {
    this.room = room;
    room.onPeers(({ peers }) => {
      this.games = peers.flatMap(battleOf).slice(0, 40);
      this.onGames?.();
    });
  }

  pump(now: number): void {
    for (const l of this.links) {
      l.pump(now);
    }
  }

  tell(ad: OpenRoom | null): void {
    this.room.presence({ battle: ad }).catch(() => {});
  }

  watch(): void {}

  open(): Promise<Entry> {
    return this.go(newCode(), false);
  }

  /** claude.ai opens a room for any code, so a code nobody has opened shows itself by an empty room. */
  enter(code: string): Promise<Entry> {
    return this.go(code, true);
  }

  async ask(): Promise<null> {
    return null;
  }

  private async go(code: string, others: boolean): Promise<Entry> {
    try {
      const l = new RoomLink(await this.room.join(`t-${code}`), code, this);
      const there = () => l.id && (!others || l.peers().length > 1);
      for (let i = 0; i < 60 && !there(); i++) {
        await wait(100);
      }
      if (there()) {
        this.links.add(l);
        return { link: l };
      }
      const no = l.id ? 'missing' : 'lost';
      l.close();
      return { no };
    } catch {
      return { no: 'lost' };
    }
  }
}

/** The open battle a peer says it has. */
function battleOf(p: ClaudePeer): OpenRoom[] {
  const b = !p.sameTab && isRecord(p.presence) ? p.presence.battle : null;
  if (!isRecord(b) || !isCode(String(b.code))) {
    return [];
  }
  return [
    {
      code: String(b.code),
      host: String(b.host || '').slice(0, 24),
      map: String(b.map || ''),
      n: Number(b.n) | 0,
      now: 'open',
    },
  ];
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Null when this page is not on claude.ai, or its room cannot be reached. */
export async function findClaudeRoom(): Promise<Hub | null> {
  const room = await window.claude?.use?.('room').catch(() => null);
  if (!room) {
    return null;
  }
  for (let i = 0; i < 50 && !room.connected(); i++) {
    await wait(200);
  }
  return room.connected() ? new RoomHub(room) : null;
}
