// The way in through the game's own server: apps/server or apps/cloudflare passes the messages on.
// A connection that breaks is made again. The room and the seat stay, also when the server itself has started again.
import type { Message } from '../messages/match.ts';
import type { Ad, FromRelay, Arrival, OpenRoom, Refusal, ToRelay } from '../messages/relay.ts';
import { addressFor, BEAT, LEFT, readFromRelay, SIGN } from '../messages/relay.ts';
import type { Entry, Failure, Hub, Link, RoomConnection } from './types.ts';

/** Milliseconds without a word from the server after which the connection counts as broken. */
const SILENCE = BEAT * 2.6;
/** Milliseconds to wait for the first answer. */
const PATIENCE = 8000;
/** Milliseconds before each new try to connect. The last one stays. Players come back in no particular order. */
const TRIES = [250, 600, 1200, 2000, 3000];
/** Reasons that pass by themselves. */
const PASSING: readonly Refusal[] = ['stopping', 'many', 'busy', 'full'];

/** Milliseconds someone who watches waits for the players to come back, or for a place. */
const HOPE = 100_000;
/** Characters of a piece. More would keep the turns waiting on a slow line. */
const PIECE = 16_000;

/** After so many failed tries, and again after as many more, the page asks whether the server is full for today. */
const ENOUGH = 4;

/** ws: or wss: as the server is http: or https:. */
const socketAt = (server: string, hello: Arrival): string => {
  const url = new URL(addressFor(hello), server);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
};

/**
 * Has the server used up what it may do in a day? Cloudflare then refuses every connection, and a page cannot see why a
 * socket was refused, but it can see the answer to a plain question.
 */
export async function fullToday(server: string): Promise<boolean> {
  try {
    return (await fetch(new URL('/healthz', server), { cache: 'no-store' })).status === 429;
  } catch {
    return false;
  }
}

/** A socket that says hello and reads the answers. Null when this page may not connect there at all. */
function connect(
  server: string,
  hello: Arrival,
  hear: (m: FromRelay) => void,
  closed: () => void,
): WebSocket | null {
  try {
    const w = new WebSocket(socketAt(server, hello));
    w.onopen = () => w.send(JSON.stringify(hello));
    w.onmessage = (e) => {
      const m = readFromRelay(e.data);
      if (m) {
        hear(m);
      }
    };
    w.onclose = closed;
    // where the rules of the page forbid the address, only this one comes
    w.onerror = closed;
    return w;
  } catch {
    // an https page may not open a socket to an http server, for one
    return null;
  }
}

class SocketLink implements RoomConnection {
  code = '';
  id: string | null = null;
  urls: string[] = [];
  hear: Link['hear'] = null;
  gone: Failure | null = null;
  /** Called once: is there a place in the room? */
  private entered: ((no: Failure | null) => void) | null;
  private readonly server: string;
  private readonly hub: ServerHub;
  private secret = '';
  private pass = '';
  private inRoom: string[] = [];
  private watchers: string[] = [];
  readonly piece = PIECE;
  /** This page only watches. */
  private readonly watch: boolean;
  /** When the connection broke. */
  private broke = 0;
  private said: Ad | null = null;
  private socket: WebSocket | null = null;
  /** performance.now() of the last word from the server, and of the next try. */
  private heard = 0;
  /** The same of the last word to the server, and of the last sign of life among them. */
  private spoke = 0;
  private signed = 0;
  private retryAt = 0;
  private tries = 0;

  constructor(
    server: string,
    hub: ServerHub,
    hello: Arrival,
    entered: (no: Failure | null) => void,
  ) {
    this.server = server;
    this.hub = hub;
    this.entered = entered;
    this.watch = 'join' in hello && !!hello.watch;
    this.join(hello);
    setTimeout(() => this.settle('lost'), PATIENCE);
  }

  private settle(no: Failure | null): void {
    const { entered } = this;
    this.entered = null;
    if (entered && no) {
      this.end();
    }
    entered?.(no);
  }

  private join(hello: Arrival): void {
    this.heard = this.spoke = performance.now();
    const w = connect(
      this.server,
      hello,
      (m) => {
        if (w === this.socket) {
          this.read(m);
        }
      },
      () => {
        if (w === this.socket) {
          this.broken();
        }
      },
    );
    this.socket = w;
    if (!w) {
      queueMicrotask(() => this.broken());
    }
  }

  /** The connection has ended without this player's doing. */
  private broken(): void {
    const w = this.socket;
    this.socket = null;
    this.inRoom = [];
    w?.close();
    if (!this.id) {
      this.settle('lost');
    } else if (!this.gone) {
      if (!this.tries) {
        this.broke = performance.now();
      }
      const after = TRIES[Math.min(this.tries++, TRIES.length - 1)];
      this.retryAt = performance.now() + after * (0.8 + Math.random() * 0.4);
      if (this.tries % ENOUGH === 0) {
        void fullToday(this.server).then((full) => {
          if (full && !this.gone && !this.up()) {
            this.gone = 'today';
            this.end();
          }
        });
      }
    }
  }

  private read(m: FromRelay): void {
    this.heard = performance.now();
    if (m.no) {
      if (!this.id) {
        this.settle(m.no);
      } else if (!PASSING.includes(m.no) && !this.waitsFor(m.no)) {
        this.gone = m.no;
        this.end();
      }
      return;
    }
    if (m.i) {
      this.id = m.i;
      this.secret = m.k ?? '';
      this.code = m.c ?? this.code;
      this.pass = m.s ?? this.pass;
      this.urls = m.u ?? [];
      this.tries = 0;
      if (this.said) {
        this.tell({ ad: this.said });
      }
      this.settle(null);
    }
    if (m.p) {
      this.inRoom = m.p;
      this.watchers = m.w ?? [];
    }
    if (m.f) {
      this.hear?.(m.f, m.d);
    }
  }

