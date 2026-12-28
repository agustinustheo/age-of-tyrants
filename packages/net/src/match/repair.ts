// Putting a player back in step: everyone starts again from the host's state on the same turn, and whoever had drifted
// or fallen behind is sent that state in pieces.
import type { World } from '@tyrants/sim';
import { readSave } from '@tyrants/sim';
import type { Message } from '../messages/match.ts';
import { overhear, sweep } from './log.ts';
import type { Match, Parcel } from './match.ts';
import { squeeze, unsqueeze } from './squeeze.ts';

/** Host: puts a repair for this player into the next turn, at most every six seconds. */
export function resync(m: Match, slot: number): void {
  if (m.now - (m.cool[slot] ?? -1e9) < 6 || !m.w) {
    return;
  }
  m.cool[slot] = m.now;
  const waiting = m.inbox.find((c) => c[2] === 'sync')?.[3];
  if (Array.isArray(waiting)) {
    waiting.push(slot);
  } else {
    m.inbox.unshift([0, 0, 'sync', [slot]]);
  }
}

/** The repair in turn n, for the players in `to`. */
export function reloadAll(m: Match, w: World, n: number, to: unknown[]): void {
  m.synced = n;
  if (!m.host && to.includes(m.slot)) {
    m.halt = true;
    m.t.snap = m.now;
    return;
  }
  const text = JSON.stringify(w.save());
  w.reload(JSON.parse(text));
  if (m.host) {
    void sendState(
      m,
      text,
      n,
      to.filter((s): s is number => typeof s === 'number'),
    ).catch((e: unknown) => m.fault(e, 'the state for repair'));
  }
}

async function sendState(m: Match, text: string, n: number, to: number[]): Promise<void> {
  const z = await squeeze(text);
  if (!m.host || m.dead || !m.w || (m.blob && m.blob.n > n)) {
    return;
  }
  const d: string[] = [];
  for (let i = 0; i < z.length; i += m.link.piece) {
    d.push(z.slice(i, i + m.link.piece));
  }
  m.blob = { n, to, d };
  ship(m, m.blob);
}

/** Sends the pieces, or only the ones in the list. */
export function ship(m: Match, { n, to, d }: Parcel, only?: number[] | null): void {
  d.forEach((p, i) => {
    if (!only || only.includes(i)) {
      m.send({ t: 'S', n, to, i, z: d.length, d: p }, true);
    }
  });
}

/** A piece of the host's state has come in. */
export async function takePiece(m: Match, p: Extract<Message, { t: 'S' }>): Promise<void> {
  if (!p.to.includes(m.slot) || !m.w || p.n < m.pos) {
    return;
  }
  if (!m.snap || m.snap.n < p.n) {
    m.snap = { n: p.n, d: Array<string | null>(p.z).fill(null), got: 0 };
  }
  const s = m.snap;
  if (s.n !== p.n || s.d[p.i] !== null || s.d.length !== p.z) {
    return;
  }
  s.d[p.i] = p.d;
  m.t.snap = m.now;
  if (++s.got < p.z) {
    return;
  }
  try {
    const state = readSave(JSON.parse(await unsqueeze(s.d.join(''))));
    if (m.snap !== s || !m.w || m.host) {
      return;
    }
    if (
      typeof state === 'string' ||
      state.cfg.size !== m.w.N ||
      state.players.length !== m.w.players.length
    ) {
      throw new Error('The state from the host does not match this battle');
    }
    m.w.reload(state);
  } catch (e) {
    // ask for all of it again, and stand still until it is here
    if (m.snap === s) {
      m.snap = null;
      m.halt = true;
      m.spoilt++;
    }
    throw e;
  }
  m.snap = null;
  m.spoilt = 0;
  // here and not in reloadAll: the state may be here before this player has come to its turn
  m.on.drift?.({ what: 'repaired', turn: s.n, behind: s.n - m.pos });
  m.synced = s.n;
  goOnFrom(m, s.n + 1);
  m.resynced = (m.resynced || 0) + 1;
  m.on.state?.(m);
}

/** The world has been replaced by the one before turn `next`. */
export function goOnFrom(m: Match, next: number): void {
  const { pos } = m;
  m.pos = next;
  m.top = Math.max(m.top, m.pos);
  m.left = 0;
  m.acc = 0;
  m.halt = false;
  m.sums.clear();
  for (const [k, t] of m.log) {
    if (k < m.pos) {
      if (k >= pos) {
        overhear(m, t);
      }
      m.log.delete(k);
    }
  }
  m.base = m.pos;
  sweep(m);
}
