// How fast a watched battle runs. By itself it hurries through quiet times and slows down for what matters.
import type { Story } from './story.ts';

export const PACES = [1, 2, 4, 8] as const;
export type Pace = 'auto' | (typeof PACES)[number];
export const isPace = (v: unknown): v is Pace =>
  v === 'auto' || (PACES as readonly unknown[]).includes(v);

/** Seconds in which the pace halves, and in which it doubles. */
const SLOWER = 0.8;
const FASTER = 2;

/** The pace that fits what is on the screen. `t` is how long it has been there. */
export function paceFor(s: Story | null, t: number): number {
  if (!s) {
    return 4;
  }
  switch (s.kind) {
    case 'end':
    case 'defeat':
    case 'fall':
      return 1;
    case 'march':
      // on a large map an army walks for minutes before it meets anyone
      return (s.eta ?? 99) < 14 ? 1.75 : (s.eta ?? 0) > 40 ? 4 : 3;
    case 'sail':
      return 3;
    case 'hold':
      return s.score >= 97 ? 1.5 : 4;
    case 'age':
    case 'built':
    case 'first':
      return 2.5;
    case 'town':
      return s.r < 6 ? 2.5 : 4; // the towns at the beginning
  }
  if (s.heat < 2) {
    return 4;
  }
  const base = s.score >= 72 ? 1.25 : s.score >= 55 ? 1.5 : 2.25;
  // a siege can last for many minutes
  return base * (1 + Math.min(1, Math.max(0, t - 40) / 50));
}

export class Pacer {
  mode: Pace = 'auto';
  /** What it is now. */
  now = 2;

  update(dt: number, s: Story | null, t: number): number {
    if (this.mode !== 'auto') {
      this.now = this.mode;
      return this.now;
    }
    const want = Math.log2(paceFor(s, t));
    const now = Math.log2(this.now);
    const step = want < now ? -dt / SLOWER : dt / FASTER;
    this.now = 2 ** (Math.abs(want - now) <= Math.abs(step) ? want : now + step);
    return this.now;
  }
}
