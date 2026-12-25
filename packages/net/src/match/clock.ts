// Time: what is due, how fast the turns are given out, and how fast they are played.
import type { World } from '@tyrants/sim';
import { DT } from '@tyrants/sim';
import type { Lobby, SentOrder } from '../messages/match.ts';
import { CHUNK, TURN } from '../messages/match.ts';
import { dropAhead } from './log.ts';
import type { Match } from './match.ts';
import { hail } from './room.ts';
import { sitDown, watchHost, watchSeats } from './seats.ts';
import { applyOrder, confirmed, dropPlayed, emitTurn } from './turns.ts';
import { giveCopy, lookOn, serve, whyStill } from './watching.ts';

/** Turns kept for those who fall behind. */
const KEEP = 4000;

/** now is in seconds. */
export function tick(m: Match, now: number, budget: number): void {
  if (m.dead) {
    return;
  }
  const dt = Math.min(1, Math.max(0, now - (m.last ?? now)));
  m.last = m.now = now;
  followConnection(m);
  const l = m.lob;
  if (m.watches) {
    lookOn(m);
  } else if (!l || (!m.host && (!m.w || m.seat()?.p !== m.link.id))) {
    if (m.every('hi', 1.2)) {
      hail(m);
    }
  }
  if (!l) {
    return;
  }
  if (!m.host && !m.watches) {
    watchHost(m, l);
  }
  if (m.host) {
    watchSeats(m, l);
    serve(m, l);
    if (m.every('lob', m.w ? 2 : 1.5)) {
      l.q = l.seats.map((_, i) => confirmed(m, i + 1));
      l.s = [...m.sums].at(-1);
      m.send(l);
    }
  }
  const w = m.w;
  if (!w) {
    return;
  }
  const up = m.link.up();
  let wait = up ? null : 'Connection lost. Trying to reach the others…';
  if (m.host) {
    wait = leadTurns(m, l, w, dt, up) ?? wait;
  } else if (m.watches) {
    wait ??= whyStill(m, l);
  } else {
    askForTurns(m);
  }
  play(m, w, dt, budget);
  if (m.host && !m.left) {
    giveCopy(m, w);
  }
  if (!m.host && (m.halt || m.max - m.pos > 40)) {
    m.behind ||= m.now;
    wait ||=
      m.watches || m.now - m.behind < 25
        ? 'Catching up with the battle…'
        : 'Still catching up. If this goes on, leave the battle and come back from the title screen.';
  } else {
    m.behind = 0;
  }
  if (wait !== m.waits) {
    m.waits = wait;
    m.on.wait?.(wait);
  }
}

/** After a short drop the connection has a new id. */
function followConnection(m: Match): void {
  const id = m.link.id;
  if (id === m.was) {
    return;
  }
  const l = m.lob;
  if (m.was && l) {
    if (m.host) {
      sitDown(m, l);
      l.h = id ?? '';
      l.e++;
      if (m.w) {
        // others may have gone on, so ask before giving out turns
        m.st = {};
        m.elect = m.now;
      }
      m.changed();
    }
    m.t.hi = -1e9;
    m.since = m.now;
  }
  m.was = id;
}

/** Host: gives out the turns that are due. Returns who everyone waits for. */
function leadTurns(m: Match, l: Lobby, w: World, dt: number, up: boolean): string | null {
  const now = m.now;
  // A new host first hears from everyone who is here how far they are, and asks for turns that they already have from
  // the old host. Otherwise it would give out other turns with the same numbers.
  const heardFromAll = () =>
    l.seats.every((s, i) => {
      const a = m.st[i + 1];
      return s.k !== 'h' || s.g === m.tag || !m.here(s.p) || (a && a.top <= m.top);
    });
  if (m.elect && now - m.elect > 1.5 && (now - m.elect > 10 || heardFromAll())) {
    m.elect = 0;
    dropAhead(m);
    dropPlayed(m);
  }
  let slow: string | undefined;
  const born = (m.born ??= now);
  l.seats.forEach((s, i) => {
    if (s.k !== 'h' || s.g === m.tag || !m.here(s.p) || i + 1 in m.gone) {
      return;
    }
    const a = m.st[i + 1];
    if (a ? now - a.t < 4 && m.pos - a.at > 60 : now - born < 25) {
      slow = s.n;
    }
  });
  if (!up || m.elect || w.over) {
    return null;
  }
  if (m.hush) {
    if (m.inbox.length) {
      emitTurn(m, l, 0);
    }
    return null;
  }
  if (slow) {
    m.hacc = 0;
    if (m.inbox[0]?.[2] === 'sync') {
      emitTurn(m, l, 0);
    }
    return `Waiting for ${slow}…`;
  }
  m.hacc += dt * (m.pace || m.speed);
  while (m.hacc >= TURN * DT) {
    m.hacc -= TURN * DT;
    emitTurn(m, l, TURN);
  }
  return null;
}

