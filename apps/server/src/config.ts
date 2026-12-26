// The settings of the server. All of them come from the environment, and all have a default: see docs/hosting.md.
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readOrigins, readPublicUrl, type Settings, whole, yes } from '@tyrants/rooms';

export { BadSetting } from '@tyrants/rooms';

export interface Config {
  port: number;
  /** The address to listen on. */
  bind: string;
  /** Started with --host: show the addresses friends on the network can open. */
  network: boolean;
  /** Only pass messages on: for `pnpm dev`. */
  relayOnly: boolean;
  /** The folder with the built game, and with its docs in docs/. */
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

export function readConfig(env: Settings, args: readonly string[]): Config {
  const network = args.includes('--host');
  const relayOnly = args.includes('--relay-only');
  const dsn = env.SENTRY_DSN?.trim();
  return {
    port: whole(env, 'PORT', 5173, 1, 65535) + (relayOnly ? 1 : 0),
    bind: env.HOST?.trim() || (network ? '0.0.0.0' : '127.0.0.1'),
    network,
    relayOnly,
    // from src/ and from dist/ alike
    web: env.WEB_DIR
      ? resolve(env.WEB_DIR)
      : fileURLToPath(new URL('../../site/dist', import.meta.url)),
    // Railway tells a service its own address
    publicUrl: readPublicUrl(env, env.RAILWAY_PUBLIC_DOMAIN),
    origins: readOrigins(env),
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
