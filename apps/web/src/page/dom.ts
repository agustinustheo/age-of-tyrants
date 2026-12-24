// Small helpers for the page.

/** The element for a selector. The page always has it. */
export function $<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T {
  const e = root.querySelector<T>(selector);
  if (!e) {
    throw new Error(`The page has no ${selector}`);
  }
  return e;
}
/** The same for one that may be missing. */
export const find = <T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T | null => root.querySelector<T>(selector);

/** The element of an event, or the nearest one around it that fits. */
export const under = (e: Event, selector: string): HTMLElement | null =>
  e.target instanceof Element ? e.target.closest<HTMLElement>(selector) : null;

export function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const x = canvas.getContext('2d');
  if (!x) {
    throw new Error('This browser cannot draw');
  }
  return x;
}

const ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** Text that is safe to put into HTML. */
export const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ENTITY[c]);

/** Seconds as minutes and seconds. */
export const clock = (t: number): string =>
  `${(t / 60) | 0}:${String((t % 60) | 0).padStart(2, '0')}`;

/** Names on the dark panels: the blue of the armies is too dark to read there. */
export const readable = (color: string, blue = '#7fa4f5'): string =>
  color === '#2c5fd0' ? blue : color;
