// Computer player. Works through the same commands a human has.
import { UNITS, BUILDINGS, TECHS, FACTIONS, DIFFICULTY } from './data.js';
import { rectDist } from './path.js';
import { hypot } from './exact.js';

export function aiInit(w, p, tc) {
  p.ai = {
    home: { x: tc.x, z: tc.z },
    wave: 0,
    target: DIFFICULTY[p.aiLevel].army * 0.6,
    attack: 0,
    threat: null,
    scoutT: 0,
    n: 0,
    foe: 0,
    reach: true,
    cd: {},
  };
}

const isMil = (u) => {
  const c = UNITS[u.type].cat;
  return (
    c !== 'villager' &&
    c !== 'monk' &&
    c !== 'animal' &&
    u.type !== 'fishingShip' &&
    u.type !== 'transport'
  );
};

const GOALTECH = [
  'loom',
  'axe1',
  'farm1',
  'wheelbarrow',
  'gold1',
  'forge1',
  'arrow1',
  'bard1',
  'mail1',
  'militia2',
  'bloodlines',
  'gillnets',
  'bones',
  'axe2',
  'farm2',
  'handcart',
  'archer2',
  'spear2',
  'skirm2',
  'flank2',
  'militia3',
  'arrow2',
  'forge2',
  'bard2',
  'mail2',
  'pad1',
  'thumbring',
  'squires',
  'husbandry',
  'harness',
  'talons',
  'galley2',
  'careen',
  'ballistics',
  'gold2',
  'masonry',
  'flak',
  'forge3',
  'arrow3',
  'bard3',
  'mail3',
  'militia4',
  'spear3',
  'archer3',
  'guard2',
  'lancer2',
  'dune2',
  'ram2',
  'spine2',
  'chemistry',
  'siegeEng',
  'conscription',
  'axe3',
  'farm3',
  'hoardings',
];

