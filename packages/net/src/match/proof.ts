// Who owns a seat. Everyone in the room hears everything, so a player never sends their secret. Each seat carries a
// lock: the secret, scrambled many times over. A player who comes back with a new connection shows the step before the
// lock. Anyone can scramble that once more and see that it fits, nobody else could have found it, and it becomes the
// new lock, so hearing it helps no one.
// The browser's own hashing is missing on plain http pages, which is what friends on the same network open.

/** How often one player can come back. */
const STEPS = 1000;
/** Steps between the lock someone knows and the one that is shown: they may have missed a few. */
const MISSED = 50;

const PRIMES: number[] = [];
for (let n = 2; PRIMES.length < 64; n++) {
  if (PRIMES.every((p) => n % p)) {
    PRIMES.push(n);
  }
}
const bits = (x: number): number => ((x - Math.floor(x)) * 2 ** 32) | 0;
const K = PRIMES.map((p) => bits(Math.cbrt(p)));
const START = PRIMES.slice(0, 8).map((p) => bits(Math.sqrt(p)));
const turn = (x: number, n: number): number => (x >>> n) | (x << (32 - n));

/** SHA-256, as 64 hexadecimal digits. */
export function sha256(text: string): string {
  const body = new TextEncoder().encode(text);
  const blocks = new DataView(new ArrayBuffer((((body.length + 8) >> 6) + 1) * 64));
  body.forEach((b, i) => blocks.setUint8(i, b));
  blocks.setUint8(body.length, 128);
  blocks.setUint32(blocks.byteLength - 4, body.length * 8);
  const H = [...START];
  const w = new Int32Array(64);
  for (let at = 0; at < blocks.byteLength; at += 64) {
    for (let i = 0; i < 64; i++) {
      const a = w[i - 15];
      const b = w[i - 2];
      w[i] =
        i < 16
          ? blocks.getInt32(at + i * 4)
          : w[i - 16] +
            (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) +
            w[i - 7] +
            (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t =
        (h + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const u = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [a, b, c, d, e, f, g, h] = [(t + u) | 0, a, b, c, (d + t) | 0, e, f, g];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => {
      H[i] = (H[i] + v) | 0;
    });
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

const scramble = (s: string): string => sha256(s).slice(0, 32);

/** A short tag from a player's secret. It names the player and tells nothing about the secret. */
export const tagOf = (key: unknown): string => sha256(`tag ${String(key)}`).slice(0, 14);

/** Every lock of a player, from the last one they will use to the first. */
export function locksOf(key: string): string[] {
  const all = [scramble(key)];
  while (all.length < STEPS) {
    all.push(scramble(all[all.length - 1]));
  }
  return all;
}

/** Does `shown` open this lock? */
export function opens(shown: string, lock: string): boolean {
  let s = shown;
  for (let i = 0; i < MISSED; i++) {
    s = scramble(s);
    if (s === lock) {
      return true;
    }
  }
  return false;
}
