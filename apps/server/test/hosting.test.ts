// The server as it runs on the internet: its settings, a restart, and whole battles over a poor connection.
import type { AddressInfo, Socket } from 'node:net';
import { connect, createServer } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import type { Failure, Hub, RoomConnection } from '@tyrants/net';
import { findServer, Match } from '@tyrants/net';
import { World } from '@tyrants/sim';
import { addressOf, mayUse } from '../src/asker.ts';
import { readConfig } from '../src/config.ts';
import { frameReader, PING, TEXT } from '../src/frames.ts';
import { Rooms, type Guest } from '../src/rooms.ts';
import { Page, TestServer, until, wait } from './support.ts';

const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0).toReversed()) {
    await f();
  }
});
const start = async (env: Record<string, string> = {}): Promise<TestServer> => {
  const s = new TestServer(env);
  cleanup.push(() => s.end());
  return s.start();
};

test('settings', () => {
  const plain = readConfig({}, []);
  expect(plain).toMatchObject({
    port: 5173,
    bind: '127.0.0.1',
    publicUrl: null,
    proxies: 0,
    listRooms: true,
  });
  expect(readConfig({}, ['--host']).bind).toBe('0.0.0.0');
  const hosted = readConfig(
    {
      PORT: '8080',
      HOST: '0.0.0.0',
      PUBLIC_URL: 'https://play.example.com/',
      TRUST_PROXY: '1',
    },
    [],
  );
  expect(hosted).toMatchObject({
    port: 8080,
    publicUrl: 'https://play.example.com',
    proxies: 1,
  });
  expect(
    readConfig({ ALLOWED_ORIGINS: 'https://a.example, https://b.example/x' }, []).origins,
  ).toEqual(['https://a.example', 'https://b.example']);
  for (const bad of [
    { PORT: 'x' },
    { PUBLIC_URL: 'ftp://x' },
    { ALLOWED_ORIGINS: 'example.com' },
    { TRUST_PROXY: 'maybe' },
    { LIST_ROOMS: 'perhaps' },
  ]) {
    expect(() => readConfig(bad, []), JSON.stringify(bad)).toThrow();
  }
});

test('whose address counts', () => {
  const asked = (remoteAddress: string, headers: Record<string, string> = {}) =>
    ({ headers, socket: { remoteAddress } }) as unknown as Parameters<typeof addressOf>[0];
  const forwarded = { 'x-forwarded-for': '6.6.6.6, 5.5.5.5, 4.4.4.4' };
  expect(addressOf(asked('::ffff:1.2.3.4', forwarded), 0)).toBe('1.2.3.4');
  expect(addressOf(asked('10.0.0.1', forwarded), 1)).toBe('4.4.4.4');
  expect(addressOf(asked('10.0.0.1', forwarded), 2)).toBe('5.5.5.5');
  expect(addressOf(asked('10.0.0.1', { 'x-real-ip': '7.7.7.7' }), 1)).toBe('7.7.7.7');
  expect(addressOf(asked('10.0.0.1', { ...forwarded, 'x-real-ip': '7.7.7.7' }), 1)).toBe('4.4.4.4');
  expect(addressOf(asked('10.0.0.1'), 1)).toBe('10.0.0.1');
  expect(mayUse({ origin: 'https://e', host: 'g', 'x-forwarded-host': 'e' }, [], 0)).toBe(false);
  expect(mayUse({ origin: 'https://g', host: 'i', 'x-forwarded-host': 'g' }, [], 1)).toBe(true);
  expect(addressOf(asked('2001:db8:1:2:3:4:5:6'), 0)).toBe('2001:db8:1:2');
  expect(addressOf(asked('2001:db8::1'), 0)).toBe('2001:db8:0:0');
});

