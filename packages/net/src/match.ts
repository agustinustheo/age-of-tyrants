// A battle between people. Everyone runs the same simulation. One player's game, the host, gathers the orders of all
// players into numbered turns and sends them out; everybody plays the same turns, so only orders cross the network.
// It knows nothing about the page or the kind of connection: js/link.js carries the messages.
//
// - Messages may be lost, repeated or late: turns are asked for again, and orders are sent until they come back in a turn.
// - Every 16 turns each player reports a checksum. Whoever differs from the host is sent the host's whole state.
// - When the host goes, the first player left in the list takes over. When anyone goes, a computer minds the town
//   until they return, even from a reloaded page.
import { DT } from './sim.js';
import { FACTIONS, PLAYER_COLORS, MAPS, DIFFICULTY, LEADERS, MAP_SIZE } from './data.js';

export const TURN = 4;
export const SEATS = 6; // ticks in a turn, most players
const KEEP = 4000;
const FAR = 400;
const CHUNK = 2600;
const SPEEDS = [1, 1.5, 2, 3];
const STARTS = ['standard', 'high', 'tyrant'];

export const tagOf = (k) => {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const c of String(k)) {
    const n = c.charCodeAt(0);
    a = Math.imul(a ^ n, 2654435761);
    b = Math.imul(b ^ n, 1597334677);
  }
  return ((a ^ (a >>> 15)) >>> 0).toString(36) + ((b ^ (b >>> 13)) >>> 0).toString(36);
}; // shown to others in place of the key itself

export const clean = (s, n = 20) =>
  String(s ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .trim()
    .slice(0, n);
const pick = (o, k, d) => (typeof k === 'string' && Object.hasOwn(o, k) ? k : d);
const int = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);

// pack a saved state into short text and back
async function through(bytes, S) {
  const r = new Response(new Blob([bytes]).stream().pipeThrough(S));
  return new Uint8Array(await r.arrayBuffer());
}

export async function squeeze(text) {
  const b = await through(new TextEncoder().encode(text), new CompressionStream('gzip'));
  let s = '';
  for (let i = 0; i < b.length; i += 8192) {
    s += String.fromCharCode(...b.subarray(i, i + 8192));
  }
  return btoa(s);
}

export async function unsqueeze(s) {
  return new TextDecoder().decode(
    await through(
      Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
      new DecompressionStream('gzip'),
    ),
  );
}

// The players and settings of a room as the setup of a battle: seat 1 is player 1 and so on.
export function setupOf(l) {
  const used = new Set();
  const color = (f) => {
    let c = FACTIONS[f].color;
    if (used.has(c)) {
      c = PLAYER_COLORS.find((q) => !used.has(q)) || c;
    }
    used.add(c);
    return c;
  };
  return {
    map: l.map,
    size: MAP_SIZE[Math.max(1, l.seats.length - 1)],
    seed: l.seed,
    start: l.start,
    speed: l.speed,
    popCap: 150,
    players: l.seats.map((s) => ({
      name: s.k === 'c' ? LEADERS[s.f] : s.n,
      faction: s.f,
      color: color(s.f),
      team: s.m,
      ai: s.k === 'c' ? s.d : null,
    })),
  };
}

