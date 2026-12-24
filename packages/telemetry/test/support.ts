// A stand-in for Sentry and PostHog: it takes what is sent and answers as told.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Item {
  head: Record<string, unknown>;
  text: string;
}
export interface Sent {
  path: string;
  text: string;
  /** The parts of a Sentry envelope. */
  items: Item[];
}

function split(body: Buffer): Item[] {
  const items: Item[] = [];
  let at = body.indexOf(10) + 1;
  while (at > 0 && at < body.length) {
    const end = body.indexOf(10, at);
    const head = JSON.parse(body.toString('utf8', at, end)) as Record<string, unknown>;
    const next = body.indexOf(10, end + 1);
    const length =
      typeof head.length === 'number' ? head.length : (next < 0 ? body.length : next) - end - 1;
    items.push({ head, text: body.toString('utf8', end + 1, end + 1 + length) });
    at = end + 1 + length + 1;
  }
  return items;
}

export async function standIn() {
  const sent: Sent[] = [];
  const state = { status: 200 };
  const server = createServer((q, r) => {
    const parts: Buffer[] = [];
    q.on('data', (d: Buffer) => parts.push(d));
    q.on('end', () => {
      const body = Buffer.concat(parts);
      const path = q.url ?? '';
      sent.push({
        path,
        text: body.toString(),
        items: path.includes('envelope') ? split(body) : [],
      });
      r.writeHead(state.status, { 'Content-Type': 'application/json' });
      r.end('{}');
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return {
    sent,
    state,
    port,
    dsn: `http://abc@127.0.0.1:${port}/7`,
    close: () => new Promise((done) => server.close(done)),
  };
}

export async function until(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 300 && !ready(); i++) {
    await new Promise((done) => setTimeout(done, 10));
  }
}
