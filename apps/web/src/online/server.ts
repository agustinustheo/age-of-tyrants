// Where the game's server is, and the links that bring friends to it.
import type { Hub, RoomConnection } from '@tyrants/net';
import { showCode } from '@tyrants/net';

/** The origin of an address, or null when it is not one. */
export function serverAt(address: string | undefined): string | null {
  const text = address?.trim() ?? '';
  const full = text && !text.includes('://') ? `https://${text}` : text;
  if (!URL.canParse(full)) {
    return null;
  }
  const url = new URL(full);
  return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
}

const chosen = serverAt(import.meta.env.VITE_GAME_SERVER as string | undefined);

/** The server chosen with VITE_GAME_SERVER when the page was built. null: the one this page came from. */
export const SERVER: string | null = chosen === globalThis.location?.origin ? null : chosen;

const isLocal = (host: string): boolean => /^(localhost|127\.|\[::1)/.test(host);

/** `page` is where this page is, and `urls` what the server says about itself. null when nobody else can open it. */
export function invitation(
  code: string,
  page: { origin: string; hostname: string; pathname: string },
  urls: readonly string[],
  server: string | null,
): string | null {
  const own = isLocal(page.hostname)
    ? urls[0]
    : page.origin + page.pathname.replace(/[^/]*$/, '').replace(/\/$/, '');
  const at = server ? (urls[0] ?? server) : own;
  return at ? `${at}/?join=${showCode(code)}` : null;
}

export const inviteTo = (hub: Hub, link: RoomConnection): string | null =>
  hub.kind === 'server' ? invitation(link.code, location, link.urls, SERVER) : null;