export function think(w, p) {
  const ai = p.ai;
  const D = DIFFICULTY[p.aiLevel];
  const id = p.id;
  ai.n++;
  const U = w.units.filter((u) => u.owner === id && !u.dead);
  const B = w.blds.filter((b) => b.owner === id);
  const done = B.filter((b) => b.done);
  const V = U.filter((u) => u.type === 'villager' && !u.inside);
  const count = (t) => B.reduce((s, b) => s + (b.type === t), 0);
  const have = (t) => done.some((b) => b.type === t);
  const tc = done.find((b) => b.type === 'tc');
  if (tc) {
    ai.home = { x: tc.x, z: tc.z };
  }
  const home = ai.home;
  if (ai.n % 25 === 1) {
    pickFoe(w, p, ai);
  }
  const queued = (t) => done.reduce((s, b) => s + b.q.filter((q) => q.id === t).length, 0);

  // ---- economy: villagers, houses, boats
  const boats = U.filter((u) => u.type === 'fishingShip').length;
  const vt = D.vills;
  for (const b of done) {
    if (
      b.type === 'tc' &&
      b.q.length < 2 &&
      V.length + queued('villager') < vt &&
      !(
        p.age < 3 &&
        V.length >= ageAt(p, D) + 3 &&
        w.techOk(p, 'age' + (p.age + 1)) === null &&
        !w.researching(p, 'age' + (p.age + 1))
      )
    ) {
      w.train(id, b.id, 'villager');
    }
  }
  const building = B.filter((b) => !b.done);
  const room = p.cap - p.pop;
  const wantRoom = 4 + p.age * 4;
  if (
    room < wantRoom &&
    p.cap < (w.cfg.popCap || 200) &&
    building.filter((b) => b.type === 'house').length < 1 + p.age
  ) {
    construct(w, p, V, 'house', home, 5, 15);
  }

  // ---- advance the age
  const next = 'age' + (p.age + 1);
  let saving = false;
  if (p.age < 3 && !w.researching(p, next)) {
    if (V.length >= ageAt(p, D) && tc) {
      const why = w.techOk(p, next);
      if (!why) {
        saving = true;
        if (tc.q.length && !tc.q.some((q) => q.k === 't') && w.can(p, w.tCost(p, next))) {
          while (tc.q.length) {
            w.cancel(id, tc.id, tc.q.length - 1);
          }
        }
        if (!w.research(id, tc.id, next)) {
          saving = false;
        }
      }
    }
  }
  const threat =
    ai.threat &&
    w.tick - ai.threat.t < 200 &&
    hypot(ai.threat.x - home.x, ai.threat.z - home.z) < 30;
  const milN = U.filter(isMil).length;
  if (threat && milN < 8 + p.age * 6) {
    saving = false;
  }
  const rsv = saving ? w.tCost(p, next) : {};
  const afford = (c) => {
    for (const k in c) {
      if (p.res[k] - (rsv[k] || 0) < c[k]) {
        return false;
      }
    }
    return true;
  };

  // ---- buildings
  const naval = w.map.kind === 'isles' || w.map.kind === 'river' || w.map.kind === 'fjord';
  const noLand = !ai.reach;
  const plan = [];
  if (V.length >= 9 && !count('lumber')) {
    plan.push('lumber');
  }
  if (naval && V.length >= 10 && !count('dock')) {
    plan.push('dock');
  }
  if (V.length >= 12 && !count('mill')) {
    plan.push('mill');
  }
  if (V.length >= 14 && !count('barracks')) {
    plan.push('barracks');
  }
  if (V.length >= 16 && !count('mining')) {
    plan.push('mining');
  }
  if (p.age >= 1) {
    const A = FACTIONS[p.faction].ai;
    const order = [
      ['stable', A.cavalry],
      ['range', A.archer],
      ['aerie', A.air + (noLand ? 6 : 0)],
    ]
      .sort((a, b) => b[1] - a[1])
      .map((a) => a[0]);
    plan.push(...order.slice(0, 1).filter((t) => !count(t)));
    if (!count('blacksmith')) {
      plan.push('blacksmith');
    }
    if (V.length > 20) {
      plan.push(...order.filter((t) => !count(t)));
    }
    if (V.length > 26 && !count('market')) {
      plan.push('market');
    }
    if (V.length > 30 && count('barracks') < 2 && !noLand) {
      plan.push('barracks');
    }
  }
  if (p.age >= 2) {
    if (!count('castle')) {
      plan.push('castle');
    }
    if (!count('siege') && !noLand) {
      plan.push('siege');
    }
    if (!count('university')) {
      plan.push('university');
    }
    if (!count('shrine')) {
      plan.push('shrine');
    }
    if (noLand && count('aerie') < 3) {
      plan.push('aerie');
    }
    if (V.length > 34 && count('tc') < 2) {
      plan.push('tc');
    }
    if (V.length > 40) {
      for (const t of ['stable', 'range', 'aerie']) {
        if (count(t) < 2) {
          plan.push(t);
        }
      }
    }
    if (count('castle') === 1 && p.age >= 3) {
      plan.push('castle');
    }
  }
  if (p.age >= 1 && count('tower') < p.age && p.res.s > 300) {
    plan.push('tower');
  }
  if (
    p.age === 3 &&
    p.res.w > 2200 &&
    p.res.g > 2200 &&
    p.res.s > 1200 &&
    w.time > 1800 &&
    !count('wonder')
  ) {
    plan.push('wonder');
  }
  if (!tc && !B.some((b) => b.type === 'tc') && p.age >= 2) {
    plan.unshift('tc');
  }
  if (building.length < 3 + p.age) {
    for (const t of plan) {
      if (building.some((b) => b.type === t) || w.bldOk(p, t)) {
        continue;
      }
      const c = w.bCost(p, t);
      if (!afford(c)) {
        if (['barracks', 'castle', 'blacksmith', 'dock'].includes(t) && !saving) {
          break;
        }
        continue;
      }
      if (construct(w, p, V, t, home, t === 'tower' ? 8 : 6, t === 'dock' ? 34 : 20)) {
        break;
      }
    }
  }
  for (const b of building) {
    if (
      !V.some(
        (v) =>
          v.ord && v.ord.t === 'build' && (v.ord.id === b.id || v.q.some((q) => q.id === b.id)),
      )
    ) {
      const v = nearestV(V, b, b.type === 'castle' || b.type === 'wonder' ? 6 : 2);
      if (v.length) {
        w.build(
          id,
          v.map((u) => u.id),
          b.id,
        );
      }
    }
  }

  // ---- gatherers
  const by = { f: 0, w: 0, g: 0, s: 0 };
  const idle = [];
  for (const v of V) {
    const o = v.ord;
    if (!o) {
      idle.push(v);
    } else if (o.t === 'gather') {
      by[o.res === 'tree' ? 'w' : o.res === 'gold' ? 'g' : o.res === 'stone' ? 's' : 'f']++;
    }
  }
  const share = [
    { f: 0.66, w: 0.34, g: 0, s: 0 },
    { f: 0.54, w: 0.32, g: 0.14, s: 0 },
    { f: 0.48, w: 0.24, g: 0.2, s: 0.08 },
    { f: 0.46, w: 0.2, g: 0.28, s: 0.06 },
  ][p.age];
  if (p.age === 0 && V.length > 15) {
    share.g = 0.1;
    share.f = 0.58;
    share.w = 0.32;
  }
  const s2 = { ...share };
  for (const k in s2) {
    const hi = 260 + p.age * 160 + (rsv[k] || 0);
    if (p.res[k] > hi) {
      s2[k] *= p.res[k] > hi * 2.2 ? 0.15 : 0.5;
    } else if (p.res[k] < 70) {
      s2[k] *= 1.25;
    }
    if (saving && rsv[k] > p.res[k]) {
      s2[k] = (s2[k] || 0.1) * 1.6;
    }
  }
  if (count('castle')) {
    s2.s *= p.res.s > 400 ? 0.2 : 0.8;
  }
  const tot = Object.values(s2).reduce((a, b) => a + b);
  const lack = (k) => (s2[k] / tot) * Math.max(V.length, 6) - by[k];
  if (!idle.length && ai.n % 3 === 0) {
    const ks = Object.keys(by).sort((a, b) => lack(a) - lack(b));
    if (lack(ks[3]) > 2 && lack(ks[0]) < -1.5) {
      const v = V.find(
        (v) =>
          v.ord?.t === 'gather' &&
          !v.carry &&
          (v.ord.res === 'tree'
            ? 'w'
            : v.ord.res === 'gold'
              ? 'g'
              : v.ord.res === 'stone'
                ? 's'
                : 'f') === ks[0] &&
          v.ord.res !== 'farm',
      );
      if (v) {
        by[ks[0]]--;
        idle.push(v);
      }
    }
  }
  for (const v of idle.slice(0, 8)) {
    const ks = Object.keys(by).sort((a, b) => lack(b) - lack(a));
    for (const k of ks) {
      if (s2[k] > 0 && assign(w, p, ai, v, k, home, V, B)) {
        by[k]++;
        break;
      }
    }
  }
  for (const u of U) {
    if (u.type === 'fishingShip' && !u.ord) {
      const f = w.findRes(u, 'fish', u.x, u.z, 40);
      if (f) {
        u.ord = { t: 'gather', id: f.id, res: 'fish' };
      }
    }
  }

  // ---- market balancing
  if (have('market') && ai.n % 4 === 0) {
    for (const k of ['f', 'w', 's']) {
      if (p.res[k] > 1100 + (rsv[k] || 0) && p.res.g < 900) {
        w.trade(id, k, false);
      }
      if (p.res[k] < 100 + (rsv[k] || 0) && p.res.g > 420 + (rsv.g || 0)) {
        w.trade(id, k, true);
      }
    }
  }

  // ---- technologies
  if (!saving && ai.n % 3 === 0 && V.length > 12) {
    for (const t of GOALTECH.concat('ut_' + p.faction, 'elite_' + p.faction)) {
      const T = TECHS[t];
      if (p.techs.has(t) || w.techOk(p, t)) {
        continue;
      }
      if (T.line && !U.some((u) => u.type === T.line[0])) {
        continue;
      }
      const b = done.find((b) => b.type === T.at && b.q.length < 1);
      if (!b) {
        continue;
      }
      const c = w.tCost(p, t);
      if (
        afford(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v * 1.35]))) &&
        !w.research(id, b.id, t)
      ) {
        break;
      }
    }
  }

  // ---- army
  const mil = U.filter((u) => isMil(u) && !u.inside);
  const fleet = mil.filter((u) => UNITS[u.type].domain === 'water');
  const army = mil.filter((u) => UNITS[u.type].domain !== 'water');
  if (p.pop < p.cap && !saving) {
    trainArmy(w, p, ai, done, mil, afford, noLand, naval, boats, V.length);
  }
  // scouting
  const sc =
    U.find((u) => u.id === ai.scout) ||
    army.find((u) => UNITS[u.type].domain === 'air') ||
    army.find((u) => u.type === 'flanker');
  if (sc && w.time < 900) {
    ai.scout = sc.id;
    if (!sc.ord) {
      const N = w.N;
      let best = null;
      let bs = 1e9;
      for (let i = 0; i < 24; i++) {
        const x = 2 + w.R() * (N - 4);
        const z = 2 + w.R() * (N - 4);
        if (p.exp[(z | 0) * N + (x | 0)]) {
          continue;
        }
        const s = hypot(x - home.x, z - home.z) + hypot(x - sc.x, z - sc.z) * 0.5;
        if (s < bs) {
          bs = s;
          best = [x, z];
        }
      }
      if (best) {
        w.moveGroup([sc], best[0], best[1], 'move');
      }
    }
  }
  const force = army.filter((u) => u.id !== ai.scout || w.time > 900);
  if (threat) {
    const g = force
      .concat(ai.threat && fleet.length ? fleet : [])
      .filter(
        (u) =>
          !u.ord ||
          u.ord.t === 'move' ||
          (u.ord.t === 'amove' && hypot(u.x - home.x, u.z - home.z) < 35),
      );
    if (g.length && ai.n % 3 === 0) {
      w.moveGroup(g, ai.threat.x, ai.threat.z, 'amove');
    }
  } else if (ai.attack) {
    const band = D.bands && ai.band ? force.filter((u) => ai.band.includes(u.id)) : force;
    const strong = band.length > ai.start * (D.bands ? 0.45 : 0.3);
    const tgt = foeSpot(w, p, ai, band);
    if (!strong || !tgt) {
      ai.attack = 0;
      w.moveGroup(force, home.x + 4, home.z + 5, 'move');
      ai.rest = w.time + (D.rest || 25);
    } else if (ai.n % 6 === 0) {
      const g = band.filter((u) => !u.ord || u.ord.t === 'move');
      if (g.length) {
        w.moveGroup(g, tgt.x, tgt.z, 'amove', 'line');
      }
      if (fleet.length) {
        const f = fleet.filter((u) => !u.ord);
        if (f.length) {
          w.moveGroup(f, tgt.x, tgt.z, 'amove');
        }
      }
    }
  } else if (
    force.length >= Math.min(ai.target, D.most || 70) &&
    w.time > (ai.rest || D.calm || 0) &&
    (p.age > 0 || p.aiLevel === 'brutal')
  ) {
    pickFoe(w, p, ai);
    const band = D.bands ? force.slice(0, Math.ceil(ai.target)) : force;
    const tgt = foeSpot(w, p, ai, band);
    if (tgt) {
      ai.attack = 1;
      ai.wave++;
      ai.start = band.length;
      if (D.bands) {
        ai.band = band.map((u) => u.id);
      }
      ai.target = Math.min(D.most || 70, ai.target * (D.grow || 1.28) + 2);
      w.moveGroup(band, tgt.x, tgt.z, 'amove', ['line', 'box', 'stagger', 'flank'][ai.wave % 4]);
      if (fleet.length > 2) {
        w.moveGroup(fleet, tgt.x, tgt.z, 'amove');
      }
    }
  } else if (ai.n % 10 === 0) {
    const far = force.filter((u) => !u.ord && hypot(u.x - home.x, u.z - home.z) > 14);
    if (far.length) {
      w.moveGroup(
        far,
        home.x + 5 * Math.sign(w.N / 2 - home.x),
        home.z + 5 * Math.sign(w.N / 2 - home.z),
        'move',
      );
    }
  }
  // relics
  for (const m of U) {
    if (m.type === 'shaman' && !m.ord && !m.inside) {
      const s = done.find((b) => b.type === 'shrine');
      if (m.relic && s) {
        m.ord = { t: 'garrison', id: s.id };
      } else {
        const r = w.ress
          .filter(
            (r) => r.type === 'relic' && p.exp[(r.z | 0) * w.N + (r.x | 0)] && w.reachable(m, r),
          )
          .sort((a, b) => hypot(a.x - m.x, a.z - m.z) - hypot(b.x - m.x, b.z - m.z))[0];
        if (r) {
          m.ord = { t: 'relic', id: r.id };
        }
      }
    }
  }
}

