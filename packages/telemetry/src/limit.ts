// Keeps an error that comes back with every picture from being sent sixty times a second.

/** Times the same error is sent, the least milliseconds between two of them, and the most reports of one visit. */
const EACH = 3;
const GAP = 60_000;
const ALL = 25;
const MAX_KEYS = 200;

interface Seen {
  sent: number;
  /** How often it has come since it was last sent. */
  since: number;
  t: number;
}

export class Limit {
  private readonly seen = new Map<string, Seen>();
  private sent = 0;

  /** How often this has happened since the last report of it, or 0 when it is not to be sent now. */
  allow(key: string, now: number): number {
    let s = this.seen.get(key);
    if (!s) {
      if (this.sent >= ALL) return 0;
      if (this.seen.size >= MAX_KEYS) this.seen.delete(this.seen.keys().next().value as string);
      this.seen.set(key, (s = { sent: 0, since: 0, t: -Infinity }));
    }
    s.since++;
    if (s.sent >= EACH || now - s.t < GAP || this.sent >= ALL) {
      return 0;
    }
    const n = s.since;
    s.sent++;
    s.since = 0;
    s.t = now;
    this.sent++;
    return n;
  }
}

/** Errors with the same key are the same one. */
export function keyOf(e: Error, where: string): string {
  const frame = e.stack?.split('\n').find((line) => /:\d+:\d+/.test(line)) ?? '';
  return `${where}|${e.name}|${e.message}|${frame.trim()}`;
}
