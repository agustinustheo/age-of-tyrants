// A message has come in: who may say what.
import type { Heard, Lobby, Turn } from '../messages/match.ts';
import { CHUNK, readMessage, readTurn } from '../messages/match.ts';
import { takeTurn } from './log.ts';
import type { Match } from './match.ts';
import { resync, ship, takePiece } from './repair.ts';
import { greet, heed } from './room.ts';
import { absent } from './seats.ts';
import { accept } from './turns.ts';

/** Turns behind after which a player is sent the state instead. */
const FAR = 400;

export function hear(m: Match, from: string, raw: unknown): void {
  const h = m.dead ? null : readMessage(raw);
  if (!h) {
    return;
  }
  if (h.t === 'lob') {
    heed(m, from, h);
    return;
  }
  const l = m.lob;
  if (!l) {
    return;
  }
  const slot = l.seats.findIndex((s) => s.k === 'h' && s.p === from) + 1;
  if (h.t === 'N') {
    if (m.host || from === l.h) {
      if (m.host && slot && (h.a < m.base || m.top - h.a > FAR)) {
        resync(m, slot);
      } else {
        sendTurns(m, h.a, h.b);
      }
    }
  } else if (h.t === 'L') {
    if (from === l.h || m.elect) {
      for (const t of h.c) {
        takeTurn(m, readTurn(t));
      }
    }
  } else if (m.host) {
    hearAsHost(m, l, from, slot, h);
  } else if (from === l.h) {
    if (h.t === 'T') {
      takeTurn(m, h);
    } else if (h.t === 'S') {
      takePiece(m, h).catch((e: unknown) => m.fault(e, 'the state from the host'));
    }
  }
}

function hearAsHost(m: Match, l: Lobby, from: string, slot: number, h: Heard): void {
  if (h.t === 'hi') {
    greet(m, l, from, h);
    return;
  }
  if (!slot) {
    return;
  }
  switch (h.t) {
    case 'bye':
      absent(m, slot, -1e9);
      break;
    case 'C':
      if (l.cfg) {
        for (const c of h.c) {
          if (c[0] > (m.inq[slot] || 0) && m.inbox.length < 400) {
            m.inq[slot] = c[0];
            accept(m, slot, c);
          }
        }
      }
      break;
    case 'A':
      m.st[slot] = { at: h.at, top: h.top, t: m.now };
      if (m.elect && h.top > m.top) {
        m.send({ t: 'N', a: m.top, b: h.top });
      }
      if (h.h) {
        const [turn, sum] = h.h;
        if (turn > m.synced && m.sums.has(turn) && m.sums.get(turn) !== sum) {
          m.drift = (m.drift || 0) + 1;
          m.on.drift?.({ what: 'found', turn, behind: 0 });
          resync(m, slot);
        }
      }
      break;
    case 'SN':
      if (m.blob && h.n === m.blob.n) {
        ship(m, m.blob, h.miss);
      } else {
        // it went with the old host, or came in broken
        resync(m, slot);
      }
      break;
  }
}

/** Sends turns a up to b, a few to a message. */
function sendTurns(m: Match, a: number, b: number): void {
  let some: Turn[] = [];
  let n = 0;
  for (let i = Math.max(a, m.base); i < Math.min(b, m.top); i++) {
    const t = m.log.get(i);
    if (!t) {
      continue;
    }
    const s = JSON.stringify(t).length;
    if (n + s > CHUNK && some.length) {
      m.send({ t: 'L', c: some });
      some = [];
      n = 0;
    }
    some.push(t);
    n += s;
  }
  if (some.length) {
    m.send({ t: 'L', c: some });
  }
}