function ageAt(p, D) {
  return Math.min(D.vills - 4, [16, 25, 38][p.age] * (D.vills < 30 ? 0.62 : 1));
}

function pickFoe(w, p, ai) {
  let b = null;
  let m = 1e9;
  for (const q of w.players) {
    if (q.id && !q.dead && q.team !== p.team) {
      const t =
        w.blds.find((b) => b.owner === q.id && b.type === 'tc') ||
        w.blds.find((b) => b.owner === q.id);
      if (!t) {
        continue;
      }
      const D = hypot(t.x - ai.home.x, t.z - ai.home.z);
      if (D < m) {
        m = D;
        b = q;
      }
    }
  }
  ai.foe = b ? b.id : 0;
  if (b) {
    const t = w.blds.find((x) => x.owner === b.id && !BUILDINGS[x.type].wall);
    const tc = w.blds.find((x) => x.owner === p.id && x.type === 'tc');
    if (t && tc) {
      const q = w.nav.nearest(tc.x, tc.z + 3, 0, 0, -1, 9);
      ai.reach = q ? w.nav.touches(w.rectOf(t), 0, w.nav.compAt(q[0], q[1], 0)) : true;
    }
  }
}

function foeSpot(w, p, ai, force) {
  if (!force.length) {
    return null;
  }
  let cx = 0;
  let cz = 0;
  for (const u of force) {
    cx += u.x;
    cz += u.z;
  }
  cx /= force.length;
  cz /= force.length;
  let b = null;
  let m = 1e9;
  for (const x of w.blds) {
    if (x.owner === ai.foe && !BUILDINGS[x.type].wall && x.type !== 'farm') {
      const D = hypot(x.x - cx, x.z - cz) - (x.type === 'tc' ? 8 : 0);
      if (D < m) {
        m = D;
        b = x;
      }
    }
  }
  if (!b) {
    pickFoe(w, p, ai);
    const u = w.units.find((u) => u.owner === ai.foe && !u.inside);
    return u || null;
  }
  return b;
}

