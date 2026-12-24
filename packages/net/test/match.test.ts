// Network battles without a network: several players in one process, with delay, lost messages and people dropping out.
// node test/match.mjs
import { Match, squeeze, unsqueeze } from '../js/match.js';
import { World } from '../js/sim.js';
import { FACTIONS } from '../js/data.js';

let bad = 0;
const ok = (n, c, x = '') => {
  if (!c) {
    bad++;
  }
  console.log(c ? 'ok  ' : 'BAD ', n, x);
};

class Air {
  // everyone's messages, delayed and sometimes lost
  constructor(lag, loss) {
    Object.assign(this, { lag, loss, L: [], Q: [], now: 0, sent: 0, bytes: 0, most: 0 });
    let s = 9;
    this.R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  }

  link(id) {
    const A = this;
    const k = {
      id,
      on: true,
      peers: () => (k.on ? A.L.filter((l) => l.on).map((l) => l.id) : []),
      up: () => k.on,
      close() {
        k.on = false;
      },
      send(m) {
        const s = JSON.stringify(m);
        A.sent++;
        A.bytes += s.length;
        A.most = Math.max(A.most, s.length);
        if (!k.on) {
          return;
        }
        for (const o of A.L) {
          if (o !== k && o.on && A.R() >= A.loss) {
            A.Q.push([A.now + A.lag * (0.6 + A.R() * 0.8), o, id, s]);
          }
        }
      },
    };
    A.L.push(k);
    return k;
  }

  run(now) {
    this.now = now;
    const due = this.Q.filter((q) => q[0] <= now).sort((a, b) => a[0] - b[0]);
    this.Q = this.Q.filter((q) => q[0] > now);
    for (const [, o, id, s] of due) {
      if (o.on) {
        o.hear(id, JSON.parse(s));
      }
    }
  }
}

const table = (lag, loss) => {
  const A = new Air(lag, loss);
  const P = [];
  let now = 0;
  let n = 0;
  const seat = (name, key, host, faction = 'iron') => {
    const notes = [];
    const says = [];
    const p = { notes, says, name, key };
    p.m = new Match(
      (p.link = A.link('p' + ++n)),
      { name, key, faction },
      {
        begin: (cfg, slot) => {
          p.w = new World(cfg);
          p.w.ev.length = 0;
          return p.w;
        },
        note: (t) => notes.push(t),
        say: (i, t) => says.push(i + ':' + t),
        wait: (t) => {
          p.wait = t;
        },
      },
      host,
    );
    P.push(p);
    return p;
  };
  const go = async (s, f) => {
    for (let i = 0; i < s * 20; i++) {
      now += 0.05;
      A.run(now);
      for (const p of P) {
        if (p.link.on || !p.closed) {
          if (!p.asleep) {
            p.m.tick(now, 1e9);
          }
          if (p.w) {
            p.w.ev.length = 0;
          }
        }
      }
      await new Promise((r) => setImmediate(r));
      if (f && f()) {
        return true;
      }
    }
    return false;
  };
  return { A, P, seat, go };
};

// every checksum two players both hold must agree; returns how many were compared
const same = (a, b) => {
  let n = 0;
  let d = 0;
  for (const [k, v] of a.m.sums) {
    if (b.m.sums.has(k)) {
      n++;
      if (b.m.sums.get(k) !== v) {
        d++;
      }
    }
  }
  return [n, d];
};

const agree = (L) => {
  let n = 0;
  for (const p of L) {
    for (const q of L) {
      if (p !== q) {
        const [a, d] = same(p, q);
        if (d) {
          return 0;
        }
        n += a;
      }
    }
  }
  return n;
};

const mine = (p, t) =>
  p.w.units.filter((u) => u.owner === p.m.slot && (!t || u.type === t)).map((u) => u.id);
const tc = (p) => p.w.blds.find((b) => b.owner === p.m.slot && b.type === 'tc');

// someone at the keyboard: gathers, trains, builds, marches about
const busy = (p, R) => {
  const w = p.w;
  const m = p.m;
  const T = tc(p);
  if (!T || w.players[m.slot].dead) {
    return;
  }
  const k = (R() * 8) | 0;
  const V = mine(p, 'villager');
  const pickR = w.ress.filter(
    (r) =>
      ['tree', 'berry', 'gold', 'stone'].includes(r.type) && Math.hypot(r.x - T.x, r.z - T.z) < 16,
  );
  const r = pickR[(R() * pickR.length) | 0];
  if (k < 3) {
    m.order(['train', [T.id], 'villager', 1]);
  } else if (k < 5 && r) {
    m.order(['smart', V.filter(() => R() < 0.3), r.x, r.z, r.id, 'line', false]);
  } else if (k === 5) {
    for (let i = 0; i < 20; i++) {
      const x = Math.round(T.x + (R() - 0.5) * 18);
      const z = Math.round(T.z + (R() - 0.5) * 18);
      if (w.canPlace('house', x, z, 0, m.slot)) {
        m.order(['place', 'house', 0, [x, z], V.slice(0, 2), false]);
        break;
      }
    }
  } else if (k === 6) {
    m.order([
      'move',
      mine(p, 'flanker'),
      T.x + (R() - 0.5) * 40,
      T.z + (R() - 0.5) * 40,
      'amove',
      'line',
      false,
    ]);
  } else {
    m.order(['rally', [T.id], T.x + R() * 9, T.z + R() * 9, 0]);
  }
};

