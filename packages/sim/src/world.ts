// The game simulation. No rendering or DOM: it can run headless.
import {
  UNITS,
  BUILDINGS,
  TECHS,
  FACTIONS,
  matches,
  unlockedUnits,
  DIFFICULTY,
  FORMATIONS,
  STANCES,
} from './data.js';
import { generateMap, rng, TER } from './map.js';
import { Nav, DOM, rectDist } from './path.js';
import { think, aiInit } from './ai.js';
import { atan2, cos, hypot, sin, sq } from './exact.js';

export const DT = 1 / 20;

const GATHER = {
  tree: 0.6,
  berry: 0.58,
  carcass: 0.68,
  farm: 0.6,
  gold: 0.55,
  stone: 0.54,
  fish: 0.7,
};

const RESKEY = { tree: 'w', berry: 'f', carcass: 'f', farm: 'f', fish: 'f', gold: 'g', stone: 's' };
const AMOUNT = { tree: 100, berry: 125, gold: 800, stone: 350, fish: 250 };
const PSPEED = { arrow: 10, javelin: 8, cannon: 13, rock: 6.5, bomb: 4, fire: 6 };
const HOLD = 200; // seconds a Wonder or every relic must be held

const angLerp = (a, b, t) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) {
    d -= Math.PI * 2;
  }
  if (d < -Math.PI) {
    d += Math.PI * 2;
  }
  return a + d * Math.min(1, t);
};

export class World {
  // cfg: { map, size, seed, players:[{faction,color,team,ai:null|difficulty,name}], start:'standard'|'high'|'tyrant', popCap }
  constructor(cfg, load) {
    this.cfg = cfg;
    this.N = cfg.size;
    this.R = rng(cfg.seed ^ 0x5bd1e995);
    const m = (this.map = generateMap(cfg.map, cfg.size, cfg.players.length, cfg.seed));
    this.nav = new Nav(this.N, m.ter);
    this.occ = new Int32Array(this.N * this.N);
    this.ents = new Map();
    this.units = [];
    this.blds = [];
    this.ress = [];
    this.projs = [];
    this.ev = [];
    this.nid = 1;
    this.tick = 0;
    this.time = 0;
    this.remap = new Map();
    this.over = null;
    this.budget = 0;
    this.hold = {};
    this.HC = Math.ceil(this.N / 2);
    this.head = new Int32Array(this.HC * this.HC);
    this.nxt = [];
    this.players = [
      {
        id: 0,
        name: 'Gaia',
        faction: 'iron',
        color: '#d9d2bd',
        team: 99,
        res: {},
        m: {},
        techs: new Set(),
        age: 0,
        dead: false,
      },
    ];
    cfg.players.forEach((c, i) => {
      const st = {
        standard: [200, 200, 100, 200],
        high: [1000, 1000, 600, 500],
        tyrant: [6000, 6000, 5000, 4000],
      }[cfg.start || 'standard'];
      const x = c.ai ? DIFFICULTY[c.ai].start : 0;
      this.players.push({
        id: i + 1,
        name: c.name,
        faction: c.faction,
        color: c.color,
        team: c.team ?? i + 1,
        aiLevel: c.ai || null,
        ai: null,
        res: { f: st[0] + x, w: st[1] + x, g: st[2] + x, s: st[3] },
        age: 0,
        techs: new Set(),
        pop: 0,
        cap: 0,
        dead: false,
        vis: new Uint8Array(this.N * this.N),
        exp: new Uint8Array(this.N * this.N),
        stat: { kills: 0, lost: 0, razed: 0, gathered: 0, trained: 0, converted: 0 },
        alarm: 0,
        market: { f: 100, w: 100, s: 130 },
      });
    });
    this.players.forEach((p) => {
      if (p.id) {
        this.compute(p);
      } else {
        p.us = {};
        for (const k in UNITS) {
          p.us[k] = this.cloneU(UNITS[k]);
        }
        p.bs = {};
      }
    });
    this.circles = {};
    if (load) {
      this.restore(load);
    } else {
      this.populate();
    }
    this.nav.regions();
    this.hash();
    for (const p of this.players) {
      if (p.id) {
        this.look(p);
      }
    }
  }

  // ------------------------------------------------------------ setup
  populate() {
    const m = this.map;
    m.starts.forEach((s, i) => {
      const p = i + 1;
      const tc = this.addBuilding('tc', p, s.x - 2, s.z - 2, true);
      for (let k = 0; k < 4; k++) {
        this.addUnit('villager', p, s.x - 1.5 + k, s.z + 3.2);
      }
      this.addUnit('flanker', p, s.x + 3.4, s.z + 1);
      if (this.cfg.start === 'tyrant') {
        for (const a of ['age1', 'age2', 'age3']) {
          this.applyTech(this.players[p], a);
        }
      }
      if (this.players[p].aiLevel) {
        aiInit(this, this.players[p], tc);
      }
    });
    for (const t of m.things) {
      if (UNITS[t.t]) {
        this.addUnit(t.t, t.owner || 0, t.x + 0.5, t.z + 0.5);
      } else {
        this.addRes(t.t, t.x, t.z, AMOUNT[t.t] || 0);
      }
    }
  }

  cloneU(d) {
    return { ...d, mAr: d.ar[0], pAr: d.ar[1], bonus: { ...d.bonus }, cost: { ...d.cost } };
  }

  compute(p) {
    p.m = {
      gw: 1,
      gg: 1,
      gs: 1,
      gfarm: 1,
      gfish: 1,
      ghunt: 1,
      gberry: 1,
      carry: 1,
      farmFood: 0,
      fee: 0.3,
      convert: 1,
      techCost: 1,
      bldWood: 1,
      trainMil: 1,
      trainBarracks: 1,
      trainStable: 1,
      trainAerie: 1,
      ballistics: 0,
      raise: 0,
    };
    p.us = {};
    p.bs = {};
    p.names = {};
    for (const k in UNITS) {
      p.us[k] = this.cloneU(UNITS[k]);
    }
    for (const k in BUILDINGS) {
      p.bs[k] = { ...BUILDINGS[k], mAr: BUILDINGS[k].ar[0], pAr: BUILDINGS[k].ar[1], air: 2 };
    }
    const apply = (fx) => {
      for (const f of fx) {
        if (f[0] === 'p') {
          p.m[f[1]] = f[2] === '*' ? p.m[f[1]] * f[3] : p.m[f[1]] + f[3];
          continue;
        }
        const [w, sel, stat, op, v] = f;
        const set = w === 'u' ? p.us : p.bs;
        for (const k in set) {
          const d = set[k];
          if (!matches(d, sel)) {
            continue;
          }
          if (stat === 'cost') {
            for (const c in d.cost) {
              d.cost[c] = Math.round((d.cost[c] * v) / 5) * 5;
            }
            continue;
          }
          if (stat === 'range1') {
            if (d.range) {
              d.range += v;
            }
            continue;
          }
          const [a, b] = stat.split('.');
          const o = b ? d[a] : d;
          const key = b || a;
          o[key] = op === '*' ? (o[key] || 0) * v : (o[key] || 0) + v;
        }
      }
    };
    apply(FACTIONS[p.faction].fx);
    for (const t of p.techs) {
      const T = TECHS[t];
      apply(T.fx);
      if (T.line) {
        p.names[T.line[0]] = T.line[1];
      }
    }
    for (const k in p.names) {
      p.us[k].name = p.names[k];
    }
    for (const k in p.us) {
      p.us[k].hp = Math.round(p.us[k].hp);
      p.us[k].atk = Math.round(p.us[k].atk);
    }
    for (const list of [this.units, this.blds]) {
      for (const e of list) {
        if (e.owner === p.id) {
          const n = this.S(e).hp;
          if (n !== e.max) {
            if (e.done !== false) {
              e.hp = Math.max(1, e.hp + n - e.max);
            }
            e.max = n;
          }
        }
      }
    }
  }

  S(e) {
    const p = this.players[e.owner];
    return e.k === 'u' ? p.us[e.type] : p.bs[e.type];
  }

  foe(a, b) {
    return this.players[a].team !== this.players[b].team;
  }

  get(id) {
    return this.ents.get(id);
  }

  addUnit(type, owner, x, z) {
    const d = this.players[owner].us[type];
    const u = {
      id: this.nid++,
      k: 'u',
      type,
      owner,
      x,
      z,
      px: x,
      pz: z,
      dir: this.R() * 6.28,
      r: d.r,
      hp: d.hp,
      max: d.hp,
      ord: null,
      q: [],
      cd: 0,
      sw: -1,
      stance: d.cat === 'villager' || d.cat === 'monk' ? 'passive' : 'aggressive',
      path: null,
      inside: 0,
      stuck: 0,
      sn: 0,
      born: this.tick,
      vx: 0,
      vz: 0,
    };
    if (type === 'skeleton') {
      u.life = 45;
    }
    this.ents.set(u.id, u);
    this.units.push(u);
    return u;
  }

  rectOf(e) {
    return e.k === 'b'
      ? { x0: e.tx, z0: e.tz, x1: e.tx + e.w, z1: e.tz + e.d }
      : e.k === 'r' && e.type !== 'carcass' && e.type !== 'relic'
        ? { x0: e.x - 0.5, z0: e.z - 0.5, x1: e.x + 0.5, z1: e.z + 0.5 }
        : { x0: e.x, z0: e.z, x1: e.x, z1: e.z };
  }

  mark(e, on) {
    // write building footprint into nav + occupancy
    const d = BUILDINGS[e.type];
    const N = this.N;
    for (let z = e.tz; z < e.tz + e.d; z++) {
      for (let x = e.tx; x < e.tx + e.w; x++) {
        const i = z * N + x;
        this.occ[i] = on ? e.id : 0;
        if (!d.walk) {
          this.nav.block[i] = on ? 1 : 0;
        }
        this.nav.gate[i] = on && d.gate ? this.players[e.owner].team + 1 : 0;
      }
    }
    this.nav.dirty = true;
  }

  addBuilding(type, owner, tx, tz, done, rot = 0) {
    const d = this.players[owner].bs[type];
    const w = rot ? d.d : d.w;
    const h = rot ? d.w : d.d;
    const b = {
      id: this.nid++,
      k: 'b',
      type,
      owner,
      tx,
      tz,
      w,
      d: h,
      rot,
      x: tx + w / 2,
      z: tz + h / 2,
      r: Math.max(w, h) / 2,
      max: d.hp,
      hp: done ? d.hp : Math.max(1, d.hp * 0.03),
      done: !!done,
      prog: done ? 1 : 0,
      q: [],
      rally: null,
      gar: [],
      cd: 0,
      food: 0,
      wk: 0,
      relics: 0,
      born: this.tick,
      fire: 0,
    };
    if (type === 'farm') {
      b.food = d.food + this.players[owner].m.farmFood;
    }
    this.ents.set(b.id, b);
    this.blds.push(b);
    this.mark(b, true);
    if (!d.walk) {
      const r = this.rectOf(b);
      for (const u of this.units) {
        if (
          !u.inside &&
          UNITS[u.type].domain !== 'air' &&
          u.x > r.x0 &&
          u.x < r.x1 &&
          u.z > r.z0 &&
          u.z < r.z1
        ) {
          const D = DOM[UNITS[u.type].domain];
          const T = this.players[u.owner].team;
          const q = this.nav.roomy(u.x, u.z, D, T, 6) || this.nav.nearest(u.x, u.z, D, 0, T, 12);
          if (q) {
            [u.x, u.z] = q;
            u.path = null;
          }
        }
      }
    }
    return b;
  }

  addRes(type, tx, tz, amt, x, z) {
    const solid = type === 'tree' || type === 'berry' || type === 'gold' || type === 'stone';
    const r = {
      id: this.nid++,
      k: 'r',
      type,
      owner: 0,
      x: x ?? tx + 0.5,
      z: z ?? tz + 0.5,
      amt,
      max: amt,
      r: 0.4,
      wk: 0,
      v: this.R(),
    };
    this.ents.set(r.id, r);
    this.ress.push(r);
    if (type !== 'carcass' && type !== 'relic') {
      const i = tz * this.N + tx;
      this.occ[i] = r.id;
      if (solid) {
        this.nav.block[i] = 1;
        this.nav.dirty = true;
      }
    }
    return r;
  }

  removeRes(r) {
    if (r.dead) {
      return;
    }
    r.dead = true;
    this.ents.delete(r.id);
    this.ress.splice(this.ress.indexOf(r), 1);
    if (r.type !== 'carcass' && r.type !== 'relic') {
      const i = (r.z | 0) * this.N + (r.x | 0);
      if (this.occ[i] === r.id) {
        this.occ[i] = 0;
        this.nav.block[i] = 0;
        this.nav.dirty = true;
      }
    }
    this.ev.push({ t: 'gone', e: r });
  }

  // ------------------------------------------------------------ costs and rules
  can(p, cost) {
    for (const k in cost) {
      if (p.res[k] < cost[k]) {
        return false;
      }
    }
    return true;
  }

