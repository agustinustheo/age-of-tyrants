// The room before the battle: who sits where, and what the host has chosen.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { DIFFICULTY, FACTIONS, MAP_SIZES, MAPS } from '@tyrants/sim';
import { clean, pick, whole } from '../messages/check.ts';
import type { HeardLobby, Hello, Lobby, RoomSettings, Seat } from '../messages/match.ts';
import { isSpeed, isStart, SEATS } from '../messages/match.ts';
import type { Match, Who } from './match.ts';
import { present } from './seats.ts';
import { setupOf, tagOf } from './setup.ts';

export function openRoom(m: Match, o: Partial<Record<keyof RoomSettings, unknown>>): Lobby {
  const id = m.link.id ?? '';
  const speed = Number(o.speed);
  return {
    t: 'lob',
    e: 1,
    h: id,
    map: pick(MAPS, o.map, 'plains'),
    size: pick(MAP_SIZES, o.size, 'standard'),
    seed: whole(o.seed, 1, 99999, 7),
    start: isStart(o.start) ? o.start : 'standard',
    speed: isSpeed(speed) ? speed : 1.5,
    seats: [
      {
        k: 'h',
        p: id,
        g: m.tag,
        n: clean(m.who.name) || 'Player 1',
        f: pick(FACTIONS, m.who.faction, 'iron'),
        m: 1,
        r: true,
      },
    ],
    out: [],
    cfg: null,
    n: 0,
    q: [],
  };
}

export function hail(m: Match): void {
  const { name, key, faction, team, ready } = m.who;
  m.send({ t: 'hi', n: name, key, f: faction, m: team, r: ready });
}

export function updateMe(m: Match, o: Partial<Pick<Who, 'faction' | 'team' | 'ready'>>): void {
  Object.assign(m.who, o);
  if (!m.host) {
    hail(m);
    return;
  }
  const s = m.lob?.seats.find((s) => s.g === m.tag);
  if (s) {
    s.f = pick(FACTIONS, m.who.faction, s.f);
    s.m = whole(m.who.team, 1, SEATS, s.m);
  }
  m.changed();
}

/** The room, when this player may still change it. */
const mine = (m: Match): Lobby | null => (m.host && m.lob && !m.lob.cfg ? m.lob : null);

export function changeSettings(m: Match, o: Partial<Record<keyof RoomSettings, unknown>>): void {
  const l = mine(m);
  if (!l) {
    return;
  }
  l.map = pick(MAPS, o.map, l.map);
  l.size = pick(MAP_SIZES, o.size, l.size);
  if (isStart(o.start)) {
    l.start = o.start;
  }
  const speed = Number(o.speed);
  if (isSpeed(speed)) {
    l.speed = speed;
  }
  l.seed = whole(o.seed, 1, 99999, l.seed);
  m.changed();
}

/** The first side nobody is on. */
function freeSide(l: Lobby): number {
  for (let side = 1; side <= SEATS; side++) {
    if (!l.seats.some((s) => s.m === side)) {
      return side;
    }
  }
  return 1;
}

export function addComputer(m: Match): void {
  const l = mine(m);
  if (!l || l.seats.length >= SEATS) {
    return;
  }
  const all = Object.keys(FACTIONS) as FactionId[];
  const free = all.filter((f) => !l.seats.some((s) => s.f === f));
  l.seats.push({
    k: 'c',
    f: free[(Math.random() * (all.length - l.seats.length)) | 0] || all[0],
    m: freeSide(l),
    d: 'easy',
    r: true,
  });
  m.changed();
}

export function editComputer(
  m: Match,
  i: number,
  o: { faction?: unknown; team?: unknown; level?: unknown },
): void {
  const s = mine(m)?.seats[i];
  if (s?.k !== 'c') {
    return;
  }
  s.f = pick(FACTIONS, o.faction, s.f);
  s.m = whole(Number(o.team), 1, SEATS, s.m);
  s.d = pick(DIFFICULTY, o.level, s.d ?? 'easy');
  m.changed();
}

export function removeSeat(m: Match, i: number): void {
  const l = mine(m);
  const s = l?.seats[i];
  if (!l || !s || s.g === m.tag) {
    return;
  }
  if (s.k === 'h' && s.g) {
    l.out.push(s.g);
  }
  l.seats.splice(i, 1);
  m.changed();
}

export function whyNotStart(seats: readonly Seat[]): string | null {
  return seats.length < 2
    ? 'Wait for a friend to join, or add a computer player.'
    : new Set(seats.map((s) => s.m)).size < 2
      ? 'Everyone is on the same side. Put someone on another one.'
      : seats.some((s) => !s.r)
        ? 'Waiting for everyone to be ready.'
        : null;
}

export function startBattle(m: Match): void {
  const l = mine(m);
  if (!l || m.why()) {
    return;
  }
  l.cfg = setupOf(l);
  m.changed();
  openBattle(m, l, l.cfg);
}

