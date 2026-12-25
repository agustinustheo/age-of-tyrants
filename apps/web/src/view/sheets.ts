import type { Sheet } from './sprites/bake.ts';

/** Bytes on the graphics card. */
export const weigh = (a: Sheet): number =>
  [a.rt, ...a.small].reduce((t, r) => t + r.width * r.height * 4, 0);
export function freeSheet(a: Sheet): void {
  for (const r of [a.rt, ...a.small]) {
    r.dispose();
  }
  a.tab.dispose();
}

// Sprite sheets are baked on first use and kept for the session. Every view shares them.
let sheets: Record<string, Sheet> = {};
/** Once they take more than this many bytes they are thrown away between battles. */
const ENOUGH = 2.5e8;

export const sheetOf = (key: string, make: () => Sheet): Sheet => (sheets[key] ||= make());

export function dropSheets(): void {
  for (const a of Object.values(sheets)) {
    freeSheet(a);
  }
  sheets = {};
}

export function trimSheets(): void {
  if (Object.values(sheets).reduce((t, a) => t + weigh(a), 0) > ENOUGH) {
    dropSheets();
  }
}
