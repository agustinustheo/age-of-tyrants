// People who only watch. They have no seat and give no orders, and the players never wait for them.
//
// They hear the same turns as everyone and play them by themselves. To begin in the middle they need the battle as it is
// now. The host makes an exact copy of it, which changes nothing for the players: see packages/sim/src/copy.ts. A copy
// costs the host a moment, so there is a new one at most every so often, and all who wait share it. After that whoever
// watches is silent. The host's word on the room carries a checksum, and only who differs from it speaks up.
import type { BattleConfig } from '@tyrants/sim';
import { readCopy, World } from '@tyrants/sim';
import { clean, isRecord } from '../messages/check.ts';
import type { Heard, Lobby, Viewer } from '../messages/match.ts';
import { sendTurns } from './log.ts';
import type { Match } from './match.ts';
import { goOnFrom } from './repair.ts';
import { openBattle } from './room.ts';
import { squeeze, unsqueeze } from './squeeze.ts';

/** Turns behind after which someone gets the battle instead of the turns. */
export const FAR = 400;
/** Most people in the list. The server lets in fewer. */
const MOST = 12;

// ---- the host

/** Seconds after which a copy is too old for those who come next: they would have to catch up for long. */
const FRESH = 10;
/** Seconds before the same person gets one again, and how long it is the same one, to fill in what got lost. */
const AGAIN = 10;
const SAME = 30;
/** Seconds between two pieces, so that the turns find their way in between, and between two rounds. */
const PIECE = 0.1;
const REST = 5;

/** What the host does for those who watch. */
export interface Service {
  /** Who waits for a copy. */
  wants: Set<string>;
  /** When each was last sent turns. */
  turns: Map<string, number>;
  /** When each was last sent the whole battle, and which copy. */
  gave: Map<string, { at: number; n: number }>;
  /** The battle after `n` turns, in pieces. */
  copy: { n: number; d: string[]; at: number } | null;
  packing: boolean;
  /** The copy on its way: to whom, and the next piece. */
  round: { to: string[]; i: number; n: number; d: string[] } | null;
  /** When the last round began. */
  began: number;
}

export const newService = (): Service => ({
  wants: new Set(),
  turns: new Map(),
  gave: new Map(),
  copy: null,
  packing: false,
  round: null,
  began: -1e9,
});

/** Someone says that they watch, and maybe what they are missing. */
export function hearViewer(
  m: Match,
  l: Lobby,
  from: string,
  { n, at }: Extract<Heard, { t: 'W' }>,
): void {
  if (l.seats.some((s) => s.p === from)) {
    return;
  }
  if (!l.w.some((v) => v.p === from)) {
    if (l.w.length >= MOST) {
      return;
    }
    l.w.push({ p: from, n: clean(n) });
    if (!l.cfg) {
      m.on.note?.(`${clean(n) || 'Someone'} is watching.`); // maybe they had a seat, and it just said that they left
    }
    m.changed();
  }
  if (!m.w || at === null) {
    return;
  }
  const { service } = m;
  if (at < m.base || at > m.top || m.top - at > FAR) {
    service.wants.add(from);
  } else if (m.now - (service.turns.get(from) ?? -1e9) > 0.8) {
    service.turns.set(from, m.now);
    sendTurns(m, at, m.top, [from]);
  }
}

/** Forgets those who have gone, and sends the next piece to those who wait. */
export function serve(m: Match, l: Lobby): void {
  const { service } = m;
  const here = l.w.filter((v) => m.here(v.p) && !l.seats.some((s) => s.p === v.p));
  if (here.length < l.w.length) {
    for (const { p } of l.w) {
      if (!here.some((v) => v.p === p)) {
        service.wants.delete(p);
        service.turns.delete(p);
        service.gave.delete(p);
      }
    }
    l.w = here;
    m.changed();
  }
  const { round } = service;
  if (!round || !m.every('piece', PIECE)) {
    return;
  }
  const { n, d, i, to } = round;
  m.link.send({ t: 'V', n, i, z: d.length, d: d[i] }, true, to);
  if (++round.i >= d.length) {
    service.round = null;
  }
}

