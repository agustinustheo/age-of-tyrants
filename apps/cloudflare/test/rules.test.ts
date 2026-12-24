// The Worker and its objects, in Cloudflare's runtime, do what every server has to do.
import { checkServer } from '@tyrants/rooms/suite';
import { afterAll } from 'vitest';
import { TestServer } from './support.ts';

const server = new TestServer({ LIST_ROOMS: 'yes', ROOM_SECRET: 'a long secret' });
afterAll(() => server.end());
checkServer(async () => {
  await server.start();
  return { port: server.port, from: (address) => ({ 'cf-connecting-ip': address }) };
});
