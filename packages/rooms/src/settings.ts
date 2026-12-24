// Reads the settings that every server has. They are all text, and all have a default: see docs/hosting.md.

export type Settings = Record<string, string | undefined>;

export class BadSetting extends Error {}

export function whole(
  env: Settings,
  name: string,
  fallback: number,
  least: number,
  most: number,
): number {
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

export function yes(env: Settings, name: string, fallback: boolean): boolean {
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

/** Where players open the game, or null. `fallback` is an address the host itself knows. */
export function readPublicUrl(env: Settings, fallback = ''): string | null {
  const address = env.PUBLIC_URL?.trim() || fallback.trim();
  const full = address && !address.includes('://') ? `https://${address}` : address;
  return full ? originOf('PUBLIC_URL', full) : null;
}

/** Other websites whose pages may use this server. '*' is all of them. */
export const readOrigins = (env: Settings): string[] =>
  (env.ALLOWED_ORIGINS ?? '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((o) => (o === '*' ? o : originOf('ALLOWED_ORIGINS', o)));
