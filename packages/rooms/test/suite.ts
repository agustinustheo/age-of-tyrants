// What every server has to do, whichever it is: who gets into a room, that messages are passed on, and what nobody may do.
// The tests of each server run this against a real one.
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