function openBattle(m: Match, l: Lobby, cfg: BattleConfig): void {
  m.fresh();
  m.slot = l.seats.findIndex((s) => s.g === m.tag) + 1;
  if (!m.slot) {
    return;
  }
  m.speed = l.speed;
  m.seed = l.seed;
  m.w = m.on.begin(cfg, m.slot);
  m.born = null;
  m.t.ack = -1e9;
  m.q = Math.max(m.q + 1, Date.now());
}

export function backToRoom(m: Match): void {
  m.w = null;
  m.fresh();
  m.who.ready = false;
  const l = m.lob;
  if (m.host && l) {
    l.cfg = null;
    l.n = 0;
    l.seed = (1 + Math.random() * 99998) | 0;
    l.seats = l.seats.filter((s) => s.k === 'c' || m.here(s.p));
    for (const s of l.seats) {
      s.r = s.k === 'c' || s.g === m.tag;
      delete s.ai;
    }
    m.changed();
  } else {
    m.stale = l?.cfg?.seed;
    hail(m);
    m.on.room?.(m);
  }
}

/** Host: someone is at the door, or back. */
export function greet(m: Match, l: Lobby, from: string, hi: Hello): void {
  const g = tagOf(hi.key);
  const i = l.seats.findIndex((s) => s.g === g);
  let s = l.seats[i];
  if (l.out.includes(g)) {
    m.changed();
    return;
  }
  if (s) {
    if (s.p !== from) {
      if (m.here(s.p) && s.p !== m.link.id) {
        return;
      }
      s.p = from;
      delete m.st[i + 1];
    }
    if (l.cfg) {
      present(m, i + 1);
      m.t.lob = Math.min(m.t.lob ?? -1e9, m.now - 1.6);
      return;
    }
  } else {
    if (l.cfg || l.seats.length >= SEATS) {
      m.changed();
      return;
    }
    s = {
      k: 'h',
      p: from,
      g,
      n: hi.n || `Player ${l.seats.length + 1}`,
      f: 'iron',
      m: freeSide(l),
      r: false,
    };
    l.seats.push(s);
    m.on.note?.(`${s.n} has joined.`);
  }
  const was = JSON.stringify(s);
  s.n = hi.n || s.n;
  s.f = pick(FACTIONS, hi.f, s.f);
  s.m = whole(hi.m, 1, SEATS, s.m);
  s.r = hi.r;
  if (was !== JSON.stringify(s) || !s.told) {
    s.told = 1;
    m.changed();
  }
}

/** May this player call themselves the host? */
function mayHost(m: Match, from: string, heard: HeardLobby): boolean {
  const l = m.lob;
  if (heard.h !== from) {
    return false;
  }
  if (!l) {
    return true;
  }
  if (from === l.h) {
    return heard.e >= l.e;
  }
  // someone else claims to host: only a player of this battle may, and the later claim stands
  if (!l.seats.some((s) => s.g === m.tag)) {
    return !m.here(l.h);
  }
  const g = heard.seats.find((s) => s.p === from)?.g;
  return (
    l.seats.some((s) => s.k === 'h' && s.g === g) &&
    (heard.e > l.e || (heard.e === l.e && from < l.h))
  );
}

/** The host's word on the room. */
export function heed(m: Match, from: string, heard: HeardLobby): void {
  if (!mayHost(m, from, heard)) {
    return;
  }
  const { begun, ...room } = heard;
  const moved = m.lob && m.lob.h !== from;
  const seat = room.seats.findIndex((s) => s.g === m.tag);
  if (m.host) {
    m.host = false;
    m.elect = 0;
    for (const [player, ...order] of m.inbox) {
      if (player === m.slot) {
        m.pend.push(order);
      }
    }
    m.pend.sort((a, b) => a[0] - b[0]);
  }
  const l: Lobby = { ...room, cfg: begun ? setupOf(room) : null };
  m.lob = l;
  m.refused =
    seat >= 0
      ? null
      : l.out.includes(m.tag)
        ? 'The host has closed this room to you.'
        : begun
          ? 'This battle has already begun.'
          : l.seats.length >= SEATS
            ? 'This room is full.'
            : null;
  if (seat >= 0 && !begun && !m.who.team) {
    m.who.team = l.seats[seat].m;
  }
  if (moved) {
    if (m.w) {
      m.on.note?.(`${l.seats.find((s) => s.p === from)?.n || 'Another player'} is hosting now.`);
    }
    m.t.ack = -1e9;
  }
  if (seat >= 0 && l.cfg) {
    if (m.w ? m.seed !== l.seed : m.stale !== l.seed) {
      openBattle(m, l, l.cfg);
    }
    if (m.w) {
      m.max = Math.max(m.max, l.n - 1);
      const q = l.q[m.slot - 1];
      if (q) {
        m.pend = m.pend.filter((c) => c[0] > q);
      }
    }
  } else if (!l.cfg) {
    m.stale = 0;
  }
  m.on.room?.(m);
}
