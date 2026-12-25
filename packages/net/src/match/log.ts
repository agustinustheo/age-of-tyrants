// The turns that have come in.
import { clean } from '../messages/check.ts';
import type { Turn } from '../messages/match.ts';
import { CHUNK } from '../messages/match.ts';
import type { Match } from './match.ts';

/** A turn has come in. */
export function takeTurn(m: Match, t: Turn | null): void {
  if (t && m.watches && !m.w) {
    // they are kept until the battle itself is here
    if (m.log.size > 5000) {
      m.log.clear();
    }
    m.log.set(t.n, t);
    return;
  }
  if (!t || t.n > m.top + 20000) {
    return;
  }
  if (t.n < m.top || m.log.has(t.n)) {
    // Mostly the same turn again. After a change of host it can be another one with the same number: then the checksums
    // put this player back in step, but what someone said in it would be lost.
    const mine = m.log.get(t.n);
    overhear(m, t, (q) => !!mine?.c.some((c) => c[1] === q && c[2] === 'say'));
    return;
  }
  m.log.set(t.n, t);
  m.max = Math.max(m.max, t.n);
  sweep(m);
}

/** Shows what was said in a turn that is not going to be played here. */
export function overhear(m: Match, t: Turn, known: (q: number) => boolean = () => false): void {
  for (const [player, q, op, text] of t.c) {
    if (op === 'say' && !known(q)) {
      talk(m, player, q, text);
    }
  }
}

export function talk(m: Match, player: number, q: number, text: unknown): void {
  const id = `${player} ${q}`;
  const s = clean(text, 200);
  if (s && !m.said.has(id)) {
    m.said.add(id);
    m.on.say?.(player, s);
  }
}

/**
 * After a change of host: forgets turns that came in after a gap. The new host may not have them, and then it gives out
 * others with the same numbers.
 */
export function dropAhead(m: Match): void {
  for (const n of m.log.keys()) {
    if (n >= m.top) {
      m.log.delete(n);
    }
  }
  m.max = m.top - 1;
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

/** Sends turns a up to b, a few to a message. `to`: only to these. */
export function sendTurns(m: Match, a: number, b: number, to?: readonly string[]): void {
  let some: Turn[] = [];
  let n = 0;
  for (let i = Math.max(a, m.base); i < Math.min(b, m.top); i++) {
    const t = m.log.get(i);
    if (!t) {
      continue;
    }
    const s = JSON.stringify(t).length;
    if (n + s > CHUNK && some.length) {
      m.link.send({ t: 'L', c: some }, false, to);
      some = [];
      n = 0;
    }
    some.push(t);
    n += s;
  }
  if (some.length) {
    m.link.send({ t: 'L', c: some }, false, to);
  }
}
