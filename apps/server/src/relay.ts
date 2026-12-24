// Passes messages between the players of a room over WebSockets. It keeps nothing and does not know the game.
// A socket opens /play?room=CODE to be in a room, or /play?list=1 to hear which rooms are open.
import { createHash } from 'crypto';

const MOST = 64 * 1024;
const SEATS = 12;
const ROOMS = 300;
const RATE = 90;
const BURST = 400;

export function relay(server, where = () => []) {
  const rooms = new Map();
  const lists = new Set();
  let n = 0;
  const frame = (op, b) => {
    const L = b.length;
    const h =
      L < 126
        ? Buffer.from([128 | op, L])
        : L < 65536
          ? Buffer.from([128 | op, 126, L >> 8, L & 255])
          : (() => {
              const q = Buffer.alloc(10);
              q[0] = 128 | op;
              q[1] = 127;
              q.writeBigUInt64BE(BigInt(L), 2);
              return q;
            })();
    return Buffer.concat([h, b]);
  };
  const say = (s, o) => {
    if (!s.k.destroyed && s.k.writableLength < 4e6) {
      s.k.write(frame(1, Buffer.from(typeof o === 'string' ? o : JSON.stringify(o))));
    }
  };
  const open = () =>
    JSON.stringify({
      rooms: [...rooms]
        .filter(([, r]) => r.ad)
        .map(([code, r]) => ({ code, ...r.ad }))
        .slice(0, 40),
    });
  const tell = () => {
    const o = open();
    for (const s of lists) {
      say(s, o);
    }
  };
  const here = (r) => {
    const p = JSON.stringify({ p: [...r.S].map((s) => s.id) });
    for (const s of r.S) {
      say(s, p);
    }
  };
  const bye = (s) => {
    if (s.over) {
      return;
    }
    s.over = 1;
    s.k.destroy();
    lists.delete(s);
    const r = rooms.get(s.room);
    if (!r?.S.delete(s)) {
      return;
    }
    if (r.host === s) {
      r.ad = null;
      tell();
    }
    if (r.S.size) {
      here(r);
    } else {
      rooms.delete(s.room);
    }
  };
  function got(s, text) {
    const now = Date.now();
    s.tok = Math.min(BURST, s.tok + ((now - s.t) / 1000) * RATE);
    s.t = now;
    if (s.tok < 1) {
      return;
    }
    s.tok--;
    let m;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    const r = rooms.get(s.room);
    if (!r || !m || typeof m !== 'object') {
      return;
    }
    if ('ad' in m) {
      const a = m.ad;
      r.host = s;
      r.ad =
        a && typeof a === 'object'
          ? {
              host: String(a.host || '').slice(0, 24),
              map: String(a.map || '').slice(0, 16),
              n: a.n | 0,
            }
          : null;
      return tell();
    }
    if ('d' in m) {
      const o = JSON.stringify({ f: s.id, d: m.d });
      for (const q of r.S) {
        if (q !== s) {
          say(q, o);
        }
      }
    }
  }
  server.on('upgrade', (q, k) => {
    const u = new URL(q.url, 'http://x');
    const key = q.headers['sec-websocket-key'];
    const from = q.headers.origin;
    let site = null;
    try {
      site = new URL(from).host;
    } catch {}
    const room = u.searchParams.get('room');
    const list = u.searchParams.has('list');
    if (
      u.pathname !== '/play' ||
      !key ||
      (from && site !== q.headers.host) ||
      (!list &&
        (!/^[a-z0-9]{4,12}$/.test(room || '') ||
          (rooms.get(room)?.S.size || 0) >= SEATS ||
          (!rooms.has(room) && rooms.size >= ROOMS)))
    ) {
      return k.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    } // other websites may not use it
    k.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
        createHash('sha1')
          .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
          .digest('base64') +
        '\r\n\r\n',
    );
    k.setNoDelay(true);
    const s = {
      k,
      id: 'p' + (++n).toString(36) + Math.random().toString(36).slice(2, 6),
      room: list ? null : room,
      tok: BURST,
      t: Date.now(),
      seen: Date.now(),
    };
    let buf = Buffer.alloc(0);
    let parts = [];
    let size = 0;
    k.on('error', () => bye(s));
    k.on('close', () => bye(s));
    k.on('end', () => bye(s));
    k.on('data', (d) => {
      s.seen = Date.now();
      buf = buf.length ? Buffer.concat([buf, d]) : d;
      for (;;) {
        if (buf.length < 2) {
          return;
        }
        const fin = buf[0] & 128;
        const op = buf[0] & 15;
        let L = buf[1] & 127;
        let o = 2;
        if (!(buf[1] & 128)) {
          return bye(s);
        }
        if (L === 126) {
          if (buf.length < 4) {
            return;
          }
          L = buf.readUInt16BE(2);
          o = 4;
        } else if (L === 127) {
          if (buf.length < 10) {
            return;
          }
          L = Number(buf.readBigUInt64BE(2));
          o = 10;
        }
        if (L + size > MOST) {
          return bye(s);
        }
        if (buf.length < o + 4 + L) {
          return;
        }
        const m = buf.subarray(o, o + 4);
        const b = Buffer.from(buf.subarray(o + 4, o + 4 + L));
        for (let i = 0; i < L; i++) {
          b[i] ^= m[i & 3];
        }
        buf = buf.subarray(o + 4 + L);
        if (op === 8) {
          k.write(frame(8, b.subarray(0, 2)));
          return bye(s);
        }
        if (op === 9) {
          k.write(frame(10, b));
          continue;
        }
        if (op === 10) {
          continue;
        }
        if (op !== 0 && op !== 1) {
          return bye(s);
        }
        parts.push(b);
        size += L;
        if (fin) {
          const t = Buffer.concat(parts).toString();
          parts = [];
          size = 0;
          got(s, t);
        }
      }
    });
    if (list) {
      lists.add(s);
      say(s, open());
      return;
    }
    let r = rooms.get(room);
    if (!r) {
      rooms.set(room, (r = { S: new Set(), ad: null, host: null }));
    }
    r.S.add(s);
    say(s, { i: s.id, u: where() });
    here(r);
  });
  const t = setInterval(() => {
    const now = Date.now();
    for (const s of [...lists, ...[...rooms.values()].flatMap((r) => [...r.S])]) {
      if (now - s.seen > 13e3) {
        bye(s);
      } else if (!s.k.destroyed) {
        s.k.write(frame(9, Buffer.alloc(0)));
      }
    }
  }, 4000);
  t.unref();
  return rooms;
}
