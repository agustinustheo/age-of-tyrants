// The relay: who gets into a room, that it passes messages on, and what it does not let anyone do.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { newCode } from '@tyrants/net/relay';
import { Page, TestServer, until, wait } from './support.ts';

const server = new TestServer({ TRUST_PROXY: '1' });
beforeAll(() => server.start());
afterAll(() => server.end());

let n = 0;
/** Each test comes from an address of its own, so that one does not use up the limits of another. */
const from = () => ({ 'x-forwarded-for': `203.0.113.${++n}` });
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
  await until(() => a.peers.length === 2 && b.peers.length === 2);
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
  const at = (origin: string, more = {}) =>
    page({ open: 1 }, { ...from(), origin, ...more } as ReturnType<typeof from>);
  expect((await at('https://example.com')).no).toBe('site');
  expect((await at('null')).no).toBe('site');
  expect((await at(`http://127.0.0.1:${server.port}`)).id).not.toBe('');
  // a proxy that changes Host says what it was
  const proxied = await at('https://play.example.com', { 'x-forwarded-host': 'play.example.com' });
  expect(proxied.id).not.toBe('');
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
  await wait(250);
  expect(inside[1].got.length).toBeGreaterThan(300);
  expect(inside[1].got.length).toBeLessThan(600);
  expect(a.closed).toBe(0);
  for (let i = 0; i < 3000; i++) {
    a.say(i);
  }
  await until(() => a.closed);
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

test('writes down no codes, names or addresses', () => {
  expect(server.out).toContain('refused a page from another website');
  expect(server.out).not.toMatch(/203\.0\.113|Ana|Mallory|zzzzz/);
});
