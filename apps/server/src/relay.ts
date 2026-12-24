// Passes messages between the players of a room over WebSockets. It keeps nothing and does not know the game.
// A socket opens /play?room=CODE to be in a room, or /play?list=1 to hear which rooms are open.
import type { Server } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  isCode,
  readToRelay,
  RELAY_PATH,
  type Ad,
  type FromRelay,
  type OpenRoom,
} from '@tyrants/net/relay';
import { acceptKey, CLOSE, frame, frameReader, PING, PONG, TEXT } from './frames.ts';

/** Most bytes in one message. */
const MOST = 64 * 1024;
/** Most connections in a room, and most rooms. */
const PLACES = 12;
const ROOMS = 300;
/** Messages a second each connection may send, and how many at once. */
const RATE = 90;
const BURST = 400;
/** Milliseconds between two checks whether someone is still there, and silence after which they are not. */
const CHECK = 4000;
const SILENCE = 13_000;

interface Client {
  socket: Duplex;
  id: string;
  /** null for someone who only wants the list. */
  room: string | null;
  /** Messages it may still send, and when that was last worked out. */
  tokens: number;
  since: number;
  seen: number;
  gone: boolean;
}
interface Room {
  clients: Set<Client>;
  /** Its place in the list, and who put it there. */
  ad: Ad | null;
  host: Client | null;
}

function tell(c: Client, m: FromRelay | string): void {
  if (!c.socket.destroyed && c.socket.writableLength < 4e6) {
    c.socket.write(frame(TEXT, Buffer.from(typeof m === 'string' ? m : JSON.stringify(m))));
  }
}

function sameSite(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) {
    return true;
  }
  return URL.canParse(origin) && new URL(origin).host === host;
}

/** `where` gives the addresses at which friends on the network can open the game. */
export function relay(server: Server, where: () => string[] = () => []): void {
  const rooms = new Map<string, Room>();
  const watchers = new Set<Client>();
  let n = 0;

  const list = (): string => {
    const open: OpenRoom[] = [];
    for (const [code, r] of rooms) {
      if (r.ad && open.length < 40) {
        open.push({ code, ...r.ad });
      }
    }
    return JSON.stringify({ rooms: open } satisfies FromRelay);
  };
  const listChanged = () => {
    const text = list();
    for (const c of watchers) {
      tell(c, text);
    }
  };
  const peersChanged = (r: Room) => {
    const text = JSON.stringify({ p: [...r.clients].map((c) => c.id) } satisfies FromRelay);
    for (const c of r.clients) {
      tell(c, text);
    }
  };

  const bye = (c: Client) => {
    if (c.gone) {
      return;
    }
    c.gone = true;
    c.socket.destroy();
    watchers.delete(c);
    const r = c.room === null ? undefined : rooms.get(c.room);
    if (c.room === null || !r?.clients.delete(c)) {
      return;
    }
    if (r.host === c) {
      r.ad = null;
      listChanged();
    }
    if (r.clients.size) {
      peersChanged(r);
    } else {
      rooms.delete(c.room);
    }
  };

  const hear = (c: Client, text: string) => {
    const now = Date.now();
    c.tokens = Math.min(BURST, c.tokens + ((now - c.since) / 1000) * RATE);
    c.since = now;
    if (c.tokens < 1) {
      return;
    }
    c.tokens--;
    const m = readToRelay(text);
    const r = c.room === null ? undefined : rooms.get(c.room);
    if (!r || !m) {
      return;
    }
    if ('ad' in m) {
      r.host = c;
      r.ad = m.ad;
      listChanged();
      return;
    }
    const passed = JSON.stringify({ f: c.id, d: m.d } satisfies FromRelay);
    for (const other of r.clients) {
      if (other !== c) {
        tell(other, passed);
      }
    }
  };

  const hasPlace = (code: string): boolean => {
    const r = rooms.get(code);
    return isCode(code) && (r ? r.clients.size < PLACES : rooms.size < ROOMS);
  };

  server.on('upgrade', (q, socket) => {
    const url = new URL(q.url ?? '/', 'http://x');
    const key = q.headers['sec-websocket-key'];
    const room = url.searchParams.has('list') ? null : (url.searchParams.get('room') ?? '');
    // other websites may not use it
    if (
      url.pathname !== RELAY_PATH ||
      !key ||
      !sameSite(q.headers.origin, q.headers.host) ||
      (room !== null && !hasPlace(room))
    ) {
      socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
      return;
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`,
    );
    if ('setNoDelay' in socket && typeof socket.setNoDelay === 'function') {
      socket.setNoDelay(true);
    }
    const now = Date.now();
    const c: Client = {
      socket,
      id: `p${(++n).toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      room,
      tokens: BURST,
      since: now,
      seen: now,
      gone: false,
    };
    const read = frameReader(MOST, {
      message: (text) => hear(c, text),
      ping: (body) => socket.write(frame(PONG, body)),
      close: (body) => {
        socket.write(frame(CLOSE, body.subarray(0, 2)));
        bye(c);
      },
      broken: () => bye(c),
    });
    for (const end of ['error', 'close', 'end']) {
      socket.on(end, () => bye(c));
    }
    socket.on('data', (chunk: Buffer) => {
      c.seen = Date.now();
      read(chunk);
    });
    if (room === null) {
      watchers.add(c);
      tell(c, list());
      return;
    }
    let r = rooms.get(room);
    if (!r) {
      r = { clients: new Set(), ad: null, host: null };
      rooms.set(room, r);
    }
    r.clients.add(c);
    tell(c, { i: c.id, u: where() });
    peersChanged(r);
  });

  setInterval(() => {
    const now = Date.now();
    for (const c of [...watchers, ...[...rooms.values()].flatMap((r) => [...r.clients])]) {
      if (now - c.seen > SILENCE) {
        bye(c);
      } else if (!c.socket.destroyed) {
        c.socket.write(frame(PING, Buffer.alloc(0)));
      }
    }
  }, CHECK).unref();
}
