// Serves the built game and passes messages between players.
// Without options only this computer can reach it. With --host everyone on the network can.
// With --relay-only it only passes messages, one port higher: `pnpm dev` runs it that way beside Vite.
// To run it on the internet, see docs/hosting.md. config.ts has all settings.
import { existsSync } from 'node:fs';
import { createServer, type RequestListener } from 'node:http';
import { join } from 'node:path';
import { openServerReports, reportCrashes } from '@tyrants/telemetry/server';
import { type Config, BadSetting, onNetwork, readConfig } from './config.ts';
import { log } from './log.ts';
import { relay } from './relay.ts';
import { serveFolder } from './static.ts';

/** Milliseconds for players to hear that the server stops, before it does. */
const FAREWELL = 1500;

function settings(): Config {
  try {
    return readConfig(process.env, process.argv);
  } catch (e) {
    if (e instanceof BadSetting) {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }
}
const config = settings();
const { port, network, publicUrl, relayOnly, web } = config;

if (config.reports) {
  const release = typeof __RELEASE__ === 'string' ? __RELEASE__ : 'age-of-tyrants';
  reportCrashes(openServerReports({ ...config.reports, release }));
}

if (!relayOnly && !existsSync(join(web, 'index.html'))) {
  console.error(`There is no built game in ${web}. Run pnpm build first.`);
  process.exit(1);
}

let stopping = false;
const files: RequestListener = relayOnly
  ? (_, r) => r.writeHead(404).end('Not found')
  : serveFolder(web);
const server = createServer((q, r) => {
  if (q.url?.split('?')[0] === '/healthz') {
    r.writeHead(stopping ? 503 : 200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    r.end(JSON.stringify({ ok: !stopping, ...players.count() }));
    return;
  }
  files(q, r);
});
// longer than proxies keep an idle connection, so that they never send a request into one that is closing
server.keepAliveTimeout = 65_000;

const players = relay(server, {
  urls: publicUrl ? [publicUrl] : network ? onNetwork(port) : [],
  origins: config.origins,
  proxies: config.proxies,
  secret: config.secret,
  maxRooms: config.maxRooms,
  listRooms: config.listRooms,
});

function stop(signal: string): void {
  if (stopping) {
    process.exit(1);
  }
  stopping = true;
  log('stopping', { signal, ...players.count() });
  server.close();
  players.stop();
  server.closeIdleConnections();
  setTimeout(() => {
    server.closeAllConnections();
    log('stopped');
    process.exit(0);
  }, FAREWELL);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

server.on('error', (e: NodeJS.ErrnoException) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? `Port ${port} is in use by another program. Set PORT to use another one.`
      : e.message,
  );
  process.exit(1);
});
server.listen(port, config.bind, () => {
  if (relayOnly) {
    console.log(`Passing messages between players on port ${port}`);
    return;
  }
  if (process.env.HOST) {
    log('ready', { port, address: publicUrl ?? 'not set' });
    return;
  }
  console.log(
    `Age of Tyrants: http://localhost:${port}\nModel viewer:   http://localhost:${port}/models.html`,
  );
  if (network) {
    const urls = onNetwork(port).map((a) => `  ${a}`);
    console.log(`Friends on your network can open:\n${urls.join('\n') || '  (no network found)'}`);
  } else {
    console.log('Only this computer can reach it. To play with friends: pnpm host');
  }
});
