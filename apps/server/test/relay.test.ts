// The server: what it serves, and that it passes messages between the players of a room.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { OpenRoom } from '@tyrants/net/relay';

const port = (20000 + Math.random() * 20000) | 0;
const folder = mkdtempSync(join(tmpdir(), 'tyrants-'));
let server: ChildProcess;

beforeAll(async () => {
  const web = join(folder, 'dist');
  mkdirSync(join(web, 'assets'), { recursive: true });
  writeFileSync(join(folder, 'package.json'), '{}');
  writeFileSync(join(web, '.hidden'), 'x');
  writeFileSync(join(web, 'index.html'), '<title>x</title>');
  writeFileSync(join(web, 'assets', 'a.js'), '1');
  server = spawn(process.execPath, [fileURLToPath(new URL('../src/main.ts', import.meta.url))], {
    env: { ...process.env, PORT: String(port), WEB_DIR: web },
  });
  await new Promise((r) => server.stdout?.once('data', r));
});
afterAll(() => {
  server.kill();
  rmSync(folder, { recursive: true });
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const get = (path: string) =>
  new Promise<number | undefined>((r) => {
    request({ port, path }, (q) => {
      q.resume();
      r(q.statusCode);
    }).end();
  });

class Client {
  readonly socket: WebSocket;
  id = '';
  peers: string[] = [];
  readonly got: [from: string, message: unknown][] = [];
  rooms: OpenRoom[] | null = null;
  closed = false;
  constructor(socket: WebSocket) {
    this.socket = socket;
  }
  say(d: unknown): void {
    this.socket.send(JSON.stringify({ d }));
  }
}

/** Null when the server does not let us in. */
const enter = (query: string, options?: { headers: Record<string, string> }) =>
  new Promise<Client | null>((done) => {
    // Node's WebSocket takes headers, which the type for browsers does not know
    const c = new Client(
      new WebSocket(`ws://127.0.0.1:${port}/play?${query}`, options as unknown as string[]),
    );
    c.socket.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.i) {
        c.id = m.i;
        done(c);
      }
      if (m.p) {
        c.peers = m.p;
      }
      if (m.f) {
        c.got.push([m.f, m.d]);
      }
      if (m.rooms) {
        c.rooms = m.rooms;
        done(c);
      }
    };
    c.socket.onclose = c.socket.onerror = () => {
      c.closed = true;
      done(null);
    };
  });
const mustEnter = async (query: string): Promise<Client> => {
  const c = await enter(query);
  if (!c) {
    throw new Error(`not let in: ${query}`);
  }
  return c;
};

test('serves the game', async () => {
  expect(await get('/')).toBe(200);
  expect(await get('/index.html')).toBe(200);
  expect(await get('/assets/a.js?x=1')).toBe(200);
});

test.each([
  '/.git/config',
  '/.hidden',
  '/package.json',
  '/%2e%2e/package.json',
  '/%2e%2e/%2e%2e/etc/passwd',
  '/assets/../../package.json',
  '/..%2fpackage.json',
  '/assets/.x',
  '/assets',
  '/%',
])('does not serve %s', async (path) => {
  expect(await get(path)).toBe(404);
});

test('passes messages in a room, and lists open battles', async () => {
  const list = await mustEnter('list=1');
  const a = await mustEnter('room=k7mpq');
  const b = await mustEnter('room=k7mpq');
  const c = await mustEnter('room=other');
  await wait(60);
  expect(a.peers).toEqual([a.id, b.id]);
  expect(b.peers).toHaveLength(2);
  expect(c.peers).toHaveLength(1);

  a.say({ t: 'x', s: 'Zoë' });
  await wait(60);
  expect(b.got).toEqual([[a.id, { t: 'x', s: 'Zoë' }]]);
  expect(a.got).toEqual([]);
  expect(c.got).toEqual([]);

  b.say('y'.repeat(40000));
  await wait(80);
  expect(a.got[0]?.[1]).toHaveLength(40000);

  const ad = { host: 'Ana', map: 'river', n: 2, junk: 'z'.repeat(99) };
  a.socket.send(JSON.stringify({ ad }));
  await wait(60);
  expect(list.rooms).toEqual([{ code: 'k7mpq', host: 'Ana', map: 'river', n: 2 }]);

  for (const nonsense of ['{nonsense', 'null', '[1]']) {
    a.socket.send(nonsense);
  }
  await wait(60);
  expect(a.closed).toBe(false);

  b.socket.send('z'.repeat(70000)); // too long
  await wait(100);
  expect(b.closed).toBe(true);
  expect(a.peers).toHaveLength(1);

  a.socket.close();
  await wait(100);
  expect(list.rooms).toEqual([]);
  list.socket.close();
  c.socket.close();
});

test('refuses bad codes and other websites', async () => {
  expect(await enter('room=../x')).toBeNull();
  expect(await enter('')).toBeNull();
  expect(await enter('room=k7mpq', { headers: { origin: 'https://example.com' } })).toBeNull();
});

test('a room holds twelve connections, and a flood is cut off', async () => {
  const inside: Client[] = [];
  for (let i = 0; i < 13; i++) {
    const c = await enter('room=crowd');
    if (c) {
      inside.push(c);
    }
  }
  expect(inside).toHaveLength(12);
  for (let i = 0; i < 900; i++) {
    inside[0].say(i);
  }
  await wait(250);
  expect(inside[1].got.length).toBeGreaterThan(300);
  expect(inside[1].got.length).toBeLessThan(600);
  for (const c of inside) {
    c.socket.close();
  }
});