  pay(p, cost, s = 1) {
    for (const k in cost) {
      p.res[k] -= cost[k] * s;
    }
  }

  bCost(p, type) {
    const c = { ...BUILDINGS[type].cost };
    if (c.w) {
      c.w = Math.round(c.w * p.m.bldWood);
    }
    return c;
  }

  tCost(p, id) {
    const c = { ...TECHS[id].cost };
    if (!TECHS[id].ageUp) {
      for (const k in c) {
        c[k] = Math.round((c[k] * p.m.techCost) / 5) * 5;
      }
    }
    return c;
  }

  has(p, type) {
    return this.blds.some((b) => b.owner === p.id && b.type === type && b.done);
  }

  bldOk(p, type) {
    const d = BUILDINGS[type];
    if (d.age > p.age) {
      return 'Needs the ' + ['', 'Feather', 'Fang', 'Tyrant'][d.age] + ' Age';
    }
    if (d.req && !this.has(p, d.req)) {
      return 'Needs a ' + BUILDINGS[d.req].name;
    }
    return null;
  }

  unitOk(p, type) {
    const d = UNITS[type];
    return d.age > p.age ? 'Needs the ' + ['', 'Feather', 'Fang', 'Tyrant'][d.age] + ' Age' : null;
  }

  techOk(p, id) {
    const T = TECHS[id];
    if (p.techs.has(id)) {
      return 'Done';
    }
    if (T.faction && T.faction !== p.faction) {
      return 'Other faction';
    }
    if (T.age > p.age) {
      return 'Needs the ' + ['', 'Feather', 'Fang', 'Tyrant'][T.age] + ' Age';
    }
    if (T.req && !p.techs.has(T.req)) {
      return 'Needs ' + TECHS[T.req].name;
    }
    if (T.ageUp) {
      if (T.ageUp !== p.age + 1) {
        return 'Done';
      }
      const set = new Set(
        this.blds
          .filter(
            (b) =>
              b.owner === p.id &&
              b.done &&
              BUILDINGS[b.type].age === p.age &&
              !BUILDINGS[b.type].wall &&
              b.type !== 'house' &&
              b.type !== 'farm' &&
              b.type !== 'tc',
          )
          .map((b) => b.type),
      );
      if (p.age === 0 && this.has(p, 'house')) {
        set.add('house');
      }
      if (set.size < 2 && !(p.age === 2 && set.has('castle'))) {
        return 'Needs two buildings of the current age';
      }
    }
    return null;
  }

  techsAt(p, bld) {
    return Object.values(TECHS).filter(
      (t) =>
        t.at === bld &&
        !p.techs.has(t.id) &&
        (!t.faction || t.faction === p.faction) &&
        (!t.req || p.techs.has(t.req)) &&
        (!t.ageUp || t.ageUp === p.age + 1),
    );
  }

  researching(p, id) {
    return this.blds.some((b) => b.owner === p.id && b.q.some((q) => q.k === 't' && q.id === id));
  }

  applyTech(p, id) {
    p.techs.add(id);
    const T = TECHS[id];
    if (T.ageUp) {
      p.age = T.ageUp;
      for (const b of this.blds) {
        if (b.owner === p.id) {
          b.max = this.S(b).hp;
        }
      }
    }
    this.compute(p);
    this.ev.push({ t: T.ageUp ? 'age' : 'tech', p: p.id, id });
  }

  canPlace(type, tx, tz, rot, pid, seen = true) {
    const d = BUILDINGS[type];
    const w = rot ? d.d : d.w;
    const h = rot ? d.w : d.d;
    const N = this.N;
    const p = this.players[pid];
    if (tx < 1 || tz < 1 || tx + w > N - 1 || tz + h > N - 1) {
      return false;
    }
    let water = 0;
    for (let z = tz; z < tz + h; z++) {
      for (let x = tx; x < tx + w; x++) {
        const i = z * N + x;
        if (seen && !p.exp[i]) {
          return false;
        }
        if (this.occ[i]) {
          const o = this.get(this.occ[i]);
          if (!(
            d.gate &&
            o &&
            o.k === 'b' &&
            o.owner === pid &&
            (o.type === 'wall' || o.type === 'palisade')
          )) {
            return false;
          }
        }
        const t = this.map.ter[i];
        if (t === TER.WATER || t === TER.SHALLOW) {
          water++;
          if (!d.water) {
            return false;
          }
        }
      }
    }
    if (d.water) {
      if (water < w * h * 0.55) {
        return false;
      }
      let land = 0;
      let sea = 0;
      for (let k = -1; k <= w; k++) {
        for (const [x, z] of [
          [tx + k, tz - 1],
          [tx + k, tz + h],
          [tx - 1, tz + k],
          [tx + w, tz + k],
        ]) {
          if (this.nav.pass(x, z, 0, p.team)) {
            land++;
          }
          if (this.nav.pass(x, z, 1, p.team) && this.map.ter[z * N + x] === TER.WATER) {
            sea++;
          }
        }
      }
      return land > 0 && sea > 1;
    }
    return true;
  }

  place(pid, type, tx, tz, rot = 0) {
    const p = this.players[pid];
    const c = this.bCost(p, type);
    if (this.bldOk(p, type) || !this.can(p, c) || !this.canPlace(type, tx, tz, rot, pid)) {
      return null;
    }
    if (BUILDINGS[type].gate) {
      for (const b of [...this.blds]) {
        if (BUILDINGS[b.type].wall && b.owner === pid) {
          const w = rot ? 1 : 3;
          const h = rot ? 3 : 1;
          if (b.tx >= tx && b.tx < tx + w && b.tz >= tz && b.tz < tz + h) {
            this.removeB(b, true);
          }
        }
      }
    }
    this.pay(p, c);
    return this.addBuilding(type, pid, tx, tz, false, rot);
  }

  // ------------------------------------------------------------ commands
  // Every order a person gives comes through here as plain data, so a network match can pass it to the other players and
  // play it on the same tick for everyone. With dry set nothing changes and the answer says what the order would do.
  // Orders from the network are untrusted: anything malformed or about someone else's units is ignored.
  exec(pid, c, dry) {
    const p = this.players[pid];
    const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
    const [op, a, b, d, e, f, g, h] = c;
    if (!pid) {
      return this.system(c, dry);
    }
    if (!p || p.dead) {
      return 'Unavailable';
    }
    const ids = (L) =>
      Array.isArray(L) ? [...new Set(L)].filter(Number.isInteger).slice(0, 400) : [];
    const pt = (v) => Math.max(0, Math.min(this.N, Number.isFinite(v) ? v : this.N / 2));
    const form = (k) => (own(FORMATIONS, k) ? k : 'line');
    const B = (i) => {
      const t = this.get(i);
      return t && t.k === 'b' && t.owner === pid ? t : null;
    };
    switch (op) {
      case 'smart':
        if (!dry) {
          this.unpen(pid, ids(a));
        }
        return this.smart(
          pid,
          ids(a),
          pt(b),
          pt(d),
          Number.isInteger(e) ? e : 0,
          form(f),
          !!g,
          dry,
          !!h,
        ); // ids, x, z, target, formation, queue, go inside
      case 'move':
        if (!dry && ['move', 'amove', 'patrol'].includes(e)) {
          this.unpen(pid, ids(a));
          this.moveGroup(this.mine(pid, ids(a)), pt(b), pt(d), e, form(f), !!g);
        }
        return null; // ids, x, z, kind, formation, queue
      case 'rally':
        if (!dry) {
          for (const i of ids(a)) {
            if (B(i)) {
              this.setRally(pid, i, pt(b), pt(d), Number.isInteger(e) ? e : 0);
            }
          }
        }
        return null; // buildings, x, z, target
      case 'stop':
        if (!dry) {
          this.stop(pid, ids(a));
        }
        return null;
      case 'stance':
        if (!dry && own(STANCES, b)) {
          for (const u of this.mine(pid, ids(a))) {
            u.stance = b;
          }
        }
        return null;
      case 'train': {
        // buildings, unit, how many: each goes to the shortest queue
        if (!own(UNITS, b)) {
          return 'Unavailable';
        }
        let why = null;
        for (let i = 0, n = dry ? 1 : Math.max(1, Math.min(5, d | 0)); i < n; i++) {
          const h = ids(a)
            .map(B)
            .filter((t) => t && t.done && unlockedUnits(p.faction, t.type).includes(b))
            .sort((x, y) => x.q.length - y.q.length)[0];
          const r = h ? this.train(pid, h.id, b, dry) : 'Unavailable';
          if (r) {
            if (!i) {
              why = r;
            }
            break;
          }
        }
        return why;
      }
      case 'research':
        return own(TECHS, b) ? this.research(pid, a, b, dry) : 'Unavailable'; // building, technology
      case 'cancel': {
        const t = B(a);
        if (!t || dry) {
          return null;
        }
        const i = t.q[b]?.id === d ? b : t.q.findIndex((q) => q.id === d);
        if (i >= 0) {
          this.cancel(pid, a, i);
        }
        return null;
      } // building, place in the queue, what stands there
      case 'trade':
        return ['f', 'w', 's'].includes(a) ? this.trade(pid, a, !!b, dry) : 'Unavailable'; // resource, buy
      case 'destroy':
        if (!dry) {
          this.destroy(pid, ids(a));
        }
        return null;
      case 'bell':
        return dry
          ? !this.units.some((u) => u.owner === pid && u.type === 'villager' && u.inside)
          : this.bell(pid);
      case 'eject': {
        const t = this.get(a);
        if (!t || t.owner !== pid || t.dead) {
          return null;
        }
        if (t.k === 'u' && (!UNITS[t.type].cap || !this.nav.nearest(t.x, t.z, 0, 0, -1, 3))) {
          return 'Sail closer to the shore first.';
        }
        if (!dry) {
          this.eject(t);
        }
        return null;
      }
      case 'place': {
        // building, turned, [x, z, x, z ...], builders, add to their orders
        if (!own(BUILDINGS, a) || !Array.isArray(d)) {
          return 'Unavailable';
        }
        let n = 0;
        let why = null;
        for (let i = 0; i + 1 < d.length && i < 400; i += 2) {
          if (!Number.isInteger(d[i]) || !Number.isInteger(d[i + 1])) {
            continue;
          }
          if (!this.can(p, this.bCost(p, a))) {
            why = 'Not enough resources.';
            break;
          }
          if (dry) {
            why = this.bldOk(p, a);
            if (this.canPlace(a, d[i], d[i + 1], b ? 1 : 0, pid)) {
              n++;
            }
            continue;
          }
          const t = this.place(pid, a, d[i], d[i + 1], b ? 1 : 0);
          if (t) {
            this.build(pid, ids(e), t.id, n > 0 || !!f);
            n++;
          }
        }
        return n
          ? null
          : why ||
              (BUILDINGS[a].water
                ? 'Docks go on a shoreline, mostly over water.'
                : 'There is no room there.');
      }
      case 'resign':
        if (!dry) {
          this.defeat(p);
        }
        return null;
    }
    return 'Unavailable';
  }

  system([op, a, b], dry) {
    // from the match itself: a computer minds the town of someone who has gone
    const p = this.players[a];
    if (dry || op !== 'ai' || !p?.id || p.dead || this.cfg.players[a - 1].ai) {
      return null;
    }
    if (!b) {
      p.ai = null;
      p.aiLevel = null;
      return null;
    }
    const h =
      this.blds.find((t) => t.owner === a && t.type === 'tc') ||
      this.blds.find((t) => t.owner === a) ||
      this.units.find((t) => t.owner === a);
    if (h && !p.ai) {
      p.aiLevel = 'normal';
      aiInit(this, p, h);
    }
    return null;
  }

  defeat(p) {
    p.dead = true;
    this.ev.push({ t: 'defeat', p: p.id });
    for (const x of [...this.blds]) {
      if (x.owner === p.id) {
        this.removeB(x);
      }
    }
    for (const x of this.units) {
      if (x.owner === p.id && !x.dead) {
        this.kill(x, null);
      }
    }
  }

  mine(pid, ids) {
    return ids
      .map((i) => this.get(i))
      .filter((u) => u && u.k === 'u' && u.owner === pid && !u.dead && !u.inside);
  }

  give(u, o, queue) {
    if (queue && u.ord) {
      u.q.push(o);
      return;
    }
    this.drop(u);
    u.q = [];
    u.ord = o;
    u.path = null;
    u.stuck = u.sn = 0;
    u.vcap = 0;
    if (u.sw >= 0 && !u.hitDone) {
      u.sw = -1;
      u.cd = Math.min(u.cd, 0.4);
    }
  }

  drop(u) {
    const o = u.ord;
    if (!o) {
      return;
    }
    if (o.t === 'gather') {
      const t = this.get(o.id);
      if (t && t.type === 'farm' && t.wk === u.id) {
        t.wk = 0;
      }
    }
    u.tgt = 0;
  }

