// The relay does what every server has to do, and what it writes down.
import { afterAll, expect, test } from 'vitest';
import { checkServer } from '@tyrants/rooms/suite';
import { Page, TestServer, until } from './support.ts';

const server = new TestServer({ TRUST_PROXY: '1' });
afterAll(() => server.end());

checkServer(async () => {
  await server.start();
  return { port: server.port, from: (address) => ({ 'x-forwarded-for': address }) };
});

test('a proxy that changes Host says what it was', async () => {
  const proxied = new Page(
    server.port,
    { open: 1 },
    { origin: 'https://play.example.com', 'x-forwarded-host': 'play.example.com' },
  );
  await until(() => proxied.id || proxied.no);
  expect(proxied.id).not.toBe('');
});

test('writes down no codes, names or addresses', () => {
  expect(server.out).toContain('refused a page from another website');
  expect(server.out).not.toMatch(/203\.0\.113|Ana|Mallory|zzzzz/);
});