  /** Players who come back at the same time may be later than those who watch them. */
  private waitsFor(no: Refusal): boolean {
    return (
      this.watch && (no === 'away' || no === 'crowded') && performance.now() - this.broke < HOPE
    );
  }

  pump(now: number): void {
    if (this.socket) {
      // whoever watches says nothing else, and each of these counts too
      const quiet = this.watch ? now - Math.max(this.spoke, this.signed) > BEAT * 2 : false;
      // a dead network does not close a socket by itself
      if (this.id && now - this.heard > SILENCE) {
        this.broken();
      } else if (
        this.id &&
        (quiet || now - (this.watch ? this.heard : Math.min(this.heard, this.spoke)) > BEAT)
      ) {
        this.sign(now);
      }
    } else if (this.id && !this.gone && now >= this.retryAt) {
      const { watch } = this;
      this.join({ join: this.code, back: !watch, watch, was: this.secret, pass: this.pass });
    }
  }

  /** Shows that this page is still here, and has the server do the same. */
  private sign(now: number): void {
    if (now - this.signed > BEAT && this.socket?.readyState === WebSocket.OPEN) {
      this.signed = now;
      this.socket.send(SIGN);
    }
  }

  up(): boolean {
    return this.socket?.readyState === WebSocket.OPEN && !!this.id && this.inRoom.includes(this.id);
  }

  peers(): string[] {
    return this.inRoom;
  }

  players(): string[] {
    return this.inRoom.filter((id) => !this.watchers.includes(id));
  }

  /** With nobody else in the room it stays unsaid. The match repeats what a newcomer needs. */
  send(d: Message, _low = false, to?: readonly string[]): void {
    if (this.inRoom.length > 1) {
      this.tell({ d, ...(to && { to: [...to] }) });
    }
  }

  report(ad: Ad | null): void {
    this.said = ad;
    if (ad) {
      this.tell({ ad });
    }
  }

  private tell(m: ToRelay): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.spoke = performance.now();
      this.socket.send(JSON.stringify(m));
    }
  }

  private end(): void {
    const w = this.socket;
    this.socket = null;
    this.gone ??= 'lost';
    this.inRoom = [];
    this.hub.links.delete(this);
    w?.close(LEFT);
  }

  close(): void {
    this.end();
  }
}

class ServerHub implements Hub {
  readonly kind = 'server';
  games: OpenRoom[] = [];
  listed = false;
  up = false;
  onGames: (() => void) | null = null;
  readonly links = new Set<SocketLink>();
  private readonly server: string;
  private list: WebSocket | null = null;
  private watching = false;
  private retryAt = 0;

  constructor(server: string) {
    this.server = server;
  }

  pump(now: number): void {
    for (const l of this.links) {
      l.pump(now);
    }
    if (this.watching && !this.list && now >= this.retryAt) {
      this.listen();
    }
  }

  watch(on: boolean): void {
    this.watching = on;
    if (!on) {
      const w = this.list;
      this.list = null;
      w?.close();
    } else if (!this.list) {
      this.listen();
    }
  }

  private listen(): void {
    this.retryAt = performance.now() + 3000;
    const w = connect(
      this.server,
      { list: 1 },
      (m) => {
        if (m.rooms !== undefined && w === this.list) {
          this.up = true;
          this.listed = !!m.rooms;
          this.games = m.rooms ?? [];
          this.onGames?.();
        }
      },
      () => {
        if (w === this.list) {
          this.list = null;
          this.up = false;
          this.games = [];
          this.onGames?.();
        }
      },
    );
    this.list = w;
    if (!w) {
      queueMicrotask(() => this.onGames?.());
    }
  }

  private go(hello: Arrival): Promise<Entry> {
    return new Promise((done) => {
      const link = new SocketLink(this.server, this, hello, (no) => {
        if (no === 'lost') {
          void fullToday(this.server).then((full) => done({ no: full ? 'today' : no }));
        } else if (no) {
          done({ no });
        } else {
          this.links.add(link);
          done({ link });
        }
      });
    });
  }

  open(): Promise<Entry> {
    return this.go({ open: 1 });
  }

  enter(code: string, as?: 'back' | 'watch'): Promise<Entry> {
    return this.go({ join: code, back: as === 'back', watch: as === 'watch' });
  }

  ask(code: string): Promise<'open' | Refusal | null> {
    return new Promise((done) => {
      const answer = (is: 'open' | Refusal | null) => {
        done(is);
        w?.close();
      };
      const w = connect(
        this.server,
        { ask: code },
        (m) => answer(m.is ?? null),
        () => done(null),
      );
      setTimeout(() => answer(null), w ? PATIENCE : 0);
    });
  }
}

/** Null when there is no server of the game at that address, or this page may not use it. */
export function findServer(server: string): Promise<Hub | null> {
  return new Promise((done) => {
    const hub = new ServerHub(server);
    const heard = () => {
      clearTimeout(late);
      hub.onGames = null;
      if (!hub.up) {
        hub.watch(false);
      }
      done(hub.up ? hub : null);
    };
    const late = setTimeout(heard, PATIENCE);
    hub.onGames = heard;
    hub.watch(true);
  });
}