  next(u) {
    this.drop(u);
    u.ord = u.q.shift() || null;
    u.path = null;
    u.vcap = 0;
    u.stuck = u.sn = 0;
    u.tgt = 0;
  }

  slots(us, x, z, form, dir) {
    const rank = (u) => {
      const c = UNITS[u.type].cat;
      return c === 'siege'
        ? 3
        : c === 'monk' || c === 'villager'
          ? 2
          : UNITS[u.type].range > 1.5
            ? 1
            : 0;
    };
    const fx = sin(dir);
    const fz = cos(dir);
    const rx = cos(dir);
    const rz = -sin(dir);
    const lat = (u) => u.x * rx + u.z * rz;
    const k = form === 'stagger' ? 1.75 : 1;
    const out = [];
    const rows = (list, cx, cz, per) => {
      list = [...list].sort((a, b) => rank(a) - rank(b) || a.r - b.r);
      let back = 0;
      for (let i = 0; i < list.length;) {
        let n = Math.min(per, list.length - i);
        let row = list.slice(i, i + n);
        const R = rank(row[0]);
        row = row.filter((u) => rank(u) === R);
        n = row.length;
        i += n;
        row.sort((a, b) => lat(a) - lat(b));
        const rr = Math.max(...row.map((u) => u.r));
        const sp = (rr * 2 + 0.2) * k;
        back += rr * k;
        row.forEach((u, j) => {
          const s =
            (j - (n - 1) / 2) * sp + (form === 'stagger' && ((i / per) | 0) % 2 ? sp / 2 : 0);
          out.push([u, cx + rx * s - fx * back, cz + rz * s - fz * back]);
        });
        back += rr * k + 0.15;
      }
    };
    const n = us.length;
    const per = Math.max(3, Math.ceil(Math.sqrt(n * 2.4)));
    if (form === 'box' && n > 4) {
      const m = Math.ceil(Math.sqrt(n));
      const cells = [];
      for (let b = 0; b < m; b++) {
        for (let a = 0; a < m; a++) {
          cells.push([a - (m - 1) / 2, b - (m - 1) / 2]);
        }
      }
      cells.sort(
        (a, b) =>
          Math.max(Math.abs(b[0]), Math.abs(b[1])) - Math.max(Math.abs(a[0]), Math.abs(a[1])) ||
          b[1] - a[1],
      );
      const l = [...us].sort((a, b) => rank(a) - rank(b));
      const sp = Math.max(...us.map((u) => u.r)) * 1.7 + 0.3;
      l.forEach((u, i) => {
        const [a, b] = cells[i];
        out.push([u, x + rx * a * sp + fx * b * sp, z + rz * a * sp + fz * b * sp]);
      });
    } else if (form === 'flank' && n > 3) {
      const l = [...us].sort((a, b) => rank(a) - rank(b) || lat(a) - lat(b));
      const A = [];
      const B = [];
      for (const u of l) {
        (A.length <= B.length ? A : B).push(u);
      }
      const gap = Math.max(3, Math.sqrt(n) * 0.9 + 1.5);
      const pp = Math.max(2, Math.ceil(per / 2));
      rows(A, x - rx * gap, z - rz * gap, pp);
      rows(B, x + rx * gap, z + rz * gap, pp);
    } else {
      rows(us, x, z, per);
    }
    return out;
  }

  moveGroup(us, x, z, t, form = 'line', queue = false) {
    if (!us.length) {
      return;
    }
    const layers = {};
    for (const u of us) {
      (layers[UNITS[u.type].domain] ||= []).push(u);
    }
    for (const dom in layers) {
      const g = layers[dom];
      let cx = 0;
      let cz = 0;
      for (const u of g) {
        cx += u.x;
        cz += u.z;
      }
      cx /= g.length;
      cz /= g.length;
      const dir = hypot(x - cx, z - cz) > 0.5 ? atan2(x - cx, z - cz) : g[0].dir;
      const sp = Math.min(...g.map((u) => this.S(u).speed));
      const team = this.players[g[0].owner].team;
      const S = g.length > 1 ? this.slots(g, x, z, form, dir) : [[g[0], x, z]];
      for (let [u, a, b] of S) {
        a = Math.max(0.5, Math.min(this.N - 0.5, a));
        b = Math.max(0.5, Math.min(this.N - 0.5, b));
        if (dom !== 'air') {
          const D = DOM[dom];
          const c = this.nav.compAt(u.x, u.z, D);
          const q = this.nav.nearest(a, b, D, c, team);
          if (!q) {
            continue;
          }
          [a, b] = q;
        }
        this.give(
          u,
          { t, x: a, z: b, dir, ...(t === 'patrol' ? { ax: u.x, az: u.z } : {}) },
          queue,
        );
        if (g.length > 1) {
          u.vcap = sp;
        }
      }
    }
  }

  canHit(u, t) {
    const d = UNITS[u.type];
    if (!d.atk || t.dead || t.inside) {
      return false;
    }
    return !(t.k === 'u' && UNITS[t.type].domain === 'air') || !!d.aa;
  }

  // Context command, like a right-click.
  // Entering a town center, tower or castle needs `into`: a plain click beside one must not make people vanish inside.
  smart(pid, ids, x, z, tid, form, queue, dry, into) {
    const us = this.mine(pid, ids);
    const t = tid && this.get(tid);
    if (!us.length) {
      return null;
    }
    const movers = [];
    let kind = 'move';
    for (const u of us) {
      const d = UNITS[u.type];
      const v = d.cat === 'villager';
      let o = null;
      if (t && !t.dead) {
        if (t.k === 'r') {
          if (t.type === 'relic') {
            if (d.cat === 'monk' && !u.relic) {
              o = { t: 'relic', id: t.id };
            }
          } else if (t.type === 'fish' ? u.type === 'fishingShip' : v) {
            o = { t: 'gather', id: t.id, res: t.type };
          }
        } else if (
          (t.k === 'u' && t.owner === 0) ||
          (t.k === 'u' && UNITS[t.type].cat === 'animal')
        ) {
          o =
            v && UNITS[t.type].food
              ? { t: 'gather', id: t.id, res: 'carcass' }
              : this.canHit(u, t) && t.owner !== pid
                ? { t: 'attack', id: t.id }
                : null;
        } else if (this.foe(pid, t.owner)) {
          o =
            d.cat === 'monk' && t.k === 'u'
              ? { t: 'convert', id: t.id, p: 0 }
              : this.canHit(u, t)
                ? { t: 'attack', id: t.id }
                : null;
        } else if (t.k === 'b') {
          const bd = BUILDINGS[t.type];
          if (v && !t.done) {
            o = { t: 'build', id: t.id };
          } else if (v && t.type === 'farm' && t.owner === pid) {
            o = { t: 'gather', id: t.id, res: 'farm' };
          } else if (v && u.carry?.n && bd.drop?.includes(u.carry.k)) {
            o = { t: 'deposit', id: t.id };
          } else if (u.type === 'fishingShip' && t.type === 'dock' && u.carry?.n) {
            o = { t: 'deposit', id: t.id };
          } else if (u.relic && t.type === 'shrine') {
            o = { t: 'garrison', id: t.id };
          } else if (v && t.hp < t.max) {
            o = { t: 'repair', id: t.id };
          } else if (
            into &&
            bd.garrison &&
            d.cat !== 'siege' &&
            d.domain !== 'air' &&
            d.domain !== 'water'
          ) {
            o = { t: 'garrison', id: t.id };
          }
        } else if (t.k === 'u') {
          if (UNITS[t.type].cap && t !== u && d.domain !== 'water' && d.domain !== 'air') {
            o = { t: 'garrison', id: t.id };
          } else if (d.cat === 'monk' && t.hp < t.max) {
            o = { t: 'heal', id: t.id };
          } else if (
            v &&
            (UNITS[t.type].cat === 'ship' || UNITS[t.type].cat === 'siege') &&
            t.hp < t.max
          ) {
            o = { t: 'repair', id: t.id };
          }
        }
      }
      if (o) {
        kind = o.t;
        if (!dry) {
          this.give(u, o, queue);
        }
      } else {
        movers.push(u);
      }
    }
    if (dry) {
      return kind;
    }
    if (movers.length && t && t.k === 'b' && !t.dead && !BUILDINGS[t.type].walk) {
      // nothing to do at this building: walk up to its near side, unless the ground clicked on is on this side of it already
      let cx = 0;
      let cz = 0;
      let cross = false;
      for (const u of movers) {
        cx += u.x / movers.length;
        cz += u.z / movers.length;
      }
      for (let i = 0; i <= 32 && !cross; i++) {
        const X = cx + ((x - cx) * i) / 32;
        const Z = cz + ((z - cz) * i) / 32;
        cross = X > t.tx - 0.3 && X < t.tx + t.w + 0.3 && Z > t.tz - 0.3 && Z < t.tz + t.d + 0.3;
      }
      if (cross) {
        x = Math.max(t.tx - 0.7, Math.min(t.tx + t.w + 0.7, cx));
        z = Math.max(t.tz - 0.7, Math.min(t.tz + t.d + 0.7, cz));
      }
    }
    if (movers.length) {
      this.moveGroup(movers, x, z, 'move', form, queue);
    }
    // landing: a loaded transport ordered onto land unloads there
    for (const u of movers) {
      if (
        UNITS[u.type].cap &&
        this.cargo(u).length &&
        this.nav.pass(x, z, 0, -1) &&
        !this.nav.pass(x, z, 1, -1)
      ) {
        this.give(u, { t: 'unload', x, z }, queue);
      }
    }
    return kind;
  }

  // Someone shut in between houses and trees squeezes out when given an order. Walls, gates, water and other people's buildings still hold.
  unpen(pid, ids) {
    const n = this.nav;
    const team = this.players[pid].team;
    for (const u of this.mine(pid, ids)) {
      const D = DOM[UNITS[u.type].domain];
      if (D === undefined || !n.pocket(u.x, u.z, D)) {
        continue;
      }
      const q = n.roomy(u.x, u.z, D, team, 5);
      if (!q) {
        continue;
      }
      let ok = true;
      for (let i = 0; i <= 24 && ok; i++) {
        const x = u.x + ((q[0] - u.x) * i) / 24;
        const z = u.z + ((q[1] - u.z) * i) / 24;
        if (n.pass(x, z, D, team)) {
          continue;
        }
        const o = this.get(this.occ[(z | 0) * this.N + (x | 0)]);
        ok =
          !!o &&
          (o.k === 'r' || (o.owner === pid && !BUILDINGS[o.type].wall && !BUILDINGS[o.type].gate));
      }
      if (ok) {
        [u.x, u.z] = q;
        u.path = null;
      }
    }
  }

  cargo(e) {
    return e.k === 'b'
      ? e.gar.map((i) => this.get(i)).filter(Boolean)
      : (e.gar || []).map((i) => this.get(i)).filter(Boolean);
  }

  stop(pid, ids) {
    for (const u of this.mine(pid, ids)) {
      this.give(u, null);
      u.ord = null;
    }
  }

  build(pid, ids, bid, queue) {
    for (const u of this.mine(pid, ids)) {
      if (u.type === 'villager') {
        this.give(u, { t: 'build', id: bid }, queue);
      }
    }
  }

  train(pid, bid, type, dry) {
    const b = this.get(bid);
    const p = this.players[pid];
    if (!b || b.owner !== pid || !b.done || !unlockedUnits(p.faction, b.type).includes(type)) {
      return 'Unavailable';
    }
    const why = this.unitOk(p, type);
    if (why) {
      return why;
    }
    const c = p.us[type].cost;
    if (!this.can(p, c)) {
      return 'Not enough resources';
    }
    if (b.q.length >= 15) {
      return 'Queue is full';
    }
    if (dry) {
      return null;
    }
    this.pay(p, c);
    b.q.push({ k: 'u', id: type, t: 0, c });
    return null;
  }

  research(pid, bid, id, dry) {
    const b = this.get(bid);
    const p = this.players[pid];
    if (!b || b.owner !== pid || !b.done || TECHS[id].at !== b.type) {
      return 'Unavailable';
    }
    const why = this.techOk(p, id) || (this.researching(p, id) ? 'Already in progress' : null);
    if (why) {
      return why;
    }
    const c = this.tCost(p, id);
    if (!this.can(p, c)) {
      return 'Not enough resources';
    }
    if (dry) {
      return null;
    }
    this.pay(p, c);
    b.q.push({ k: 't', id, t: 0, c });
    return null;
  }

  cancel(pid, bid, i) {
    const b = this.get(bid);
    if (!b || b.owner !== pid) {
      return;
    }
    const q = b.q.splice(i, 1)[0];
    if (q) {
      this.pay(this.players[pid], q.c, -1);
    }
  }

  destroy(pid, ids) {
    for (const i of ids) {
      const e = this.get(i);
      if (!e || e.owner !== pid) {
        continue;
      }
      if (e.k === 'b') {
        if (!e.done) {
          this.pay(this.players[pid], this.bCost(this.players[pid], e.type), -(1 - e.prog));
        }
        this.removeB(e);
      } else {
        this.kill(e, null);
      }
    }
  }