function nearestV(V, t, n) {
  return V.filter((v) => !v.ord || v.ord.t === 'gather')
    .sort((a, b) => hypot(a.x - t.x, a.z - t.z) - hypot(b.x - t.x, b.z - t.z))
    .slice(0, n);
}

export function findPlace(w, p, type, near, r0, r1, pad = 1) {
  const d = BUILDINGS[type];
  const S = d.w;
  const N = w.N;
  let best = null;
  let bs = 1e9;
  const c = w.nav.nearest(
    p.ai ? p.ai.home.x : near.x,
    (p.ai ? p.ai.home.z : near.z) + 3,
    0,
    0,
    -1,
    10,
  );
  const comp = c ? w.nav.compAt(c[0], c[1], 0) : 0;
  for (let z = Math.floor(near.z - r1); z <= near.z + r1; z++) {
    for (let x = Math.floor(near.x - r1); x <= near.x + r1; x++) {
      const D = Math.max(Math.abs(x + S / 2 - near.x), Math.abs(z + S / 2 - near.z));
      if (D < r0 || D > r1) {
        continue;
      }
      const s = hypot(x + S / 2 - near.x, z + S / 2 - near.z) + ((x * 7 + z * 13) % 5) * 0.25;
      if (s >= bs) {
        continue;
      }
      if (!w.canPlace(type, x, z, 0, p.id)) {
        continue;
      }
      let ok = true;
      if (!d.water) {
        for (let b = z - pad; b < z + S + pad && ok; b++) {
          for (let a = x - pad; a < x + S + pad; a++) {
            if (
              a < 0 ||
              b < 0 ||
              a >= N ||
              b >= N ||
              (w.occ[b * N + a] && !(type === 'farm' && w.get(w.occ[b * N + a])?.type === 'farm'))
            ) {
              ok = false;
              break;
            }
          }
        }
      }
      if (ok && comp && !w.nav.touches({ x0: x, z0: z, x1: x + S, z1: z + S }, 0, comp)) {
        ok = false;
      }
      if (ok) {
        bs = s;
        best = [x, z];
      }
    }
  }
  return best;
}

