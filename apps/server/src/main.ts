// Serves the built game and passes messages between players.
// Without options only this computer can reach it. With --host everyone on the network can, or on the internet when it
// runs on a public machine. PORT sets the port, WEB_DIR the folder with the built game.
// SENTRY_DSN sends crashes of this server to a Sentry project. Without it nothing is sent.
// With --relay-only it only passes messages, one port higher: `pnpm dev` runs it that way beside Vite.
import { existsSync } from 'node:fs';
import { createServer, type RequestListener } from 'node:http';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openServerReports, reportCrashes } from '@tyrants/telemetry/server';
import { relay } from './relay.ts';
import { serveFolder } from './static.ts';

const all = process.argv.includes('--host');
const relayOnly = process.argv.includes('--relay-only');
const port = (Number(process.env.PORT) || 5173) + (relayOnly ? 1 : 0);
// from src/ and from dist/ alike
const web = process.env.WEB_DIR
  ? resolve(process.env.WEB_DIR)
  : fileURLToPath(new URL('../../web/dist', import.meta.url));

/** The addresses at which others on the network can open the game. */
const lan = (): string[] =>
  all
    ? Object.values(networkInterfaces())
        .flatMap((list) => list ?? [])
        .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
        .map((a) => `http://${a.address}:${port}`)
    : [];

if (process.env.SENTRY_DSN) {
  reportCrashes(
    openServerReports({
      dsn: process.env.SENTRY_DSN,
      release: typeof __RELEASE__ === 'string' ? __RELEASE__ : 'age-of-tyrants',
      environment: process.env.SENTRY_ENVIRONMENT || 'production',
    }),
  );
}

const nothing: RequestListener = (_, r) => {
  r.writeHead(404);
  r.end('Not found');
};

if (!relayOnly && !existsSync(join(web, 'index.html'))) {
  console.error(`There is no built game in ${web}. Run pnpm build first.`);
  process.exit(1);
}
const server = createServer(relayOnly ? nothing : serveFolder(web));
relay(server, lan);
server.listen(port, all ? '0.0.0.0' : '127.0.0.1', () => {
  if (relayOnly) {
    console.log(`Passing messages between players on port ${port}`);
    return;
  }
  console.log(
    `Age of Tyrants: http://localhost:${port}\nModel viewer:   http://localhost:${port}/models.html`,
  );
  if (all) {
    const urls = lan().map((a) => `  ${a}`);
    console.log(`Friends on your network can open:\n${urls.join('\n') || '  (no network found)'}`);
  } else {
    console.log('Only this computer can reach it. To play with friends: pnpm host');
  }
});
