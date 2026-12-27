// Orders: from this player to the host, into a turn, and out of it into the simulation.
import type { World } from '@tyrants/sim';
import type { Lobby, MatchCommand, SentOrder, Turn, TurnOrder } from '../messages/match.ts';
import { CHUNK, isSpeed } from '../messages/match.ts';
import { takeTurn, talk } from './log.ts';
import type { Match } from './match.ts';
import { reloadAll } from './repair.ts';

export function giveOrder(m: Match, c: MatchCommand): void {
  if (m.watches) {
    return;
  }
  // what is left out goes as 0. null stays, because it is a choice: it switches the work without orders off
  const [op, ...args] = c.map((v: unknown) =>
    typeof v === 'number' && !Number.isInteger(v)
      ? Math.round(v * 100) / 100
      : v === undefined
        ? 0
        : v,
  );
  const q = ++m.q;
  const order: SentOrder = [q, op as string, ...args];
  if (m.host) {
    m.inq[m.slot] = q;
    accept(m, m.slot, order);
  } else {
    m.pend.push(order);
    m.t.pend = -1e9;
  }
}

/** Host: an order for the next turn. Only the host sets the speed. */
export function accept(m: Match, slot: number, c: SentOrder): void {
  if (c[1] === 'speed' && (m.seat(slot)?.p !== m.lob?.h || !isSpeed(c[2]))) {
    return;
  }
  if (JSON.stringify(c).length > 3000) {
    return;
  }
  m.inbox.push([slot, ...c]);
}

/** Host: the last order number of a player that needs no sending again: all up to it are in turns, or were refused. */
export function confirmed(m: Match, slot: number): number {
  const waiting = m.inbox.find((c) => c[0] === slot);
  return waiting ? waiting[1] - 1 : m.inq[slot] || 0;
}

/** A new host now has the last turns of the old one: orders in them must not go out a second time. */
export function dropPlayed(m: Match): void {
  m.inbox = m.inbox.filter(([player, q]) => !player || q > (m.seenq[player] || 0));
  for (const [player, q] of Object.entries(m.seenq)) {
    m.inq[Number(player)] = Math.max(m.inq[Number(player)] || 0, q);
  }
}

/** Host: makes the next turn, k ticks long, from what is in the inbox. */
export function emitTurn(m: Match, l: Lobby, k: number): void {
  const c: TurnOrder[] = [];
  let ticks = k;
  let n = 0;
  while (m.inbox.length) {
    const o = m.inbox[0];
    const s = JSON.stringify(o).length;
    if (o[2] === 'sync') {
      // a repair has a turn of its own
      if (!c.length) {
        c.push(o);
        m.inbox.shift();
        ticks = 0;
      }
      break;
    }
    if (n + s > CHUNK && c.length) {
      break;
    }
    n += s;
    c.push(o);
    m.inbox.shift();
    if (o[2] === 'pause') {
      m.hush = true;
    } else if (o[2] === 'resume') {
      m.hush = false;
    } else if (o[2] === 'speed' && isSpeed(o[3])) {
      m.pace = o[3];
    }
  }
  const t: Turn = { t: 'T', n: m.top, k: ticks, s: m.pace || m.speed, c };
  takeTurn(m, t);
  m.send(t);
  l.n = m.top;
}

/** Plays one order of turn n. */
export function applyOrder(m: Match, w: World, [pid, q, op, ...a]: TurnOrder, n: number): void {
  if (pid === m.slot) {
    m.pend = m.pend.filter((c) => c[0] > q);
  }
  const name = w.players[pid]?.name || '';
  switch (op) {
    case 'pause':
      if (m.host) {
        m.hush = true;
      }
      m.paused = pid === m.slot ? 'You' : name;
      m.on.state?.(m);
      return;
    case 'resume':
      if (m.host) {
        m.hush = false;
      }
      if (m.paused) {
        m.on.note?.(pid === m.slot ? 'The battle goes on.' : `${name} ended the pause.`);
      }
      m.paused = null;
      m.on.state?.(m);
      return;
    case 'speed':
      m.on.note?.(`Game speed ${a[0]}×`);
      return;
    case 'say':
      talk(m, pid, q, a[0]);
      return;
  }
  if (pid === 0) {
    if (op === 'sync') {
      reloadAll(m, w, n, Array.isArray(a[0]) ? a[0] : []);
      return;
    }
    const p = op === 'ai' ? w.players[Number(a[0])] : undefined;
    if (p && !p.dead) {
      m.on.note?.(
        a[1] ? `${p.name} has gone. A computer is minding the town.` : `${p.name} is back.`,
        !!a[1],
      );
    }
  }
  const r = w.execUntrusted(pid, [op, ...a]);
  if (pid === m.slot && typeof r === 'string' && op !== 'smart' && r !== 'Unavailable') {
    w.ev.push({ t: 'refused', p: pid, why: r });
  }
}
