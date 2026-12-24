// The turns that have come in.
import type { Turn } from '../messages/match.ts';
import type { Match } from './match.ts';

/** A turn has come in. */
export function takeTurn(m: Match, t: Turn | null): void {
  if (!t || t.n < m.top || t.n > m.top + 20000 || m.log.has(t.n)) {
    return;
  }
  m.log.set(t.n, t);
  m.max = Math.max(m.max, t.n);
  sweep(m);
}

/** Moves `top` past the turns that follow on without a gap. */
export function sweep(m: Match): void {
  for (let t = m.log.get(m.top); t; t = m.log.get(m.top)) {
    for (const [player, q] of t.c) {
      if (player) {
        m.seenq[player] = Math.max(m.seenq[player] || 0, q);
      }
    }
    m.top++;
  }
}
