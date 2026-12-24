// Who is asking: which website the page came from, and from which address on the internet.
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import { home, sameSite } from '@tyrants/rooms';

const first = (v: string | string[] | undefined): string =>
  ((Array.isArray(v) ? v[0] : v) ?? '').split(',')[0].trim();

/** A proxy may have changed Host, and then says what it was. Only a program can make that up, not a page. */
export const mayUse = (headers: IncomingHttpHeaders, allowed: readonly string[]): boolean =>
  sameSite(headers.origin, [headers.host, first(headers['x-forwarded-host'])], allowed);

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
