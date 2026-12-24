// Serves the files of one folder, and nothing outside it.
import { readFile } from 'node:fs/promises';
import type { RequestListener } from 'node:http';
import { extname, join, normalize, relative, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
};

/** The file a request asks for, or null. Hidden files are not served. */
function fileOf(root: string, url: string): string | null {
  const path = normalize(join(root, decodeURIComponent(new URL(url, 'http://x').pathname)));
  const file = path.endsWith(sep) ? join(path, 'index.html') : path;
  const inside = relative(root, file);
  return inside.split(sep).some((part) => part === '' || part.startsWith('.')) ? null : file;
}

export const serveFolder =
  (root: string): RequestListener =>
  (q, r) => {
    const answer = async () => {
      const file = fileOf(root, q.url ?? '/');
      if (!file) {
        throw new Error('Outside the folder');
      }
      const body = await readFile(file);
      r.writeHead(200, {
        'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      r.end(body);
    };
    answer().catch(() => {
      r.writeHead(404);
      r.end('Not found');
    });
  };