  trade(pid, k, buy, dry) {
    const p = this.players[pid];
    if (!this.has(p, 'market')) {
      return 'Needs a Market';
    }
    const pr = p.market[k];
    const fee = Math.max(0.05, p.m.fee);
    if (buy) {
      const c = Math.round(pr * (1 + fee));
      if (p.res.g < c) {
        return 'Not enough gold';
      }
      if (dry) {
        return null;
      }
      p.res.g -= c;
      p.res[k] += 100;
      p.market[k] = Math.min(900, pr + 3);
    } else {
      if (p.res[k] < 100) {
        return 'Not enough to sell';
      }
      if (dry) {
        return null;
      }
      p.res[k] -= 100;
      p.res.g += Math.round(pr * (1 - fee));
      p.market[k] = Math.max(20, pr - 3);
    }
    return null;
  }

  eject(e, all = true) {
    const out = this.cargo(e);
    e.gar = [];
    for (const u of out) {
      u.inside = 0;
      const D = DOM[UNITS[u.type].domain];
      const q = this.exitSpot(e, D, e.rally) || [e.x, e.z];
      [u.x, u.z] = q;
      u.px = u.x;
      u.pz = u.z;
      u.path = null;
      u.ord = null;
      if (u.prev) {
        u.ord = u.prev;
        u.prev = null;
      }
    }
    return out;
  }