{
  const s = JSON.stringify({ a: 'Zoë, 你好', n: [...Array(5000).keys()] });
  ok('a saved state packs and unpacks', (await unsqueeze(await squeeze(s))) === s);
}
{
  // a room, then ten minutes of play over a poor connection
  const { A, P, seat, go } = table(0.12, 0.06);
  const a = seat('Ana', 'ka', { map: 'river', seed: 42, speed: 1.5 }, 'iron');
  const b = seat('Bo <b>', 'kb', null, 'jade');
  await go(3);
  const c = seat('Cy', 'kc', null, 'sapphire');
  await go(6);
  ok(
    'friends appear in the room',
    P.every((p) => p.m.lob?.seats.length === 3),
    P.map((p) => p.m.lob?.seats.length).join(),
  );
  ok(
    'everyone keeps the faction they picked',
    a.m.lob.seats.map((s) => s.f).join() === 'iron,jade,sapphire',
    a.m.lob.seats.map((s) => s.f).join(),
  );
  ok('cannot start before everyone is ready', !!a.m.why());
  a.m.computer();
  b.m.me({ ready: true });
  c.m.me({ ready: true, team: 2 });
  b.m.me({ team: 2 });
  await go(4);
  ok(
    'sides, computer player and ready marks reach the host',
    a.m.lob.seats.map((s) => s.m + s.k).join() === '1h,2h,2h,3c' ||
      (a.m.lob.seats.length === 4 && a.m.lob.seats[1].m === 2),
    a.m.lob.seats.map((s) => s.m + s.k + (s.r ? '+' : '-')).join(),
  );
  ok('the host may start', !a.m.why(), a.m.why() || '');
  a.m.start();
  await go(5);
  ok(
    'the battle opens for everyone, each with their own seat',
    P.every((p) => p.w) && P.map((p) => p.m.slot).join() === '1,2,3',
    P.map((p) => p.m.slot).join(),
  );
  const late = seat('Dee', 'kd', null);
  await go(3);
  ok(
    'latecomers are told it has begun',
    /already begun/.test(late.m.refused || ''),
    late.m.refused,
  );
  late.link.close();
  late.closed = 1;
  late.m.dead = 1;
  P.pop();
  let s = 5;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const sent = A.sent;
  const by = A.bytes;
  for (let i = 0; i < 600; i++) {
    for (const p of P) {
      if (R() < 0.6) {
        busy(p, R);
      }
    }
    await go(1);
    if (i % 200 === 199) {
      ok(
        `in step after ${i + 1} s`,
        agree(P) > 20 && !a.m.drift,
        `${agree(P)} sums compared, tick ${P.map((p) => p.w.tick).join()}`,
      );
    }
  }
  ok(
    'orders took effect',
    P.every((p) => mine(p, 'villager').length > 6),
    P.map((p) => mine(p, 'villager').length + ' villagers').join(),
  );
  ok(
    'nobody is far behind',
    P.every((p) => a.w.tick - p.w.tick < 30),
    P.map((p) => a.w.tick - p.w.tick).join(),
  );
  ok(
    'messages stay small and few',
    A.most < 3900 && (A.sent - sent) / 600 < 45,
    `largest ${A.most} bytes, ${((A.sent - sent) / 600).toFixed(1)}/s and ${((A.bytes - by) / 600 / 1024).toFixed(1)} KB/s for all three together`,
  );
  {
    const before = b.w.units.find((u) => u.owner === 1).id;
    const hp = b.w.units.length;
    b.m.order(['destroy', [before]]);
    b.m.order(['smart', [before], 1, 1, 0]);
    b.m.order(['train', 'x', '__proto__', 1e9]);
    b.m.order(['place', 'constructor', 0, [1, 1]]);
    b.m.order(['speed', 3]);
    b.m.order([{}, null]);
    await go(3);
    ok("nobody can order another's units about", a.w.get(before) && a.w.units.length >= hp - 1);
    ok('only the host sets the speed', a.m.speed === 1.5);
  }
  b.m.order(['pause']);
  await go(2);
  const t0 = P.map((p) => p.w.tick);
  b.m.order(['say', 'one moment\u202e <i>']);
  await go(3);
  ok(
    'a pause holds everyone',
    P.every((p, i) => p.w.tick === t0[i]) && new Set(t0).size === 1,
    t0.join(),
  );
  ok(
    'talk passes during a pause',
    P.every((p) => p.says.join() === '2:one moment <i>'),
    c.says.join(),
  );
  a.m.order(['resume']);
  await go(2);
  ok(
    'and the battle goes on',
    P.every((p, i) => p.w.tick > t0[i]),
  );
  a.m.order(['speed', 3]);
  await go(4);
  const t1 = c.w.tick;
  await go(4);
  ok(
    'the host sets the speed for all',
    c.w.tick - t1 > 200,
    (c.w.tick - t1) / 4 + ' ticks a second',
  );
  {
    b.w.players[2].res.f += 77;
    await go(8);
    ok(
      'someone who drifts is noticed and put back in step',
      a.m.drift >= 1 &&
        b.m.resynced === 1 &&
        agree(P) > 0 &&
        b.w.players[2].res.f === a.w.players[2].res.f,
      `resynced ${b.m.resynced}`,
    );
    await go(10);
    ok('one repair is enough', b.m.resynced === 1);
  }
  {
    b.link.on = false;
    await go(12);
    ok('the battle goes on without them', !b.wait || /Connection lost/.test(b.wait), b.wait);
    await go(14);
    ok(
      'a computer minds the town',
      a.w.players[2].aiLevel === 'normal' && agree([a, c]) > 0,
      a.notes.at(-1),
    );
    b.link.on = true;
    b.link.id = 'p99';
    await go(14);
    ok(
      'they return with a new connection and catch up',
      !a.w.players[2].aiLevel && agree(P) > 0 && a.w.tick - b.w.tick < 60,
      `${a.w.tick - b.w.tick} ticks behind, resynced ${b.m.resynced}`,
    );
    const v = mine(b, 'villager')[0];
    b.m.order(['destroy', [v]]);
    await go(2);
    ok('and command again', v && P.every((p) => !p.w.get(v)));
  }
  {
    b.link.close();
    b.closed = 1;
    b.m.dead = 1;
    await go(3);
    P.splice(P.indexOf(b), 1);
    const b2 = seat('Bo', 'kb', null);
    await go(16);
    ok(
      'a reloaded page finds its seat and the battle',
      b2.m.slot === 2 && b2.w && agree(P) > 0 && a.w.tick - b2.w.tick < 60,
      `slot ${b2.m.slot}, ${b2.w ? a.w.tick - b2.w.tick : '-'} ticks behind`,
    );
    const t = b2.w.tick;
    a.link.close();
    a.closed = 1;
    a.m.dead = 1;
    P.splice(P.indexOf(a), 1);
    b2.m.order(['say', 'hello?']);
    await go(9);
    ok(
      'when the host goes the next player takes over',
      b2.m.host && !c.m.host && b2.w.tick > t + 60 && agree(P) > 0,
      `${b2.w.tick - t} ticks on; ${b2.notes.at(-1)}`,
    );
    ok('nothing said meanwhile is lost', c.says.at(-1) === '2:hello?');
    await go(18);
    ok(
      "a computer minds the old host's town",
      b2.w.players[1].aiLevel === 'normal' && c.w.players[1].aiLevel === 'normal',
    );
    c.m.order(['resign']);
    await go(3);
    ok('a player may resign', b2.w.players[3].dead && c.w.players[3].dead && agree(P) > 0);
    for (let i = 0; i < 60; i++) {
      busy(b2, R);
      await go(1);
    }
    ok('still in step', agree(P) > 10 && !b2.m.drift);
  }
}
{
  // the winner is the same for everyone, then back to the room
  const { P, seat, go } = table(0.05, 0);
  const a = seat('Ana', 'ka', { map: 'plains', seed: 3, speed: 3 });
  const b = seat('Bo', 'kb', null);
  await go(3);
  b.m.me({ ready: true });
  await go(2);
  a.m.start();
  await go(4);
  b.m.order(['resign']);
  await go(4);
  ok(
    'both see the same winner',
    a.w.over && b.w.over && a.w.over.team === b.w.over.team,
    JSON.stringify(a.w.over),
  );
  a.m.again();
  await go(2);
  b.m.again();
  await go(3);
  ok(
    'back in the room together',
    a.m.lob.seats.length === 2 &&
      !a.m.lob.cfg &&
      !b.m.lob.cfg &&
      !b.w === false &&
      a.m.why() !== null,
    a.m.why(),
  );
  b.m.me({ ready: true });
  await go(2);
  a.m.start();
  await go(4);
  ok(
    'and into a second battle',
    a.m.w && b.m.w && a.w.tick > 50 && b.w.tick > 50 && agree(P) > 0,
    `${a.w.tick}, ${b.w.tick}`,
  );
}
console.log(bad ? bad + ' FAILED' : 'all passed');
process.exit(bad ? 1 : 0);
