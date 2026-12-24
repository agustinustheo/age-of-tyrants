// The settings of the server. All of them come from the environment, and all have a default: see docs/hosting.md.
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Config {
  port: number;
  /** The address to listen on. */
  bind: string;
  /** Started with --host: show the addresses friends on the network can open. */
  network: boolean;
  /** Only pass messages on: for `pnpm dev`. */
  relayOnly: boolean;
  /** The folder with the built game. */
  web: string;
  /** Where players open the game, like https://tyrants.example.com, or null. */
  publicUrl: string | null;
  /** Other websites whose pages may use this server. '*' is all of them. */
  origins: string[];
  /** Proxies in front of this server that say who is asking. 0 believes nobody. */
  proxies: number;
  /** Signs passes to rooms, so that only real ones bring a room back after a restart. */
  secret: string | null;
  maxRooms: number;
  /** Show every open battle to everyone on the server. */
  listRooms: boolean;
  /** The Sentry project that gets the crashes of this server. null: nothing is sent. */
  reports: { dsn: string; environment: string } | null;
}

type Env = Record<string, string | undefined>;

export class BadSetting extends Error {}

function whole(env: Env, name: string, fallback: number, least: number, most: number): number {
  const text = env[name]?.trim();
  if (!text) {
    return fallback;
  }
  const n = Number(text);
  if (!Number.isInteger(n) || n < least || n > most) {
    throw new BadSetting(`${name} must be a whole number from ${least} to ${most}`);
  }
  return n;
}

function yes(env: Env, name: string, fallback: boolean): boolean {
  const text = env[name]?.trim().toLowerCase();
  if (!text) {
    return fallback;
  }
  if (!['1', '0', 'yes', 'no', 'true', 'false'].includes(text)) {
    throw new BadSetting(`${name} must be yes or no`);
  }
  return text === '1' || text === 'yes' || text === 'true';
}

/** The origin of a website, like https://example.com. */
function originOf(name: string, text: string): string {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!url || !/^https?:$/.test(url.protocol)) {
    throw new BadSetting(`${name} must hold addresses like https://example.com`);
  }
  return url.origin;
}

export function readConfig(env: Env, args: readonly string[]): Config {
  const network = args.includes('--host');
  const relayOnly = args.includes('--relay-only');
  // Railway tells a service its own address
  const address = env.PUBLIC_URL?.trim() || (env.RAILWAY_PUBLIC_DOMAIN?.trim() ?? '');
  const full = address && !address.includes('://') ? `https://${address}` : address;
  const dsn = env.SENTRY_DSN?.trim();
  const origins = (env.ALLOWED_ORIGINS ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((o) => (o === '*' ? o : originOf('ALLOWED_ORIGINS', o)));
  return {
    port: whole(env, 'PORT', 5173, 1, 65535) + (relayOnly ? 1 : 0),
    bind: env.HOST?.trim() || (network ? '0.0.0.0' : '127.0.0.1'),
    network,
    relayOnly,
    // from src/ and from dist/ alike
    web: env.WEB_DIR
      ? resolve(env.WEB_DIR)
      : fileURLToPath(new URL('../../web/dist', import.meta.url)),
    publicUrl: full ? originOf('PUBLIC_URL', full) : null,
    origins,
    proxies: whole(env, 'TRUST_PROXY', env.RAILWAY_SERVICE_ID ? 1 : 0, 0, 10),
    secret: env.ROOM_SECRET?.trim() || null,
    maxRooms: whole(env, 'MAX_ROOMS', 300, 1, 100_000),
    listRooms: yes(env, 'LIST_ROOMS', true),
    reports: dsn ? { dsn, environment: env.SENTRY_ENVIRONMENT?.trim() || 'production' } : null,
  };
}

/** The addresses at which others on the network can open the game. */
export const onNetwork = (port: number): string[] =>
  Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => `http://${a.address}:${port}`);