/** Sends orders until they are confirmed, asks for what is missing, and says how far this player is. */
function askForTurns(m: Match): void {
  if (m.pend.length && m.every('pend', 0.4)) {
    const c: SentOrder[] = [];
    let n = 0;
    for (const o of m.pend) {
      n += JSON.stringify(o).length;
      if (n > CHUNK && c.length) {
        break;
      }
      c.push(o);
    }
    m.send({ t: 'C', c });
  }
  if (m.max >= m.top && m.every('need', 0.3)) {
    m.send({ t: 'N', a: m.top, b: Math.min(m.max + 1, m.top + 200) });
  }
  if ((m.halt || m.snap) && m.now - (m.t.snap ?? -1e9) > 1.5) {
    m.t.snap = m.now;
    m.send({
      t: 'SN',
      // the host has a fresh one made when the same state has come in broken twice
      n: m.spoilt > 1 ? -1 : (m.snap?.n ?? m.pos),
      miss: m.snap ? m.snap.d.flatMap((d, i) => (d === null ? [i] : [])).slice(0, 60) : null,
    });
  }
  if (m.every('ack', 1)) {
    m.send({ t: 'A', at: m.pos, top: m.top, h: [...m.sums.entries()].at(-1) });
  }
}

/** Plays the turns that are here, a little faster when there are many and slower when there are few. */
function play(m: Match, w: World, dt: number, budget: number): void {
  if (m.halt) {
    m.acc = 0;
    return;
  }
  const ready = m.left + (m.top - m.pos) * TURN;
  const over = m.host ? 0 : ready - 7;
  m.acc +=
    dt * m.speed * (m.host ? 1 : over > 0 ? 1 + Math.min(40, over * 0.08) : ready < 3 ? 0.9 : 1);
  const t0 = performance.now();
  for (;;) {
    if (!m.left) {
      const t = m.pos < m.top ? m.log.get(m.pos) : undefined;
      if (!t) {
        m.acc = Math.min(m.acc, DT);
        break;
      }
      if (m.acc < DT && t.k) {
        break;
      }
      m.speed = t.s;
      for (const c of t.c) {
        applyOrder(m, w, c, t.n);
      }
      if (m.halt || !m.w) {
        return;
      }
      m.left = t.k;
      if (!t.k) {
        finishTurn(m, w);
        continue;
      }
    }
    if (m.acc < DT) {
      break;
    }
    w.step();
    m.acc -= DT;
    if (!--m.left) {
      finishTurn(m, w);
    }
    if (performance.now() - t0 > (over > 60 ? budget * 2.5 : budget)) {
      m.acc = Math.min(m.acc, DT * 2);
      break;
    }
  }
}

function finishTurn(m: Match, w: World): void {
  m.pos++;
  if (m.host) {
    giveCopy(m, w);
  }
  if (m.pos % 16 === 0) {
    m.sums.set(m.pos, w.sum());
    if (m.sums.size > 80) {
      for (const oldest of m.sums.keys()) {
        m.sums.delete(oldest);
        break;
      }
    }
  }
  if (m.pos - m.base > KEEP + 500) {
    for (let i = m.base; i < m.pos - KEEP; i++) {
      m.log.delete(i);
    }
    m.base = m.pos - KEEP;
  }
}