test('frameReader enforces RFC 6455 framing, UTF-8, limits, and stops on close', () => {
  const mk = (b0: number, d: number[] | string = []) => {
    const b = Buffer.from(d);
    for (let i = 0; i < b.length; i++) b[i] ^= (i & 3) + 1;
    return Buffer.concat([Buffer.from([b0, 128 | b.length, 1, 2, 3, 4]), b]);
  };
  const run = (...chunks: Buffer[]) => {
    const log: string[] = [];
    const noop = () => {};
    chunks.forEach(
      frameReader(64, {
        message: (t) => log.push(t),
        ping: noop,
        close: noop,
        broken: (c) => log.push(`${c}`),
        stopped: () => log.includes('stop'),
      }),
    );
    return log.join(',');
  };
  expect([run(mk(0xc1, 'a')), run(mk(PING)), run(mk(0x88, [1]))]).toEqual(['1002', '1002', '1002']);
  expect([run(mk(0x81, [0xc3, 0x28])), run(mk(0x81, 'a'.repeat(100)))]).toEqual(['1007', '1009']);
  expect(run(mk(TEXT), ...Array<Buffer>(65).fill(mk(0)))).toBe('1002');
  expect(run(Buffer.concat([mk(0x81, 'stop'), mk(0x81, 'x')]))).toBe('stop');
});

test('a room waits a while for those who dropped out', () => {
  const rooms = new Rooms<Guest>(1, 'secret');
  const r = rooms.open();
  if (typeof r === 'string') {
    throw new Error(r);
  }
  expect(rooms.open()).toBe('busy');
  const g = { id: 'a', secret: 'b', watches: false };
  r.guests.add(g);
  rooms.leave(r, g, false);
  rooms.sweep(Date.now() + 60_000);
  expect(rooms.how(r.code)).toBe('away');
  rooms.sweep(Date.now() + 100_000);
  expect(rooms.how(r.code)).toBe('over');
  // only a real pass brings it back
  expect(rooms.join(r.code, { back: true, pass: 'made up' })).toBe('over');
  expect(rooms.join(r.code, { back: true, pass: rooms.passTo(r.code) })).toMatchObject({
    code: r.code,
  });
  rooms.sweep(Date.now() + 5 * 3_600_000);
  rooms.sweep(Date.now() + 10 * 3_600_000);
  expect(rooms.how(r.code)).toBe('missing');
});

test('the list of rooms can stay private', async () => {
  const s = await start({ LIST_ROOMS: 'no' });
  const list = new Page(s.port, { list: 1 });
  await until(() => list.rooms !== undefined);
  expect(list.rooms).toBeNull();
});

test('when it stops it says so, and a room comes back with a pass', async () => {
  const s = await start({ ROOM_SECRET: 'a long secret', HOST: '127.0.0.1' });
  const a = new Page(s.port, { open: 1 });
  await until(() => a.id);
  const code = await s.stop('SIGTERM');
  expect(code).toBe(0);
  await until(() => a.closed);
  expect([a.no, a.closed]).toEqual(['stopping', 1012]);
  expect(s.out).toMatch(/stopping signal=SIGTERM rooms=1 players=1/);

  await s.start();
  const guest = new Page(s.port, { join: a.code });
  await until(() => guest.no);
  expect(guest.no).toBe('missing');
  const forger = new Page(s.port, { join: a.code, back: true, pass: 'forged' });
  await until(() => forger.no);
  expect(forger.no).toBe('missing');
  const back = new Page(s.port, { join: a.code, back: true, pass: a.pass });
  await until(() => back.id);
  expect(back.code).toBe(a.code);
});

