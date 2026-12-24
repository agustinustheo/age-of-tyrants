// The server as it is set up, in Cloudflare's runtime: files, a private list, sleep and a restart.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Page, TestServer, until, wait } from './support.ts';

const server = new TestServer({ ROOM_SECRET: 'a long secret', PUBLIC_URL: 'play.example.com' });
beforeAll(() => server.start(), 90_000);
afterAll(() => server.end());
const page = async (first: unknown) => {
  const p = new Page(server.port, first);
  await until(() => p.id || p.no || p.is || p.rooms !== undefined || p.closed);
  return p;
};

test('keeps the list of rooms to itself', async () => {
  const list = await page({ list: 1 });
  expect(list.rooms).toBeNull();
  expect(list.closed).toBe(0);
});

test('hands out the files, and nothing else', async () => {
  const get = (path: string) => fetch(`http://127.0.0.1:${server.port}${path}`);
  const index = await get('/?join=ABCDE');
  expect(await index.text()).toContain('<title>');
  expect(index.headers.get('cache-control')).toContain('max-age=0');
  expect(index.headers.get('x-content-type-options')).toBe('nosniff');
  const asset = await get('/assets/main-abc123.js');
  expect(asset.headers.get('cache-control')).toContain('max-age=31536000, immutable');
  for (const path of ['/play', '/play?room=no', '/.env', '/wp-admin/x.php', '/a/b', '/admin']) {
    expect((await get(path)).status, path).toBe(404);
  }
  expect(await (await get('/healthz')).json()).toEqual({ ok: true });
});

test('a room that fell asleep hears who goes', async () => {
  const a = await page({ open: 1 });
  const b = await page({ join: a.code });
  const c = await page({ join: a.code });
  a.send({ ad: { host: 'Ana', map: 'river', n: 2, now: 'begun' } });
  await until(() => a.peers.length === 3);
  await wait(12_000); // it sleeps after ten seconds
  a.socket.close(1000);
  await until(() => b.peers.length === 2);
  expect(b.peers).toEqual([b.id, c.id]);
  expect((await page({ ask: a.code })).is).toBe('begun');
});

test('a room is still there after a restart', async () => {
  const a = await page({ open: 1 });
  const b = await page({ join: a.code });
  expect(b.id).not.toBe('');
  await server.stop();
  await until(() => a.closed && b.closed);
  await server.start();

  const stranger = await page({ join: a.code });
  expect(stranger.no).toBe('away');
  const a2 = await page({ join: a.code, back: true, was: a.secret, pass: a.pass });
  const b2 = await page({ join: a.code, back: true, was: b.secret, pass: b.pass });
  await until(() => a2.peers.length === 2);
  expect(a2.peers).toEqual([a2.id, b2.id]);
  expect(a2.code).toBe(a.code);
  a2.say('still here');
  await until(() => b2.got.length);
  expect(b2.got).toEqual([[a2.id, 'still here']]);
}, 120_000);