function construct(w, p, V, type, near, r0, r1, vs) {
  const k = type + 'T';
  if (w.bldOk(p, type) || !w.can(p, w.bCost(p, type)) || (p.ai.cd[k] || 0) > w.time) {
    return null;
  }
  const q = findPlace(w, p, type, near, r0, r1, type === 'farm' ? 0 : 1);
  if (!q) {
    p.ai.cd[k] = w.time + 12;
    return null;
  }
  const b = w.place(p.id, type, q[0], q[1]);
  if (!b) {
    return null;
  }
  const n = { castle: 7, wonder: 12, tc: 6, barracks: 3, house: 1 }[type] || 2;
  const v = vs || nearestV(V, b, n);
  w.build(
    p.id,
    v.map((u) => u.id),
    b.id,
  );
  return b;
}

function assign(w, p, ai, v, k, home, V, B) {
  const go = (r, res) => {
    w.give(v, { t: 'gather', id: r.id, res });
    return true;
  };
  const camp = (type, r) => {
    const drop = { lumber: 'w', mining: 'g', mill: 'f' }[type];
    let m = 1e9;
    for (const b of B) {
      if (BUILDINGS[b.type].drop?.includes(drop) && b.type !== 'dock') {
        m = Math.min(m, rectDist(r.x, r.z, w.rectOf(b)));
      }
    }
    if (m > 4.5 && !B.some((b) => b.type === type && !b.done) && V.length > 7) {
      return construct(w, p, V, type, r, 1, 5, [v]);
    }
    return null;
  };
  if (k === 'f') {
    const b = w.findRes(v, 'berry', home.x, home.z, 17);
    if (
      b &&
      w.units.filter((u) => u.owner === p.id && u.ord?.t === 'gather' && u.ord.res === 'berry')
        .length < 6
    ) {
      if (camp('mill', b)) {
        return true;
      }
      return go(b, 'berry');
    }
    const c = w.findRes(v, 'carcass', home.x, home.z, 16);
    if (c) {
      return go(c, 'carcass');
    }
    const n = V.filter((u) => u.ord?.res === 'carcass').length;
    const h =
      V.length > 8 &&
      n >= 2 &&
      w.units.find(
        (u) =>
          u.type === 'pachy' &&
          hypot(u.x - home.x, u.z - home.z) < 17 &&
          p.exp[(u.z | 0) * w.N + (u.x | 0)],
      );
    if (h) {
      return go(h, 'carcass');
    }
    const f = w.findRes(v, 'farm', home.x, home.z, 26);
    if (f) {
      return go(f, 'farm');
    }
    if (!B.some((b) => b.type === 'mill') && w.can(p, w.bCost(p, 'mill'))) {
      return !!construct(w, p, V, 'mill', home, 5, 13, [v]);
    }
    const base = [home, ...B.filter((b) => b.type === 'mill' && b.done)];
    for (const q of base) {
      if (construct(w, p, V, 'farm', q, q === home ? 3 : 2, q === home ? 9 : 7, [v])) {
        return true;
      }
    }
    return false;
  }
  const type = { w: 'tree', g: 'gold', s: 'stone' }[k];
  const from = k === 'w' ? v : home;
  let r =
    w.findRes(v, type, home.x, home.z, 26) ||
    w.findRes(v, type, v.x, v.z, 40) ||
    w.findRes(v, type, home.x, home.z, 60);
  if (!r) {
    return false;
  }
  if (k === 'w') {
    const L = B.filter((b) => b.type === 'lumber' && b.done);
    for (const l of L) {
      const t = w.findRes(v, 'tree', l.x, l.z, 6);
      if (t) {
        r = t;
        break;
      }
    }
    if (V.filter((u) => u.ord?.res === 'tree').length > L.length * 9) {
      const far = w.findRes(
        v,
        'tree',
        home.x + (w.R() - 0.5) * 20,
        home.z + (w.R() - 0.5) * 20,
        16,
      );
      if (far) {
        r = far;
      }
    }
  }
  if (V.length > 8 && camp(k === 'w' ? 'lumber' : 'mining', r)) {
    return true;
  }
  return go(r, type);
}

