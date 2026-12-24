// Codes for rooms.

/** No 0, 1, i, l or o, which look alike. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

export const newCode = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(5)), (v) => LETTERS[v % LETTERS.length]).join(
    '',
  );
