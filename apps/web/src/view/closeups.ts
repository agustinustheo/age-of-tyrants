// Sharper sheets for a camera that comes close. They are four times as heavy as the usual ones, so only what is on the
// screen gets one, one a frame, and the longest unused go when there is no room. Until one is ready the usual sheet
// is drawn.
import { freeSheet, weigh } from './sheets.ts';
import type { Sheet } from './sprites/bake.ts';
import type { Sprites } from './sprites/sprites.ts';

/** How much sharper they are, and the zoom from which they are used. */
export const SHARPER = 2;
const FROM = 1.3;
/** Bytes for all of them together. Phones have less. */
const ROOM = 1.6e8;
const ROOM_ON_PHONES = 6e7;
/** Seconds an unused one is kept. */
const KEEP = 30;

interface Closeup {
  s: Sprites;
  bytes: number;
  /** When it was last drawn. */
  at: number;
}

export class Closeups {
  private readonly all = new Map<string, Closeup>();
  private readonly skip = new Set<string>();
  private readonly room = matchMedia('(pointer: coarse)').matches ? ROOM_ON_PHONES : ROOM;
  private bytes = 0;
  private now = 0;
  private may = false;
  private wanted = false;

  /** Call this at the start of a frame. */
  begin(zoom: number): void {
    this.now = performance.now() / 1000;
    this.wanted = zoom > FROM;
    this.may = this.wanted;
    for (const [k, c] of this.all) {
      if (this.now - c.at > KEEP) {
        this.drop(k, c);
      } else {
        c.s.begin();
      }
    }
  }

  /** The sharper pictures, or null while the usual ones have to do. */
  get(key: string, bake: () => Sheet | null, draw: (s: Sheet) => Sprites): Sprites | null {
    if (!this.wanted || this.skip.has(key)) {
      return null;
    }
    let c = this.all.get(key);
    if (!c) {
      if (!this.may || !this.makeRoom()) {
        return null;
      }
      const sheet = bake();
      if (!sheet) {
        this.skip.add(key);
        return null;
      }
      this.may = false;
      c = { s: draw(sheet), bytes: weigh(sheet), at: 0 };
      this.bytes += c.bytes;
      this.all.set(key, c);
    }
    c.at = this.now;
    return c.s;
  }

  end(silhouettes: boolean): void {
    for (const { s } of this.all.values()) {
      s.end(silhouettes);
    }
  }

  clear(): void {
    for (const [k, c] of this.all) {
      this.drop(k, c);
    }
    this.skip.clear();
  }

  /** Lets go of what was not drawn lately until the rest fits. */
  private makeRoom(): boolean {
    while (this.bytes > this.room) {
      const [oldest] = [...this.all].sort((a, b) => a[1].at - b[1].at);
      if (this.now - oldest[1].at < 0.5) {
        return false; // all of them are on the screen
      }
      this.drop(...oldest);
    }
    return true;
  }

  private drop(key: string, c: Closeup): void {
    c.s.dispose();
    freeSheet(c.s.at);
    this.bytes -= c.bytes;
    this.all.delete(key);
  }
}
