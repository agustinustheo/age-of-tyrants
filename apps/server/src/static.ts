// Serves the files of one folder, and nothing outside it.
import { createReadStream, type Stats } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import { basename, dirname, extname, join, normalize, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
};
/** Pictures and sounds are packed already. */
const PACKS = new Set(['.html', '.js', '.css', '.json', '.svg']);
/** The build puts a hash of the content into these names, so what is behind a name never changes. */
const HASHED = /^(docs[\\/])?assets[\\/].+[-.][\w-]{8}(\.lean)?\.\w+$/;

const brotli = promisify(brotliCompress);
const zip = promisify(gzip);
type Packing = 'br' | 'gzip';

/** The file a request asks for, or null. Hidden files are not served. */
function fileOf(root: string, url: string): string | null {
  let name: string;
  try {
    name = decodeURIComponent(new URL(url, 'http://x').pathname);
  } catch {
    return null;
  }
  const path = normalize(join(root, name));
  const file = path.endsWith(sep) ? join(path, 'index.html') : path;
  const inside = relative(root, file);
  return inside.split(sep).some((part) => part === '' || part.startsWith('.')) ? null : file;
}

/**
 * What is there for an address, by the same rules as at Cloudflare: /docs/combat is combat.html, and /docs is a folder
 * whose page is at /docs/.
 */
async function find(file: string): Promise<{ file: string; about: Stats } | { folder: string }> {
  const about = await stat(file).catch(() => null);
  if (about?.isFile()) {
    return { file, about };
  }
  if (about?.isDirectory() && (await stat(join(file, 'index.html'))).isFile()) {
    return { folder: basename(file) };
  }
  if (about || extname(file)) {
    throw new Error('No such file');
  }
  const page = `${file}.html`;
  return { file: page, about: await stat(page) };
}

/** The page that says that there is nothing here: that of the folder, or of one around it. */
async function missingPage(root: string, file: string | null): Promise<Buffer | null> {
  for (
    let at = file && dirname(file);
    at && !relative(root, at).startsWith('..');
    at = dirname(at)
  ) {
    const page = await readFile(join(at, '404.html')).catch(() => null);
    if (page) {
      return page;
    }
  }
  return null;
}

function packingFor(q: IncomingMessage): Packing | null {
  const takes = String(q.headers['accept-encoding'] ?? '');
  return /\bbr\b/.test(takes) ? 'br' : /\bgzip\b/.test(takes) ? 'gzip' : null;
}

/** The part of a file of `size` bytes that is asked for, null for all of it, or 'none' when there is no such part. */
function rangeOf(q: IncomingMessage, size: number): [from: number, to: number] | 'none' | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range ?? '');
  if (!m || (!m[1] && !m[2])) {
    return null;
  }
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
  return from <= to && from < size ? [from, to] : 'none';
}

export function serveFolder(root: string): RequestListener {
  /** Each text file is packed once. There are few of them, and they do not change while the server runs. */
  const packed = new Map<string, Promise<Buffer>>();
  const pack = (file: string, by: Packing, tag: string): Promise<Buffer> => {
    const key = `${by} ${tag} ${file}`;
    let p = packed.get(key);
    if (!p) {
      p = readFile(file).then((b) =>
        by === 'br'
          ? brotli(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })
          : zip(b, { level: 9 }),
      );
      packed.set(key, p);
      p.catch(() => packed.delete(key));
    }
    return p;
  };

  const answer = async (asked: string | null, q: IncomingMessage, r: ServerResponse) => {
    if (!asked) {
      throw new Error('No such file');
    }
    const found = await find(asked);
    if ('folder' in found) {
      const { search } = new URL(q.url ?? '/', 'http://x');
      r.writeHead(307, { Location: `${encodeURIComponent(found.folder)}/${search}` }).end();
      return;
    }
    const { file, about } = found;
    const kind = extname(file);
    const by = PACKS.has(kind) ? packingFor(q) : null;
    const version = `${about.size.toString(36)}-${Math.floor(about.mtimeMs).toString(36)}`;
    const tag = `"${version}${by ? `-${by}` : ''}"`;
    r.setHeader('Content-Type', TYPES[kind] || 'application/octet-stream');
    r.setHeader('X-Content-Type-Options', 'nosniff');
    r.setHeader('ETag', tag);
    r.setHeader(
      'Cache-Control',
      HASHED.test(relative(root, file)) ? 'public, max-age=31536000, immutable' : 'no-cache',
    );
    if (PACKS.has(kind)) {
      r.setHeader('Vary', 'Accept-Encoding');
    }
    if (q.headers['if-none-match']?.split(/,\s*/).includes(tag)) {
      r.writeHead(304).end();
      return;
    }
    if (by) {
      const body = await pack(file, by, version);
      r.writeHead(200, { 'Content-Encoding': by, 'Content-Length': body.length });
      r.end(q.method === 'HEAD' ? undefined : body);
      return;
    }
    // Safari plays sounds only from a server that can send parts of a file
    const range = rangeOf(q, about.size);
    r.setHeader('Accept-Ranges', 'bytes');
    if (range === 'none') {
      r.writeHead(416, { 'Content-Range': `bytes */${about.size}` }).end();
      return;
    }
    const [start, end] = range ?? [0, about.size - 1];
    r.writeHead(range ? 206 : 200, {
      'Content-Length': about.size ? end - start + 1 : 0,
      ...(range && { 'Content-Range': `bytes ${start}-${end}/${about.size}` }),
    });
    if (q.method === 'HEAD' || !about.size) {
      r.end();
      return;
    }
    const body = createReadStream(file, { start, end });
    body.on('error', () => r.destroy());
    r.on('close', () => body.destroy());
    body.pipe(r);
  };

  return (q, r) => {
    if (q.method !== 'GET' && q.method !== 'HEAD') {
      r.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const asked = fileOf(root, q.url ?? '/');
    answer(asked, q, r).catch(async () => {
      if (r.headersSent) {
        r.destroy();
        return;
      }
      const page = await missingPage(root, asked);
      r.removeHeader('ETag');
      r.writeHead(404, {
        'Content-Type': page ? TYPES['.html'] : 'text/plain',
        'Cache-Control': 'no-cache',
      });
      r.end(q.method === 'HEAD' ? undefined : (page ?? 'Not found'));
    });
  };
}
