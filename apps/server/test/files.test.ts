// What the server serves besides messages: the game, and how it is doing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { request, type IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { TestServer } from './support.ts';

const server = new TestServer();
const script = 'let tyrants = "roar";\n'.repeat(500);
const sound = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256));

beforeAll(async () => {
  const { folder, web } = server;
  writeFileSync(join(folder, 'package.json'), '{}');
  writeFileSync(join(web, '.hidden'), 'x');
  writeFileSync(join(web, 'assets', 'a.js'), '1');
  writeFileSync(join(web, 'assets', 'dom-DFGQRQw9.js'), script);
  writeFileSync(join(web, 'assets', 'bell1-Dr29ypg1.mp3'), sound);
  mkdirSync(join(web, 'dev'));
  await server.start();
});
afterAll(() => server.end());

const get = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Promise<IncomingMessage & { body: Buffer }>((r) => {
    request({ port: server.port, path, headers, method }, (q) => {
      const parts: Buffer[] = [];
      q.on('data', (d: Buffer) => parts.push(d));
      q.on('end', () => r(Object.assign(q, { body: Buffer.concat(parts) })));
    }).end();
  });

test.each(['/', '/index.html', '/assets/a.js?x=1', '/?join=F7K3M'])('serves %s', async (path) => {
  expect((await get(path)).statusCode).toBe(200);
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
  '/dev',
  '/dev/',
  '/%',
  '/play',
])('does not serve %s', async (path) => {
  expect((await get(path)).statusCode).toBe(404);
});

test('text goes out packed, sounds as they are', async () => {
  const path = '/assets/dom-DFGQRQw9.js';
  const br = await get(path, { 'accept-encoding': 'gzip, deflate, br' });
  expect(br.headers['content-encoding']).toBe('br');
  expect(br.body.length).toBeLessThan(script.length / 10);
  expect(String(brotliDecompressSync(br.body))).toBe(script);
  const gz = await get(path, { 'accept-encoding': 'gzip' });
  expect(String(gunzipSync(gz.body))).toBe(script);
  expect(gz.headers.etag).not.toBe(br.headers.etag);
  const plain = await get(path);
  expect(plain.headers['content-encoding']).toBeUndefined();
  expect(String(plain.body)).toBe(script);
  const mp3 = await get('/assets/bell1-Dr29ypg1.mp3', { 'accept-encoding': 'br' });
  expect(mp3.headers['content-encoding']).toBeUndefined();
  expect(mp3.body).toEqual(sound);
});

test('browsers keep files with a hash in their name, and ask again for the others', async () => {
  const asset = await get('/assets/dom-DFGQRQw9.js');
  expect(asset.headers['cache-control']).toContain('immutable');
  for (const path of ['/', '/assets/a.js']) {
    const page = await get(path);
    expect(page.headers['cache-control']).toBe('no-cache');
    const again = await get(path, { 'if-none-match': page.headers.etag ?? '' });
    expect(again.statusCode).toBe(304);
    expect(again.body).toHaveLength(0);
  }
});

test('sends parts of a sound, as Safari wants', async () => {
  const path = '/assets/bell1-Dr29ypg1.mp3';
  const start = await get(path, { range: 'bytes=0-1' });
  expect(start.statusCode).toBe(206);
  expect(start.headers['content-range']).toBe('bytes 0-1/1000');
  expect(start.body).toEqual(sound.subarray(0, 2));
  expect((await get(path, { range: 'bytes=990-' })).body).toEqual(sound.subarray(990));
  expect((await get(path, { range: 'bytes=-5' })).body).toEqual(sound.subarray(995));
  expect((await get(path, { range: 'bytes=5000-' })).statusCode).toBe(416);
});

test('only reads', async () => {
  expect((await get('/', {}, 'POST')).statusCode).toBe(405);
  const head = await get('/', {}, 'HEAD');
  expect(head.statusCode).toBe(200);
  expect(head.body).toHaveLength(0);
});

test('says how it is', async () => {
  const health = await get('/healthz');
  expect(health.statusCode).toBe(200);
  expect(JSON.parse(String(health.body))).toEqual({ ok: true, rooms: 0, players: 0 });
});