  bell(pid) {
    const v = this.units.filter((u) => u.owner === pid && u.type === 'villager');
    const inn = v.filter((u) => u.inside);
    if (inn.length) {
      for (const b of this.blds) {
        if (b.owner === pid && b.gar.length) {
          const mil = b.gar.filter((i) => this.get(i)?.type !== 'villager');
          b.gar = b.gar.filter((i) => this.get(i)?.type === 'villager');
          this.eject(b);
          b.gar = mil;
        }
      }
      return false;
    }
    const homes = this.blds.filter((b) => b.owner === pid && b.done && BUILDINGS[b.type].garrison);
    for (const u of v) {
      const h = homes
        .filter((b) => this.nav.touches(this.rectOf(b), 0, this.nav.compAt(u.x, u.z, 0)))
        .sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z))[0];
      if (h) {
        const o = u.ord;
        this.give(u, { t: 'garrison', id: h.id });
        u.prev = o;
      }
    }
    return true;
  }

  exitSpot(e, D, to) {
    const r = this.rectOf(e);
    const c = [];
    const m = e.k === 'u' ? 2 : 1;
    for (let z = Math.floor(r.z0) - m; z < Math.ceil(r.z1) + m; z++) {
      for (let x = Math.floor(r.x0) - m; x < Math.ceil(r.x1) + m; x++) {
        if (D === undefined || this.nav.pass(x, z, D, this.players[e.owner].team)) {
          c.push([x + 0.3 + this.R() * 0.4, z + 0.3 + this.R() * 0.4]);
        }
      }
    }
    if (D !== undefined) {
      const open = c.filter((q) => !this.nav.pocket(q[0], q[1], D));
      if (open.length) {
        c.splice(0, c.length, ...open);
      }
    }
    if (!c.length) {
      return this.nav.nearest(e.x, e.z, D ?? 0, 0, -1, 14);
    }
    const g = to || { x: e.x + 1, z: e.z + 9 };
    c.sort((a, b) => hypot(a[0] - g.x, a[1] - g.z) - hypot(b[0] - g.x, b[1] - g.z));
    return c[Math.floor(this.R() * Math.min(3, c.length))];
  }

  // ------------------------------------------------------------ main step
  step() {
    this.tick++;
    this.time += DT;
    this.budget = 7000;
    const T = this.tick;
    if (this.nav.dirty && T % 6 === 0) {
      this.nav.regions();
    }
    for (const u of this.units) {
      u.px = u.x;
      u.pz = u.z;
      u.mv = 0;
    }
    this.hash();
    if (T % 10 === 1) {
      for (const p of this.players) {
        if (p.id) {
          p.pop = 0;
          p.cap = 0;
          for (const b of this.blds) {
            if (b.owner === p.id && b.done) {
              p.cap += this.S(b).pop || 0;
            }
          }
          p.cap = Math.min(p.cap, this.cfg.popCap || 200);
          for (const u of this.units) {
            if (u.owner === p.id) {
              p.pop += UNITS[u.type].pop;
            }
          }
        }
      }
    }
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (!u.dead) {
        this.unit(u);
      }
    }
    this.separate();
    for (const b of [...this.blds]) {
      this.building(b);
    }
    this.projectiles();
    if (this.units.some((u) => u.dead)) {
      this.units = this.units.filter((u) => !u.dead);
      this.hash();
    }
    for (const p of this.players) {
      if (p.id && !p.dead) {
        if ((T + p.id * 2) % 6 === 0) {
          this.look(p);
        }
        if (p.ai && (T + p.id * 7) % Math.round(DIFFICULTY[p.aiLevel].think * 20) === 0) {
          think(this, p);
        }
      }
    }
    if (T % 20 === 0) {
      this.second();
    }
  }

  second() {
    // herds change hands
    for (const u of this.units) {
      if (UNITS[u.type].herd) {
        let best = null;
        let bd = 9.5;
        let own = false;
        this.near(u.x, u.z, 3.1, (v) => {
          if (v.owner && UNITS[v.type].cat !== 'animal') {
            if (v.owner === u.owner) {
              own = true;
            }
            const d = sq(v.x - u.x) + sq(v.z - u.z);
            if (d < bd) {
              bd = d;
              best = v;
            }
          }
        });
        if (best && !own && best.owner !== u.owner) {
          u.owner = best.owner;
          if (best.owner) {
            this.ev.push({ t: 'herd', x: u.x, z: u.z, p: best.owner });
          }
        }
      }
    }
    for (const b of this.blds) {
      if (b.relics) {
        this.players[b.owner].res.g += b.relics * 0.75;
      }
    }
    // victory
    if (this.over) {
      return;
    }
    const relicsAll =
      this.blds.reduce((s, b) => s + b.relics, 0) +
      this.ress.filter((r) => r.type === 'relic').length +
      this.units.filter((u) => u.relic).length;
    for (const p of this.players) {
      if (p.id && !p.dead) {
        const u = this.units.some((u) => u.owner === p.id && UNITS[u.type].cat !== 'animal');
        const v = this.units.some((u) => u.owner === p.id && u.type === 'villager');
        const key = this.blds.some(
          (b) =>
            b.owner === p.id &&
            !BUILDINGS[b.type].wall &&
            !['house', 'farm', 'tower'].includes(b.type),
        );
        if (
          (!u && !key) ||
          (p.aiLevel &&
            !v &&
            (!this.has(p, 'tc') || p.res.f < 50) &&
            this.units.filter((u) => u.owner === p.id).length < 6)
        ) {
          this.defeat(p);
          continue;
        }
        const w = this.blds.some((b) => b.owner === p.id && b.type === 'wonder' && b.done);
        const rel =
          relicsAll > 1 &&
          this.blds.reduce((s, b) => s + (b.owner === p.id ? b.relics : 0), 0) === relicsAll;
        for (const [on, key2] of [
          [w, 'wonder'],
          [rel, 'relics'],
        ]) {
          const k = p.id + key2;
          if (on) {
            if (!(k in this.hold)) {
              this.hold[k] = HOLD;
              this.ev.push({ t: 'hold', p: p.id, why: key2 });
            } else if (--this.hold[k] <= 0) {
              return this.win(p.team, key2);
            }
          } else {
            delete this.hold[k];
          }
        }
      }
    }
    const teams = new Set(this.players.filter((p) => p.id && !p.dead).map((p) => p.team));
    if (teams.size === 1) {
      this.win([...teams][0], 'conquest');
    }
  }

  win(team, why) {
    this.over = { team, why, time: this.time };
    this.ev.push({ t: 'over', team, why });
  }

  hash() {
    const { HC, head } = this;
    head.fill(-1);
    this.nxt.length = this.units.length;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (u.dead || u.inside) {
        continue;
      }
      const c = Math.min(HC - 1, (u.z / 2) | 0) * HC + Math.min(HC - 1, (u.x / 2) | 0);
      this.nxt[i] = head[c];
      head[c] = i;
    }
  }

  near(x, z, r, f) {
    const { HC, head, nxt, units } = this;
    const a0 = Math.max(0, ((x - r) / 2) | 0);
    const a1 = Math.min(HC - 1, ((x + r) / 2) | 0);
    const b0 = Math.max(0, ((z - r) / 2) | 0);
    const b1 = Math.min(HC - 1, ((z + r) / 2) | 0);
    const r2 = r * r;
    for (let b = b0; b <= b1; b++) {
      for (let a = a0; a <= a1; a++) {
        for (let i = head[b * HC + a]; i >= 0; i = nxt[i]) {
          const u = units[i];
          if (!u.dead && !u.inside && sq(u.x - x) + sq(u.z - z) <= r2) {
            f(u);
          }
        }
      }
    }
  }

  separate() {
    for (const u of this.units) {
      if (u.dead || u.inside) {
        continue;
      }
      const d = UNITS[u.type];
      const air = d.domain === 'air';
      const busy = u.busy;
      let px = 0;
      let pz = 0;
      if (busy && d.cat === 'villager') {
        continue;
      }
      this.near(u.x, u.z, u.r + 1.3, (v) => {
        if (v === u) {
          return;
        }
        const e = UNITS[v.type];
        if ((e.domain === 'air') !== air || (v.busy && e.cat === 'villager')) {
          return;
        }
        const dx = u.x - v.x;
        const dz = u.z - v.z;
        const m = (u.r + v.r) * (air ? 0.8 : 0.92);
        const D = hypot(dx, dz);
        if (D >= m) {
          return;
        }
        const w = (m - D) * 0.32 * Math.min(1.6, v.r / u.r) * (busy ? 0.25 : 1);
        if (D < 0.01) {
          px += sin(u.id) * 0.05;
          pz += cos(u.id) * 0.05;
        } else {
          px += (dx / D) * w;
          pz += (dz / D) * w;
        }
      });
      if (px || pz) {
        const L = hypot(px, pz);
        const m = Math.min(1, 0.09 / L);
        this.shift(u, px * m, pz * m);
      }
      if (u.want) {
        const mv = hypot(u.x - u.px, u.z - u.pz);
        if (mv < u.want * 0.3) {
          u.stuck += DT;
        } else {
          u.stuck = Math.max(0, u.stuck - DT * 2);
          if (mv > u.want * 0.7 && u.stuck === 0) {
            u.sn = Math.max(0, u.sn - 0.02);
          }
        }
        u.want = 0;
      }
      u.x = Math.max(0.3, Math.min(this.N - 0.3, u.x));
      u.z = Math.max(0.3, Math.min(this.N - 0.3, u.z));
    }
  }

  shift(u, dx, dz) {
    const d = UNITS[u.type];
    if (d.domain === 'air') {
      u.x += dx;
      u.z += dz;
      return;
    }
    const D = DOM[d.domain];
    const t = this.players[u.owner].team;
    const n = this.nav;
    if (!n.pass(u.x, u.z, D, t)) {
      const q = n.nearest(u.x, u.z, D, 0, t, 12);
      if (q) {
        const a = q[0] - u.x;
        const b = q[1] - u.z;
        const L = hypot(a, b) || 1;
        u.x += (a / L) * Math.min(L, 0.15);
        u.z += (b / L) * Math.min(L, 0.15);
      }
      return;
    }
    if (n.pass(u.x + dx, u.z + dz, D, t)) {
      u.x += dx;
      u.z += dz;
    } else if (n.pass(u.x + dx, u.z, D, t)) {
      u.x += dx;
    } else if (n.pass(u.x, u.z + dz, D, t)) {
      u.z += dz;
    }
  }

  // ------------------------------------------------------------ movement
  toward(u, x, z, sp) {
    const dx = x - u.x;
    const dz = z - u.z;
    const L = hypot(dx, dz);
    if (L < 1e-3) {
      return;
    }
    const st = Math.min(L, sp * DT);
    u.dir = angLerp(u.dir, atan2(dx, dz), u.r > 0.7 ? 0.16 : 0.3);
    this.shift(u, (dx / L) * st, (dz / L) * st);
    u.want = st;
    u.mv = 1;
  }

  go(u, rect, reach) {
    // 1 arrived, 0 on the way, -1 cannot
    const d = this.S(u);
    const dist = rectDist(u.x, u.z, rect);
    if (dist <= reach) {
      u.path = null;
      return 1;
    }
    const sp = u.vcap ? Math.min(u.vcap, d.speed) : d.speed;
    const nx = Math.max(rect.x0, Math.min(rect.x1, u.x));
    const nz = Math.max(rect.z0, Math.min(rect.z1, u.z));
    if (d.domain === 'air') {
      this.toward(u, nx, nz, sp);
      return 0;
    }
    const D = DOM[d.domain];
    const team = this.players[u.owner].team;
    const cx = (rect.x0 + rect.x1) / 2;
    const cz = (rect.z0 + rect.z1) / 2;
    if (u.stuck > 0.7) {
      u.path = null;
      u.stuck = 0;
      u.sn++;
      u.rp = 0;
      if (u.sn > 4) {
        u.sn = 0;
        return -1;
      }
    }
    if (!u.path || hypot(u.gx - cx, u.gz - cz) > (dist > 8 ? 1.5 : 0.5)) {
      if ((u.rp || 0) <= this.tick) {
        if (this.budget <= 0) {
          return 0;
        }
        u.gx = cx;
        u.gz = cz;
        u.pi = 0;
        if (
          dist < 16 &&
          this.nav.pass(nx, nz, D, team) &&
          this.nav.clear(u.x, u.z, nx, nz, D, team)
        ) {
          u.path = [[nx, nz]];
          u.part = false;
          this.budget -= 20;
        } else {
          u.path = this.nav.find(u.x, u.z, rect, Math.max(reach, 0.72), D, team) || [];
          u.part = this.nav.partial;
          this.budget -= this.nav.exp + 40;
        }
        u.rp = this.tick + (u.part ? 30 : 7);
      } else if (!u.path) {
        return 0;
      }
    }
    while (
      u.pi < u.path.length &&
      hypot(u.path[u.pi][0] - u.x, u.path[u.pi][1] - u.z) <
        (u.pi === u.path.length - 1 ? 0.12 : 0.4)
    ) {
      u.pi++;
    }
    if (u.pi >= u.path.length) {
      if (u.part) {
        u.path = null;
        return -1;
      }
      this.toward(u, nx, nz, sp);
      return 0;
    }
    this.toward(u, u.path[u.pi][0], u.path[u.pi][1], sp);
    return 0;
  }

  dist(u, t) {
    return t.k === 'u' || t.type === 'carcass'
      ? hypot(u.x - t.x, u.z - t.z) - (t.r || 0)
      : rectDist(u.x, u.z, this.rectOf(t));
  }

  reachFor(u, t) {
    const d = this.S(u);
    return d.range && !(d.cat === 'villager')
      ? d.range + (t.k === 'u' ? t.r : 0)
      : t.k === 'u'
        ? u.r + t.r + 0.22
        : Math.max(0.82, u.r + 0.4);
  }

  goTo(u, t, reach) {
    return this.go(u, this.rectOf(t), reach);
  }

  reachable(u, t) {
    const d = UNITS[u.type];
    if (d.domain === 'air') {
      return true;
    }
    const D = DOM[d.domain];
    const c = this.nav.compAt(u.x, u.z, D);
    if (!c) {
      return true;
    }
    return this.nav.touches(
      t.k === 'u' ? { x0: t.x, z0: t.z, x1: t.x, z1: t.z } : this.rectOf(t),
      D,
      c,
      Math.max(1, Math.floor(d.range)),
    );
  }

  // ------------------------------------------------------------ units
  unit(u) {
    const d = this.S(u);
    u.busy = false;
    if (u.cd > 0) {
      u.cd -= DT;
    }
    if (u.inside) {
      if (u.hp < u.max) {
        u.hp = Math.min(u.max, u.hp + 0.6 * DT * 5);
      }
      return;
    }
    if (d.regen && u.hp < u.max) {
      u.hp = Math.min(u.max, u.hp + d.regen * DT);
    }
    if (u.life && (u.life -= DT) <= 0) {
      return this.kill(u, null);
    }
    if (u.sw >= 0) {
      u.sw += DT;
      if (!u.hitDone && u.sw >= 0.32) {
        u.hitDone = true;
        this.strike(u, d);
      }
      if (u.sw > 0.75) {
        u.sw = -1;
      }
    }
    if (d.cat === 'animal') {
      return this.animal(u, d);
    }
    const o = u.ord;
    if (!o) {
      return this.idle(u, d);
    }
    switch (o.t) {
      case 'move': {
        const a = this.go(u, { x0: o.x, z0: o.z, x1: o.x, z1: o.z }, 0.15);
        if (a || (u.sn > 1 && hypot(u.x - o.x, u.z - o.z) < 2.5)) {
          if (o.dir !== undefined && !u.q.length && d.domain !== 'air') {
            u.face = o.dir;
          }
          this.next(u);
          u.home = { x: u.x, z: u.z };
        }
        break;
      }
      case 'amove':
      case 'patrol': {
        let t = u.tgt && this.get(u.tgt);
        if (
          t &&
          (t.dead || !this.canHit(u, t) || this.dist(u, t) > d.los + 3 || !this.sees(u.owner, t))
        ) {
          t = null;
          u.tgt = 0;
          u.path = null;
        }
        if (!t && (this.tick + u.id) % 6 === 0) {
          t = this.acquire(u, d, d.los);
          if (t) {
            u.tgt = t.id;
            u.path = null;
          }
        }
        if (t) {
          if (this.fight(u, d, t) < 0) {
            u.tgt = 0;
            u.path = null;
            u.skip = t.id;
          }
          break;
        }
        const a = this.go(u, { x0: o.x, z0: o.z, x1: o.x, z1: o.z }, 0.3);
        if (a || (u.sn > 1 && hypot(u.x - o.x, u.z - o.z) < 3)) {
          if (o.t === 'patrol') {
            [o.x, o.z, o.ax, o.az] = [o.ax, o.az, o.x, o.z];
            u.path = null;
            u.sn = 0;
          } else {
            this.next(u);
            u.home = { x: u.x, z: u.z };
          }
        }
        break;
      }
      case 'attack': {
        const t = this.get(o.id);
        if (!t || t.dead || !this.canHit(u, t) || (!this.foe(u.owner, t.owner) && !o.force)) {
          this.next(u);
          if (!u.ord && !o.auto) {
            this.look4(u, d);
          }
          break;
        }
        if (o.auto) {
          if (!this.sees(u.owner, t)) {
            this.next(u);
            break;
          }
          if (u.stance === 'defensive' && u.home && hypot(u.x - u.home.x, u.z - u.home.z) > 7) {
            const h = u.home;
            this.give(u, { t: 'move', x: h.x, z: h.z });
            break;
          }
          if (u.stance === 'stand' && this.dist(u, t) > this.reachFor(u, t) - (t.r || 0) + 0.3) {
            this.next(u);
            break;
          }
          if ((this.tick + u.id) % 30 === 0 && t.k === 'b') {
            const n = this.acquire(u, d, d.los);
            if (n && n.k === 'u') {
              o.id = n.id;
              u.path = null;
            }
          }
        }
        if (this.fight(u, d, t) < 0) {
          u.skip = t.id;
          this.next(u);
        }
        break;
      }
      case 'gather':
        this.gather(u, d, o);
        break;
      case 'deposit': {
        const t = this.get(o.id);
        if (!t || t.dead || !t.done || !u.carry) {
          this.next(u);
          break;
        }
        const a = this.goTo(u, t, 0.9);
        if (a > 0) {
          this.unloadRes(u);
          this.next(u);
        } else if (a < 0) {
          this.next(u);
        }
        break;
      }
      case 'build':
      case 'repair':
        this.construct(u, d, o);
        break;
      case 'garrison': {
        const t = this.get(o.id);
        if (!t || t.dead || (t.k === 'b' && !t.done)) {
          this.next(u);
          break;
        }
        const cap = t.k === 'b' ? BUILDINGS[t.type].garrison || 0 : UNITS[t.type].cap || 0;
        const a = this.goTo(u, t, t.k === 'u' ? 2.2 : 0.95);
        if (a > 0) {
          if (u.relic && t.type === 'shrine') {
            t.relics++;
            u.relic = 0;
            this.next(u);
            this.ev.push({ t: 'relic', p: u.owner, x: t.x, z: t.z });
          } else if ((t.gar ||= []).length < cap) {
            const pv = u.prev;
            this.drop(u);
            u.ord = null;
            u.q = [];
            u.prev = pv;
            u.inside = t.id;
            t.gar.push(u.id);
            u.path = null;
            if (u.carry && t.k === 'b' && BUILDINGS[t.type].drop?.includes(u.carry.k)) {
              this.unloadRes(u);
            }
          } else {
            this.next(u);
          }
        } else if (a < 0) {
          this.next(u);
        }
        break;
      }
      case 'unload': {
        const a = this.go(u, { x0: o.x, z0: o.z, x1: o.x, z1: o.z }, 2.4);
        const near = this.nav.touches(
          { x0: u.x, z0: u.z, x1: u.x, z1: u.z },
          0,
          this.nav.compAt(o.x, o.z, 0),
          2,
        );
        if (a !== 0 || (near && u.sn > 0)) {
          if (near) {
            this.eject(u);
          }
          this.next(u);
        }
        break;
      }
      case 'heal': {
        const t = this.get(o.id);
        if (!t || t.dead || t.inside || t.hp >= t.max) {
          this.next(u);
          break;
        }
        const a = this.goTo(u, t, 3.5);
        if (a > 0) {
          u.busy = true;
          u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.3);
          t.hp = Math.min(t.max, t.hp + 3 * DT);
          if (this.tick % 16 === 0) {
            u.sw = 0;
            u.hitDone = true;
            this.ev.push({ t: 'heal', x: t.x, z: t.z, id: t.id });
          }
        } else if (a < 0) {
          this.next(u);
        }
        break;
      }
      case 'convert': {
        const t = this.get(o.id);
        if (!t || t.dead || t.inside || !this.foe(u.owner, t.owner)) {
          this.next(u);
          break;
        }
        const a = this.goTo(u, t, d.range);
        if (a > 0) {
          u.busy = true;
          u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.3);
          if (this.tick % 14 === 0) {
            u.sw = 0;
            u.hitDone = true;
            this.ev.push({ t: 'chant', x: t.x, z: t.z, id: t.id, from: u.id });
          }
          const tg = UNITS[t.type];
          o.p +=
            (DT * this.players[u.owner].m.convert) /
            (tg.tags.includes('heavy') ? 11 : tg.tags.includes('unique') ? 9 : 6.5);
          if (o.p >= 1) {
            this.convert(t, u.owner);
            this.next(u);
          }
        } else {
          o.p = Math.max(0, o.p - DT * 0.1);
          if (a < 0) {
            this.next(u);
          }
        }
        break;
      }
      case 'relic': {
        const t = this.get(o.id);
        if (!t || t.dead) {
          this.next(u);
          break;
        }
        const a = this.goTo(u, t, 0.7);
        if (a > 0) {
          u.relic = 1;
          this.removeRes(t);
          this.next(u);
          const s = this.blds
            .filter((b) => b.owner === u.owner && b.type === 'shrine' && b.done)
            .sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z))[0];
          if (s && !u.ord) {
            this.give(u, { t: 'garrison', id: s.id });
          }
        } else if (a < 0) {
          this.next(u);
        }
        break;
      }
      default:
        this.next(u);
    }
  }

  convert(t, owner) {
    const old = t.owner;
    this.drop(t);
    t.owner = owner;
    t.ord = null;
    t.q = [];
    t.path = null;
    t.tgt = 0;
    const d = this.S(t);
    const f = t.hp / t.max;
    t.max = d.hp;
    t.hp = Math.max(1, d.hp * f);
    this.players[owner].stat.converted++;
    this.ev.push({ t: 'converted', x: t.x, z: t.z, p: owner, old, id: t.id });
  }

  idle(u, d) {
    if (u.face !== undefined) {
      u.dir = angLerp(u.dir, u.face, 0.12);
      if (Math.abs(sin(u.face - u.dir)) < 0.05) {
        u.face = undefined;
      }
    }
    if (d.cat === 'monk') {
      if ((this.tick + u.id) % 12 === 0) {
        let b = null;
        let m = 1;
        this.near(u.x, u.z, 7, (v) => {
          if (
            v !== u &&
            v.owner &&
            !this.foe(u.owner, v.owner) &&
            UNITS[v.type].cat !== 'ship' &&
            UNITS[v.type].cat !== 'siege' &&
            v.hp / v.max < m - 0.02
          ) {
            m = v.hp / v.max;
            b = v;
          }
        });
        if (b) {
          u.ord = { t: 'heal', id: b.id };
        }
      }
      return;
    }
    if (d.atk && u.stance !== 'passive' && (this.tick + u.id) % 7 === 0) {
      this.look4(u, d);
    }
  }

  look4(u, d) {
    if (d.cat === 'villager' || !d.atk || u.stance === 'passive') {
      return;
    }
    const R =
      u.stance === 'stand'
        ? this.reachFor(u, u)
        : u.stance === 'defensive'
          ? Math.min(d.los, 6)
          : d.los;
    const t = this.acquire(u, d, R);
    if (t) {
      u.home ||= { x: u.x, z: u.z };
      u.ord = { t: 'attack', id: t.id, auto: true };
      u.path = null;
      u.sn = 0;
    }
  }

  sees(pid, t) {
    const p = this.players[pid];
    if (!p.vis) {
      return true;
    }
    if (t.hid && this.foe(pid, t.owner)) {
      return false;
    }
    const N = this.N;
    if (t.k === 'b') {
      for (let z = t.tz; z < t.tz + t.d; z++) {
        for (let x = t.tx; x < t.tx + t.w; x++) {
          if (p.vis[z * N + x]) {
            return true;
          }
        }
      }
      return false;
    }
    return !!p.vis[(t.z | 0) * N + (t.x | 0)];
  }

  acquire(u, d, R) {
    let best = null;
    let bs = 1e9;
    const siege = d.siegeDmg || d.id === 'breacher';
    this.near(u.x, u.z, R + 1, (v) => {
      if (v.id === u.skip && this.tick % 100 < 80) {
        return;
      }
      if (v.owner === u.owner || !this.foe(u.owner, v.owner) || !this.canHit(u, v)) {
        return;
      }
      const e = UNITS[v.type];
      if ((v.owner === 0 && !e.hostile) || (e.cat === 'animal' && !e.hostile)) {
        return;
      }
      if (!this.sees(u.owner, v)) {
        return;
      }
      const D = hypot(v.x - u.x, v.z - u.z);
      if (D < d.minRange) {
        return;
      }
      let s =
        D +
        (e.cat === 'villager' ? 1.5 : 0) -
        (d.bonus[e.cat] || e.tags.some((t) => d.bonus[t]) ? 1.6 : 0);
      if (d.id === 'breacher') {
        s += 30;
      }
      if (s < bs && (d.range > 1.5 || this.reachable(u, v))) {
        bs = s;
        best = v;
      }
    });
    if (best && !siege) {
      return best;
    }
    for (const b of this.blds) {
      if (!this.foe(u.owner, b.owner) || b.dead) {
        continue;
      }
      const D = rectDist(u.x, u.z, this.rectOf(b));
      if (D > R) {
        continue;
      }
      const s =
        D +
        (siege ? -4 : 12) +
        (BUILDINGS[b.type].wall ? 12 : 0) -
        (BUILDINGS[b.type].arrows ? 2 : 0) +
        (b.type === 'farm' ? 20 : 0);
      if (s < bs && b.id !== u.skip && this.sees(u.owner, b) && this.reachable(u, b)) {
        bs = s;
        best = b;
      }
    }
    return best;
  }

  fight(u, d, t) {
    const reach = this.reachFor(u, t);
    const D = hypot(u.x - t.x, u.z - t.z);
    if (u.pass) {
      this.toward(u, u.pass.x, u.pass.z, d.speed);
      if (hypot(u.x - u.pass.x, u.z - u.pass.z) < 0.4 || this.tick > u.pass.t) {
        u.pass = null;
      }
      return 0;
    }
    if (d.minRange && t.k === 'u' && D < d.minRange) {
      return -1;
    }
    const a =
      u.stance === 'stand' && u.ord?.auto
        ? this.dist(u, t) + (t.k === 'u' ? t.r : 0) <= reach
          ? 1
          : 0
        : this.goTo(u, t, reach);
    if (a < 0) {
      return -1;
    }
    if (!a) {
      return 0;
    }
    u.busy = true;
    u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), u.r > 0.7 ? 0.2 : 0.35);
    if (u.cd <= 0 && u.sw < 0) {
      u.sw = 0;
      u.hitDone = false;
      u.cd = d.rate;
      u.aim = t.id;
      if (d.stealth) {
        u.lastAtk = this.tick;
      }
      if (d.rate < 0.7) {
        u.hitDone = true;
        u.sw = 0.3;
        this.strike(u, d);
      }
    }
    return 1;
  }

  strike(u, d) {
    const t = this.get(u.aim);
    if (!t || t.dead || t.inside) {
      return;
    }
    const dmg = {
      atk: d.atk,
      bonus: d.bonus,
      pierce: d.pierce,
      siege: d.siegeDmg,
      owner: u.owner,
      by: u.id,
      h: this.height(u.x, u.z),
    };
    if (d.cat === 'villager' && t.k === 'u' && UNITS[t.type].cat === 'animal') {
      this.shoot(u, t, 'javelin', { ...dmg, atk: 6 }, 0, 1);
      return;
    }
    if (d.proj) {
      const n = d.volley || 1;
      for (let i = 0; i < n; i++) {
        this.shoot(u, t, d.proj, dmg, d.splash || 0, 1, i * 0.07);
      }
      if (d.bomber) {
        const L = hypot(sin(u.dir), cos(u.dir));
        u.pass = {
          x: u.x + (sin(u.dir) / L) * 4.5,
          z: u.z + (cos(u.dir) / L) * 4.5,
          t: this.tick + 70,
        };
        u.pass.x = Math.max(1, Math.min(this.N - 1, u.pass.x));
        u.pass.z = Math.max(1, Math.min(this.N - 1, u.pass.z));
      }
      return;
    }
    if (this.dist(u, t) + (t.k === 'u' ? t.r : 0) > this.reachFor(u, t) * 1.5 + 0.5) {
      return;
    }
    this.ev.push({
      t: 'clash',
      x: (u.x + t.x) / 2,
      z: (u.z + t.z) / 2,
      big: d.r > 0.75,
      b: t.k === 'b',
    });
    this.hurt(t, dmg);
    if (d.splash) {
      this.near(t.x, t.z, d.splash + 0.4, (v) => {
        if (
          v !== t &&
          v.owner !== u.owner &&
          this.foe(u.owner, v.owner) &&
          v.owner &&
          this.canHit(u, v)
        ) {
          this.hurt(v, { ...dmg, atk: d.atk * 0.5 });
        }
      });
    }
  }

  shoot(u, t, kind, dmg, splash, acc, delay = 0) {
    const D = hypot(t.x - u.x, t.z - u.z);
    const T = kind === 'bomb' ? 0.7 : Math.max(0.12, D / PSPEED[kind]);
    let x = t.x;
    let z = t.z;
    if (t.k === 'u' && t.mv && this.players[u.owner].m.ballistics) {
      x += ((t.x - t.px) / DT) * T;
      z += ((t.z - t.pz) / DT) * T;
    }
    if (t.k === 'b') {
      x += (this.R() - 0.5) * t.w * 0.6;
      z += (this.R() - 0.5) * t.d * 0.6;
    }
    this.projs.push({
      kind,
      sx: u.x,
      sz: u.z,
      x,
      z,
      t: -delay,
      T,
      id: t.id,
      dmg,
      splash,
      from: u.id,
      fb: u.k === 'b',
      air: t.k === 'u' && UNITS[t.type].domain === 'air',
      fa: u.k === 'u' && UNITS[u.type].domain === 'air',
      n: this.nid++,
    });
    this.ev.push({ t: 'shot', kind, x: u.x, z: u.z, d: delay });
  }

  projectiles() {
    let k = 0;
    for (const p of this.projs) {
      p.t += DT;
      if (p.t < p.T) {
        this.projs[k++] = p;
        continue;
      }
      const t = this.get(p.id);
      if (p.splash) {
        this.ev.push({ t: 'boom', kind: p.kind, x: p.x, z: p.z, r: p.splash });
        let b = t && t.k === 'b' && !t.dead ? t : null;
        if (b) {
          this.hurt(b, p.dmg);
        } else {
          for (const c of this.blds) {
            if (this.foe(p.dmg.owner, c.owner) && rectDist(p.x, p.z, this.rectOf(c)) < 0.2) {
              this.hurt(c, p.dmg);
              break;
            }
          }
        }
        const hits = [];
        this.near(p.x, p.z, p.splash + 0.8, (v) => {
          if (
            v.owner &&
            this.foe(p.dmg.owner, v.owner) &&
            UNITS[v.type].domain !== 'air' &&
            hypot(v.x - p.x, v.z - p.z) < p.splash + v.r
          ) {
            hits.push(v);
          }
        });
        for (const v of hits) {
          this.hurt(
            v,
            hypot(v.x - p.x, v.z - p.z) > p.splash * 0.6 + v.r
              ? { ...p.dmg, atk: p.dmg.atk * 0.55 }
              : p.dmg,
          );
        }
      } else if (
        t &&
        !t.dead &&
        !t.inside &&
        (t.k === 'b' || hypot(t.x - p.x, t.z - p.z) < t.r + 0.75)
      ) {
        this.hurt(t, p.dmg);
      }
    }
    this.projs.length = k;
  }

  height(x, z) {
    const V = this.N + 1;
    const h = this.map.hgt;
    const X = Math.max(0, Math.min(this.N - 0.001, x));
    const Z = Math.max(0, Math.min(this.N - 0.001, z));
    const i = X | 0;
    const j = Z | 0;
    const u = X - i;
    const v = Z - j;
    return (
      (h[j * V + i] * (1 - u) + h[j * V + i + 1] * u) * (1 - v) +
      (h[(j + 1) * V + i] * (1 - u) + h[(j + 1) * V + i + 1] * u) * v
    );
  }

  damage(t, m) {
    const d = this.S(t);
    const isB = t.k === 'b';
    const def = isB ? BUILDINGS[t.type] : UNITS[t.type];
    let a = Math.max(0, m.atk - (m.pierce ? d.pAr : d.mAr));
    let b = 0;
    if (isB) {
      b += m.bonus.building || 0;
      if (def.wall) {
        b += m.bonus.wall || 0;
      }
      if (m.siege && def.wall) {
        a *= 0.7;
      }
    } else {
      b += m.bonus[def.cat] || 0;
      for (const g of def.tags) {
        b += m.bonus[g] || 0;
      }
    }
    let x = Math.max(1, a + b);
    const dh = m.h - this.height(t.x, t.z);
    if (!isB && dh > 0.45) {
      x *= 1.25;
    } else if (!isB && dh < -0.45) {
      x *= 0.8;
    }
    return x;
  }

  hurt(t, m) {
    if (t.dead) {
      return;
    }
    const by = this.get(m.by);
    t.hp -= this.damage(t, m);
    t.lastHit = this.tick;
    const p = this.players[t.owner];
    if (t.owner && t.owner !== m.owner && this.tick > p.alarm) {
      p.alarm = this.tick + 160;
      this.ev.push({ t: 'alarm', p: t.owner, x: t.x, z: t.z, b: t.k === 'b' });
    }
    if (t.owner && by && p.ai && this.foe(t.owner, m.owner)) {
      p.ai.threat = { x: t.x, z: t.z, t: this.tick, id: by.id };
    }
    if (t.hp <= 0) {
      return t.k === 'b' ? this.removeB(t, false, m.owner) : this.kill(t, m);
    }
    if (t.k !== 'u') {
      return;
    }
    const d = UNITS[t.type];
    if (d.stealth) {
      t.lastAtk = this.tick;
    }
    if (d.cat === 'animal') {
      if (by && d.flee) {
        const a = atan2(t.x - by.x, t.z - by.z) + (this.R() - 0.5);
        t.run = { x: t.x + sin(a) * 6, z: t.z + cos(a) * 6, t: this.tick + 70 };
      } else if (by && by.k === 'u' && d.atk) {
        t.foe = by.id;
        this.near(t.x, t.z, 4, (v) => {
          if (v.type === t.type && !v.foe) {
            v.foe = by.id;
          }
        });
      }
      return;
    }
    if (
      by &&
      by.k === 'u' &&
      !by.dead &&
      !t.ord &&
      t.stance !== 'passive' &&
      this.canHit(t, by) &&
      this.reachable(t, by) &&
      t.stance !== 'stand'
    ) {
      t.home ||= { x: t.x, z: t.z };
      t.ord = { t: 'attack', id: by.id, auto: true };
      t.path = null;
    } else if (by && by.k === 'u' && d.cat === 'villager' && !t.ord && this.canHit(t, by)) {
      t.ord = { t: 'attack', id: by.id, auto: true };
    }
  }

  kill(u, m) {
    if (u.dead) {
      return;
    }
    this.drop(u);
    u.dead = true;
    u.hp = 0;
    this.ents.delete(u.id);
    const d = UNITS[u.type];
    const p = this.players[u.owner];
    this.ev.push({ t: 'die', type: u.type, x: u.x, z: u.z, dir: u.dir, owner: u.owner, id: u.id });
    if (u.inside) {
      const h = this.get(u.inside);
      if (h) {
        h.gar = h.gar.filter((i) => i !== u.id);
      }
    }
    for (const c of u.gar || []) {
      const v = this.get(c);
      if (v) {
        this.kill(v, m);
      }
    }
    if (u.relic) {
      this.addRes('relic', u.x | 0, u.z | 0, 0, u.x, u.z);
    }
    if (d.food) {
      const c = this.addRes('carcass', 0, 0, d.food, u.x, u.z);
      c.a = u.type;
      c.dir = u.dir;
      c.r = u.r;
      this.remap.set(u.id, c.id);
    }
    if (p.stat && d.cat !== 'animal') {
      p.stat.lost++;
    }
    if (m && m.owner && u.owner && d.cat !== 'animal') {
      const q = this.players[m.owner];
      q.stat.kills++;
      if (
        q.m.raise &&
        ['villager', 'infantry', 'archer', 'cavalry', 'monk'].includes(d.cat) &&
        u.type !== 'skeleton' &&
        d.domain === 'land' &&
        this.R() < q.m.raise &&
        this.units.filter((v) => v.owner === q.id && v.type === 'skeleton').length < 25
      ) {
        const s = this.addUnit('skeleton', q.id, u.x, u.z);
        if (q.techs.has('ut_pale')) {
          s.life = 90;
        }
        this.ev.push({ t: 'raise', x: u.x, z: u.z });
      }
    }
  }

  removeB(b, silent, by) {
    if (b.dead) {
      return;
    }
    b.dead = true;
    this.ents.delete(b.id);
    this.blds.splice(this.blds.indexOf(b), 1);
    this.mark(b, false);
    const p = this.players[b.owner];
    if (!silent) {
      for (const q of b.q) {
        this.pay(p, q.c, -1);
      }
    }
    this.eject(b);
    for (let i = 0; i < b.relics; i++) {
      this.addRes('relic', 0, 0, 0, b.x + (i - 1) * 0.8, b.z);
    }
    if (by) {
      this.players[by].stat.razed = (this.players[by].stat.razed || 0) + 1;
    }
    if (!silent) {
      this.ev.push({
        t: 'ruin',
        type: b.type,
        x: b.x,
        z: b.z,
        w: b.w,
        d: b.d,
        owner: b.owner,
        done: b.done,
      });
    }
  }

  animal(u, d) {
    if (u.run) {
      if (
        this.tick > u.run.t ||
        this.go(u, { x0: u.run.x, z0: u.run.z, x1: u.run.x, z1: u.run.z }, 0.5)
      ) {
        u.run = null;
      }
      return;
    }
    if (u.foe) {
      const t = this.get(u.foe);
      if (!t || t.dead || t.inside || hypot(t.x - u.x, t.z - u.z) > 11 || this.fight(u, d, t) < 0) {
        u.foe = 0;
        u.path = null;
      }
      return;
    }
    if (d.hostile && (this.tick + u.id) % 10 === 0) {
      this.near(u.x, u.z, d.los, (v) => {
        if (
          !u.foe &&
          v.owner &&
          UNITS[v.type].domain === 'land' &&
          UNITS[v.type].cat !== 'animal' &&
          !v.hid &&
          this.reachable(u, v)
        ) {
          u.foe = v.id;
        }
      });
    }
    if (u.ord) {
      if (u.ord.t !== 'move' && u.ord.t !== 'garrison') {
        u.ord = null;
        return;
      }
      if (
        this.go(
          u,
          { x0: u.ord.x ?? u.x, z0: u.ord.z ?? u.z, x1: u.ord.x ?? u.x, z1: u.ord.z ?? u.z },
          0.4,
        )
      ) {
        this.next(u);
      }
      return;
    }
    if (!u.wander && !u.owner && this.R() < 0.004) {
      const a = this.R() * 6.28;
      u.wander = { x: u.x + sin(a) * 1.6, z: u.z + cos(a) * 1.6 };
    }
    if (u.wander) {
      u.vcap = 0.5;
      if (
        this.go(u, { x0: u.wander.x, z0: u.wander.z, x1: u.wander.x, z1: u.wander.z }, 0.3) ||
        this.R() < 0.01
      ) {
        u.wander = null;
        u.vcap = 0;
        u.path = null;
      }
    }
  }

  // ------------------------------------------------------------ economy
  unloadRes(u) {
    if (!u.carry) {
      return;
    }
    const p = this.players[u.owner];
    const n = u.carry.n * (p.aiLevel ? DIFFICULTY[p.aiLevel].eco : 1);
    p.res[u.carry.k] += n;
    p.stat.gathered += n;
    u.carry = null;
  }

  dropSite(u, k) {
    let b = null;
    let m = 1e9;
    const water = u.type === 'fishingShip';
    const c = this.nav.compAt(u.x, u.z, water ? 1 : 0);
    for (const x of this.blds) {
      if (
        x.owner === u.owner &&
        x.done &&
        BUILDINGS[x.type].drop?.includes(k) &&
        (!water || x.type === 'dock')
      ) {
        const D = rectDist(u.x, u.z, this.rectOf(x));
        if (D < m && this.nav.touches(this.rectOf(x), water ? 1 : 0, c)) {
          m = D;
          b = x;
        }
      }
    }
    return b;
  }

  findRes(u, type, x, z, R = 12) {
    let b = null;
    let m = 1e9;
    const water = type === 'fish';
    const c = this.nav.compAt(u.x, u.z, water ? 1 : 0);
    const N = this.N;
    const ex = this.players[u.owner].exp;
    if (type === 'farm') {
      for (const f of this.blds) {
        if (f.owner === u.owner && f.type === 'farm' && f.done && !f.wk) {
          const D = hypot(f.x - x, f.z - z);
          if (D < m && D < R + 6) {
            m = D;
            b = f;
          }
        }
      }
      return b;
    }
    for (const r of this.ress) {
      if (r.type !== type) {
        continue;
      }
      const D = hypot(r.x - x, r.z - z) + (this.tick - (r.wt || -99) < 30 ? 1.4 * (r.wk || 0) : 0);
      if (
        D < m &&
        D < R &&
        ex[(r.z | 0) * N + (r.x | 0)] &&
        this.nav.touches(this.rectOf(r), water ? 1 : 0, c)
      ) {
        m = D;
        b = r;
      }
    }
    if (type === 'carcass') {
      for (const v of this.units) {
        if (UNITS[v.type].food && ((v.owner === 0 && !UNITS[v.type].atk) || v.owner === u.owner)) {
          const D = hypot(v.x - x, v.z - z) + 2;
          if (D < m && D < R) {
            m = D;
            b = v;
          }
        }
      }
    }
    return b;
  }

  gather(u, d, o) {
    const p = this.players[u.owner];
    if (this.remap.has(o.id)) {
      o.id = this.remap.get(o.id);
      u.path = null;
    }
    let t = this.get(o.id);
    const key = RESKEY[o.res];
    const cap = (u.type === 'fishingShip' ? 20 : 10) * p.m.carry;
    if (u.carry && u.carry.k !== key) {
      u.carry = null;
    }
    const full = u.carry && u.carry.n >= cap - 0.01;
    if (o.ph === 'drop' || full) {
      if (o.ph !== 'drop') {
        o.ph = 'drop';
        u.path = null;
        const s = this.dropSite(u, key);
        o.site = s ? s.id : 0;
        if (t) {
          o.lx = t.x;
          o.lz = t.z;
        }
      }
      const s = this.get(o.site);
      if (!s || s.dead) {
        const n = this.dropSite(u, key);
        if (!n) {
          u.ord = null;
          return;
        }
        o.site = n.id;
        u.path = null;
        return;
      }
      const a = this.goTo(u, s, 0.92);
      if (a > 0) {
        this.unloadRes(u);
        o.ph = 0;
        u.path = null;
        if (u.q.length) {
          this.next(u);
        }
      } else if (a < 0) {
        u.path = null;
        if ((o.fl = (o.fl || 0) + 1) > 4) {
          this.next(u);
        }
      }
      return;
    }
    if (!t || t.dead || (t.k === 'b' && (t.owner !== u.owner || (t.wk && t.wk !== u.id)))) {
      const n = this.findRes(u, o.res, o.lx ?? u.x, o.lz ?? u.z, o.res === 'tree' ? 18 : 11);
      if (n) {
        o.id = n.id;
        u.path = null;
        return;
      }
      if (u.carry?.n > 0) {
        o.ph = 'drop';
        const s = this.dropSite(u, key);
        o.site = s ? s.id : 0;
        o.fl = (o.fl || 0) + 1;
        if (!s || o.fl > 2) {
          this.next(u);
        }
      } else {
        this.next(u);
      }
      return;
    }
    if (t.k === 'u') {
      // hunting or slaughter
      if (t.owner && t.owner !== u.owner && !UNITS[t.type].herd) {
        this.next(u);
        return;
      }
      if (UNITS[t.type].herd) {
        t.owner = u.owner;
        const a = this.goTo(u, t, 0.7);
        if (a > 0) {
          u.sw = 0;
          u.hitDone = true;
          this.kill(t, null);
        } else if (a < 0) {
          this.next(u);
        }
        return;
      }
      const a = this.goTo(u, t, 3.2);
      if (a > 0) {
        u.busy = true;
        u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.35);
        if (u.cd <= 0 && u.sw < 0) {
          u.sw = 0;
          u.hitDone = false;
          u.cd = 1.6;
          u.aim = t.id;
        }
      } else if (a < 0) {
        this.next(u);
      }
      o.lx = t.x;
      o.lz = t.z;
      return;
    }
    o.lx = t.x;
    o.lz = t.z;
    let a;
    if (t.type === 'farm') {
      if (!t.done) {
        this.next(u);
        return;
      }
      t.wk = u.id;
      if (!o.fx || this.tick % 160 === u.id % 160) {
        o.fx = t.tx + 0.5 + this.R() * 2;
        o.fz = t.tz + 0.5 + this.R() * 2;
      }
      a = this.go(u, { x0: o.fx, z0: o.fz, x1: o.fx, z1: o.fz }, 0.3);
      if (!a && rectDist(u.x, u.z, this.rectOf(t)) <= 0) {
        a = 2;
      }
    } else {
      a = this.goTo(u, t, t.type === 'carcass' ? 0.75 : t.type === 'fish' ? 1.3 : 0.8);
    }
    if (a < 0) {
      o.fl = (o.fl || 0) + 1;
      const n = this.findRes(u, o.res, u.x, u.z, 12);
      if (n && n !== t && o.fl < 4) {
        o.id = n.id;
        u.path = null;
      } else {
        this.next(u);
      }
      return;
    }
    if (!a) {
      return;
    }
    if (a !== 2) {
      u.busy = true;
      if (t.type !== 'farm') {
        u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.3);
      }
    }
    if (t.wt !== this.tick) {
      t.wt = this.tick;
      t.wk2 = 0;
    }
    if (t.k === 'r') {
      t.wk = ++t.wk2;
    }
    if (u.sw < 0 && a !== 2 && (this.tick + u.id) % 22 === 0) {
      u.sw = 0;
      u.hitDone = true;
      this.ev.push({ t: 'work', k: t.type, x: u.x, z: u.z });
    }
    const mul = {
      tree: p.m.gw,
      gold: p.m.gg,
      stone: p.m.gs,
      farm: p.m.gfarm,
      fish: p.m.gfish,
      carcass: p.m.ghunt,
      berry: p.m.gberry,
    }[t.type];
    const n = Math.min(GATHER[t.type] * mul * DT, t.k === 'b' ? t.food : t.amt);
    u.carry ||= { k: key, n: 0 };
    u.carry.n += n;
    u.carry.r = t.type;
    if (t.k === 'b') {
      t.food -= n;
      if (t.food <= 0.001) {
        const c = this.bCost(p, 'farm');
        if (this.can(p, c)) {
          this.pay(p, c);
          t.food = BUILDINGS.farm.food + p.m.farmFood;
        } else {
          t.food = 0;
          if (!t.told) {
            t.told = 1;
            this.ev.push({ t: 'fallow', p: p.id, x: t.x, z: t.z });
          }
        }
      } else {
        t.told = 0;
      }
    } else {
      t.amt -= n;
      if (t.amt <= 0.001) {
        this.removeRes(t);
      }
    }
  }

  construct(u, d, o) {
    const t = this.get(o.id);
    const p = this.players[u.owner];
    if (!t || t.dead || (o.t === 'build' && t.done) || (o.t === 'repair' && t.hp >= t.max)) {
      if (o.t === 'build') {
        return this.afterBuild(u, t);
      }
      this.next(u);
      return;
    }
    const walk = t.k === 'b' && BUILDINGS[t.type].walk;
    const a = this.goTo(u, t, walk ? 0.3 : t.k === 'u' ? 1.1 + t.r : 0.88);
    if (a < 0) {
      this.next(u);
      return;
    }
    if (!a) {
      return;
    }
    u.busy = true;
    u.dir = angLerp(u.dir, atan2(t.x - u.x, t.z - u.z), 0.3);
    if (u.sw < 0 && (this.tick + u.id) % 18 === 0) {
      u.sw = 0;
      u.hitDone = true;
      this.ev.push({ t: 'work', k: 'build', x: u.x, z: u.z });
    }
    if (o.t === 'build') {
      if (t.wt !== this.tick) {
        t.nb = t.wt === this.tick - 1 ? t.nb2 : 1;
        t.wt = this.tick;
        t.nb2 = 0;
      }
      t.nb2++;
      const n = Math.max(1, t.nb);
      const k = ((DT / BUILDINGS[t.type].time) * (n + 2)) / 3 / n;
      t.prog = Math.min(1, t.prog + k);
      t.hp = Math.min(t.max, t.hp + t.max * k * 0.97);
      if (t.prog >= 1) {
        t.done = true;
        t.hp = Math.max(t.hp, t.max * 0.98);
        this.ev.push({ t: 'built', p: u.owner, type: t.type, x: t.x, z: t.z, id: t.id });
        this.afterBuild(u, t);
      }
    } else {
      const c = t.k === 'b' ? BUILDINGS[t.type].cost : UNITS[t.type].cost;
      const f = DT / 25;
      for (const k in c) {
        const x = c[k] * 0.5 * f;
        if (p.res[k] < x) {
          this.next(u);
          return;
        }
        p.res[k] -= x;
      }
      t.hp = Math.min(t.max, t.hp + t.max * f);
    }
  }

  afterBuild(u, t) {
    this.next(u);
    if (u.ord) {
      return;
    }
    const ty = t?.type;
    let n = null;
    let res = null;
    if (ty === 'farm' && t && !t.wk && !t.dead) {
      t.wk = u.id;
      u.ord = { t: 'gather', id: t.id, res: 'farm' };
      return;
    }
    let m = 14;
    for (const b of this.blds) {
      if (b.owner === u.owner && !b.done) {
        const D = hypot(b.x - u.x, b.z - u.z);
        if (D < m) {
          m = D;
          n = b;
        }
      }
    }
    if (n) {
      u.ord = { t: 'build', id: n.id };
      return;
    }
    for (const r of ty === 'lumber'
      ? ['tree']
      : ty === 'mining'
        ? ['gold', 'stone']
        : ty === 'mill'
          ? ['berry', 'carcass']
          : []) {
      const q = this.findRes(u, r, t.x, t.z, 9);
      if (q && (!res || hypot(q.x - u.x, q.z - u.z) < hypot(res[0].x - u.x, res[0].z - u.z))) {
        res = [q, r];
      }
    }
    if (res) {
      u.ord = { t: 'gather', id: res[0].id, res: res[1] };
    }
  }

  // ------------------------------------------------------------ buildings
  building(b) {
    if (b.dead || !b.done) {
      return;
    }
    const d = this.S(b);
    const p = this.players[b.owner];
    if (d.arrows) {
      if (b.cd > 0) {
        b.cd -= DT;
      } else if ((this.tick + b.id) % 4 === 0) {
        let t = null;
        let m = 1e9;
        const rg = d.range + b.w / 2;
        this.near(b.x, b.z, rg, (v) => {
          if (
            (!v.owner && !UNITS[v.type].hostile) ||
            !this.foe(b.owner, v.owner) ||
            (UNITS[v.type].cat === 'animal' && !UNITS[v.type].hostile) ||
            !this.sees(b.owner, v)
          ) {
            return;
          }
          const D = hypot(v.x - b.x, v.z - b.z);
          if (D < m) {
            m = D;
            t = v;
          }
        });
        if (t) {
          const g = Math.min(12, b.gar.length);
          const n = b.type === 'tc' ? (g ? Math.ceil(g * 0.7) : 1) : d.arrows + Math.ceil(g * 0.7);
          b.cd = 2;
          for (let i = 0; i < n; i++) {
            this.shoot(
              b,
              t,
              'arrow',
              {
                atk: d.atk,
                bonus: { ship: 3, air: d.air },
                pierce: 1,
                owner: b.owner,
                by: b.id,
                h: this.height(b.x, b.z) + 1,
              },
              0,
              1,
              i * 0.09,
            );
          }
        }
      }
    }
    const q = b.q[0];
    if (!q) {
      return;
    }
    const cheat = p.aiLevel ? Math.max(1, DIFFICULTY[p.aiLevel].eco) : 1;
    if (q.k === 'u') {
      const u = UNITS[q.id];
      const mil = u.cat !== 'villager' && u.id !== 'fishingShip';
      if (q.t >= u.time) {
        if (p.pop + u.pop > p.cap) {
          if (!b.held) {
            b.held = 1;
            this.ev.push({ t: 'housed', p: p.id });
          }
          return;
        }
        b.held = 0;
        b.q.shift();
        this.spawn(b, q.id);
        return;
      }
      q.t +=
        DT *
        cheat *
        (mil ? p.m.trainMil : 1) *
        (b.type === 'barracks'
          ? p.m.trainBarracks
          : b.type === 'stable'
            ? p.m.trainStable
            : b.type === 'aerie'
              ? p.m.trainAerie
              : 1);
    } else {
      q.t += DT * cheat;
      if (q.t >= TECHS[q.id].time) {
        b.q.shift();
        this.applyTech(p, q.id);
      }
    }
  }

  spawn(b, type) {
    const d = UNITS[type];
    const p = this.players[b.owner];
    const s = this.exitSpot(b, d.domain === 'air' ? undefined : DOM[d.domain], b.rally) || [
      b.x,
      b.z,
    ];
    const u = this.addUnit(type, b.owner, s[0], s[1]);
    p.pop += d.pop;
    p.stat.trained++;
    u.dir = atan2(u.x - b.x, u.z - b.z);
    this.ev.push({ t: 'trained', p: b.owner, type, x: u.x, z: u.z, id: u.id });
    if (b.rally) {
      const t = b.rally.id && this.get(b.rally.id);
      const r = b.rally;
      if (t && !t.dead) {
        this.smart(b.owner, [u.id], r.x, r.z, t.id);
      } else if (r.res && d.cat === 'villager') {
        const n = this.findRes(u, r.res, r.x, r.z, 14);
        if (n) {
          u.ord = { t: 'gather', id: n.id, res: r.res };
        } else {
          this.moveGroup([u], r.x, r.z, 'move');
        }
      } else {
        this.moveGroup([u], r.x + this.R() - 0.5, r.z + this.R() - 0.5, 'move');
      }
    }
    return u;
  }

  setRally(pid, bid, x, z, tid) {
    const b = this.get(bid);
    if (!b || b.owner !== pid) {
      return;
    }
    const t = tid && this.get(tid);
    b.rally =
      t === b
        ? null
        : {
            x,
            z,
            id: t ? t.id : 0,
            res: t ? (t.k === 'r' ? t.type : t.type === 'farm' ? 'farm' : null) : null,
          };
  }

  // ------------------------------------------------------------ sight
  look(p) {
    const { N } = this;
    const v = p.vis.fill(0);
    const e = p.exp;
    const disc = (x, z, r) => {
      const R = Math.round(r * 2) / 2;
      const c = (this.circles[R] ||= (() => {
        const o = [];
        for (let b = -Math.ceil(R); b <= R; b++) {
          const w = Math.floor(Math.sqrt(Math.max(0, R * R - b * b)));
          o.push([b, w]);
        }
        return o;
      })());
      x |= 0;
      z |= 0;
      for (const [b, w] of c) {
        const q = z + b;
        if (q < 0 || q >= N) {
          continue;
        }
        const a0 = Math.max(0, x - w);
        const a1 = Math.min(N - 1, x + w);
        for (let a = a0; a <= a1; a++) {
          v[q * N + a] = 1;
          e[q * N + a] = 1;
        }
      }
    };
    for (const u of this.units) {
      if (u.owner && !u.dead && !u.inside && this.players[u.owner].team === p.team) {
        disc(u.x, u.z, this.S(u).los);
        if (u.owner === p.id && UNITS[u.type].stealth) {
          let seen = this.tick - (u.lastAtk ?? -999) < 70;
          if (!seen) {
            this.near(u.x, u.z, 2.4, (w) => {
              if (w.owner && this.foe(w.owner, u.owner)) {
                seen = true;
              }
            });
          }
          if (!seen) {
            for (const b of this.blds) {
              if (
                BUILDINGS[b.type].arrows &&
                this.foe(b.owner, u.owner) &&
                hypot(b.x - u.x, b.z - u.z) < 5
              ) {
                seen = true;
                break;
              }
            }
          }
          u.hid = !seen;
        }
      }
    }
    for (const b of this.blds) {
      if (this.players[b.owner].team === p.team) {
        disc(b.x, b.z, b.done ? this.S(b).los + b.w / 2 : 2);
      }
    }
    if (!this.cfg.players[p.id - 1].ai) {
      for (const b of this.blds) {
        if (this.sees(p.id, b)) {
          b.known |= 1 << p.id;
        }
      }
    } // one bit for each person who has seen it
  }

  // ------------------------------------------------------------ save and load
  save() {
    const strip = (e) => {
      const o = { ...e };
      delete o.path;
      return o;
    };
    return {
      v: 2,
      cfg: this.cfg,
      tick: this.tick,
      time: this.time,
      nid: this.nid,
      rng: this.R.at(),
      over: this.over,
      hold: this.hold,
      remap: [...this.remap],
      projs: this.projs,
      units: this.units.filter((u) => !u.dead).map(strip),
      blds: this.blds.map(strip),
      ress: this.ress.map((e) => [
        e.id,
        e.type,
        +e.x.toFixed(2),
        +e.z.toFixed(2),
        Math.round(e.amt),
        e.max,
        e.a,
        e.dir,
        +e.v.toFixed(2),
      ]),
      players: this.players.map((p) => ({
        res: p.res,
        age: p.age,
        techs: [...p.techs],
        stat: p.stat,
        market: p.market,
        dead: p.dead,
        ai: p.ai,
        lv: p.aiLevel || null,
        pop: p.pop,
        cap: p.cap,
        alarm: p.alarm,
        exp: p.exp ? pack(p.exp) : null,
      })),
    };
  }

  restore(s) {
    this.tick = s.tick;
    this.time = s.time;
    this.hold = s.hold;
    this.over = s.over || null;
    this.remap = new Map(s.remap || []);
    this.projs = s.projs || [];
    s.players.forEach((q, i) => {
      const p = this.players[i];
      Object.assign(p, {
        res: q.res,
        age: q.age,
        techs: new Set(q.techs),
        stat: q.stat,
        market: q.market,
        dead: q.dead,
        ai: q.ai,
      });
      if ('lv' in q) {
        Object.assign(p, { aiLevel: q.lv, pop: q.pop, cap: q.cap, alarm: q.alarm });
      }
      if (q.exp) {
        p.exp = unpack(q.exp, this.N * this.N);
      }
      if (i) {
        this.compute(p);
      }
    });
    for (const [id, type, x, z, amt, max, a, dir, v] of s.ress) {
      this.nid = id;
      const r = this.addRes(type, x | 0, z | 0, amt, x, z);
      r.max = max;
      r.a = a ?? undefined;
      r.dir = dir ?? undefined;
      r.v = v;
      if (a) {
        r.r = UNITS[a].r;
      }
    }
    for (const b of s.blds) {
      if (s.v < 2 && b.known) {
        b.known = 2;
      }
      this.ents.set(b.id, b);
      this.blds.push(b);
      this.mark(b, true);
    }
    for (const u of s.units) {
      u.path = null;
      this.ents.set(u.id, u);
      this.units.push(u);
    }
    this.nid = s.nid;
    if (s.rng !== undefined) {
      this.R.at(s.rng);
    }
  }

  // Start again from a saved state in place. In a network match everyone does this on the same tick, so whoever had
  // drifted or dropped out is back in step with the rest.
  reload(s) {
    this.nav = new Nav(this.N, this.map.ter);
    this.occ.fill(0);
    this.ents = new Map();
    this.units = [];
    this.blds = [];
    this.ress = [];
    this.budget = 0;
    this.restore(s);
    this.nav.regions();
    this.hash();
    for (const p of this.players) {
      if (p.id) {
        this.look(p);
      }
    }
  }

  // a number that differs as soon as two copies of a match do
  sum() {
    let h = this.tick ^ Math.imul(this.nid, 31);
    const f = SUM.f;
    const n = SUM.n;
    const add = (v) => {
      f[0] = v;
      h = Math.imul(h ^ n[0], 0x01000193);
      h = Math.imul(h ^ n[1], 0x01000193) ^ (h >>> 15);
    };
    for (const u of this.units) {
      add(u.id);
      add(u.x);
      add(u.z);
      add(u.hp);
    }
    for (const b of this.blds) {
      add(b.id);
      add(b.hp);
      add(b.prog);
    }
    for (const p of this.players) {
      if (p.id) {
        for (const k of ['f', 'w', 'g', 's']) {
          add(p.res[k]);
        }
      }
    }
    add(this.ress.length);
    add(this.R.at());
    return h >>> 0;
  }
}

const SUM = { f: new Float64Array(1) };
SUM.n = new Uint32Array(SUM.f.buffer);

function pack(a) {
  let s = '';
  let c = a[0];
  let n = 0;
  const o = [c];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === c) {
      n++;
    } else {
      o.push(n);
      c = a[i];
      n = 1;
    }
  }
  o.push(n);
  return o;
}

function unpack(o, S) {
  const a = new Uint8Array(S);
  let c = o[0];
  let i = 0;
  for (let k = 1; k < o.length; k++) {
    a.fill(c, i, i + o[k]);
    i += o[k];
    c ^= 1;
  }
  return a;
}
