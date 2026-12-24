// Serves the game and passes messages between players.
// npm start: this computer only. npm run host: everyone on the network, or on the internet when it runs on a public machine.
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { networkInterfaces } from 'os';
import { extname, join, normalize, sep } from 'path';
import { fileURLToPath } from 'url';
import { relay } from './relay.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

const T = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
};

const port = +process.env.PORT || 5173;
const all = process.argv.includes('--host');
const OPEN =
  /^(index\.html|models\.html|style\.css|(js|art|audio|vendor|dev|docs)[\\/][^.][^\\]*)$/;

const lan = () =>
  all
    ? Object.values(networkInterfaces())
        .flat()
        .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
        .map((a) => `http://${a.address}:${port}`)
    : [];

const s = createServer(async (q, r) => {
  try {
    const p = normalize(join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    const f = p.endsWith(sep) ? join(p, 'index.html') : p;
    if (!f.startsWith(root) || !OPEN.test(f.slice(root.length))) {
      throw 0;
    }
    const b = await readFile(f);
    r.writeHead(200, {
      'Content-Type': T[extname(f)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    r.end(b);
  } catch {
    r.writeHead(404);
    r.end('Not found');
  }
});

relay(s, lan);
s.listen(port, all ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(
    `Age of Tyrants: http://localhost:${port}\nModel viewer:   http://localhost:${port}/models.html`,
  );
  if (all) {
    console.log(
      `Friends on your network can open:\n${
        lan()
          .map((a) => '  ' + a)
          .join('\n') || '  (no network found)'
      }`,
    );
  } else {
    console.log('Only this computer can reach it. To play with friends: npm run host');
  }
});
