// Passes messages between the players of a room over WebSockets. It does not know the game and keeps nothing on disk.
// After connecting to /play a page says why it has come: see Arrival in @tyrants/net/relay. The answer to those who
// may not come in also goes over the socket, because a page cannot see why a connection was refused.
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import type { FromRelay, Refusal, ToRelay } from '@tyrants/net/relay';
import { BEAT, LEFT, readToRelay, RELAY_PATH } from '@tyrants/net/relay';
import { addressOf, mayUse } from './asker.ts';
import { acceptKey, CLOSE, frame, frameReader, PING, PONG, TEXT } from './frames.ts';
import { Bucket, Buckets } from './limits.ts';
import { log } from './log.ts';
import { Rooms, type Guest, type Room } from './rooms.ts';

/** Most bytes in one message. */
const MOST = 64 * 1024;
/** Messages a second each connection may send, and how many at once. The same in bytes. */
const RATE = 90;
const BURST = 400;
const BYTES = 256 * 1024;
const BYTES_BURST = 4 * 1024 * 1024;
/** Messages over the limit after which someone is sent away. */
const FLOOD = 2000;
/** Most connections at once from one address. A school or an office has one address for everybody. */
const AT_ONCE = 100;
/** Milliseconds of silence after which someone is gone, and to say why they have come. */
const SILENCE = 13_000;
const HELLO = 10_000;
/** Bytes waiting to be sent to someone who reads too slowly. */
const BACKLOG = 4e6;

interface Client extends Guest {
  socket: Duplex;
  address: string;
  room: Room<Client> | null;
  watching: boolean;
  /** They have said why they have come. */
  known: boolean;
  messages: Bucket;
  bytes: Bucket;
  dropped: number;
  since: number;
  seen: number;
  gone: boolean;
}

export interface RelayOptions {
  /** Addresses at which friends can open the game. */
  urls: string[];
  origins: string[];
  proxies: number;
  secret: string | null;
  maxRooms: number;
  listRooms: boolean;
}

export interface Relay {
  count(): { rooms: number; players: number };
  /** Tells everyone that the server is going down. Their pages come back to the next one. */
  stop(): void;
}

const pack = (m: FromRelay): Buffer => frame(TEXT, Buffer.from(JSON.stringify(m)));

function put(c: Client, bytes: Buffer): void {
  if (!c.socket.destroyed && c.socket.writable && c.socket.writableLength < BACKLOG) {
    c.socket.write(bytes);
  }
}
const tell = (c: Client, m: FromRelay): void => put(c, pack(m));

const closing = (code: number): Buffer => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(code);
  return frame(CLOSE, b);
};

