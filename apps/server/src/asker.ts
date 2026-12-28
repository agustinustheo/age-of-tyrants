// Who is asking: which website the page came from, and from which address on the internet.
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import { home, sameSite } from '@tyrants/rooms';

const fromRight = (v: string | string[] | undefined, n: number): string => {
  const c = String(v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return c[Math.max(0, c.length - n)] ?? '';
};

/** A proxy may have changed Host, and then says what it was. Only believe it when proxies are trusted. */
export const mayUse = (h: IncomingHttpHeaders, allowed: readonly string[], proxies = 0): boolean =>
  sameSite(
    h.origin,
    proxies > 0 ? [h.host, fromRight(h['x-forwarded-host'], proxies)] : [h.host],
    allowed,
  );

/** `proxies` is how many of them stand in front of this server. Each adds the address it was asked from. */
export function addressOf(q: IncomingMessage, proxies: number): string {
  const direct = q.socket.remoteAddress ?? '';
  if (!proxies) {
    return home(direct);
  }
  const ip =
    fromRight(q.headers['x-forwarded-for'], proxies) || fromRight(q.headers['x-real-ip'], 1);
  return home(ip || direct);
}