/** Stands between the players and the server: everything arrives late, and now and then a connection breaks. */
async function badLine(to: number): Promise<{ port: number; cut: () => void }> {
  const lines = new Set<Socket>();
  const pipe = (a: Socket, b: Socket) => {
    let free = 0;
    const queue: Buffer[] = [];
    a.on('data', (d) => {
      // in order, as on a real line, with a longer wait where something had to be sent again. Timers of different
      // length may go off in another order, so each takes the first of the queue
      const lag = 40 + Math.random() * 40 + (Math.random() < 0.05 ? 250 : 0);
      free = Math.max(free, Date.now() + lag);
      queue.push(d);
      setTimeout(() => {
        const next = queue.shift();
        if (next && !b.destroyed) {
          b.write(next);
        }
      }, free - Date.now());
    });
    a.on('close', () => setTimeout(() => b.destroy(), 80));
    a.on('error', () => a.destroy());
  };
  const s = createServer((a) => {
    const b = connect(to, '127.0.0.1');
    pipe(a, b);
    pipe(b, a);
    lines.add(a);
    a.on('close', () => lines.delete(a));
  });
  await new Promise<void>((r) => {
    s.listen(0, '127.0.0.1', r);
  });
  const cut = () => lines.forEach((l) => l.destroy());
  cleanup.push(() => {
    cut();
    s.close();
  });
  return { port: (s.address() as AddressInfo).port, cut };
}

interface Friend {
  m: Match;
  hub: Hub;
  world: World | null;
}

test('friends play through a bad line, a broken one, and a restart of the server', async () => {
  const s = await start({ ROOM_SECRET: 'a long secret' });
  const line = await badLine(s.port);
  const friends: Friend[] = [];
  const beat = setInterval(() => {
    for (const { hub, m, world } of friends) {
      hub.pump(performance.now());
      m.tick(performance.now() / 1000, 20);
      if (world) {
        world.ev.length = 0;
      }
    }
  }, 25);
  cleanup.push(() => {
    clearInterval(beat);
    friends.forEach((f) => f.m.link.close());
  });

  const join = async (name: string, code: string | null): Promise<RoomConnection> => {
    const hub = await findServer(`http://127.0.0.1:${line.port}`);
    if (!hub) {
      throw new Error('no server');
    }
    hub.watch(false);
    const entry = await (code ? hub.enter(code) : hub.open());
    if ('no' in entry) {
      throw new Error(`${name}: ${entry.no satisfies Failure}`);
    }
    const f: Friend = {
      hub,
      world: null,
      m: new Match(
        entry.link,
        { name, key: `key ${name}`, faction: 'iron' },
        { begin: (cfg) => (f.world = new World(cfg)) },
        code ? null : { map: 'plains', seed: 3, speed: 3 },
      ),
    };
    friends.push(f);
    return entry.link;
  };
  const { code } = await join('Ana', null);
  await join('Bo', code);
  await join('Cy', code);
  const [a, b, c] = friends;
  b.m.me({ ready: true });
  c.m.me({ ready: true });
  await until(() => a.m.lob?.seats.length === 3 && !a.m.why(), 8000);
  a.m.start();
  await until(() => friends.every((f) => (f.world?.tick ?? 0) > 60), 10_000);

  /** The number of checksums that all of them have of the same turns. 0 when any differ. */
  const agree = (after: number): number => {
    let n = 0;
    for (const [turn, sum] of a.m.sums) {
      const others = [b, c].map((f) => f.m.sums.get(turn));
      if (turn > after && others.every((o) => o !== undefined)) {
        if (others.some((o) => o !== sum)) {
          return 0;
        }
        n++;
      }
    }
    return n;
  };
  expect(await until(() => agree(0) > 0)).toBe(true);

  line.cut();
  let at = a.m.pos;
  expect(await until(() => a.m.pos > at + 40 && agree(at + 16) > 0, 15_000)).toBe(true);

  await s.stop('SIGTERM');
  await wait(700);
  at = a.m.pos;
  await s.start();
  expect(await until(() => friends.every((f) => f.m.pos > at + 40), 20_000)).toBe(true);
  expect(await until(() => agree(at + 16) > 0, 10_000)).toBe(true);
  expect(friends.filter((f) => f.m.host)).toHaveLength(1);
  // everybody can still give orders
  const id = b.world?.units.find((u) => u.owner === b.m.slot)?.id ?? 0;
  b.m.order(['destroy', [id]]);
  expect(await until(() => friends.every((f) => !f.world?.get(id)), 8000)).toBe(true);
}, 90_000);