export class Match {
  // who: { name, key, faction }. on: { room, begin(cfg, slot) -> World, note(text, warn), wait(text), state, over }
  constructor(link, who, on, host) {
    this.link = link;
    this.who = { team: 0, ready: false, ...who };
    this.tag = tagOf(who.key);
    this.on = on;
    this.host = !!host;
    this.w = null;
    this.slot = 0;
    this.now = 0;
    this.born = null;
    this.lob = null;
    this.refused = null;
    this.fresh();
    this.q = Date.now();
    this.t = {};
    link.hear = (from, m) => {
      try {
        this.hear(from, m);
      } catch (e) {
        console.warn('Bad message from another player', e);
      }
    };
    if (host) {
      this.lob = {
        t: 'lob',
        e: 1,
        h: link.id,
        map: pick(MAPS, host.map, 'plains'),
        seed: int(host.seed, 1, 99999, 7),
        start: STARTS.includes(host.start) ? host.start : 'standard',
        speed: SPEEDS.includes(+host.speed) ? +host.speed : 1.5,
        seats: [
          {
            k: 'h',
            p: link.id,
            g: this.tag,
            n: clean(who.name) || 'Player 1',
            f: pick(FACTIONS, who.faction, 'iron'),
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
  }

  fresh() {
    this.log = new Map();
    this.pos = 0;
    this.top = 0;
    this.max = -1;
    this.base = 0;
    this.left = 0;
    this.acc = 0;
    this.hacc = 0;
    this.pend = [];
    this.inbox = [];
    this.inq = {};
    this.seenq = {};
    this.sums = new Map();
    this.st = {};
    this.synced = -1;
    this.snap = null;
    this.blob = null;
    this.halt = false;
    this.paused = null;
    this.elect = 0;
    this.gone = {};
    this.speed = 1.5;
    this.pace = 0;
    this.hush = false;
    this.cool = {};
  }

  get playing() {
    return !!this.w;
  }

  seat(i = this.slot) {
    return this.lob?.seats[i - 1];
  }

  here(p) {
    return this.link.peers().includes(p);
  }

  every(k, s) {
    if (this.now - (this.t[k] ?? -1e9) < s) {
      return false;
    }
    this.t[k] = this.now;
    return true;
  }

  send(m, low) {
    this.link.send(m, low);
  }

  // ------------------------------------------------------------ the room before the battle
  changed() {
    this.t.lob = -1e9;
    this.on.room?.(this);
  }

  hail() {
    this.send({
      t: 'hi',
      n: this.who.name,
      key: this.who.key,
      f: this.who.faction,
      m: this.who.team,
      r: !!this.who.ready,
    });
  }

  me(o) {
    Object.assign(this.who, o);
    if (this.host) {
      const s = this.lob.seats.find((s) => s.g === this.tag);
      s.f = pick(FACTIONS, this.who.faction, s.f);
      s.m = int(this.who.team, 1, SEATS, s.m);
      this.changed();
    } else {
      this.hail();
    }
  }

  set(o) {
    // host only: map, start, speed, seed
    if (!this.host || this.lob.cfg) {
      return;
    }
    const l = this.lob;
    l.map = pick(MAPS, o.map, l.map);
    if (STARTS.includes(o.start)) {
      l.start = o.start;
    }
    if (SPEEDS.includes(+o.speed)) {
      l.speed = +o.speed;
    }
    l.seed = int(o.seed, 1, 99999, l.seed);
    this.changed();
  }

  free() {
    for (let m = 1; m <= SEATS; m++) {
      if (!this.lob.seats.some((s) => s.m === m)) {
        return m;
      }
    }
    return 1;
  }

  computer() {
    const l = this.lob;
    const F = Object.keys(FACTIONS);
    if (!this.host || l.cfg || l.seats.length >= SEATS) {
      return;
    }
    l.seats.push({
      k: 'c',
      f:
        F.filter((f) => !l.seats.some((s) => s.f === f))[
          (Math.random() * (F.length - l.seats.length)) | 0
        ] || F[0],
      m: this.free(),
      d: 'easy',
      r: true,
    });
    this.changed();
  }

  edit(i, o) {
    const s = this.lob.seats[i];
    if (!this.host || this.lob.cfg || s?.k !== 'c') {
      return;
    }
    s.f = pick(FACTIONS, o.faction, s.f);
    s.m = int(+o.team, 1, SEATS, s.m);
    s.d = pick(DIFFICULTY, o.level, s.d);
    this.changed();
  }

  remove(i) {
    const s = this.lob.seats[i];
    if (!this.host || this.lob.cfg || !s || s.g === this.tag) {
      return;
    }
    if (s.k === 'h') {
      this.lob.out.push(s.g);
    }
    this.lob.seats.splice(i, 1);
    this.changed();
  }

  why() {
    const L = this.lob.seats;
    return L.length < 2
      ? 'Wait for a friend to join, or add a computer player.'
      : new Set(L.map((s) => s.m)).size < 2
        ? 'Everyone is on the same side. Put someone on another one.'
        : L.some((s) => !s.r)
          ? 'Waiting for everyone to be ready.'
          : null;
  }

  start() {
    if (!this.host || this.lob.cfg || this.why()) {
      return;
    }
    this.lob.cfg = setupOf(this.lob);
    this.changed();
    this.open();
  }

  open() {
    // into the battle
    this.fresh();
    this.slot = this.lob.seats.findIndex((s) => s.g === this.tag) + 1;
    if (!this.slot) {
      return;
    }
    this.speed = this.lob.cfg.speed;
    this.seed = this.lob.seed;
    this.w = this.on.begin(this.lob.cfg, this.slot);
    this.born = null;
    this.t.ack = -1e9;
    this.q = Math.max(this.q + 1, Date.now());
  }

  again() {
    // back to the room for another battle
    this.w = null;
    this.fresh();
    this.who.ready = false;
    if (this.host) {
      const l = this.lob;
      l.cfg = null;
      l.n = 0;
      l.seed = (1 + Math.random() * 99998) | 0;
      l.seats = l.seats.filter((s) => s.k === 'c' || this.here(s.p));
      for (const s of l.seats) {
        s.r = s.k === 'c' || s.g === this.tag;
        delete s.ai;
      }
      this.changed();
    } else {
      this.stale = this.lob.cfg?.seed;
      this.hail();
      this.on.room?.(this);
    }
  }

  leave() {
    this.send({ t: 'bye' });
    const l = this.link;
    setTimeout(() => l.close(), 250);
    this.w = null;
    this.dead = true;
  }

  // ------------------------------------------------------------ messages
  hear(from, m) {
    if (this.dead || !m || typeof m !== 'object') {
      return;
    }
    const l = this.lob;
    const si = l ? l.seats.findIndex((s) => s.k === 'h' && s.p === from) : -1;
    const slot = si + 1;
    if (m.t === 'lob') {
      return this.heed(from, m);
    }
    if (!l) {
      return;
    }
    if (m.t === 'N' && (this.host || from === l.h)) {
      const a = int(m.a, 0, 1e9, 0);
      const b = Math.min(int(m.b, 0, 1e9, 0), this.top);
      if (this.host && slot && (a < this.base || this.top - a > FAR)) {
        return this.resync(slot);
      }
      let L = [];
      let n = 0;
      for (let i = Math.max(a, this.base); i < b; i++) {
        const t = this.log.get(i);
        const s = JSON.stringify(t).length;
        if (n + s > CHUNK && L.length) {
          this.send({ t: 'L', c: L });
          L = [];
          n = 0;
        }
        L.push(t);
        n += s;
      }
      if (L.length) {
        this.send({ t: 'L', c: L });
      }
      return;
    }
    if (m.t === 'L' && Array.isArray(m.c) && (from === l.h || this.elect)) {
      for (const t of m.c) {
        this.take(t);
      }
      return;
    }
    if (this.host) {
      if (m.t === 'hi') {
        return this.greet(from, m);
      }
      if (!slot) {
        return;
      }
      if (m.t === 'bye') {
        this.absent(slot, -1e9);
        return;
      }
      if (m.t === 'C' && Array.isArray(m.c) && l.cfg) {
        for (const c of m.c) {
          if (
            Array.isArray(c) &&
            Number.isSafeInteger(c[0]) &&
            typeof c[1] === 'string' &&
            c[0] > (this.inq[slot] || 0) &&
            this.inbox.length < 400
          ) {
            this.inq[slot] = c[0];
            this.accept(slot, c);
          }
        }
        return;
      }
      if (m.t === 'A') {
        const s = (this.st[slot] = {
          at: int(m.at, 0, 1e9, 0),
          top: int(m.top, 0, 1e9, 0),
          t: this.now,
        });
        if (this.elect && s.top > this.top) {
          this.send({ t: 'N', a: this.top, b: s.top });
        }
        if (
          Array.isArray(m.h) &&
          m.h[0] > this.synced &&
          this.sums.has(m.h[0]) &&
          this.sums.get(m.h[0]) !== m.h[1]
        ) {
          this.drift = (this.drift || 0) + 1;
          this.resync(slot);
        }
        return;
      }
      if (m.t === 'SN' && this.blob && m.n === this.blob.n) {
        return this.ship(
          Array.isArray(m.miss) ? m.miss.filter((i) => Number.isInteger(i)).slice(0, 60) : null,
        );
      }
      return;
    }
    if (from !== l.h) {
      return;
    }
    if (m.t === 'T') {
      this.take(m);
    } else if (m.t === 'S') {
      this.piece(m);
    }
  }

  accept(slot, c) {
    if (c[1] === 'speed' && (this.seat(slot).p !== this.lob.h || !SPEEDS.includes(c[2]))) {
      return;
    }
    if (JSON.stringify(c).length > 3000) {
      return;
    }
    this.inbox.push([slot, ...c]);
  }

  greet(from, m) {
    // host: someone is at the door, or back
    const l = this.lob;
    const g = tagOf(m.key);
    const i = l.seats.findIndex((s) => s.g === g);
    let s = l.seats[i];
    if (l.out.includes(g)) {
      return this.changed();
    }
    if (s) {
      if (s.p !== from) {
        if (this.here(s.p) && s.p !== this.link.id) {
          return;
        }
        s.p = from;
        delete this.st[i + 1];
      }
      if (l.cfg) {
        this.present(i + 1);
        this.t.lob = Math.min(this.t.lob, this.now - 1.6);
        return;
      }
    } else {
      if (l.cfg || l.seats.length >= SEATS) {
        return this.changed();
      }
      l.seats.push(
        (s = {
          k: 'h',
          p: from,
          g,
          n: clean(m.n) || 'Player ' + (l.seats.length + 1),
          f: 'iron',
          m: this.free(),
          r: false,
        }),
      );
      this.on.note?.(`${s.n} has joined.`);
    }
    const was = JSON.stringify(s);
    s.n = clean(m.n) || s.n;
    s.f = pick(FACTIONS, m.f, s.f);
    s.m = int(m.m, 1, SEATS, s.m);
    s.r = !!m.r;
    if (was !== JSON.stringify(s) || !s.told) {
      s.told = 1;
      this.changed();
    }
  }

  heed(from, m) {
    // the host's word on the room
    const l = this.lob;
    if (
      m.h !== from ||
      !Array.isArray(m.seats) ||
      m.seats.length > SEATS ||
      !Number.isInteger(m.e)
    ) {
      return;
    }
    if (l && from === l.h) {
      if (m.e < l.e) {
        return;
      }
    } else if (l) {
      // someone else claims to host: only a player of this battle may, and the later claim stands
      const g = m.seats.find((s) => s?.p === from)?.g;
      const mine = l.seats.some((s) => s.g === this.tag);
      if (
        mine
          ? !(
              l.seats.some((s) => s.k === 'h' && s.g === g) &&
              (m.e > l.e || (m.e === l.e && from < l.h))
            )
          : this.here(l.h)
      ) {
        return;
      }
    }
    const moved = l && l.h !== from;
    const seats = m.seats.map((s) => ({
      k: s.k === 'c' ? 'c' : 'h',
      p: String(s.p || ''),
      g: String(s.g || ''),
      n: clean(s.n),
      f: pick(FACTIONS, s.f, 'iron'),
      m: int(s.m, 1, SEATS, 1),
      d: pick(DIFFICULTY, s.d, 'easy'),
      r: !!s.r,
      ai: !!s.ai,
    }));
    const at = seats.findIndex((s) => s.g === this.tag);
    if (this.host) {
      this.host = false;
      this.elect = 0;
      for (const c of this.inbox) {
        if (c[0] === this.slot) {
          this.pend.push(c.slice(1));
        }
      }
      this.pend.sort((a, b) => a[0] - b[0]);
    }
    this.lob = {
      t: 'lob',
      e: m.e,
      h: from,
      map: pick(MAPS, m.map, 'plains'),
      seed: int(m.seed, 1, 99999, 7),
      start: STARTS.includes(m.start) ? m.start : 'standard',
      speed: SPEEDS.includes(m.speed) ? m.speed : 1.5,
      seats,
      out: Array.isArray(m.out) ? m.out.map(String).slice(0, 40) : [],
      cfg: null,
      n: int(m.n, 0, 1e9, 0),
      q: Array.isArray(m.q) ? m.q : [],
    };
    if (m.cfg) {
      this.lob.cfg = setupOf(this.lob);
    }
    this.refused =
      at >= 0
        ? null
        : this.lob.out.includes(this.tag)
          ? 'The host has closed this room to you.'
          : m.cfg
            ? 'This battle has already begun.'
            : seats.length >= SEATS
              ? 'This room is full.'
              : null;
    if (at >= 0 && !this.lob.cfg && !this.who.team) {
      this.who.team = seats[at].m;
    }
    if (moved) {
      if (this.w) {
        this.on.note?.(`${seats.find((s) => s.p === from)?.n || 'Another player'} is hosting now.`);
      }
      this.t.ack = -1e9;
    }
    if (at >= 0 && this.lob.cfg) {
      if (this.w ? this.seed !== this.lob.seed : this.stale !== this.lob.seed) {
        this.open();
      }
      if (this.w) {
        this.max = Math.max(this.max, this.lob.n - 1);
        const q = this.lob.q[this.slot - 1];
        if (q) {
          this.pend = this.pend.filter((c) => c[0] > q);
        }
      }
    } else if (!this.lob.cfg) {
      this.stale = 0;
    }
    this.on.room?.(this);
  }

  // ------------------------------------------------------------ comings and goings
  absent(slot, since = this.now) {
    this.gone[slot] ??= since;
    if (since < 0) {
      this.gone[slot] = since;
    }
  }

  present(slot) {
    const s = this.seat(slot);
    delete this.gone[slot];
    if (s.ai) {
      s.ai = false;
      this.inbox.push([0, 0, 'ai', slot, 0]);
      this.changed();
    }
  }

  watch() {
    // host: who is here
    const l = this.lob;
    for (let i = l.seats.length; i-- > 0;) {
      const s = l.seats[i];
      const slot = i + 1;
      if (s.k !== 'h' || s.g === this.tag) {
        continue;
      }
      if (this.here(s.p)) {
        if (this.gone[slot] > 0) {
          this.present(slot);
        }
        if (!(slot in this.gone)) {
          continue;
        }
      } else {
        this.absent(slot);
      }
      const away = this.now - this.gone[slot];
      if (!l.cfg) {
        if (away > 4) {
          this.on.note?.(`${s.n} has left.`);
          l.seats.splice(i, 1);
          this.gone = {};
          this.changed();
        }
      } else if (away > 20 && !s.ai && this.w && !this.w.players[slot].dead) {
        s.ai = true;
        this.inbox.push([0, 0, 'ai', slot, 1]);
        this.changed();
      }
    }
  }

  heir() {
    // the host has gone: the first player still here takes over
    const l = this.lob;
    if (!this.link.up() || this.here(l.h)) {
      this.lost = 0;
      return;
    }
    this.lost ||= this.now;
    if (this.now - this.lost < 3) {
      return;
    }
    const first = l.seats.find(
      (s) => s.k === 'h' && s.p !== l.h && (s.g === this.tag || this.here(s.p)),
    );
    if (first?.g !== this.tag) {
      if (!first || this.now - this.lost > 12) {
        this.on.wait?.('The host has gone.');
      }
      return;
    }
    this.lost = 0;
    this.host = true;
    l.h = this.link.id;
    l.e++;
    first.p = this.link.id;
    this.inq = { ...this.seenq };
    this.inbox = this.pend.map((c) => [this.slot, ...c]);
    if (this.pend.length) {
      this.inq[this.slot] = this.pend.at(-1)[0];
    }
    this.st = {};
    this.gone = {};
    this.elect = l.cfg && this.w ? this.now : 0;
    this.hush = !!this.paused;
    this.pace = this.speed;
    this.hacc = 0;
    if (this.halt) {
      this.halt = false;
    }
    this.on.note?.('The host has gone. You are hosting now.');
    this.changed();
  }

  // ------------------------------------------------------------ turns
  order(c) {
    // from this player
    c = c.map((v) =>
      typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : (v ?? 0),
    );
    const q = ++this.q;
    const e = [q, ...c];
    if (this.host) {
      this.inq[this.slot] = q;
      this.accept(this.slot, e);
    } else {
      this.pend.push(e);
      this.t.pend = -1e9;
    }
  }

  emit(k) {
    // host: the next turn
    const c = [];
    let n = 0;
    while (this.inbox.length) {
      const o = this.inbox[0];
      const s = JSON.stringify(o).length;
      if (o[2] === 'sync') {
        if (c.length) {
          break;
        }
        c.push(this.inbox.shift());
        k = 0;
        break;
      }
      if (n + s > CHUNK && c.length) {
        break;
      }
      n += s;
      c.push(this.inbox.shift());
      if (o[2] === 'pause') {
        this.hush = true;
      }
      if (o[2] === 'resume') {
        this.hush = false;
      }
      if (o[2] === 'speed') {
        this.pace = o[3];
      }
    }
    const t = { t: 'T', n: this.top, k, s: this.pace || this.speed, c };
    this.take(t);
    this.send(t);
    this.lob.n = this.top;
  }

  take(t) {
    // a turn has come in
    if (
      !t ||
      !Number.isInteger(t.n) ||
      t.n < this.top ||
      t.n > this.top + 20000 ||
      this.log.has(t.n) ||
      !Array.isArray(t.c)
    ) {
      return;
    }
    this.log.set(t.n, {
      t: 'T',
      n: t.n,
      k: t.k === 0 ? 0 : TURN,
      s: SPEEDS.includes(t.s) ? t.s : 1.5,
      c: t.c.filter((c) => Array.isArray(c) && Number.isInteger(c[0]) && typeof c[2] === 'string'),
    });
    this.max = Math.max(this.max, t.n);
    this.sweep();
  }

  sweep() {
    while (this.log.has(this.top)) {
      for (const c of this.log.get(this.top).c) {
        if (c[0]) {
          this.seenq[c[0]] = Math.max(this.seenq[c[0]] || 0, c[1]);
        }
      }
      this.top++;
    }
  }

  apply([pid, q, op, ...a], n) {
    const w = this.w;
    if (pid === this.slot) {
      this.pend = this.pend.filter((c) => c[0] > q);
    }
    const name = w.players[pid]?.name || '';
    if (op === 'pause') {
      if (this.host) {
        this.hush = true;
      }
      this.paused = pid === this.slot ? 'You' : name;
      this.on.state?.(this);
      return;
    }
    if (op === 'resume') {
      if (this.host) {
        this.hush = false;
      }
      if (this.paused) {
        this.on.note?.(pid === this.slot ? 'The battle goes on.' : `${name} ended the pause.`);
      }
      this.paused = null;
      this.on.state?.(this);
      return;
    }
    if (op === 'speed') {
      this.on.note?.(`Game speed ${a[0]}×`);
      return;
    }
    if (op === 'say') {
      const s = clean(a[0], 200);
      if (s) {
        this.on.say?.(pid, s);
      }
      return;
    }
    if (pid === 0) {
      if (op === 'sync') {
        this.synced = n;
        const to = Array.isArray(a[0]) ? a[0] : [];
        if (!this.host && to.includes(this.slot)) {
          this.halt = true;
          this.t.snap = this.now;
          return;
        }
        const s = JSON.stringify(w.save());
        w.reload(JSON.parse(s));
        if (this.host) {
          this.pack(s, n, to);
        }
        return;
      }
      if (op === 'ai' && w.players[a[0]] && !w.players[a[0]].dead) {
        this.on.note?.(
          a[1]
            ? `${w.players[a[0]].name} has gone. A computer is minding the town.`
            : `${w.players[a[0]].name} is back.`,
          !!a[1],
        );
      }
    }
    const r = w.exec(pid, [op, ...a]);
    if (pid === this.slot && typeof r === 'string' && op !== 'smart' && r !== 'Unavailable') {
      w.ev.push({ t: 'refused', p: pid, why: r });
    }
  }

  // ------------------------------------------------------------ putting a player back in step
  resync(slot) {
    if (this.now - (this.cool[slot] ?? -1e9) < 6 || !this.w) {
      return;
    }
    this.cool[slot] = this.now;
    const s = this.inbox.find((c) => c[2] === 'sync');
    if (s) {
      s[3].push(slot);
    } else {
      this.inbox.unshift([0, 0, 'sync', [slot]]);
    }
  }

  async pack(text, n, to) {
    const z = await squeeze(text);
    const d = [];
    for (let i = 0; i < z.length; i += CHUNK) {
      d.push(z.slice(i, i + CHUNK));
    }
    this.blob = { n, to, d };
    this.ship();
  }

  ship(only) {
    const { n, to, d } = this.blob;
    d.forEach((p, i) => {
      if (!only || only.includes(i)) {
        this.send({ t: 'S', n, to, i, z: d.length, d: p }, 1);
      }
    });
  }

  async piece(m) {
    if (
      !Array.isArray(m.to) ||
      !m.to.includes(this.slot) ||
      !this.w ||
      !Number.isInteger(m.n) ||
      m.n < this.pos ||
      !(m.z > 0 && m.z < 400) ||
      !(m.i >= 0 && m.i < m.z) ||
      typeof m.d !== 'string'
    ) {
      return;
    }
    if (!this.snap || this.snap.n < m.n) {
      this.snap = { n: m.n, d: Array(m.z).fill(null), got: 0 };
    }
    const s = this.snap;
    if (s.n !== m.n || s.d[m.i] !== null || s.d.length !== m.z) {
      return;
    }
    s.d[m.i] = m.d;
    this.t.snap = this.now;
    if (++s.got < m.z) {
      return;
    }
    const v = JSON.parse(await unsqueeze(s.d.join('')));
    if (this.snap !== s || !this.w || this.host) {
      return;
    }
    this.snap = null;
    this.w.reload(v);
    this.pos = s.n + 1;
    this.top = Math.max(this.top, this.pos);
    this.left = 0;
    this.acc = 0;
    this.halt = false;
    this.synced = s.n;
    this.sums.clear();
    for (const k of this.log.keys()) {
      if (k < this.pos) {
        this.log.delete(k);
      }
    }
    this.base = this.pos;
    this.sweep();
    this.resynced = (this.resynced || 0) + 1;
    this.on.state?.(this);
  }

  // ------------------------------------------------------------ the clock; now is in seconds
  tick(now, budget = 14) {
    if (this.dead) {
      return;
    }
    const dt = Math.min(1, Math.max(0, now - (this.last ?? now)));
    this.last = this.now = now;
    const l = this.lob;
    if (this.link.id !== this.was) {
      if (this.was && l) {
        const s = l.seats.find((s) => s.g === this.tag);
        if (this.host && s) {
          s.p = l.h = this.link.id;
          l.e++;
          this.changed();
        }
        this.t.hi = -1e9;
      }
      this.was = this.link.id;
    }
    if (!l || (!this.host && (!this.w || this.seat()?.p !== this.link.id))) {
      if (this.every('hi', 1.2)) {
        this.hail();
      }
    }
    if (!l) {
      return;
    }
    if (!this.host) {
      this.heir();
    }
    if (this.host) {
      this.watch();
      if (this.every('lob', this.w ? 2 : 1.5)) {
        l.q = l.seats.map((_, i) => this.inq[i + 1] || 0);
        this.send(l);
      }
    }
    if (!this.w) {
      return;
    }
    const w = this.w;
    const up = this.link.up();
    let wait = up ? null : 'Connection lost. Trying to reach the others…';
    if (this.host) {
      if (
        this.elect &&
        now - this.elect > 1.5 &&
        (now - this.elect > 5 || Object.values(this.st).every((s) => s.top <= this.top))
      ) {
        this.elect = 0;
      }
      let slow = null;
      this.born ??= now;
      l.seats.forEach((s, i) => {
        if (s.k !== 'h' || s.g === this.tag || !this.here(s.p) || i + 1 in this.gone) {
          return;
        }
        const a = this.st[i + 1];
        if (a ? now - a.t < 4 && this.pos - a.at > 60 : now - this.born < 25) {
          slow = s.n;
        }
      });
      if (up && !this.elect && !w.over) {
        if (this.hush) {
          if (this.inbox.length) {
            this.emit(0);
          }
        } else if (slow) {
          wait = `Waiting for ${slow}…`;
          this.hacc = 0;
          if (this.inbox[0]?.[2] === 'sync') {
            this.emit(0);
          }
        } else {
          this.hacc += dt * (this.pace || this.speed);
          while (this.hacc >= TURN * DT) {
            this.hacc -= TURN * DT;
            this.emit(TURN);
          }
        }
      }
    } else {
      if (this.pend.length && this.every('pend', 0.4)) {
        const L = [];
        let n = 0;
        for (const c of this.pend) {
          n += JSON.stringify(c).length;
          if (n > CHUNK && L.length) {
            break;
          }
          L.push(c);
        }
        this.send({ t: 'C', c: L });
      }
      if (this.max >= this.top && this.every('need', 0.3)) {
        this.send({ t: 'N', a: this.top, b: Math.min(this.max + 1, this.top + 200) });
      }
      if ((this.halt || this.snap) && now - this.t.snap > 1.5) {
        this.t.snap = now;
        this.send({
          t: 'SN',
          n: this.snap?.n ?? this.pos,
          miss: this.snap
            ? this.snap.d.flatMap((d, i) => (d === null ? [i] : [])).slice(0, 60)
            : null,
        });
      }
      if (this.every('ack', 1)) {
        const h = [...this.sums.entries()].at(-1);
        this.send({ t: 'A', at: this.pos, top: this.top, h });
      }
    }
    this.play(dt, budget);
    if (!this.host && (this.halt || this.max - this.pos > 40)) {
      wait ||= 'Catching up with the battle…';
    }
    if (wait !== this.waits) {
      this.waits = wait;
      this.on.wait?.(wait);
    }
  }

  play(dt, budget) {
    if (this.halt) {
      this.acc = 0;
      return;
    }
    const w = this.w;
    const ready = this.left + (this.top - this.pos) * TURN;
    const over = this.host ? 0 : ready - 7;
    this.acc +=
      dt *
      this.speed *
      (this.host ? 1 : over > 0 ? 1 + Math.min(40, over * 0.08) : ready < 3 ? 0.9 : 1);
    const t0 = performance.now();
    for (;;) {
      if (!this.left) {
        if (this.pos >= this.top) {
          this.acc = Math.min(this.acc, DT);
          break;
        }
        const t = this.log.get(this.pos);
        if (this.acc < DT && t.k) {
          break;
        }
        this.speed = t.s;
        const n = this.pos;
        for (const c of t.c) {
          this.apply(c, n);
        }
        if (this.halt || !this.w) {
          return;
        }
        this.left = t.k;
        if (!t.k) {
          this.done();
          continue;
        }
      }
      if (this.acc < DT) {
        break;
      }
      w.step();
      this.acc -= DT;
      if (!--this.left) {
        this.done();
      }
      if (performance.now() - t0 > (over > 60 ? budget * 2.5 : budget)) {
        this.acc = Math.min(this.acc, DT * 2);
        break;
      }
    }
  }

  done() {
    this.pos++;
    if (this.pos % 16 === 0) {
      this.sums.set(this.pos, this.w.sum());
      if (this.sums.size > 80) {
        this.sums.delete(this.sums.keys().next().value);
      }
    }
    if (this.pos - this.base > KEEP + 500) {
      for (let i = this.base; i < this.pos - KEEP; i++) {
        this.log.delete(i);
      }
      this.base = this.pos - KEEP;
    }
  }

  get alpha() {
    return this.paused || this.halt ? 1 : Math.min(1, this.acc / DT);
  }
}