export function relay(server: Server, o: RelayOptions): Relay {
  const rooms = new Rooms<Client>(o.maxRooms, o.secret);
  const clients = new Set<Client>();
  const perAddress = new Map<string, number>();
  // a burst, and then so many a second
  const connects = new Buckets(150, 2);
  const openings = new Buckets(12, 1 / 20);
  const wrong = new Buckets(20, 1 / 6);
  let stopping = false;
  let warned = false;
  let listDue: ReturnType<typeof setTimeout> | null = null;

  const list = (): FromRelay => ({ rooms: o.listRooms ? rooms.listing() : null });
  const listChanged = () => {
    if (o.listRooms) {
      listDue ??= setTimeout(() => {
        listDue = null;
        const bytes = pack(list());
        for (const c of clients) {
          if (c.watching) {
            put(c, bytes);
          }
        }
      }, 150);
    }
  };
  const peersChanged = (r: Room<Client>) => {
    const bytes = pack({ p: [...r.guests].map((c) => c.id) });
    for (const c of r.guests) {
      put(c, bytes);
    }
  };

  /** Ends a connection. `code` is said to the other end first. */
  const bye = (c: Client, { code = 0, left = false, quiet = false } = {}) => {
    if (c.gone) {
      return;
    }
    c.gone = true;
    clients.delete(c);
    const n = (perAddress.get(c.address) ?? 1) - 1;
    if (n > 0) {
      perAddress.set(c.address, n);
    } else {
      perAddress.delete(c.address);
    }
    if (code) {
      put(c, closing(code));
      c.socket.end();
      setTimeout(() => c.socket.destroy(), 1000).unref();
    } else {
      c.socket.destroy();
    }
    const r = c.room;
    if (r) {
      rooms.leave(r, c, left);
      listChanged();
      if (!quiet) {
        peersChanged(r);
      }
    }
  };
  const refuse = (c: Client, no: Refusal) => {
    tell(c, { no, u: o.urls });
    bye(c, { code: 1008 });
  };

  /** The first message: why they have come. */
  const greet = (c: Client, m: ToRelay) => {
    c.known = true;
    if ('list' in m) {
      c.watching = true;
      tell(c, list());
      return;
    }
    if ('ask' in m || 'join' in m) {
      if (wrong.of(c.address).empty) {
        refuse(c, 'many');
        return;
      }
    }
    if ('ask' in m) {
      const is = rooms.how(m.ask);
      if (is === 'missing') {
        wrong.of(c.address).take();
      }
      tell(c, { is });
      bye(c, { code: 1000 });
      return;
    }
    let r: Room<Client> | Refusal;
    if ('open' in m) {
      r = openings.of(c.address).take() ? rooms.open() : 'many';
    } else if ('join' in m) {
      // their old connection may still seem to be here. It goes without a word, because they are not gone
      for (const old of rooms.all.get(m.join)?.guests ?? []) {
        if (m.was && old.secret === m.was) {
          bye(old, { quiet: true });
        }
      }
      r = rooms.join(m.join, m);
      if (r === 'missing') {
        wrong.of(c.address).take();
      }
    } else {
      bye(c);
      return;
    }
    if (typeof r === 'string') {
      refuse(c, r);
      return;
    }
    c.room = r;
    r.guests.add(c);
    tell(c, { i: c.id, k: c.secret, c: r.code, s: rooms.passTo(r.code), u: o.urls });
    peersChanged(r);
  };

  const hear = (c: Client, text: string) => {
    if (!c.messages.take() || !c.bytes.take(text.length)) {
      if (++c.dropped > FLOOD) {
        log('sent away for flooding');
        bye(c, { code: 1008 });
      }
      return;
    }
    const m = readToRelay(text);
    if (!m) {
      return;
    }
    if (!c.known) {
      greet(c, m);
      return;
    }
    const r = c.room;
    if (!r) {
      return;
    }
    if ('ad' in m) {
      if (rooms.tell(r, c, m.ad)) {
        listChanged();
      }
    } else if ('d' in m) {
      const bytes = pack({ f: c.id, d: m.d });
      for (const other of r.guests) {
        if (other !== c) {
          put(other, bytes);
        }
      }
    }
  };

  const welcome = (q: IncomingMessage, socket: Duplex, key: string) => {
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
      id: `p${randomBytes(6).toString('base64url')}`,
      secret: randomBytes(12).toString('base64url'),
      address: addressOf(q, o.proxies),
      room: null,
      watching: false,
      known: false,
      messages: new Bucket(BURST, RATE),
      bytes: new Bucket(BYTES_BURST, BYTES),
      dropped: 0,
      since: now,
      seen: now,
      gone: false,
    };
    const inside = (perAddress.get(c.address) ?? 0) + 1;
    perAddress.set(c.address, inside);
    clients.add(c);
    for (const end of ['error', 'close', 'end']) {
      socket.on(end, () => bye(c));
    }
    if (!mayUse(q.headers, [...o.origins, ...o.urls])) {
      log('refused a page from another website');
      refuse(c, 'site');
      return;
    }
    if (inside > AT_ONCE || !connects.of(c.address).take()) {
      refuse(c, 'many');
      return;
    }
    const read = frameReader(MOST, {
      message: (text) => hear(c, text),
      ping: (body) => put(c, frame(PONG, body)),
      close: (body) => {
        const code = body.length >= 2 ? body.readUInt16BE(0) : 1000;
        bye(c, { code: code === LEFT ? LEFT : 1000, left: code === LEFT });
      },
      broken: () => bye(c, { code: 1009 }),
    });
    socket.on('data', (chunk: Buffer) => {
      if (!c.gone) {
        c.seen = Date.now();
        read(chunk);
      }
    });
  };

  server.on('upgrade', (q, socket) => {
    socket.on('error', () => socket.destroy());
    const key = q.headers['sec-websocket-key'];
    const path = (q.url ?? '/').split('?')[0];
    const no = stopping
      ? '503 Service Unavailable'
      : path !== RELAY_PATH || !key
        ? '404 Not Found'
        : '';
    if (no || !key) {
      socket.end(`HTTP/1.1 ${no}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`);
      return;
    }
    if (!warned && !o.proxies && q.headers['x-forwarded-for']) {
      warned = true;
      log(
        'A proxy stands in front of this server. Set TRUST_PROXY=1, or all players share one limit.',
      );
    }
    welcome(q, socket, key);
  });

  let was = '';
  const beat = setInterval(() => {
    const now = Date.now();
    const life = Buffer.concat([frame(PING, Buffer.alloc(0)), pack({ b: 1 })]);
    for (const c of [...clients]) {
      if (now - c.seen > SILENCE || (!c.known && now - c.since > HELLO)) {
        bye(c);
      } else {
        put(c, life);
      }
    }
    rooms.sweep(now);
    for (const b of [connects, openings, wrong]) {
      b.sweep();
    }
  }, BEAT);
  beat.unref();
  const count = () => ({
    rooms: rooms.all.size,
    players: [...clients].filter((c) => c.room).length,
  });
  setInterval(() => {
    const n = count();
    const text = JSON.stringify(n);
    if (text !== was) {
      was = text;
      log('playing', n);
    }
  }, 60_000).unref();

  return {
    count,
    stop() {
      stopping = true;
      clearInterval(beat);
      const bytes = pack({ no: 'stopping' });
      for (const c of [...clients]) {
        put(c, bytes);
        // 1012: the service restarts
        bye(c, { code: 1012, quiet: true });
      }
    },
  };
}