/** Between two turns: makes a copy when somebody waits for one, or lets them have the last one. */
export function giveCopy(m: Match, w: World): void {
  const { service: s, now } = m;
  if (!s.wants.size || s.packing || s.round || now - s.began < REST) {
    return;
  }
  // someone who asks all the time gets it no more often
  const to = [...s.wants].filter((p) => now - (s.gave.get(p)?.at ?? -1e9) > AGAIN);
  if (!to.length) {
    return;
  }
  const { copy } = s;
  const age = copy ? now - copy.at : 0;
  const had = to.every((p) => s.gave.get(p)?.n === copy?.n);
  if (copy && age < (had ? SAME : FRESH) && copy.n >= m.base && m.top - copy.n < FAR * 0.75) {
    s.round = { to, i: 0, n: copy.n, d: copy.d };
    s.began = now;
    for (const p of to) {
      s.wants.delete(p);
      s.gave.set(p, { at: now, n: copy.n });
    }
    return;
  }
  const n = m.pos;
  const paused = m.paused === 'You' ? (m.seat()?.n ?? null) : m.paused;
  const text = JSON.stringify({ paused, world: w.copy() });
  s.packing = true;
  s.copy = null;
  squeeze(text)
    .then((z) => {
      const d: string[] = [];
      for (let i = 0; i < z.length; i += m.link.piece) {
        d.push(z.slice(i, i + m.link.piece));
      }
      s.copy = { n, d, at: now };
    })
    .catch((e: unknown) => m.fault(e, 'the copy for those who watch'))
    .finally(() => {
      s.packing = false;
    });
}

// ---- whoever watches

/** Seconds to wait for turns, and for the battle, before asking again. Each time it takes twice as long. */
const SOON = 1;
const ASK = 3;
const PATIENT = 60;
/** Seconds without a player after which the battle counts as left. */
const LEFT = 20;

/** What someone who watches knows and waits for. */
export interface Lookout {
  /** They were here before the battle began, and can play it from the first turn. */
  early: boolean;
  /** Pieces of the copy that is coming in. */
  copy: { n: number; d: (string | null)[]; got: number } | null;
  /** When the last piece came, and the last whole copy. */
  heard: number;
  got: number;
  /** Questions without an answer, the last one, and when it went out. */
  asked: number;
  what: number | null;
  at: number;
  /** Since when a turn is missing, or no player is here, or 0. */
  gap: number;
  alone: number;
  /** A checksum from the host that this page has not come to yet. */
  sum: readonly [turn: number, sum: number] | null;
  /** This page has another battle than the host. */
  differs: boolean;
}

export const newLookout = (): Lookout => ({
  early: false,
  copy: null,
  heard: -1e9,
  got: -1e9,
  asked: 0,
  what: null,
  at: -1e9,
  gap: 0,
  alone: 0,
  sum: null,
  differs: false,
});

/** The host's word on the room, for someone who watches. */
export function seeRoom(m: Match, l: Lobby, known: Viewer[] | null, sum: Lookout['sum']): void {
  const o = m.lookout;
  if (!known) {
    m.refused =
      'This battle cannot be watched, because its host has an older version of the game open.';
    return;
  }
  m.refused = null;
  const { cfg } = l;
  if (!cfg) {
    m.stale = 0;
    if (!m.w) {
      m.log.clear();
      Object.assign(o, newLookout(), { early: true });
    }
    return;
  }
  if (m.w ? m.seed !== l.seed : m.stale !== l.seed && o.early) {
    // the next battle in this room. Whoever still looks at the last one has heard all of this one
    openBattle(m, l, cfg);
    Object.assign(o, newLookout());
  }
  if (m.w) {
    m.max = Math.max(m.max, l.n - 1);
  }
  if (sum && !o.sum && (sum[0] > m.pos || m.sums.has(sum[0]))) {
    o.sum = sum;
  }
}

