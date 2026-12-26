// What every server has to do, whichever it is: who gets into a room, that messages are passed on, and what nobody may do.
// The tests of each server run this against a real one.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FromRelay, OpenRoom, ToRelay } from '@tyrants/net/relay';
import { addressFor, newCode, readToRelay, RELAY_PATH } from '@tyrants/net/relay';
import { beforeAll, expect, test } from 'vitest';

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const anyPort = () => (20000 + Math.random() * 20000) | 0;

/** Waits until something is so, for at most `ms` milliseconds. */
export async function until(what: () => unknown, ms = 20_000): Promise<boolean> {
  for (const end = Date.now() + ms; Date.now() < end; await wait(15)) {
    if (what()) {
      return true;
    }
  }
  return !!what();
}

/** Where a page opens its socket to say this first. */
function addressOf(first: unknown): string {
  const m: ToRelay | null = readToRelay(JSON.stringify(first ?? null));
  return m && !('d' in m) && !('ad' in m) ? addressFor(m) : RELAY_PATH;
}

export class Page {
  readonly socket: WebSocket;
  id = '';
  secret = '';
  code = '';
  pass = '';
  no = '';
  is = '';
  peers: string[] = [];
  watchers: string[] = [];
  readonly got: [from: string, message: unknown][] = [];
  rooms: OpenRoom[] | null | undefined;
  closed = 0;

  constructor(port: number, first: unknown, headers: Record<string, string> = {}) {
    // Node's WebSocket takes headers, which the type for browsers does not know
    this.socket = new WebSocket(`ws://127.0.0.1:${port}${addressOf(first)}`, {
      headers,
    } as unknown as string[]);
    this.socket.onopen = () => first !== undefined && this.send(first);
    this.socket.onmessage = (e) => {
      const m: FromRelay = JSON.parse(String(e.data));
      this.id = m.i ?? this.id;
      this.secret = m.k ?? this.secret;
      this.code = m.c ?? this.code;
      this.pass = m.s ?? this.pass;
      this.no = m.no ?? this.no;
      this.is = m.is ?? this.is;
      this.peers = m.p ?? this.peers;
      this.watchers = m.p ? (m.w ?? []) : this.watchers;
      if (m.f) {
        this.got.push([m.f, m.d]);
      }
      if (m.rooms !== undefined) {
        this.rooms = m.rooms;
      }
    };
    this.socket.onclose = (e) => {
      this.closed = e.code;
    };
    this.socket.onerror = () => {
      this.closed ||= 1006;
    };
  }
  send(m: unknown): void {
    this.socket.send(JSON.stringify(m));
  }
  say(d: unknown): void {
    this.send({ d });
  }
}

/** A small website with the shape of the real one: the game, and its docs beside it. */
export function writeSite(folder: string): void {
  mkdirSync(join(folder, 'assets'), { recursive: true });
  mkdirSync(join(folder, 'docs', 'assets'), { recursive: true });
  writeFileSync(join(folder, 'index.html'), '<title>x</title>');
  writeFileSync(join(folder, 'docs', 'index.html'), 'the docs');
  writeFileSync(join(folder, 'docs', 'combat.html'), 'how to fight');
  writeFileSync(join(folder, 'docs', '404.html'), 'no such page');
  writeFileSync(join(folder, 'docs', 'assets', 'combat.md.D9xQ_1ab.js'), 'let x');
}

interface Server {
  port: number;
  /** Headers that make the server believe someone asks from this address. */
  from(address: string): Record<string, string>;
}

