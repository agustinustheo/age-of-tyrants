// Mechanics that the AI games do not always reach. node test/features.mjs
import { World } from '../js/sim.js';
import { UNITS, FACTIONS } from '../js/data.js';

let bad = 0;
const ok = (n, c, x = '') => {
  if (!c) {
    bad++;
  }
  console.log(c ? 'ok  ' : 'BAD ', n, x);
};

const run = (w, s, f) => {
  for (let i = 0; i < s * 20; i++) {
    w.step();
    w.ev.length = 0;
    if (f && f()) {
      return true;
    }
  }
  return false;
};

const mk = (map, seed = 5, fs = ['iron', 'sapphire']) => {
  const w = new World({
    map,
    size: 88,
    seed,
    start: 'tyrant',
    players: fs.map((f) => ({ name: f, faction: f, color: '#fff', ai: null })),
  });
  w.players[1].vis.fill(1);
  w.players[1].exp.fill(1);
  return w;
};

const ids = (L) => L.map((u) => u.id);
{
  // ferry: board, cross, land on the enemy island
  const w = mk('isles');
  const a = w.map.starts[0];
  const b = w.map.starts[1];
  const sea = w.nav.nearest(a.x, a.z, 1, 0, -1, 40);
  const T = w.addUnit('transport', 1, ...sea);
  const shore = w.nav.nearest(sea[0], sea[1], 0, 0, -1, 20);
  const M = [0, 1, 2, 3].map((i) => w.addUnit('militia', 1, shore[0] + i * 0.1, shore[1]));
  w.hash();
  w.smart(1, ids(M), T.x, T.z, T.id);
  ok(
    'troops board a transport',
    run(w, 30, () => w.cargo(T).length === 4),
    w.cargo(T).length,
  );
  w.smart(1, [T.id], b.x, b.z + 4, 0);
  const landed = run(w, 120, () => M.every((m) => !m.inside));
  const near = M.map((m) => Math.hypot(m.x - b.x, m.z - b.z) | 0);
  ok('transport lands them on the other island', landed && near.every((d) => d < 26), near.join());
  const f = w.addUnit('skylancer', 1, a.x, a.z + 5);
  w.moveGroup([f], b.x, b.z + 5, 'move');
  ok(
    'flyers cross the sea',
    run(w, 60, () => Math.hypot(f.x - b.x, f.z - b.z) < 7),
  );
  const r = w.addUnit('marshRanger', 1, ...shore);
  w.moveGroup([r], sea[0], sea[1], 'move');
  ok(
    'crocodile riders swim',
    run(w, 25, () => Math.hypot(r.x - sea[0], r.z - sea[1]) < 1.5),
  );
  const m2 = w.addUnit('militia', 1, ...shore);
  w.moveGroup([m2], b.x, b.z + 5, 'move');
  run(w, 25);
  ok('infantry cannot walk on water', Math.hypot(m2.x - b.x, m2.z - b.z) > 15);
}
{
  const w = mk('plains', 8);
  const a = w.map.starts[0];
  const S = w.addUnit('shaman', 1, a.x + 5, a.z + 5);
  const h = w.addUnit('militia', 1, a.x + 6, a.z + 6);
  h.hp = 10;
  w.hash();
  w.smart(1, [S.id], h.x, h.z, h.id);
  ok(
    'shaman heals',
    run(w, 40, () => h.hp >= h.max),
  );
  const e = w.addUnit('militia', 2, a.x + 9, a.z + 9);
  e.stance = 'passive';
  for (const u of w.units) {
    if (u.owner === 1 && u !== S) {
      u.stance = 'passive';
    }
  }
  h.x = h.px = a.x - 9;
  w.blds.find((b) => b.owner === 1).cd = 1e9;
  w.smart(1, [S.id], e.x, e.z, e.id);
  ok(
    'shaman converts',
    run(w, 60, () => e.owner === 1),
  );
  const sh = w.addBuilding('shrine', 1, (a.x + 6) | 0, (a.z - 9) | 0, true);
  const R = w.addRes('relic', (a.x + 8) | 0, (a.z + 9) | 0, 0);
  w.nav.regions();
  w.smart(1, [S.id], R.x, R.z, R.id);
  ok(
    'shaman lifts a relic',
    run(w, 40, () => S.relic),
  );
  w.smart(1, [S.id], sh.x, sh.z, sh.id);
  ok(
    'relic reaches the shrine',
    run(w, 60, () => sh.relics === 1),
  );
  const g = w.players[1].res.g;
  run(w, 10);
  ok('relic yields gold', w.players[1].res.g > g);
}
{
  const w = mk('plains', 9);
  const dry = (x, z) => {
    for (let b = z - 11; b <= z + 12; b++) {
      for (let a = x - 11; a <= x + 11; a++) {
        if (
          a < 1 ||
          b < 1 ||
          a > 86 ||
          b > 86 ||
          [3, 4].includes(w.map.ter[b * 88 + a]) ||
          w.get(w.occ[b * 88 + a])?.k === 'b'
        ) {
          return false;
        }
      }
    }
    return true;
  };
  let x = 0;
  let z = 0;
  for (let b = 12; b < 76 && !x; b++) {
    for (let a = 12; a < 76; a++) {
      if (dry(a, b)) {
        x = a;
        z = b;
        break;
      }
    }
  }
  for (const r of [...w.ress]) {
    if (Math.abs(r.x - x) < 12 && Math.abs(r.z - z) < 12) {
      w.removeRes(r);
    }
  }
  for (let i = -8; i <= 8; i++) {
    if (Math.abs(i) > 1) {
      w.addBuilding('wall', 1, x + i, z - 5, true);
      w.addBuilding('wall', 1, x + i, z + 5, true);
    }
    if (Math.abs(i) < 5) {
      w.addBuilding('wall', 1, x - 8, z + i, true);
      w.addBuilding('wall', 1, x + 8, z + i, true);
    }
  }
  for (const q of [-1, 0, 1]) {
    w.addBuilding('wall', 1, x + q, z - 5, true);
  }
  w.addBuilding('gate', 1, x - 1, z + 5, true);
  w.nav.regions();
  const mine = w.addUnit('militia', 1, x + 0.5, z + 0.5);
  const foe = w.addUnit('militia', 2, x + 0.5, z + 9);
  foe.stance = mine.stance = 'passive';
  w.hash();
  w.moveGroup([mine], x + 0.5, z + 9, 'move');
  ok(
    'gate opens for its owner',
    run(w, 30, () => mine.z > z + 6.5),
  );
  w.moveGroup([foe], x + 0.5, z + 0.5, 'move');
  run(w, 25);
  ok('gate stops an enemy', foe.z > z + 5.5, foe.z.toFixed(1));
  const fly = w.addUnit('skyback', 2, x + 0.5, z + 9);
  w.moveGroup([fly], x + 0.5, z + 0.5, 'move');
  ok(
    'flyers pass over walls',
    run(w, 12, () => fly.z < z + 2),
  );
  const ram = w.addUnit('breacher', 2, x + 0.5, z + 9);
  const gate = w.blds.find((b) => b.type === 'gate');
  w.smart(2, [ram.id], gate.x, gate.z, gate.id);
  ok(
    'breacher breaks the gate',
    run(w, 90, () => gate.dead),
  );
}
{
  const w = mk('plains', 10);
  const F = (f) => {
    const U = [];
    for (let i = 0; i < 16; i++) {
      U.push(w.addUnit(i < 8 ? 'spearman' : 'archer', 1, 40 + (i % 4), 40 + ((i / 4) | 0)));
    }
    w.hash();
    w.moveGroup(U, 52, 44, 'move', f);
    run(w, 25);
    let a = 1e9;
    let b = -1e9;
    let c = 1e9;
    let d = -1e9;
    for (const u of U) {
      a = Math.min(a, u.x);
      b = Math.max(b, u.x);
      c = Math.min(c, u.z);
      d = Math.max(d, u.z);
    }
    const s = `${(b - a).toFixed(1)}x${(d - c).toFixed(1)}`;
    for (const u of U) {
      w.kill(u, null);
    }
    w.step();
    return s;
  };
  for (const r of [...w.ress]) {
    if (Math.hypot(r.x - 48, r.z - 44) < 13) {
      w.removeRes(r);
    }
  }
  const s = ['line', 'box', 'stagger', 'flank'].map(F);
  ok('four formations take different shapes', new Set(s).size === 4, s.join(' '));
  const ar = w.addUnit('spearman', 1, 45, 45);
  const bird = w.addUnit('skybomber', 2, 45.5, 45);
  ok('spearmen cannot reach flyers', !w.canHit(ar, bird));
}
for (const f in FACTIONS) {
  const w = mk('plains', 3, [f, 'iron' === f ? 'jade' : 'iron']);
  const p = w.players[1];
  const c = w.addBuilding('castle', 1, 40, 40, true);
  p.cap = 200;
  const u = FACTIONS[f].unique;
  const why = w.train(1, c.id, u);
  ok(
    `${f} trains ${UNITS[u].name}`,
    !why && run(w, 70, () => w.units.some((v) => v.type === u && v.owner === 1)),
    why || '',
  );
}
{
  // the order button: buildings are entered only when asked, and nobody stays shut in
  const w = mk('plains', 11);
  const tc = w.blds.find((b) => b.owner === 1);
  const clear = (x, z, r) => {
    for (const q of [...w.ress]) {
      if (Math.hypot(q.x - x, q.z - z) < r) {
        w.removeRes(q);
      }
    }
  };
  clear(tc.x, tc.z, 20);
  for (const u of [...w.units]) {
    if (u.type !== 'villager' || u.owner !== 1) {
      w.kill(u);
    }
  }
  for (const q of [...w.ress]) {
    if (q.type === 'carcass') {
      w.removeRes(q);
    }
  }
  w.nav.regions();
  const u = w.units.find((u) => u.owner === 1);
  const put = (x, z) => {
    u.x = u.px = x;
    u.z = u.pz = z;
    u.ord = null;
    u.path = null;
    u.q = [];
    u.carry = null;
  };
  put(tc.x, tc.z - 3);
  ok(
    'an order on a town center does not go inside',
    w.exec(1, ['smart', [u.id], tc.x, tc.z, tc.id, 'line', false]) === 'move' &&
      u.ord?.t !== 'garrison',
  );
  ok(
    'it walks to the near side',
    !u.ord || (u.ord.z < tc.z && Math.hypot(u.ord.x - u.x, u.ord.z - u.z) < 2.2),
  );
  w.exec(1, ['smart', [u.id], tc.x, tc.z - 6, tc.id, 'line', false]);
  ok(
    'ground beside the building that its picture covers is still ground',
    u.ord?.t === 'move' && Math.hypot(u.ord.x - tc.x, u.ord.z - tc.z + 6) < 0.7,
    JSON.stringify(u.ord),
  );
  ok(
    'the Garrison order goes inside',
    w.exec(1, ['smart', [u.id], tc.x, tc.z, tc.id, 'line', false, true]) === 'garrison' &&
      run(w, 12, () => u.inside === tc.id),
  );
  w.exec(1, ['eject', tc.id]);
  ok('and out again on open ground', !u.inside && !w.nav.pocket(u.x, u.z, 0));
  const pen = (type, x, z) => {
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) === 2) {
          w.addBuilding(type, 1, x + i, z + j, true);
        }
      }
    }
    w.nav.regions();
  };
  const X = (tc.x + 9) | 0;
  const Z = tc.z | 0;
  for (const [a, b] of [
    [-2, -2],
    [0, -2],
    [2, -2],
    [-2, 0],
    [2, 0],
    [-2, 2],
    [0, 2],
    [2, 2],
  ]) {
    w.addBuilding('house', 1, X + a, Z + b, true);
  }
  w.nav.regions();
  put(X + 1, Z + 1);
  w.exec(1, ['move', [u.id], X + 1, Z + 8, 'move', 'line', false]);
  ok(
    'a villager shut in by houses gets out',
    run(w, 25, () => Math.hypot(u.x - X - 1, u.z - Z - 8) < 1),
    [u.x, u.z, X + 1, Z + 8].join(),
  );
  const Y = (tc.z - 12) | 0;
  clear(X, Y, 8);
  pen('wall', X, Y);
  put(X + 0.5, Y + 0.5);
  w.exec(1, ['move', [u.id], X, Y + 8, 'move', 'line', false]);
  run(w, 12);
  ok(
    'stone walls still hold',
    Math.abs(u.x - X - 0.5) < 2.2 && Math.abs(u.z - Y - 0.5) < 2.2,
    [u.x, u.z, X, Y].join(),
  );
}
console.log(bad ? bad + ' FAILED' : 'all passed');
process.exit(bad ? 1 : 0);
