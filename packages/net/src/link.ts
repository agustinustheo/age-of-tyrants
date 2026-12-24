// The two ways players reach each other: the relay in dev/relay.mjs when the game runs from its own server, or the
// room that claude.ai gives a published page. Both look the same to js/match.js: { id, peers(), up(), send(), hear }.
// A hub finds a way in, lists the open rooms, and enters one by its code.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(5)), (v) => LETTERS[v % LETTERS.length]).join(
    '',
  );
export const isCode = (s) => /^[a-z0-9]{4,12}$/.test(s);
const size = (s) => new TextEncoder().encode(JSON.stringify(s)).length;

// ---- the game's own server
class SocketLink {
  constructor(code) {
    this.code = code;
    this.id = null;
    this.P = [];
    this.urls = [];
    this.dead = false;
    this.hear = null;
    this.wake = null;
    this.join();
  }

  join() {
    const w = (this.w = new WebSocket(
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play?room=${this.code}`,
    ));
    w.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.i) {
        this.id = m.i;
        this.urls = m.u || [];
        if (this.said) {
          this.advertise(this.said);
        }
        this.wake?.(true);
      }
      if (m.p) {
        this.P = m.p;
      }
      if (m.f) {
        this.hear?.(m.f, m.d);
      }
    };
    w.onclose = () => {
      if (this.dead || w !== this.w) {
        return;
      }
      this.P = [];
      if (!this.id) {
        this.dead = true;
        this.wake?.(false);
        return;
      }
      setTimeout(() => this.dead || this.join(), 900);
    }; // keep trying: the seat is held
  }

  up() {
    return this.w.readyState === 1 && this.P.includes(this.id);
  }

  peers() {
    return this.P;
  }

  send(d) {
    if (this.w.readyState === 1) {
      this.w.send(JSON.stringify({ d }));
    }
  }

  advertise(ad) {
    this.said = ad;
    if (this.w.readyState === 1) {
      this.w.send(JSON.stringify({ ad }));
    }
  }

  pump() {}

  close() {
    this.dead = true;
    this.w.close();
  }
}

const sockets = () =>
  new Promise((done) => {
    if (!/^https?:$/.test(location.protocol)) {
      return done(null);
    }
    let w;
    let hub = {
      kind: 'server',
      games: [],
      onGames: null,
      pump() {},
      async enter(code) {
        const l = new SocketLink(code);
        return (await new Promise((r) => {
          l.wake = r;
        }))
          ? l
          : null;
      },
    };
    const listen = () => {
      w = new WebSocket(
        `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play?list=1`,
      );
      w.onmessage = (e) => {
        try {
          hub.games = JSON.parse(e.data).rooms || [];
        } catch {
          return;
        }
        done(hub);
        hub.onGames?.();
      };
      w.onclose = () => {
        done(null);
        if (hub.live) {
          setTimeout(listen, 3000);
        }
      };
      w.onopen = () => {
        hub.live = true;
      };
    };
    try {
      listen();
    } catch {
      done(null);
    }
    setTimeout(() => done(null), 6000);
  });

// ---- claude.ai. Anyone in a room may keep an object of their own up to date there, whereas only some may send events,
// so messages travel as a short numbered list in that object, and each stays long enough for everyone to have seen it.
class RoomLink {
  constructor(r, hub) {
    this.r = r;
    this.hub = hub;
    this.hear = null;
    this.out = [];
    this.low = [];
    this.win = [];
    this.n = 0;
    this.seen = new Map();
    this.was = new Map();
    this.urls = [];
    this.dead = false;
    this.off = r.onPeers(
      () => this.read(),
      () => {
        this.lost = true;
      },
    );
  }

  get id() {
    return this.r.peers().find((p) => p.sameTab)?.peer || null;
  }

  up() {
    return !this.lost && this.r.connected();
  }

  peers() {
    return this.r.peers().map((p) => p.peer);
  }

  send(m, low) {
    (low ? this.low : this.out).push(JSON.stringify(m));
    if (this.out.length > 200) {
      this.out.shift();
    }
  }

  read() {
    for (const p of this.r.peers()) {
      if (p.sameTab || this.was.get(p.peer) === p.presence) {
        continue;
      }
      this.was.set(p.peer, p.presence);
      const o = p.presence?.o;
      if (!Array.isArray(o)) {
        continue;
      }
      let s = this.seen.get(p.peer) || 0;
      for (const e of o) {
        if (Array.isArray(e) && e[0] > s && typeof e[1] === 'string') {
          s = e[0];
          this.seen.set(p.peer, s);
          let m;
          try {
            m = JSON.parse(e[1]);
          } catch {
            continue;
          }
          this.hear?.(p.peer, m);
        }
      }
    }
  }

  pump(now) {
    if (this.dead) {
      return;
    }
    this.read();
    const W = this.win;
    let moved = false;
    while (W.length && now - W[0].t > 1600) {
      W.shift();
      moved = true;
    }
    for (;;) {
      const q = this.out.length ? this.out : this.low;
      if (!q.length) {
        break;
      }
      const e = [this.n + 1, q[0]];
      const b = size(e) + 1;
      let used = W.reduce((a, w) => a + w.b, 40);
      while (W.length && used + b > 3900 && now - W[0].t > 140) {
        used -= W.shift().b;
        moved = true;
      }
      if (used + b > 3900) {
        if (b > 3800) {
          q.shift();
          continue;
        }
        break;
      }
      this.n++;
      q.shift();
      W.push({ e, b, t: now });
      moved = true;
    }
    if (moved) {
      this.r.presence({ o: W.map((w) => w.e) }).catch(() => {});
    }
  }

  advertise(ad) {
    this.hub.tell(ad && { ...ad, code: this.r.name.slice(2) });
  }

  close() {
    this.dead = true;
    this.hub.tell(null);
    this.off?.();
    this.r.leave().catch(() => {});
    this.hub.links.delete(this);
  }
}

async function rooms() {
  const room = await window.claude?.use?.('room').catch(() => null);
  if (!room) {
    return null;
  }
  for (let i = 0; i < 50 && !room.connected(); i++) {
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!room.connected()) {
    return null;
  }
  const hub = {
    kind: 'room',
    games: [],
    onGames: null,
    links: new Set(),
    pump(now) {
      for (const l of this.links) {
        l.pump(now);
      }
    },
    tell(ad) {
      room.presence({ battle: ad || null }).catch(() => {});
    },
    async enter(code) {
      try {
        const r = await room.join('t-' + code);
        const l = new RoomLink(r, hub);
        for (let i = 0; i < 60 && !l.id; i++) {
          await new Promise((k) => setTimeout(k, 100));
        }
        if (!l.id) {
          l.close();
          return null;
        }
        hub.links.add(l);
        return l;
      } catch {
        return null;
      }
    },
  };
  room.onPeers(({ peers }) => {
    hub.games = peers
      .filter((p) => !p.sameTab && p.presence?.battle && isCode(String(p.presence.battle.code)))
      .map((p) => {
        const b = p.presence.battle;
        return {
          code: String(b.code),
          host: String(b.host || '').slice(0, 24),
          map: String(b.map || ''),
          n: b.n | 0,
        };
      })
      .slice(0, 40);
    hub.onGames?.();
  });
  return hub;
}

let found = null;

export const findHub = () =>
  (found ||= (window.claude?.use ? rooms().then((h) => h || sockets()) : sockets()).then((h) => {
    if (!h) {
      found = null;
    }
    return h;
  }));
