// Who is asking: which website the page came from, and from which address on the internet.
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';

const first = (v: string | string[] | undefined): string =>
  ((Array.isArray(v) ? v[0] : v) ?? '').split(',')[0].trim();

/**
 * Browsers say which website a page came from. Other websites may not use the server, unless they are in the list.
 * A proxy may have changed Host, and then says what it was. Only a program can make that up, not a page, and a program
 * can make up Origin just as well, so there is no harm in believing it.
 */
export function mayUse(headers: IncomingHttpHeaders, allowed: readonly string[]): boolean {
  const { origin } = headers;
  if (!origin || allowed.includes('*') || allowed.includes(origin)) {
    return true;
  }
  if (!URL.canParse(origin)) {
    return false;
  }
  const { host } = new URL(origin);
  return host === headers.host || host === first(headers['x-forwarded-host']);
}

/** The network of an IPv6 address, because one home has very many of them. IPv4 stays as it is. */
function home(address: string): string {
  const a = address.replace(/^::ffff:(?=\d+\.)/i, '');
  if (!a.includes(':')) {
    return a;
  }
  const [head, tail] = a.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0');
  return [...left, ...gap, ...right].slice(0, 4).join(':');
}

/** `proxies` is how many of them stand in front of this server. Each adds the address it was asked from. */
export function addressOf(q: IncomingMessage, proxies: number): string {
  const direct = q.socket.remoteAddress ?? '';
  if (!proxies) {
    return home(direct);
  }
  const real = first(q.headers['x-real-ip']);
  const chain = String(q.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);
  return home(real || chain[Math.max(0, chain.length - proxies)] || direct);
}
