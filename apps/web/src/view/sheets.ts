import type { Sheet } from './sprites/bake.ts';

// Sprite sheets are baked on first use and kept for the session. Every view shares them.
let sheets: Record<string, Sheet> = {};
/** Once they take more than this many bytes they are thrown away between battles. */
const ENOUGH = 2.5e8;

export const sheetOf = (key: string, make: () => Sheet): Sheet => (sheets[key] ||= make());

export function dropSheets(): void {
  for (const a of Object.values(sheets)) {
    a.rt.dispose();
    a.tab.dispose();
  }
  sheets = {};
}

export function trimSheets(): void {
  if (Object.values(sheets).reduce((t, a) => t + a.W * a.H * 4, 0) > ENOUGH) {
    dropSheets();
  }
}
