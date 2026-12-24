// The way in through the game's own server: apps/server passes the messages on.
import type { Message } from '../messages/match.ts';
import type { Ad, ToRelay } from '../messages/relay.ts';
import { readFromRelay, RELAY_PATH } from '../messages/relay.ts';
import type { Hub, Link, RoomConnection } from './types.ts';

const address = (query: string): string =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${RELAY_PATH}?${query}`;

class SocketLink implements RoomConnection {
  readonly code: string;
  id: string | null = null;
  urls: string[] = [];
  hear: Link['hear'] = null;
  /** Called once: is there a place in the room? */
  wake: ((entered: boolean) => void) | null = null;
  private inRoom: string[] = [];
  private dead = false;
  private said: Ad | null = null;
  private socket: WebSocket;

  constructor(code: string) {
    this.code = code;
    this.socket = this.join();
  }

  private join(): WebSocket {
    const w = new WebSocket(address(`room=${this.code}`));
    w.onmessage = (e) => this.read(e.data);
    w.onclose = () => {
      if (this.dead || w !== this.socket) {
        return;
      }
      this.inRoom = [];
      if (!this.id) {
        this.dead = true;
        this.wake?.(false);
        return;
      }
      // keep trying: the seat is held
      setTimeout(() => {
        if (!this.dead) {
          this.socket = this.join();
        }
      }, 900);
    };
    return w;
  }

  private read(data: unknown): void {
    const m = readFromRelay(data);
    if (m?.i) {
      this.id = m.i;
      this.urls = m.u ?? [];
      if (this.said) {
        this.advertise(this.said);
      }
      this.wake?.(true);
    }
    if (m?.p) {
      this.inRoom = m.p;
    }
    if (m?.f) {
      this.hear?.(m.f, m.d);
    }
  }

  up(): boolean {
    return this.socket.readyState === WebSocket.OPEN && !!this.id && this.inRoom.includes(this.id);
  }

  peers(): string[] {
    return this.inRoom;
  }

  send(d: Message): void {
    this.tell({ d });
  }

  advertise(ad: Ad | null): void {
    this.said = ad;
    this.tell({ ad });
  }

  private tell(m: ToRelay): void {
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(m));
    }
  }

  close(): void {
    this.dead = true;
    this.socket.close();
  }
}

/** Null when this page did not come from the game's server. */
export function findServer(): Promise<Hub | null> {
  return new Promise((done) => {
    if (!/^https?:$/.test(location.protocol)) {
      done(null);
      return;
    }
    let live = false;
    const hub: Hub = {
      kind: 'server',
      games: [],
      onGames: null,
      pump() {},
      async enter(code) {
        const l = new SocketLink(code);
        const entered = await new Promise<boolean>((r) => {
          l.wake = r;
        });
        return entered ? l : null;
      },
    };
    const listen = () => {
      const w = new WebSocket(address('list=1'));
      w.onmessage = (e) => {
        const m = readFromRelay(e.data);
        if (!m) {
          return;
        }
        hub.games = m.rooms ?? [];
        done(hub);
        hub.onGames?.();
      };
      w.onclose = () => {
        done(null);
        if (live) {
          setTimeout(listen, 3000);
        }
      };
      w.onopen = () => {
        live = true;
      };
    };
    try {
      listen();
    } catch {
      done(null);
    }
    setTimeout(() => done(null), 6000);
  });
}