/** Goes on for someone who watches: says that they are here, once, and asks for what is missing. */
export function lookOn(m: Match): void {
  const { lob: l, link, lookout: o, now } = m;
  if (!link.up() || m.refused) {
    return;
  }
  const known = l?.w.some((v) => v.p === link.id);
  const at = l?.cfg ? missing(m, l.seed) : null;
  if (known && at === null) {
    o.asked = 0;
    return;
  }
  if (known && o.copy && now - o.heard < ASK * 2) {
    return; // it is on its way
  }
  if (at !== o.what) {
    if (o.what === null && at === -1) {
      o.at = -1e9; // until now it only said that it is here
    }
    o.asked = 0;
    o.what = at;
  }
  const wait = at === null || at < 0 ? ASK : SOON;
  if (now - o.at < Math.min(PATIENT, wait * 2 ** Math.max(0, o.asked - 1))) {
    return;
  }
  o.at = now;
  o.asked++;
  m.send({ t: 'W', n: m.who.name, at });
}

/** The turn from which this page needs them again, -1 for the whole battle, or null when it has everything. */
function missing(m: Match, seed: number): number | null {
  const { w, lookout: o, now } = m;
  if (!w) {
    return m.stale === seed ? null : -1;
  }
  if (m.seed !== seed) {
    return null;
  }
  if (o.sum && m.pos >= o.sum[0]) {
    const mine = m.sums.get(o.sum[0]);
    if (mine !== undefined && mine !== o.sum[1] && !o.differs) {
      o.differs = true;
      m.on.drift?.({ what: 'watched', turn: o.sum[0], behind: 0 });
    }
    o.sum = null;
  }
  if (o.differs || Math.max(m.max, m.top - 1) - m.pos > FAR) {
    return now - o.got > PATIENT ? -1 : null;
  }
  // the host names a turn after sending it, so one that is not here by then got lost, or came before this page
  o.gap = m.max >= m.top ? o.gap || now : 0;
  return o.gap && now - o.gap > 0.5 ? m.top : null;
}

/** A piece of the copy has come in. */
export async function takeCopy(m: Match, p: Extract<Heard, { t: 'V' }>): Promise<void> {
  const { lob: l, lookout: o } = m;
  if (!l?.cfg || (m.w && p.n <= m.pos && !o.differs)) {
    return;
  }
  if (o.copy?.n !== p.n || o.copy.d.length !== p.z) {
    if (o.copy && o.copy.n > p.n) {
      return;
    }
    o.copy = { n: p.n, d: Array<string | null>(p.z).fill(null), got: 0 };
  }
  const c = o.copy;
  o.heard = m.now;
  if (c.d[p.i] !== null) {
    return;
  }
  c.d[p.i] = p.d;
  if (++c.got < p.z) {
    return;
  }
  try {
    const state: unknown = JSON.parse(await unsqueeze(c.d.join('')));
    if (o.copy !== c || m.dead || m.lob?.seed !== l.seed || !m.lob.cfg) {
      return;
    }
    if (isRecord(state)) {
      begin(m, m.lob, m.lob.cfg, state.world, c.n);
      m.paused = clean(state.paused) || null;
      m.on.state?.(m);
    }
  } finally {
    if (o.copy === c) {
      o.copy = null;
    }
  }
}

/** Goes on from the copy: it has everything up to turn n. */
function begin(m: Match, l: Lobby, cfg: BattleConfig, state: unknown, n: number): void {
  const w = m.w ?? new World(cfg);
  const copy = readCopy(state, w);
  if (!copy) {
    throw new Error('This is not a copy of the battle');
  }
  w.paste(copy);
  if (!m.w) {
    const { log } = m;
    if (!openBattle(m, l, cfg, w)) {
      return;
    }
    m.log = log;
    m.top = 0;
    m.pos = 0;
  }
  const { lookout: o } = m;
  Object.assign(o, newLookout(), { got: m.now });
  goOnFrom(m, n);
  m.max = Math.max(m.max, l.n - 1);
}

/** What someone who watches is told when nothing moves. */
export function whyStill(m: Match, l: Lobby): string | null {
  const { lookout: o } = m;
  const played = l.seats.some((s) => s.k === 'h' && m.here(s.p));
  o.alone = played ? 0 : o.alone || m.now;
  return played || m.w?.over
    ? null
    : m.now - o.alone < LEFT
      ? 'Waiting for the players…'
      : 'Everyone has left this battle.';
}
