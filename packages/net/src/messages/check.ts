// Small checks for values that came from someone else.

export type Fields = Record<string, unknown>;

export const isRecord = (v: unknown): v is Fields =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** v when it is a whole number from a to b, else the fallback. */
export function whole<D>(v: unknown, a: number, b: number, fallback: D): number | D {
  return Number.isInteger(v) && (v as number) >= a && (v as number) <= b ? (v as number) : fallback;
}

/** k when it is one of the names in the table, else the fallback. */
export function pick<K extends string>(table: Record<K, unknown>, k: unknown, fallback: K): K {
  return typeof k === 'string' && Object.hasOwn(table, k) ? (k as K) : fallback;
}

/** Coerce primitives without calling user-supplied toString/valueOf. */
export const asText = (v: unknown): string =>
  typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '';
export const asNumber = (v: unknown): number => (typeof v === 'number' ? v : NaN);

/** Text from another player: no control, zero-width or direction characters, and at most n long. */
export const clean = (s: unknown, n = 20): string =>
  asText(s)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .trim()
    .slice(0, n);

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