/** Defines the tests. `start` is called before they run. The server has to show its open rooms. */
export function checkServer(start: () => Promise<Server>): void {
  let server: Server;
  beforeAll(async () => {
    server = await start();
  }, 60_000);

  let n = 0;
  /** Each test comes from an address of its own, so that one does not use up the limits of another. */
  const from = () => server.from(`203.0.113.${++n}`);
  const page = async (first: unknown, headers = from()) => {
    const p = new Page(server.port, first, headers);
    await until(() => p.id || p.no || p.is || p.rooms !== undefined || p.closed);
    return p;
  };
  const ad = (now = 'open') => ({ host: 'Ana', map: 'river', n: 2, now });

  test('hands out the docs beside the game', async () => {
    const get = (path: string) => fetch(`http://127.0.0.1:${server.port}${path}`);
    for (const [path, status, text] of [
      ['/docs/', 200, 'the docs'],
      ['/docs/combat', 200, 'how to fight'],
      ['/docs/nothing', 404, 'no such page'],
      ['/docs/nothing/here', 404, 'no such page'],
    ] as const) {
      const r = await get(path);
      expect([r.status, await r.text()], path).toEqual([status, text]);
      expect(r.headers.get('content-type')).toContain('text/html');
    }
    const folder = await get('/docs?x=1');
    expect(new URL(folder.url).pathname).toBe('/docs/');
    expect(await folder.text()).toBe('the docs');
    const asset = await get('/docs/assets/combat.md.D9xQ_1ab.js');
    expect(asset.headers.get('cache-control')).toContain('immutable');
  });

  test('passes messages in a room, and lists open battles', async () => {
    const list = await page({ list: 1 });
    const a = await page({ open: 1 });
    const b = await page({ join: a.code });
    const c = await page({ open: 1 });
    await until(() => a.peers.length === 2 && b.peers.length === 2 && c.peers.length);
    expect(a.peers).toEqual([a.id, b.id]);
    expect(c.code).not.toBe(a.code);
    expect(c.peers).toEqual([c.id]);

    a.say({ t: 'x', s: 'Zoë' });
    await until(() => b.got.length);
    expect(b.got).toEqual([[a.id, { t: 'x', s: 'Zoë' }]]);
    expect(a.got).toEqual([]);
    expect(c.got).toEqual([]);
    b.say('y'.repeat(40000));
    await until(() => a.got.length);
    expect(a.got[0]?.[1]).toHaveLength(40000);

    a.send({ ad: { ...ad(), junk: 'z'.repeat(99) } });
    await until(() => list.rooms?.length);
    expect(list.rooms).toEqual([{ code: a.code, ...ad() }]);

    for (const nonsense of ['{nonsense', 'null', '[1]']) {
      a.socket.send(nonsense);
    }
    await wait(60);
    expect(a.closed).toBe(0);

    b.socket.send('z'.repeat(70000)); // too long
    await until(() => b.closed && a.peers.length === 1);
    expect(a.peers).toHaveLength(1);
    a.socket.close();
    await until(() => !list.rooms?.length);
    expect(list.rooms).toEqual([]);
  });

  test('only the host says how a room is', async () => {
    const list = await page({ list: 1 });
    const a = await page({ open: 1 });
    const b = await page({ join: a.code });
    const mine = () => list.rooms?.find((r) => r.code === a.code);
    a.send({ ad: ad() });
    await until(mine);
    b.send({ ad: { ...ad(), host: 'Mallory' } });
    await wait(300);
    expect(mine()?.host).toBe('Ana');
    // when the host goes someone else takes over
    a.socket.close();
    await until(() => !mine());
    b.send({ ad: { ...ad(), host: 'Bo' } });
    await until(mine);
    expect(mine()?.host).toBe('Bo');
    b.socket.close();
  });

  test('says why someone cannot come in, and never makes a room for a wrong code', async () => {
    expect((await page({ join: 'zzzzz' })).no).toBe('missing');
    expect((await page({ join: 'zzzzz' })).no).toBe('missing');
    expect((await page({ join: 'zzzzz', back: true })).no).toBe('missing');
    expect((await page({ ask: 'zzzzz' })).is).toBe('missing');

    const a = await page({ open: 1 });
    const { code } = a;
    a.send({ ad: ad('full') });
    await wait(60);
    expect((await page({ join: code })).no).toBe('full');
    a.send({ ad: ad('begun') });
    await wait(60);
    expect((await page({ join: code })).no).toBe('begun');
    expect((await page({ ask: code })).is).toBe('begun');
    // those who say they have a seat get in, and the players check it
    const seated = await page({ join: code, back: true });
    expect(seated.id).not.toBe('');
    a.send({ ad: ad() });
    await wait(60);
    expect((await page({ ask: code })).is).toBe('open');

    // the connections break, but nobody has left
    seated.socket.close();
    a.socket.close();
    await until(() => a.closed && seated.closed);
    await wait(60);
    expect((await page({ join: code })).no).toBe('away');
    const back = await page({ join: code, back: true });
    expect(back.id).not.toBe('');
    back.socket.close(4000); // for good
    await until(() => back.closed);
    expect((await page({ join: code })).no).toBe('over');
    expect((await page({ join: code, back: true })).no).toBe('over');
  });

  test('a new connection takes the place of the old one', async () => {
    const a = await page({ open: 1 });
    const b = await page({ join: a.code });
    // knowing the id of someone is not enough
    const c = await page({ join: a.code, back: true, was: b.id });
    await until(() => a.peers.length === 3);
    expect(a.peers).toHaveLength(3);
    const b2 = await page({ join: a.code, back: true, was: b.secret });
    await until(() => a.peers.includes(b2.id));
    expect(a.peers).toEqual([a.id, c.id, b2.id]);
  });

  test('other websites are told that they may not use it', async () => {
    const at = (origin: string, more = {}) => page({ open: 1 }, { ...from(), origin, ...more });
    expect((await at('https://example.com')).no).toBe('site');
    expect((await at('null')).no).toBe('site');
    expect((await at(`http://127.0.0.1:${server.port}`)).id).not.toBe('');
  });

  test('a room holds twelve connections, and a flood is cut off', async () => {
    const a = await page({ open: 1 });
    const inside = [a];
    for (let i = 0; i < 12; i++) {
      inside.push(await page({ join: a.code }));
    }
    expect(inside.filter((p) => p.id)).toHaveLength(12);
    expect(inside.at(-1)?.no).toBe('full');
    for (let i = 0; i < 900; i++) {
      a.say(i);
    }
    await until(() => inside[1].got.length > 300);
    await wait(250);
    expect(inside[1].got.length).toBeGreaterThan(300);
    expect(inside[1].got.length).toBeLessThan(600);
    expect(a.closed).toBe(0);
    for (let i = 0; i < 3000; i++) {
      a.say(i);
    }
    await until(() => a.closed, 15_000);
    expect(a.closed).not.toBe(0);
  });

  test('others watch a battle that is full, and only the host hears them', async () => {
    const a = await page({ open: 1 });
    const { code } = a;
    const b = await page({ join: code });
    a.send({ ad: ad('begun') });
    await wait(60);
    expect((await page({ join: code })).no).toBe('begun');
    const viewers = [];
    for (let i = 0; i < 6; i++) {
      viewers.push(await page({ join: code, watch: true }));
    }
    const [w, v] = viewers;
    expect(viewers.every((p) => p.id && p.code === code)).toBe(true);
    expect((await page({ join: code, watch: true })).no).toBe('crowded');
    // they take no place from those who have a seat
    expect((await page({ join: code, back: true })).id).not.toBe('');
    await until(() => b.watchers.length === 6 && v.watchers.length === 6);
    expect(b.watchers).toEqual(viewers.map((p) => p.id));

    w.say('may I see it?');
    await until(() => a.got.length);
    a.send({ d: 'here', to: [w.id] });
    a.say('a turn');
    await until(() => v.got.length && w.got.length > 1 && b.got.length);
    expect(a.got).toEqual([[w.id, 'may I see it?']]);
    expect(w.got).toEqual([
      [a.id, 'here'],
      [a.id, 'a turn'],
    ]);
    expect(v.got).toEqual([[a.id, 'a turn']]);
    expect(b.got).toEqual([[a.id, 'a turn']]);

    // how the room is stays the word of a player, also when the host is gone
    a.socket.close(4000);
    await until(() => !b.peers.includes(a.id));
    w.send({ ad: { ...ad(), host: 'Mallory' } });
    await wait(200);
    expect((await page({ ask: code })).is).toBe('begun');

    // one who asks without end is not heard, and then cut off
    b.send({ ad: ad('begun') });
    await wait(60);
    for (let i = 0; i < 400; i++) {
      w.say(i);
    }
    await until(() => w.closed, 15_000);
    expect(w.closed).not.toBe(0);
    expect(b.got.length).toBeLessThan(60);
  });

  test('when the last player leaves, those who watch hear that it is over', async () => {
    const a = await page({ open: 1 });
    const w = await page({ join: a.code, watch: true });
    await until(() => a.watchers.length);
    // a lost connection is not the end
    a.socket.close();
    await until(() => w.peers.length === 1);
    expect(w.peers).toEqual([w.id]);
    expect((await page({ join: a.code, watch: true })).no).toBe('away');
    const a2 = await page({ join: a.code, back: true, was: a.secret, pass: a.pass });
    await until(() => w.peers.includes(a2.id));
    expect([w.no, w.closed]).toEqual(['', 0]);
    // they come back too, in place of their old connection
    const w2 = await page({ join: a.code, watch: true, was: w.secret, pass: w.pass });
    await until(() => a2.watchers.includes(w2.id));
    expect(a2.watchers).toEqual([w2.id]);
    a2.socket.close(4000);
    await until(() => w2.closed);
    expect(w2.no).toBe('over');
    expect(w2.closed).not.toBe(0);
    expect((await page({ join: a.code, watch: true, pass: a.pass })).no).toBe('away');
    expect((await page({ join: a.code, watch: true })).no).toBe('over');
  });

  test('nobody can try all codes, or fill the server with rooms', async () => {
    const guesser = from();
    const answers = [];
    for (let i = 0; i < 25; i++) {
      answers.push((await page({ join: newCode() }, guesser)).no);
    }
    expect(answers.slice(0, 20).every((no) => no === 'missing')).toBe(true);
    expect(answers.at(-1)).toBe('many');
    // the others notice nothing
    expect((await page({ join: 'zzzzz' })).no).toBe('missing');

    const opener = from();
    const opened = [];
    for (let i = 0; i < 14; i++) {
      opened.push(await page({ open: 1 }, opener));
    }
    expect(opened.filter((p) => p.id)).toHaveLength(12);
    expect(opened.at(-1)?.no).toBe('many');
  });
}
