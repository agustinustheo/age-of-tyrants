// Codes for rooms: five letters and numbers that are easy to tell apart on paper and over the phone.

/** Nothing that looks like another one (0 and O, 1 and I, 5 and S) or rhymes with it (B, C, D, E, G, P, T, V, Z and 3). */
const LETTERS = 'fhjklmqrwxy2346789';
/** What people write for a letter of the code. None of these are ever in a code. */
const MEANT: Record<string, string> = {
  b: '8',
  g: '6',
  i: 'l',
  n: 'm',
  o: 'q',
  s: 'f',
  z: '2',
  0: 'q',
  1: 'l',
};

export const newCode = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(5)), (v) => LETTERS[v % LETTERS.length]).join(
    '',
  );

/** Codes of older versions had other letters, and their rooms may still be kept in a browser. */
export const isCode = (s: string): boolean => /^[a-z0-9]{5}$/.test(s);

/** The code in what someone typed or pasted: capitals, spaces and dashes do not matter, and a whole link will do. */
export function readCode(typed: string): string | null {
  const link = /[?&]join=([^&#\s]*)/.exec(typed);
  if (!link && /[/?]/.test(typed)) {
    return null;
  }
  const code = (link ? link[1] : typed)
    .toLowerCase()
    .replace(/%20|[^a-z0-9]/g, '')
    .replace(/./g, (c) => MEANT[c] ?? c);
  return isCode(code) ? code : null;
}

/** How a code is shown. */
export const showCode = (code: string): string => code.toUpperCase();
