// Scrolling up zooms in and down zooms out, as on a map in the browser. The menu can swap it.
// A mouse wheel goes step by step. Fingers on a trackpad glide, and the zoom follows them.
import type { Game } from '../game/game.ts';
import { readWheel, writeWheel } from '../page/storage.ts';
import { zoomAt, zoomRange, zoomTo } from './camera.ts';

const mac = navigator.platform.includes('Mac');
let reversed = readWheel(mac);

export const wheelReversed = (): boolean => reversed;
export function reverseWheel(on: boolean): void {
  reversed = on;
  writeWheel(on);
}

/** What a Mac reports for the slowest turn of a mouse wheel. Faster ones are multiples of it. */
const MAC_NOTCH = 4.000244140625;
const whole = (n: number): boolean => Math.abs(n) > 0.5 && Math.abs(n - Math.round(n)) < 1e-5;

/** Pixels a notch moves at least, also on a page that the browser shows larger. */
const LEAST = 25;

/** What an event of the wheel tells about it. `wheelDeltaY` is old, but only it gives a mouse away. */
export type Roll = Pick<WheelEvent, 'deltaY' | 'deltaMode'> & { wheelDeltaY?: number };

/**
 * Does this come from a wheel that clicks from notch to notch? Trackpads count in single pixels. A pinch says that it
 * is a whole notch, but moves only a few pixels.
 */
export function isNotch({ deltaY, deltaMode, wheelDeltaY = 0 }: Roll, dpr = 1): boolean {
  return (
    deltaMode !== 0 ||
    (wheelDeltaY !== 0 &&
      wheelDeltaY % 120 === 0 &&
      Math.abs(deltaY) > LEAST &&
      Math.abs(Math.abs(wheelDeltaY) - 3 * Math.abs(deltaY)) > 1) ||
    [1, dpr, dpr / 2].some((k) => whole((deltaY * k) / MAC_NOTCH))
  );
}

/** Pixels fingers glide to make everything twice as large, and how far a pinch spreads the picture. */
const TWICE = 300;
const PINCH = 1.5 / 100;
/** The most one event may do. */
const MOST = 120;

/** How many times larger everything gets when fingers glide so far. */
export const glide = (pixels: number, pinch: boolean): number => {
  const d = Math.max(-MOST, Math.min(MOST, pixels));
  return pinch ? Math.exp(d * PINCH) : 2 ** (d / TWICE);
};

export function listenToWheel(g: Game, field: HTMLElement): void {
  /** What was rolled since the last step, and when it last rolled and stepped. */
  let sum = 0;
  let at = 0;
  let step = 0;
  field.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const d = e.deltaMode ? e.deltaY * 30 : e.deltaY;
      if (!g.battle || !d) {
        return;
      }
      const pinch = e.ctrlKey; // that is how the browser reports two fingers that spread
      const by = reversed && !pinch ? d : -d;
      const { v } = g.battle;
      if (!isNotch(e, devicePixelRatio)) {
        zoomTo(v, v.zoom * glide(by, pinch), e.clientX, e.clientY, zoomRange());
        return;
      }
      const now = performance.now();
      sum = now - at > 180 || Math.sign(by) !== Math.sign(sum) ? Math.sign(by) * 100 : sum + by;
      at = now;
      if (Math.abs(sum) < 100 || now - step < 110) {
        return; // the first touch of the wheel counts, however small
      }
      step = now;
      sum = Math.sign(by);
      zoomAt(v, Math.sign(by), e.clientX, e.clientY);
    },
    { passive: false },
  );
}
