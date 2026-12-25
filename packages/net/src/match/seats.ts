// Players who go, come back, or take over from the host.
import { NEWEST_LAND } from '../messages/field.ts';
import type { Lobby, TurnOrder } from '../messages/match.ts';
import type { Match } from './match.ts';

/** What opens the lock of this player's seat, or their first lock when they have no seat yet. */
export function showLock(m: Match): string {
  const s = m.lob?.seats.find((s) => s.g === m.tag);
  const lock = s?.x ?? '';
  if (s && s.p === m.link.id) {
    return lock;
  }
  return (s && m.locks[m.locks.indexOf(lock) - 1]) || (m.locks.at(-1) ?? '');
}

/** This player sits down in their own seat with the connection they have now. Only a host does that by themselves. */
export function sitDown(m: Match, l: Lobby): void {
  const s = l.seats.find((s) => s.g === m.tag);
  const id = m.link.id ?? '';
  if (s && s.p !== id) {
    s.x = showLock(m);
    s.p = id;
  }
}

const byComputer = (slot: number, on: 0 | 1): TurnOrder => [0, 0, 'ai', slot, on];

export function absent(m: Match, slot: number, since = m.now): void {
  m.gone[slot] ??= since;
  if (since < 0) {
    m.gone[slot] = since;
  }
}

export function present(m: Match, slot: number): void {
  const s = m.seat(slot);
  delete m.gone[slot];
  if (s?.ai) {
    s.ai = false;
    m.inbox.push(byComputer(slot, 0));
    m.changed();
  }
}

/** Host: who is here. After 20 seconds a computer minds the town of someone who has gone. */
export function watchSeats(m: Match, l: Lobby): void {
  for (let i = l.seats.length; i-- > 0;) {
    const s = l.seats[i];
    const slot = i + 1;
    if (s.k !== 'h' || s.g === m.tag) {
      continue;
    }
    if (m.here(s.p)) {
      if (m.gone[slot] > 0) {
        present(m, slot);
      }
      if (!(slot in m.gone)) {
        continue;
      }
    } else {
      absent(m, slot);
    }
    const away = m.now - m.gone[slot];
    if (!l.cfg) {
      if (away > 4) {
        if (!l.w.some((v) => v.n === s.n)) {
          m.on.note?.(`${s.n} has left.`); // and does not watch from now on
        }
        l.seats.splice(i, 1);
        m.gone = {};
        m.changed();
      }
    } else if (away > 20 && !s.ai && m.w && !m.w.players[slot].dead) {
      s.ai = true;
      m.inbox.push(byComputer(slot, 1));
      m.changed();
    }
  }
}

/** When the host has gone, the first player still here takes over. */
export function watchHost(m: Match, l: Lobby): void {
  if (!m.link.up() || m.here(l.h)) {
    m.lost = 0;
    return;
  }
  m.lost ||= m.now;
  // when the server has started again, everybody comes back at their own time
  if (m.now - m.lost < (m.now - m.since < 10 ? 6 : 3)) {
    return;
  }
  const first = l.seats.find((s) => s.k === 'h' && s.p !== l.h && (s.g === m.tag || m.here(s.p)));
  if (first?.g !== m.tag) {
    if (!first || m.now - m.lost > 12) {
      m.on.wait?.('The host has gone and nobody can take over. You can leave from the game menu.');
    }
    return;
  }
  const id = m.link.id ?? '';
  m.lost = 0;
  m.host = true;
  // a host has no button to say so: they are ready when they start the battle
  first.r = true;
  first.v = NEWEST_LAND;
  sitDown(m, l);
  l.h = id;
  l.e++;
  m.inq = { ...m.seenq };
  m.inbox = m.pend.map((c) => [m.slot, ...c]);
  const newest = m.pend.at(-1);
  if (newest) {
    m.inq[m.slot] = newest[0];
  }
  m.st = {};
  m.gone = {};
  m.elect = l.cfg && m.w ? m.now : 0;
  m.hush = !!m.paused;
  m.pace = m.speed;
  m.hacc = 0;
  m.halt = false;
  m.on.note?.('The host has gone. You are hosting now.');
  m.changed();
}