function trainArmy(w, p, ai, done, mil, afford, noLand, naval, boats, nv) {
  const A = FACTIONS[p.faction].ai;
  const id = p.id;
  const foes = w.units.filter((u) => u.owner === ai.foe && isMil(u));
  const fm = foes.filter((u) => UNITS[u.type].tags.includes('mounted')).length / (foes.length + 1);
  const fa = foes.filter((u) => UNITS[u.type].cat === 'air').length / (foes.length + 1);
  const n = (t) => mil.filter((u) => u.type === t).length;
  if (p.age === 0 && nv < 14) {
    return;
  }
  const lim = DIFFICULTY[p.aiLevel].troops;
  if (mil.length > (lim ? lim * (1 + p.age) : 90)) {
    return;
  }
  const minHome = noLand ? 6 : 0;
  for (const b of done) {
    if (b.q.length > (p.age > 1 ? 1 : 0)) {
      continue;
    }
    let c = [];
    if (b.type === 'barracks') {
      c =
        noLand && n('spearman') + n('militia') > minHome
          ? []
          : [
              ['spearman', 1 + fm * 6],
              ['militia', A.infantry],
            ];
    } else if (b.type === 'range') {
      c =
        noLand && n('archer') + n('skirmisher') > minHome + 2
          ? []
          : [
              ['archer', 2 + A.archer],
              ['skirmisher', 1 + fa * 8],
              ['duneRunner', A.archer],
            ];
    } else if (b.type === 'stable') {
      c = noLand
        ? []
        : [
            ['flanker', p.age < 2 ? 3 : 1],
            ['royalGuard', A.cavalry * 2],
          ];
    } else if (b.type === 'siege') {
      c = [
        ['breacher', n('breacher') < 4 ? 3 : 0],
        ['spinethrower', n('spinethrower') < 4 ? 2 : 0],
        ['powderback', n('powderback') < 5 ? 5 : 0],
      ];
    } else if (b.type === 'aerie') {
      c = [
        ['skyback', n('skyback') < (noLand ? 8 : 3) ? 1 : 0],
        ['skylancer', (A.air + (noLand ? 3 : 0)) * 1.5 + fa * 5],
        ['skybomber', (A.air + (noLand ? 3 : 0)) * 1.6],
      ];
    } else if (b.type === 'castle') {
      c = [[FACTIONS[p.faction].unique, 5]];
    } else if (b.type === 'shrine') {
      c = [
        ['shaman', w.units.filter((u) => u.owner === id && u.type === 'shaman').length < 2 ? 1 : 0],
      ];
    } else if (b.type === 'dock') {
      c =
        boats < (w.map.kind === 'isles' ? 7 : 4) && w.ress.some((r) => r.type === 'fish')
          ? [['fishingShip', 5]]
          : p.age
            ? [
                ['marshRanger', noLand ? 5 : 1.5],
                ['galley', noLand ? 3 : n('galley') < 4 ? 1.5 : 0],
                ['fireShip', n('fireShip') < 3 ? 0.8 : 0],
                ['tideRider', n('tideRider') < 4 ? 1 : 0],
                ['cannonGalleon', noLand && n('cannonGalleon') < 4 ? 3 : 0],
              ]
            : [];
    }
    c = c.filter(([t, k]) => k > 0 && !w.unitOk(p, t));
    if (!c.length) {
      continue;
    }
    let r = w.R() * c.reduce((s, a) => s + a[1], 0);
    let t = c[0][0];
    for (const [a, k] of c) {
      r -= k;
      if (r <= 0) {
        t = a;
        break;
      }
    }
    if (afford(p.us[t].cost)) {
      w.train(id, b.id, t);
    }
  }
}
