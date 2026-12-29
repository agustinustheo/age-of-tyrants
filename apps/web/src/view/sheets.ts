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

interface Entry {
  sheet: Sheet;
  used: number;
}

// Sprite sheets are baked on first use and kept for the session. Every view shares them.
const sheets = new Map<string, Entry>();
/** Once they take more than this many bytes unused ones are dropped. Phones have less. */
const ENOUGH =
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 1.2e8 : 2.5e8;
/** Seconds a sheet must stay unused before eviction during a battle. */
const IDLE = 10;

export const hasSheet = (key: string): boolean => sheets.has(key);

export function touchSheet(key: string, now: number): void {
  const e = sheets.get(key);
  if (e) {
    e.used = now;
  }
}

export function sheetOf(key: string, make: () => Sheet, now = 0): Sheet {
  let e = sheets.get(key);
  if (!e) {
    e = { sheet: make(), used: now };
    sheets.set(key, e);
  } else if (now) {
    e.used = now;
  }
  return e.sheet;
}

export function dropSheets(): void {
  for (const e of sheets.values()) {
    freeSheet(e.sheet);
  }
  sheets.clear();
}

export function trimSheets(): void {
  let total = 0;
  for (const e of sheets.values()) {
    total += weigh(e.sheet);
  }
  if (total > ENOUGH) {
    dropSheets();
  }
}

/** Evicts sheets that have not been drawn lately when total VRAM exceeds the budget. */
export function trimIdleSheets(now: number, onDrop: (key: string) => void): void {
  let total = 0;
  for (const e of sheets.values()) {
    total += weigh(e.sheet);
  }
  if (total <= ENOUGH) {
    return;
  }
  const stale: [string, Entry][] = [];
  for (const pair of sheets) {
    if (now - pair[1].used > IDLE) {
      stale.push(pair);
    }
  }
  stale.sort((a, b) => a[1].used - b[1].used);
  for (const [k, e] of stale) {
    if (total <= ENOUGH) {
      break;
    }
    total -= weigh(e.sheet);
    onDrop(k);
    freeSheet(e.sheet);
    sheets.delete(k);
  }
}
