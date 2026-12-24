// Game shell: menus, input, camera, the fixed-step loop, saving.
import { World, DT } from './sim.js';
import { View, icon } from './render.js';
import { warm } from './models.js';
import { UI, $, KEYS, esc, clock, score, theme, terrainImage } from './ui.js';
import {
  AGES,
  UNITS,
  BUILDINGS,
  TECHS,
  TRAINS,
  FACTIONS,
  MAPS,
  DIFFICULTY,
  PLAYER_COLORS,
  LEADERS,
  MAP_SIZE,
  unlockedUnits,
} from './data.js';
import { generateMap } from './map.js';
import { svg, cursor } from './glyphs.js';
import { play, wake, vol, setVol, heat, scene } from './audio.js';
import { online } from './online.js';

warm(); // sculpt the dinosaurs in the background while the menu is up

const S = Math.SQRT1_2;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SAVE = 'tyrants.save';
const over = $('#over');
const octx = over.getContext('2d');
const gl = $('#gl');

const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
};

const opt = Object.assign(
  {
    faction: 'iron',
    map: 'plains',
    foes: 1,
    diff: 'easy',
    start: 'standard',
    teams: 'ffa',
    speed: 1.5,
    seed: 7,
  },
  store.get('tyrants.opt') || {},
);

opt.seed = (1 + Math.random() * 99999) | 0;

const CUR = {
  attack: cursor('attack', '#ff6a55'),
  gather: cursor('axe', '#fff'),
  build: cursor('repair', '#fff'),
  garrison: cursor('garrison', '#8fd0ff'),
  heal: cursor('heart', '#9dff9a'),
  patrol: cursor('patrol', '#fff'),
  rally: cursor('rally', '#fff'),
};

const g = {
  w: null,
  v: null,
  me: 1,
  sel: new Set(),
  mode: null,
  form: 'line',
  groups: {},
  paused: false,
  speed: 1.5,
  marks: [],
  keys: new Set(),
  mx: 0,
  my: 0,
  inside: false,
  drag: null,
  last: null,
  ui: null,
  hover: null,
  net: null, // the match, when playing with other people

  // ------------------------------------------------------------ session
  begin(cfg, load) {
    $('#menu').hidden = true;
    $('#modal').hidden = true;
    if (!this.v) {
      this.v = new View(gl);
      if (innerWidth < 760) {
        this.v.zoom = 0.75;
      }
    }
    this.w = new World(cfg, load);
    this.sel.clear();
    this.groups = {};
    this.mode = null;
    this.marks = [];
    this.paused = false;
    this.ended = false;
    this.watch = false;
    this.alarm = null;
    this.alarmT = -99;
    this.noAdvice = !!load;
    this.speed = cfg.speed || 1.5;
    this.w.ev.length = 0;
    this.v.reveal = false;
    this.v.start(this.w, this.me);
    const tc =
      this.w.blds.find((b) => b.owner === this.me && b.type === 'tc') ||
      this.w.units.find((u) => u.owner === this.me);
    if (tc) {
      this.v.center(tc.x, tc.z + 0.5);
    }
    this.ui ||= new UI(this);
    this.ui.start();
    this.acc = 0;
    this.saveT = 0;
    scene('game');
    size();
    $('#hud').classList.toggle('net', !!this.net);
    if (!load) {
      this.ui.log(
        `${FACTIONS[cfg.players[this.me - 1].faction].name} marches on ${MAPS[cfg.map].name}.`,
      );
    }
  },
  close() {
    if (!this.w) {
      return;
    }
    scene('title');
    this.ended = true;
    this.w = null;
    this.v.stopWorld();
    $('#hud').hidden = true;
    $('#modal').hidden = true;
    $('#chat').hidden = true;
    octx.clearRect(0, 0, over.width, over.height);
  },
  quit() {
    this.save(true);
    if (this.net) {
      if (this.ended) {
        net.forget();
      }
      net.leave();
    }
    this.close();
    title();
  },
  save(quiet) {
    if (this.net || !this.w || this.ended) {
      return false;
    }
    const ok = store.set(SAVE, { ...this.w.save(), when: Date.now(), cam: [this.v.tx, this.v.tz] });
    if (!quiet) {
      this.ui.log(
        ok ? 'Game saved.' : 'Could not save: this browser blocks or has run out of storage.',
        !ok,
      );
    }
    return ok;
  },
  pause(on = !this.paused) {
    if (this.ended) {
      return;
    }
    if (this.net) {
      return this.net.order([this.net.paused ? 'resume' : 'pause']);
    }
    this.showPause(on);
    if (on) {
      this.ui.log('Paused. You can still give orders.');
    }
  },
  showPause(on) {
    this.paused = on;
    $('[data-t=pause]').innerHTML = svg(on ? 'play' : 'pause');
    $('[data-t=pause]').classList.toggle('on', on);
  },
  drain() {
    events();
  },
  say(t, s) {
    if (t !== this.lastSay || performance.now() - this.sayT > 1500) {
      this.ui.log(t, true);
    }
    this.lastSay = t;
    this.sayT = performance.now();
    if (s) {
      play(s);
    }
  },

  // ------------------------------------------------------------ orders
  // Every order goes out as plain data: straight into the game when playing alone, by way of the other players in a network match.
  cmd(c) {
    if (!this.net) {
      return this.w.exec(this.me, c);
    }
    const r = this.w.exec(this.me, c, true);
    if (typeof r !== 'string' || c[0] === 'smart') {
      this.net.order(c);
    }
    return r;
  },
  setMode(m) {
    this.mode = m;
    this.ghosts = null;
    this.ui.refresh();
  },
  mark(x, z, c) {
    this.marks.push({ x, z, c, t: 0 });
  },
  mineSel() {
    return [...this.sel].map((i) => this.w.get(i)).filter((e) => e && e.owner === this.me);
  },
  order(x, z, t, queue) {
    const w = this.w;
    const es = this.mineSel();
    const us = es.filter((e) => e.k === 'u');
    const ids = us.map((u) => u.id);
    if (!es.length) {
      this.mode = null;
      return;
    }
    const m = this.mode?.t;
    if (!us.length) {
      this.cmd(['rally', es.map((b) => b.id), x, z, t?.id]);
      this.mark(x, z, '#ffe27a');
      play('order');
      return;
    }
    if (m === 'amove' || m === 'patrol') {
      if (t && w.foe(this.me, t.owner) && t.owner && m === 'amove') {
        this.cmd(['smart', ids, x, z, t.id, this.form, queue]);
      } else {
        this.cmd(['move', ids, x, z, m, this.form, queue]);
      }
      this.mark(x, z, '#ff5a43');
      play('order');
      if (!queue) {
        this.setMode(null);
      }
      return;
    }
    const k = this.cmd(['smart', ids, x, z, t?.id, this.form, queue, m === 'garrison']);
    if (m === 'garrison' && k !== 'garrison') {
      this.say('Choose a town center, tower, castle or transport.');
    }
    if (m) {
      this.setMode(null);
    }
    this.mark(
      t && k !== 'move' ? t.x : x,
      t && k !== 'move' ? t.z : z,
      k === 'attack' || k === 'convert' ? '#ff5a43' : k === 'move' ? '#7dff8e' : '#ffe27a',
    );
    play(k === 'attack' ? 'order' : 'order');
    if (Math.random() < 0.5) {
      voice(us[0]);
    }
  },
  reform(us) {
    const mv = us.filter((u) => u.ord && (u.ord.t === 'move' || u.ord.t === 'amove'));
    if (mv.length > 1) {
      return;
    }
    const list = us.filter((u) => u.type !== 'villager');
    if (list.length < 2) {
      return;
    }
    let x = 0;
    let z = 0;
    for (const u of list) {
      x += u.x;
      z += u.z;
    }
    this.cmd(['move', list.map((u) => u.id), x / list.length, z / list.length, 'move', this.form]);
  },
  unload(u) {
    const r = this.cmd(['eject', u.id]);
    if (r) {
      this.say(r, 'no');
    } else {
      play('splash');
    }
  },
  destroy(all) {
    // one at a time, or everything selected
    const own = this.mineSel();
    const es = all ? own : own.slice(0, 1);
    if (!es.length) {
      return;
    }
    const now = performance.now();
    const b = es.find((e) => e.k === 'b' && e.done && !BUILDINGS[e.type].wall); // a finished building takes a second press
    if (b && !(this.sure?.id === b.id && now - this.sure.t < 3500)) {
      this.sure = { id: b.id, t: now };
      return this.say(`Demolish the ${BUILDINGS[b.type].name}? Press again to confirm.`, 'no');
    }
    this.sure = null;
    this.cmd(['destroy', es.map((e) => e.id)]);
    for (const e of es) {
      this.sel.delete(e.id);
    }
    this.ui.refresh(1);
  },
  bell() {
    const on = this.cmd(['bell']);
    play('bell');
    this.ui.log(
      on ? 'The bell rings. Villagers run for shelter.' : 'All clear. Villagers return to work.',
    );
  },
  idle(mil, all) {
    const L = this.w.units.filter(
      (u) =>
        u.owner === this.me &&
        !u.ord &&
        !u.inside &&
        (mil
          ? !['villager', 'ship', 'animal'].includes(UNITS[u.type].cat) ||
            (UNITS[u.type].cat === 'ship' && u.type !== 'fishingShip')
          : u.type === 'villager' || u.type === 'fishingShip'),
    );
    if (!L.length) {
      return;
    }
    if (all) {
      return this.select(L.slice(0, 80));
    }
    const c = [...this.sel][0];
    const i = (L.findIndex((u) => u.id === c) + 1) % L.length;
    this.select([L[i]]);
    this.v.center(L[i].x, L[i].z);
  },
  select(es, add) {
    if (!add) {
      this.sel.clear();
    }
    for (const e of es) {
      this.sel.add(e.id);
    }
    if (this.ui.page && !this.mineSel().some((u) => u.type === 'villager')) {
      this.ui.page = null;
    }
    if (!add) {
      this.ui.page = null;
    }
    this.mode = null;
    this.ui.refresh(1);
    if (es[0]) {
      voice(es[0], 1);
    }
  },
  every(types) {
    const L = this.w.blds.filter((b) => b.owner === this.me && types.includes(b.type) && b.done);
    if (L.length) {
      this.select(L);
    } else {
      this.say(`You have no ${BUILDINGS[types[0]].name}.`, 'no');
    }
  },
  cycle(type) {
    const L = this.w.blds.filter((b) => b.owner === this.me && b.type === type && b.done);
    if (!L.length) {
      return this.say(`You have no ${BUILDINGS[type].name}.`, 'no');
    }
    const i = (L.findIndex((b) => this.sel.has(b.id)) + 1) % L.length;
    this.select([L[i]]);
    this.v.center(L[i].x, L[i].z);
  },

  // ------------------------------------------------------------ building placement
  plan(mx, my) {
    // tiles for the building under the cursor; walls are drawn as a line
    const { type, rot, from } = this.mode;
    const d = BUILDINGS[type];
    const p = this.v.ground(mx, my);
    const W = rot ? d.d : d.w;
    const D = rot ? d.w : d.d;
    const w = this.w;
    const ok = (x, z) => w.canPlace(type, x, z, rot, this.me);
    if (d.wall && !d.gate && from) {
      const x1 = p.x | 0;
      const z1 = p.z | 0;
      const out = [];
      let [x, z] = from;
      const sx = Math.sign(x1 - x);
      const sz = Math.sign(z1 - z);
      const n = Math.min(60, Math.max(Math.abs(x1 - x), Math.abs(z1 - z)));
      const dx = Math.abs(x1 - x);
      const dz = Math.abs(z1 - z);
      let e = 0;
      for (let i = 0; i <= n; i++) {
        out.push({ type, tx: x, tz: z, rot, ok: ok(x, z) });
        if (dx >= dz) {
          x += sx;
          e += dz;
          if (e * 2 >= dx && dz) {
            e -= dx;
            z += sz;
            if (i < n) {
              out.push({ type, tx: x - sx, tz: z, rot, ok: ok(x - sx, z) });
            }
          }
        } else {
          z += sz;
          e += dx;
          if (e * 2 >= dz && dx) {
            e -= dz;
            x += sx;
            if (i < n) {
              out.push({ type, tx: x, tz: z - sz, rot, ok: ok(x, z - sz) });
            }
          }
        }
      }
      return out;
    }
    const tx = Math.round(p.x - W / 2);
    const tz = Math.round(p.z - D / 2);
    return [{ type, tx, tz, rot, ok: ok(tx, tz) }];
  },
  placeAll(list, keep) {
    const at = list.filter((q) => q.ok);
    const first = list[0];
    if (!first) {
      return;
    }
    const why = at.length
      ? this.cmd([
          'place',
          first.type,
          first.rot,
          at.flatMap((q) => [q.tx, q.tz]),
          this.mineSel()
            .filter((u) => u.type === 'villager')
            .map((u) => u.id),
          !!keep,
        ])
      : BUILDINGS[first.type].water
        ? 'Docks go on a shoreline, mostly over water.'
        : 'There is no room there.';
    if (!why) {
      play('build');
      if (!keep) {
        this.setMode(null);
      }
    } else {
      this.say(why, 'no');
    }
    if (this.mode) {
      this.mode.from = null;
    }
  },

  // ------------------------------------------------------------ dialogs
  dialog(k) {
    if (!$('#modal').hidden) {
      return this.shut();
    }
    wake();
    this.wasPaused = this.paused;
    if (this.w && !this.net) {
      this.paused = true;
    }
    const m = $('#modal');
    m.hidden = false;
    m.innerHTML = `<div class="box" role="dialog" aria-modal="true">${{ menu: menuBox, help: helpBox, tree: treeBox, over: overBox }[k](this)}</div>`;
    m.querySelector('button')?.focus({ preventScroll: true });
  },
  shut() {
    if (this.ended && $('#modal').querySelector('[data-end]') && !this.watch) {
      return;
    }
    $('#modal').hidden = true;
    this.ui?.tip(null);
    if (this.w && !this.net) {
      this.paused = !!this.wasPaused;
    }
  },
};

window.game = g; // handy in the console

function voice(e, sel) {
  const p = (g.v.screen(e.x, 0, e.z)[0] / innerWidth) * 1.4 - 0.7;
  if (e.k !== 'u') {
    if (sel) {
      play('click');
    }
    return;
  }
  const d = UNITS[e.type];
  if (d.domain === 'air') {
    play('ptero', p);
  } else if (
    [
      'tyrantRider',
      'boneTyrant',
      'riverReaper',
      'siegeWarden',
      'marshRanger',
      'powderback',
      'breacher',
      'spinethrower',
    ].includes(e.type)
  ) {
    play('roar', p, d.r > 0.9 ? 1.5 : 1);
  } else if (d.cat === 'cavalry' || e.type === 'duneRunner' || d.cat === 'animal') {
    play('raptor', p);
  } else if (e.owner === g.me) {
    play(
      d.cat === 'villager' || d.cat === 'ship' ? 'wood' : d.cat === 'monk' ? 'chant' : 'steel',
      p,
    );
  }
}

// ---------------------------------------------------------------- simulation events -> messages and sound
function events() {
  const w = g.w;
  const v = g.v;
  const me = g.me;
  const L = w.ev;
  if (L.length > 300) {
    const K = L.filter((e) => !['clash', 'shot', 'boom', 'work', 'chant', 'heal'].includes(e.t));
    L.length = 0;
    L.push(...K);
  }
  for (const e of L) {
    v.event(e);
    const near =
      e.x !== undefined &&
      v.inView(e.x, e.z, 2) &&
      (v.reveal ||
        w.players[me].vis[
          (Math.max(0, Math.min(w.N - 1, e.z)) | 0) * w.N +
            (Math.max(0, Math.min(w.N - 1, e.x)) | 0)
        ]);
    const pan = near ? (v.screen(e.x, 0, e.z)[0] / innerWidth) * 1.6 - 0.8 : 0;
    const mine = e.p === me;
    if (near) {
      if (e.t === 'clash') {
        play(e.b ? 'thud' : 'clash', pan);
        heat.v += 0.5;
      } else if (e.t === 'shot') {
        play(e.kind === 'cannon' ? 'cannon' : e.kind === 'fire' ? 'splash' : 'arrow', pan);
        heat.v += 0.3;
      } else if (e.t === 'boom') {
        play('boom', pan);
      } else if (e.t === 'work') {
        play({ tree: 'tree', gold: 'gold', stone: 'stone', build: 'build' }[e.k] || 'farm', pan);
      } else if (e.t === 'die') {
        const D = UNITS[e.type];
        if (D.cat === 'ship') {
          play('ruin', pan, 0.7);
        } else if (D.r > 0.9) {
          play('fall', pan);
        } else if (D.domain === 'air') {
          play('ptero', pan, 1.5);
        } else if (D.cat === 'animal') {
          play('raptor', pan, 1.6);
        } else {
          play('die', pan);
        }
      } else if (e.t === 'ruin') {
        play('ruin', pan);
      } else if (e.t === 'chant') {
        play('chant', pan);
      }
    }
    if (e.t === 'age') {
      const p = w.players[e.p];
      if (mine) {
        play('age');
        g.ui.log(`You have reached the ${AGES[p.age]}.`);
      } else if (p.id) {
        g.ui.log(`${p.name} has reached the ${AGES[p.age]}.`, w.foe(me, p.id));
      }
    } else if (e.t === 'tech' && mine) {
      play('tech');
      g.ui.log(`${TECHS[e.id].name} is complete.`);
    } else if (e.t === 'built' && mine && !BUILDINGS[e.type].wall && e.type !== 'farm') {
      play('built');
      g.ui.log(`${BUILDINGS[e.type].name} built.`);
    } else if (e.t === 'trained' && mine) {
      play('trained');
    } else if (e.t === 'alarm' && mine) {
      g.alarm = e;
      g.ui.ping(e.x, e.z);
      if (!v.inView(e.x, e.z, -2)) {
        play('alarm');
        if (w.time - (g.alarmT ?? -99) > 15) {
          g.ui.log(
            e.b
              ? 'Your town is under attack! Press Space to look.'
              : 'Your units are under attack! Press Space to look.',
            true,
          );
        }
        g.alarmT = w.time;
      }
      heat.v += 4;
    } else if (e.t === 'housed' && mine) {
      g.say('Build more houses: your population is at its limit.', 'no');
    } else if (e.t === 'fallow' && (e.p ?? me) === me) {
      g.say('A farm lies fallow. You need more wood to reseed it.');
    } else if (e.t === 'converted') {
      play('relic');
      if (e.p === me || e.old === me) {
        g.ui.log(
          e.p === me ? 'An enemy has joined you.' : 'One of your units was converted.',
          e.p !== me,
        );
      }
    } else if (e.t === 'relic' && mine) {
      play('relic');
      g.ui.log('The relic is safe in your shrine.');
    } else if (e.t === 'herd' && mine) {
      play('raptor');
    } else if (e.t === 'refused' && mine) {
      g.say(e.why, 'no');
    } else if (e.t === 'hold') {
      const p = w.players[e.p];
      play('alarm');
      g.ui.log(
        `${p.id === me ? 'You' : p.name} ${e.why === 'wonder' ? (p.id === me ? 'have finished a Wonder' : 'has finished a Wonder') : p.id === me ? 'hold every relic' : 'holds every relic'}. 200 seconds remain.`,
        p.id !== me,
      );
    } else if (e.t === 'defeat') {
      const p = w.players[e.p];
      g.ui.log(
        p.id === me ? 'You have been defeated.' : `${p.name} has been defeated.`,
        p.id === me,
      );
      if (p.id === me && !w.over) {
        finish(false);
      }
    } else if (e.t === 'over') {
      finish(e.team === w.players[me].team, e.why);
    }
  }
  L.length = 0;
}

function finish(won, why) {
  if (g.ended) {
    g.won = won;
    g.why = why;
    if (g.watch || (!$('#modal').hidden && $('#modal [data-end]'))) {
      g.watch = false;
      $('#modal').hidden = true;
      g.dialog('over');
    }
    return;
  } // the end of a battle you were only watching
  g.ended = true;
  g.won = won;
  g.why = why;
  if (!g.net) {
    try {
      localStorage.removeItem(SAVE);
    } catch {}
  }
  play(won ? 'win' : 'lose');
  setTimeout(() => {
    if (!g.w) {
      return;
    }
    $('#modal').hidden = true;
    g.dialog('over');
  }, 1600);
}

// ---------------------------------------------------------------- pointer input
const edge = { on: false };
const touches = new Map();
let pinch = null;
let press = 0;
const pickAt = (x, y) => {
  const q = g.v.pick(x, y);
  return q || g.v.pick(x, y, 0.22);
};

// What an order at this spot is about. One of your own people hidden behind an enemy tower must not shield it.
const wouldBe = (t) => {
  const us = g
    .mineSel()
    .filter((e) => e.k === 'u')
    .map((u) => u.id);
  return us.length
    ? g.w.exec(g.me, ['smart', us, t.x, t.z, t.id, g.form, false, g.mode?.t === 'garrison'], true)
    : 'move';
};

const aimAt = (x, y) => {
  const t = pickAt(x, y);
  if (!t || t.k !== 'u' || g.w.foe(g.me, t.owner) || wouldBe(t) !== 'move') {
    return t;
  }
  return g.v.pick(x, y, 0, (e) => e.k === 'u' && !g.w.foe(g.me, e.owner));
};

const boxOf = (d) => [
  Math.min(d.x0, d.x1),
  Math.min(d.y0, d.y1),
  Math.max(d.x0, d.x1),
  Math.max(d.y0, d.y1),
];

// Everyone whose body touches the box, also those hidden behind a building. Villagers and soldiers come together; Alt leaves the villagers out.
function boxSelect(d, add, war) {
  const [a, b, c, e] = boxOf(d);
  const L = [];
  const worker = (u) => UNITS[u.type].cat === 'villager' || u.type === 'fishingShip';
  for (const q of g.v.vis) {
    if (q.e.k === 'u' && q.e.owner === g.me) {
      const [x, y] = g.v.screen(q.x, q.y, q.z);
      const top = g.v.screen(q.x, q.y + q.h, q.z)[1];
      const r = Math.max(7, q.r * 50 * g.v.zoom);
      if (x + r > a && x - r < c && y > b && top < e) {
        L.push(q.e);
      }
    }
  }
  const men = L.filter((u) => UNITS[u.type].cat !== 'animal');
  const army = war ? men.filter((u) => !worker(u)) : men;
  const out = army.length ? army : men.length ? men : L;
  if (out.length) {
    g.select(out.slice(0, 80), add);
  } else if (!add) {
    g.select([]);
  }
}

// All of one kind on the screen, not counting what the panels cover
const onScreen = (q) => {
  const [x, y] = g.v.screen(q.x, q.y + q.h * 0.4, q.z);
  return (
    x > 0 &&
    x < innerWidth &&
    y > $('#top').offsetHeight &&
    y < innerHeight - $('#bar').offsetHeight
  );
};

const alike = (t, add) =>
  g.select(
    g.v.vis
      .filter((q) => q.e.type === t.type && q.e.owner === g.me && q.e.k === t.k && onScreen(q))
      .map((q) => q.e),
    add,
  );

const zoomAt = (dir, x, y) => {
  const v = g.v;
  let i = ZOOMS.indexOf(v.zoom);
  if (i < 0) {
    i = 2;
  }
  const n = Math.max(0, Math.min(ZOOMS.length - 1, i + dir));
  if (n === i) {
    return;
  }
  const a = v.flat(x, y, 0);
  v.zoom = ZOOMS[n];
  v.camera();
  const b = v.flat(x, y, 0);
  v.center(v.tx + a.x - b.x, v.tz + a.z - b.z);
};

const pan = (dx, dy) => {
  const k = 1 / (56 * g.v.zoom);
  const a = dx * k * S;
  const b = dy * k * S * 2;
  g.v.center(g.v.tx + a + b, g.v.tz - a + b);
}; // screen pixels
gl.addEventListener('contextmenu', (e) => e.preventDefault());
gl.addEventListener('pointerdown', (e) => {
  wake();
  if (!g.w) {
    return;
  }
  gl.setPointerCapture(e.pointerId);
  g.mx = e.clientX;
  g.my = e.clientY;
  document.activeElement?.blur?.();
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: ZOOMS.indexOf(g.v.zoom) };
      g.drag = null;
      clearTimeout(press);
      return;
    }
    g.drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, touch: 1, pan: 1 };
    if (g.mode?.t === 'build') {
      g.mode.from = null;
      if (BUILDINGS[g.mode.type].wall && !BUILDINGS[g.mode.type].gate) {
        const p = g.v.ground(e.clientX, e.clientY);
        g.mode.from = [p.x | 0, p.z | 0];
      }
      g.drag.pan = 0;
    } else {
      press = setTimeout(() => {
        if (g.drag?.pan && !g.drag.moved) {
          g.drag.pan = 0;
          g.drag.box = 1;
          navigator.vibrate?.(15);
        }
      }, 330);
    }
    return;
  }
  if (e.button === 1) {
    g.drag = { mid: 1, x: e.clientX, y: e.clientY };
    e.preventDefault();
    return;
  }
  if (e.button === 2) {
    if (g.mode?.t === 'build') {
      return g.setMode(null);
    }
    return command(e.clientX, e.clientY, e.shiftKey, e.altKey);
  }
  if (e.button) {
    return;
  }
  const m = g.mode;
  if (m?.t === 'build') {
    if (BUILDINGS[m.type].wall && !BUILDINGS[m.type].gate) {
      const p = g.v.ground(e.clientX, e.clientY);
      m.from = [p.x | 0, p.z | 0];
    } else {
      g.placeAll(g.plan(e.clientX, e.clientY), e.shiftKey);
    }
    return;
  }
  if (m) {
    const p = g.v.ground(e.clientX, e.clientY);
    return g.order(p.x, p.z, aimAt(e.clientX, e.clientY), e.shiftKey);
  }
  g.drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, box: 1 };
});

function command(x, y, q, into) {
  const p = g.v.ground(x, y);
  if (into && g.mineSel().some((u) => u.k === 'u')) {
    g.mode = { t: 'garrison' };
  } // Alt + right-click enters a building
  if (g.mineSel().length) {
    g.order(p.x, p.z, aimAt(x, y), q);
  }
}

addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    edge.on = true;
    g.inside = e.target === gl;
  }
  g.mx = e.clientX;
  g.my = e.clientY;
  const d = g.drag;
  if (touches.has(e.pointerId)) {
    const o = touches.get(e.pointerId);
    const n = [e.clientX, e.clientY];
    touches.set(e.pointerId, n);
    if (touches.size === 2 && pinch) {
      const [a, b] = [...touches.values()];
      const r = Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d;
      const z = Math.max(0, Math.min(ZOOMS.length - 1, pinch.z + Math.round(Math.log2(r) * 2.4)));
      g.v.zoom = ZOOMS[z];
      pan((o[0] - n[0]) / 2, (o[1] - n[1]) / 2);
      return;
    }
    if (d?.pan) {
      if (Math.hypot(n[0] - d.x0, n[1] - d.y0) > 9) {
        d.moved = 1;
      }
      if (d.moved) {
        pan(o[0] - n[0], o[1] - n[1]);
      }
      return;
    }
  }
  if (!d) {
    return;
  }
  if (d.mid) {
    pan(d.x - e.clientX, d.y - e.clientY);
    d.x = e.clientX;
    d.y = e.clientY;
  } else {
    d.x1 = e.clientX;
    d.y1 = e.clientY;
    if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) > 6) {
      d.moved = 1;
    }
  }
});

const release = (e) => {
  clearTimeout(press);
  const was = touches.size;
  touches.delete(e.pointerId);
  if (was === 2) {
    pinch = null;
    g.drag = null;
    return;
  }
  if (!g.w) {
    return;
  }
  const d = g.drag;
  const m = g.mode;
  g.drag = null;
  if (m?.t === 'build') {
    if (m.from || d?.touch) {
      g.placeAll(g.plan(e.clientX, e.clientY), e.shiftKey);
    }
    return;
  }
  if (!d || d.mid) {
    return;
  }
  const more = e.shiftKey || e.ctrlKey || e.metaKey;
  if (d.box && d.moved) {
    return boxSelect(d, more, e.altKey);
  }
  if (d.moved) {
    return;
  }
  const t = pickAt(e.clientX, e.clientY);
  const now = performance.now();
  if (d.touch) {
    const own = t && t.owner === g.me && t.k !== 'r';
    const p = g.v.ground(e.clientX, e.clientY);
    if (m || (g.mineSel().some((u) => u.k === 'u') && !(own && !m && wouldBe(t) === 'move'))) {
      return g.order(p.x, p.z, m ? aimAt(e.clientX, e.clientY) : t, false);
    }
  }
  if (
    t &&
    g.last?.type === t.type &&
    now - g.last.t < 400 &&
    Math.hypot(e.clientX - g.last.x, e.clientY - g.last.y) < 14 &&
    t.owner === g.me
  ) {
    alike(t, more);
    g.last.t = now;
    return;
  }
  g.last = t && { type: t.type, t: now, x: e.clientX, y: e.clientY };
  if (t && more && t.owner === g.me && g.mineSel().length && g.mineSel()[0].k === t.k) {
    if (g.sel.has(t.id)) {
      g.sel.delete(t.id);
    } else {
      g.sel.add(t.id);
    }
    g.ui.refresh(1);
  } else {
    g.select(t ? [t] : []);
  }
};

addEventListener('pointerup', release);
addEventListener('pointercancel', (e) => {
  clearTimeout(press);
  touches.delete(e.pointerId);
  g.drag = null;
  pinch = null;
});
document.addEventListener('pointerleave', () => {
  edge.on = false;
});

// Roll up to zoom in, down to zoom out. Macs turn the wheel's direction round unless told not to, and a page cannot see that setting, so the menu can swap it.
const roll = {
  mac: /Mac/.test(navigator.platform),
  back: !!store.get('tyrants.wheel'),
  sum: 0,
  at: 0,
  step: 0,
};

gl.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const d = e.deltaMode ? e.deltaY * 30 : e.deltaY;
    if (!g.w || !d) {
      return;
    }
    const now = performance.now();
    const v = e.ctrlKey ? -d * 8 : roll.mac !== roll.back ? d : -d; // with Ctrl it is a pinch on a trackpad
    roll.sum =
      now - roll.at > 180 || Math.sign(v) !== Math.sign(roll.sum)
        ? Math.sign(v) * 100
        : roll.sum + v;
    roll.at = now;
    if (Math.abs(roll.sum) < 100 || now - roll.step < 110) {
      return;
    } // the first touch of the wheel counts, however small
    roll.step = now;
    roll.sum = Math.sign(v);
    zoomAt(Math.sign(v), e.clientX, e.clientY);
  },
  { passive: false },
);

// ---------------------------------------------------------------- keyboard
// Go to a building with Ctrl, or select all of its kind with Ctrl + Shift: the default keys of Age of Empires 2, plus J for our aeries
const GOTO = {
  KeyB: 'barracks',
  KeyA: 'range',
  KeyL: 'stable',
  KeyJ: 'aerie',
  KeyK: 'siege',
  KeyV: 'castle',
  KeyD: 'dock',
  KeyS: 'blacksmith',
  KeyM: 'market',
  KeyY: 'shrine',
  KeyU: 'university',
  KeyI: 'mill',
  KeyG: 'mining',
  KeyZ: 'lumber',
  KeyH: 'tc',
};

const WARLIKE = ['barracks', 'range', 'stable', 'aerie', 'siege', 'castle'];
addEventListener('keydown', (e) => {
  if (!g.w) {
    if (e.key === 'Escape') {
      if (!$('#modal').hidden) {
        g.shut();
      }
    }
    return;
  }
  const c = e.code;
  if (/INPUT|SELECT/.test(e.target.tagName) && c !== 'Escape') {
    return;
  }
  if (/^(F1|F2|F3|Tab|Space|Arrow|Slash|Alt|Home)/.test(c)) {
    e.preventDefault();
  }
  if (c === 'Escape') {
    if (!$('#modal').hidden) {
      g.shut();
    } else if (g.mode) {
      g.setMode(null);
    } else if (g.ui.page) {
      g.ui.page = null;
      g.ui.refresh(1);
    } else if (g.sel.size) {
      g.select([]);
    } else {
      g.dialog('menu');
    }
    return;
  }
  if (!$('#modal').hidden) {
    if (c === 'F1' || c === 'F2') {
      g.shut();
    }
    return;
  }
  if (g.net && (c === 'Enter' || c === 'NumpadEnter')) {
    e.preventDefault();
    return talk();
  }
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    g.keys.add(c);
  }
  const n = /^Digit(\d)$/.exec(c)?.[1];
  if (n) {
    const held = e.ctrlKey || e.metaKey || e.altKey;
    if (held) {
      e.preventDefault();
    }
    if (held && !e.shiftKey) {
      g.groups[n] = [...g.sel];
      g.ui.log(`Group ${n} set.`);
    } else {
      const L = (g.groups[n] || []).map((i) => g.w.get(i)).filter((x) => x && !x.dead && !x.inside);
      if (!L.length) {
        return;
      }
      const now = performance.now();
      const dbl = g.gk?.n === n && now - g.gk.t < 400;
      g.gk = { n, t: now };
      g.select(L, e.shiftKey && !held);
      if (dbl || held) {
        g.v.center(L[0].x, L[0].z);
      }
    }
    return;
  }
  if (e.ctrlKey && !e.metaKey && !e.altKey) {
    const to = GOTO[c];
    if (to) {
      e.preventDefault();
      if (!e.repeat) {
        if (e.shiftKey) {
          g.every([to]);
        } else {
          g.cycle(to);
        }
      }
    } else if (c === 'Space' && e.shiftKey) {
      g.every(WARLIKE);
    } else if (c === 'Comma') {
      g.idle(1, 1);
    } else if (c === 'Period') {
      g.idle(0, 1);
    }
    return;
  }
  if (e.metaKey || e.altKey) {
    return;
  }
  if (e.repeat && !c.startsWith('Arrow')) {
    return;
  }
  if (c === 'KeyR' && g.mode?.t === 'build') {
    g.mode.rot ^= 1;
    play('click');
    return;
  }
  if (c.startsWith('Key') && g.ui.use(KEYS.indexOf(c[3]), e.shiftKey)) {
    return;
  }
  ({
    Period: () => g.idle(0, e.shiftKey),
    Comma: () => g.idle(1, e.shiftKey),
    KeyM: () =>
      g.select(
        g.w.units.filter(
          (u) =>
            u.owner === g.me &&
            !u.inside &&
            !['villager', 'animal'].includes(UNITS[u.type].cat) &&
            u.type !== 'fishingShip',
        ),
      ),
    Home: () => {
      if (g.alarm) {
        g.v.center(g.alarm.x, g.alarm.z);
      }
    },
    F3: () => g.pause(),
    KeyH: () => g.cycle('tc'),
    KeyP: () => g.pause(),
    Pause: () => g.pause(),
    F1: () => g.dialog('help'),
    Slash: () => g.dialog('help'),
    F2: () => g.dialog('tree'),
    Delete: () => g.destroy(e.shiftKey),
    Backspace: () => g.destroy(e.shiftKey),
    Space: () => {
      const a = g.alarm;
      const s = g.mineSel()[0];
      if (a && g.w.tick - (a.seen ??= g.w.tick) < 200) {
        g.v.center(a.x, a.z);
      } else if (s) {
        g.v.center(s.x, s.z);
      }
    },
    Equal: () => pace(1),
    Minus: () => pace(-1),
    NumpadAdd: () => pace(1),
    NumpadSubtract: () => pace(-1),
    PageUp: () => zoomAt(1, innerWidth / 2, innerHeight / 2),
    PageDown: () => zoomAt(-1, innerWidth / 2, innerHeight / 2),
  })[c]?.();
});
addEventListener('keyup', (e) => {
  if (/^(Meta|Control|Alt)/.test(e.code)) {
    g.keys.clear();
  }
  g.keys.delete(e.code);
});
addEventListener('blur', () => {
  g.keys.clear();
  edge.on = false;
});
const PACE = [1, 1.5, 2, 3];

function pace(d) {
  const i = Math.max(0, Math.min(3, PACE.indexOf(g.speed) + d));
  if (g.net) {
    if (!g.net.host) {
      g.say('Only the host can change the speed.');
    } else {
      g.net.order(['speed', PACE[i]]);
    }
    return;
  }
  g.speed = g.w.cfg.speed = PACE[i];
  g.ui.log(`Game speed ${g.speed}×`);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && g.w && !g.ended) {
    g.save(true);
  }
});
addEventListener('pagehide', () => {
  if (g.w && !g.ended) {
    g.save(true);
  }
});

// ---------------------------------------------------------------- frame loop
function size() {
  over.width = innerWidth;
  over.height = innerHeight;
  g.v?.resize();
}

addEventListener('resize', size);
let prev = performance.now();
let uiT = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - prev) / 1000);
  prev = now;
  const w = g.w;
  const v = g.v;
  if (!w) {
    return;
  }
  if ($('#modal').hidden) {
    const s = 900 * dt;
    const K = g.keys;
    let dx = 0;
    let dy = 0;
    if (K.has('ArrowLeft') || K.has('KeyA')) {
      dx--;
    }
    if (K.has('ArrowRight') || K.has('KeyD')) {
      dx++;
    }
    if (K.has('ArrowUp') || K.has('KeyW')) {
      dy--;
    }
    if (K.has('ArrowDown') || K.has('KeyS')) {
      dy++;
    }
    if (edge.on && !g.drag?.mid && matchMedia('(pointer: fine)').matches) {
      if (g.mx <= 2) {
        dx--;
      }
      if (g.mx >= innerWidth - 3) {
        dx++;
      }
      if (g.my <= 2) {
        dy--;
      }
      if (g.my >= innerHeight - 3) {
        dy++;
      }
    }
    if (dx || dy) {
      pan(dx * s, dy * s * 0.8);
    }
  }
  if (g.net) {
    g.net.tick(performance.now() / 1000);
    g.speed = g.net.speed;
    if (!g.w) {
      return;
    }
    events();
  }
  const sp = g.paused || g.net ? 0 : g.speed;
  const halt = g.net ? g.net.halt || g.paused : g.paused;
  if (sp && !(g.ended && w.over)) {
    g.acc += dt * sp;
    let n = 0;
    const t0 = performance.now();
    while (g.acc >= DT && n++ < 8) {
      w.step();
      g.acc -= DT;
      if (performance.now() - t0 > 28) {
        g.acc = Math.min(g.acc, DT);
        break;
      }
    }
    if (g.acc > DT * 4) {
      g.acc = 0;
    }
    events();
  }
  for (const m of g.marks) {
    m.t += dt;
  }
  g.marks = g.marks.filter((m) => m.t < 0.55);
  const es = g.mineSel();
  const rally = es
    .filter((e) => e.k === 'b' && e.rally)
    .map((b) => [b.rally.x, b.rally.z, w.players[g.me].color]);
  g.ghosts =
    g.mode?.t === 'build' && (g.inside || g.drag?.touch || g.mode.from) ? g.plan(g.mx, g.my) : null;
  const s1 = es.length === 1 && es[0];
  const S1 = s1 && w.S(s1);
  const rangeOf =
    s1 && S1.range > 2 && (s1.k === 'b' || UNITS[s1.type].cat === 'siege')
      ? [s1.x, Math.max(-0.2, w.height(s1.x, s1.z)), s1.z, S1.range + (s1.k === 'b' ? s1.w / 2 : 0)]
      : null;
  v.frame(g.net ? g.net.alpha : g.paused ? 1 : Math.min(1, g.acc / DT), halt ? 0 : dt, {
    sel: g.sel,
    rally,
    marks: g.marks,
    ghosts: g.ghosts,
    rangeOf,
    speed: g.speed,
  });
  overlay();
  if ((uiT += dt) > 0.12) {
    uiT = 0;
    g.ui.refresh(1);
    hoverCursor();
  }
  if (!g.paused && !g.ended && !g.net && (g.saveT += dt) > 45) {
    g.saveT = 0;
    g.save(true);
  }
}

function hoverCursor() {
  let c = 'default';
  if (g.inside && !g.drag) {
    const m = g.mode?.t;
    const t = (g.sel.size ? aimAt : pickAt)(g.mx, g.my);
    const es = g.mineSel();
    const u = es.filter((e) => e.k === 'u');
    const vil = u.some((e) => e.type === 'villager');
    g.hover = t;
    if (m === 'build') {
      c = 'none';
    } else if (m === 'amove') {
      c = CUR.attack;
    } else if (m) {
      c = CUR[m];
    } else if (u.length && t) {
      if (t.k === 'r') {
        c =
          (vil && t.type !== 'relic' && t.type !== 'fish') ||
          (t.type === 'fish' && u.some((e) => e.type === 'fishingShip'))
            ? CUR.gather
            : c;
      } else if (t.owner && g.w.foe(g.me, t.owner)) {
        c = CUR.attack;
      } else if (!t.owner) {
        c = vil && UNITS[t.type].food ? CUR.gather : CUR.attack;
      } else if (t.k === 'b' && vil && (!t.done || t.hp < t.max)) {
        c = CUR.build;
      } else if (t.type === 'farm' && vil) {
        c = CUR.gather;
      }
    } else if (es.length && !u.length && es[0].done && TRAINS[es[0].type]) {
      c = t && t === es[0] ? 'default' : 'default';
    }
  } else {
    g.hover = null;
  }
  if (gl.style.cursor !== c) {
    gl.style.cursor = c;
  }
}

function overlay() {
  // health bars and the selection box
  const x = octx;
  const v = g.v;
  const w = g.w;
  x.clearRect(0, 0, over.width, over.height);
  for (const q of v.vis) {
    const e = q.e;
    if (e.k === 'r') {
      continue;
    }
    const sel = g.sel.has(e.id);
    if (!sel && g.hover !== e && !(e.hp < e.max && w.tick - (e.lastHit ?? -999) < 80)) {
      continue;
    }
    if (e.type === 'farm' || (BUILDINGS[e.type]?.wall && !sel && g.hover !== e)) {
      continue;
    }
    const [a, b] = v.screen(q.x, q.y + q.h + (e.k === 'b' ? 0.5 : 0.22), q.z);
    const W = Math.round(e.k === 'b' ? 26 + q.r * 22 : Math.max(24, q.r * 50));
    const f = Math.max(0, e.hp / e.max);
    const X = Math.round(a - W / 2);
    const Y = Math.round(b);
    x.fillStyle = '#000';
    x.fillRect(X - 1, Y - 1, W + 2, 6);
    x.fillStyle = '#6b120a';
    x.fillRect(X, Y, W, 4);
    x.fillStyle =
      e.owner === g.me ? '#43d648' : w.foe(g.me, e.owner) && e.owner ? '#ff5e48' : '#f0cf4c';
    x.fillRect(X, Y, Math.ceil(W * f), 4);
    if (e.k === 'b' && !e.done) {
      x.fillStyle = '#e8e2d2';
      x.fillRect(X, Y + 5, Math.ceil(W * e.prog), 2);
    }
  }
  for (const [n, L] of Object.entries(g.groups)) {
    x.font = '600 14px Grenze, Georgia, serif';
    for (const i of L) {
      if (g.sel.has(i)) {
        const e = w.get(i);
        if (!e || e.k !== 'u' || e.inside) {
          continue;
        }
        const [a, b] = v.screen(e.x, v.unitY(e, e.x, e.z), e.z);
        x.fillStyle = '#000';
        x.fillText(n, a - 19, b + 1);
        x.fillStyle = '#fff';
        x.fillText(n, a - 20, b);
      }
    }
  }
  if (v.reach) {
    const [a, b, c, R] = v.reach;
    const [X, Y] = v.screen(a, b, c);
    const k = R * 56 * v.zoom;
    x.setLineDash([9, 7]);
    for (const [s, w] of [
      ['#000a', 4],
      ['#ffe9ae', 1.5],
    ]) {
      x.strokeStyle = s;
      x.lineWidth = w;
      x.beginPath();
      x.ellipse(X, Y, k, k / 2, 0, 0, 7);
      x.stroke();
    }
    x.setLineDash([]);
    x.lineWidth = 1;
  }
  const d = g.drag;
  if (d?.box && d.moved) {
    const [a, b, c, e] = boxOf(d);
    x.strokeStyle = '#000';
    x.strokeRect(a + 1.5, b + 1.5, c - a, e - b);
    x.strokeStyle = '#fff';
    x.strokeRect(a + 0.5, b + 0.5, c - a, e - b);
  }
}

// ---------------------------------------------------------------- menus
// A battle that cannot start says why and returns to the title, instead of leaving a dead button.
function tryBegin(f) {
  try {
    f();
  } catch (e) {
    console.error(e);
    const noGl = !g.v;
    g.close();
    title();
    M.querySelector('.title .row').insertAdjacentHTML(
      'beforebegin',
      `<p role="alert"><b>${noGl ? 'This browser could not start 3D graphics. Turn on hardware acceleration, or try another browser.' : 'That battle could not be opened. Start a new one.'}</b></p>`,
    );
  }
}

const M = $('#menu');
const btn = (id, t, c = '') =>
  `<button type="button" class="btn ${c}" data-a="${id}">${t}</button>`;
const sel = (k, o) =>
  `<select data-o="${k}" aria-label="${k}">${o.map(([v, n]) => `<option value="${v}"${String(opt[k]) === String(v) ? ' selected' : ''}>${n}</option>`).join('')}</select>`;

function title() {
  scene('title');
  theme(opt.faction);
  const s = store.get(SAVE);
  M.hidden = false;
  M.innerHTML = `<div class="title" style="--art:url(art/title.jpg)"><h1>Age of<br>Tyrants</h1><div><p>Raise a town, breed an army of saurians, and take the field by land, water and air.</p><div class="row">${net.held() ? btn2('back', 'Return to your friends’ battle', 'go') : ''}${s ? btn('load', `Continue, ${clock(s.time)} in`, 'go') : ''}${btn('setup', 'New battle', s ? '' : 'go')}${btn2('friends', 'Play with friends')}${btn('help', 'How to play')}${btn('models', 'Model viewer')}</div></div></div>`;
}

const lore = (F) => {
  const u = UNITS[F.unique];
  return `<div class="lore"><img alt="" src="${icon('u', F.unique, F.color)}"><div><h3>${F.name}</h3><em>${F.motto}</em><ul>${F.perks.map((p) => `<li>${p}</li>`).join('')}<li><b>${u.name}:</b> ${u.desc}</li></ul></div><div class="scene" style="background-image:url(art/${F.id}.jpg)"></div></div>`;
};

function setup() {
  const F = FACTIONS[opt.faction];
  theme(opt.faction);
  const keep = M.scrollTop;
  M.innerHTML = `<div class="setup"><h2>Choose your banner ${btn('title', 'Back')}</h2><div class="facs">${Object.values(
    FACTIONS,
  )
    .map(
      (f) =>
        `<button type="button" class="fac" style="--c:${f.color}" aria-pressed="${f.id === opt.faction}" data-f="${f.id}"><img src="art/${f.id}.jpg" alt=""><span>${f.name}</span></button>`,
    )
    .join('')}</div>
  ${lore(F)}
  <div class="opts"><canvas width="600" height="300"></canvas><label>Map${sel(
    'map',
    Object.entries(MAPS).map(([k, m]) => [k, m.name]),
  )}</label><small>${MAPS[opt.map].desc}</small><label>Opponents${sel(
    'foes',
    [1, 2, 3, 4, 5].map((n) => [n, n]),
  )}</label><label>Difficulty${sel(
    'diff',
    Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]),
  )}</label>${
    opt.foes > 1
      ? `<label>Sides${sel('teams', [
          ['ffa', 'Everyone for themselves'],
          ['ally', 'One ally joins you'],
          ['one', 'All against you'],
        ])}</label>`
      : ''
  }<label>Start${sel('start', [
    ['standard', 'Standard'],
    ['high', 'High resources'],
    ['tyrant', 'Tyrant Age, everything open'],
  ])}</label><label>Speed${sel('speed', [
    [1, 'Slow'],
    [1.5, 'Normal'],
    [2, 'Fast'],
    [3, 'Very fast'],
  ])}</label>${btn('go', 'March', 'go')}</div></div>`;
  M.scrollTop = keep;
  preview();
}

function preview(
  map = opt.map,
  n = +opt.foes + 1,
  seed = opt.seed,
  colors = [FACTIONS[opt.faction].color],
) {
  const c = M.querySelector('.opts canvas');
  const x = c.getContext('2d');
  const N = MAP_SIZE[n - 1];
  const m = generateMap(map, N, n, seed);
  x.setTransform(300 / N, 150 / N, -300 / N, 150 / N, 300, 0);
  x.drawImage(terrainImage(m), 0, 0);
  m.starts.forEach((s, i) => {
    x.fillStyle = '#000';
    x.fillRect(s.x - 3, s.z - 3, 6, 6);
    x.fillStyle = colors[i] || '#fff';
    x.fillRect(s.x - 2.2, s.z - 2.2, 4.4, 4.4);
  });
}

function launch() {
  const n = +opt.foes;
  const ids = Object.keys(FACTIONS)
    .filter((f) => f !== opt.faction)
    .sort(() => Math.random() - 0.5);
  const used = new Set();
  const color = (f) => {
    let c = FACTIONS[f].color;
    if (used.has(c)) {
      c = PLAYER_COLORS.find((q) => !used.has(q));
    }
    used.add(c);
    return c;
  };
  const players = [
    { name: 'You', faction: opt.faction, color: color(opt.faction), team: 1, ai: null },
  ];
  for (let i = 0; i < n; i++) {
    players.push({
      name: LEADERS[ids[i]],
      faction: ids[i],
      color: color(ids[i]),
      team: opt.teams === 'ally' && n > 1 ? (i === 0 ? 1 : 2) : opt.teams === 'one' ? 2 : i + 2,
      ai: opt.diff,
    });
  }
  store.set('tyrants.opt', opt);
  g.me = 1;
  g.net = null;
  g.begin({
    map: opt.map,
    size: MAP_SIZE[n],
    seed: opt.seed,
    players,
    start: opt.start,
    speed: +opt.speed,
    popCap: 150,
  });
}

const act = (a) => {
  play('click');
  if (a === 'setup' || a === 'again') {
    g.close();
    opt.seed = (1 + Math.random() * 99999) | 0;
    M.hidden = false;
    setup();
  } else if (a === 'title') {
    title();
  } else if (a === 'help') {
    if (!$('#modal').hidden) {
      $('#modal').hidden = true;
    }
    g.dialog('help');
  } else if (a === 'models') {
    location.href = 'models.html';
  } else if (a === 'go') {
    M.querySelector('[data-a=go]').textContent = 'Drawing the armies…';
    setTimeout(tryBegin, 40, launch);
  } else if (a === 'load') {
    const s = store.get(SAVE);
    if (s) {
      M.querySelector('[data-a=load]').textContent = 'Loading…';
      setTimeout(tryBegin, 40, () => {
        g.me = 1;
        g.net = null;
        g.begin(s.cfg, s);
        if (s.cam) {
          g.v.center(...s.cam);
        }
      });
    }
  } else if (a === 'shut') {
    g.shut();
  } else if (a === 'save') {
    g.shut();
    g.save();
  } else if (a === 'quit') {
    g.quit();
  } else if (a === 'room') {
    net.again();
  } else if (a === 'resign') {
    g.shut();
    g.net.order(['resign']);
  } else if (a === 'watch') {
    scene('game');
    g.watch = true;
    g.v.reveal = true;
    g.wasPaused = false;
    g.shut();
  }
};

M.addEventListener('click', (e) => {
  wake();
  const f = e.target.closest('[data-f]');
  const a = e.target.closest('[data-a]');
  if (f) {
    opt.faction = f.dataset.f;
    play('click');
    setup();
    M.querySelector(`[data-f=${opt.faction}]`).focus({ preventScroll: true });
  } else if (a) {
    act(a.dataset.a);
  }
});
M.addEventListener('change', (e) => {
  const k = e.target.dataset.o;
  if (!k) {
    return;
  }
  opt[k] = e.target.value;
  setup();
  M.querySelector(`[data-o=${k}]`)?.focus();
});
$('#modal').addEventListener('click', (e) => {
  const a = e.target.closest('[data-a]');
  if (a) {
    act(a.dataset.a);
  } else if (e.target.id === 'modal') {
    g.shut();
  }
});
$('#modal').addEventListener('input', (e) => {
  if (e.target.dataset.w) {
    store.set('tyrants.wheel', (roll.back = !!e.target.value));
  }
  if (e.target.dataset.v) {
    setVol(e.target.dataset.v, +e.target.value);
  }
  if (e.target.dataset.s) {
    if (g.net) {
      return g.net.order(['speed', +e.target.value]);
    }
    g.speed = g.w.cfg.speed = +e.target.value;
  }
});

const slider = (k, n) =>
  `<label>${n}<input type="range" min="0" max="1" step=".05" value="${vol[k]}" data-v="${k}"></label>`;
const menuBox = () =>
  `<h2>Game menu</h2><div class="col">${btn('shut', 'Back to battle', 'go')}${g.net ? (g.ended ? '' : btn('resign', 'Resign')) + btn('quit', 'Leave the battle') + (g.ended ? '' : '<p class="hint">If you leave, a computer minds your town until you return. The battle goes on while this menu is open.</p>') : g.ended ? btn('quit', 'Main menu') : btn('save', 'Save game') + btn('quit', 'Save and leave')}<label${g.net && !g.net.host ? ' hidden' : ''}>Speed <select data-s="1">${PACE.map((p) => `<option value="${p}"${p === g.speed ? ' selected' : ''}>${p}×</option>`).join('')}</select></label>${slider('fx', 'Effects')}${slider('music', 'Music')}<label>Mouse wheel <select data-w="1"><option value="">Up zooms in</option><option value="1"${roll.back ? ' selected' : ''}>Reversed</option></select></label></div>`;

const helpBox = () =>
  `<h2>How to play</h2><p style="max-width:70ch">Villagers gather food, wood, gold and stone and raise buildings. Buildings train troops and research upgrades. Advance through four ages, then destroy your enemies, hold a Wonder for 200 seconds, or keep every amber relic in your shrines for as long.</p><h3>Counters</h3><p style="max-width:70ch">Spearmen stop mounts and heavy beasts. Skirmishers beat archers and bring down flyers. Mounts run down archers and siege. Only ranged units, towers, castles and other flyers can hit flyers. Siege beasts, bombers and cannon break buildings.</p><h3>Controls</h3><div class="keys">${[
    ['Select', 'Click or drag a box'],
    ['Select all of one kind on screen', 'Double-click'],
    ['Add to or take from the selection', 'Shift or Ctrl + click or box'],
    ['Box soldiers only', 'Alt + drag'],
    ['Move, attack, gather, build', 'Right-click'],
    ['Queue orders', 'Shift + right-click'],
    ['Enter a building', 'Alt + right-click'],
    ['Command buttons', 'Q Y E R T / J K L F G / Z X C V B'],
    ['Scroll the map', 'W A S D, arrows, screen edge, middle-drag'],
    ['Zoom in / out', 'Roll the wheel up / down, or pinch'],
    ['Set a group', 'Ctrl + 0–9'],
    ['Call a group, go to it, add it', '0–9, twice, Shift + 0–9'],
    ['Next idle villager / soldier', '. and ,'],
    ['All idle villagers / soldiers', 'Shift + . and ,'],
    ['Whole army', 'M'],
    ['Town center', 'H'],
    ['Go to barracks, range, pens, aerie, siege, castle', 'Ctrl + B A L J K V'],
    ['Go to dock, smith, market, shrine, scriptorium', 'Ctrl + D S M Y U'],
    ['Go to mill, mining, lumber camp', 'Ctrl + I G Z'],
    ['Select all of that building', 'Ctrl + Shift + its key'],
    ['All military buildings', 'Ctrl + Shift + Space'],
    ['Go to the selection / last alarm', 'Space / Home'],
    ['Remove one / all selected', 'Del / Shift + Del'],
    ['Turn a gate', 'R while placing'],
    ['Pause / speed', 'P or F3, + −'],
    ['Talk, when playing with friends', 'Enter'],
    ['Touch', 'Tap to order, drag to scroll, hold to box, pinch to zoom'],
  ]
    .map(([a, b]) => `<p><span>${a}</span><kbd>${b}</kbd></p>`)
    .join('')}</div><div class="row" style="margin-top:16px">${btn('shut', 'Got it', 'go')}</div>`;

function treeBox() {
  const w = g.w;
  const p = w?.players[g.me] || {
    faction: opt.faction,
    color: FACTIONS[opt.faction].color,
    techs: new Set(),
    age: -1,
  };
  const st = FACTIONS[p.faction].style;
  const own = (t) => w?.blds.some((b) => b.owner === g.me && b.type === t && b.done);
  const row = (t) =>
    `<div><h4>${BUILDINGS[t].name}</h4></div>` +
    [0, 1, 2, 3]
      .map((a) => {
        const L = [];
        if (BUILDINGS[t].age === a || (t === 'tc' && a === 0)) {
          L.push(
            `<span class="c${own(t) ? ' done' : a > p.age ? ' lock' : ''}" data-tip="${BUILDINGS[t].name}" data-d="${esc(BUILDINGS[t].desc)}"><img alt="" src="${icon('b', t, p.color, st)}"></span>`,
          );
        }
        for (const u of unlockedUnits(p.faction, t)) {
          if (UNITS[u].age === a) {
            L.push(
              `<span class="c${a > p.age ? ' lock' : ''}" data-tip="${UNITS[u].name}" data-d="${esc(UNITS[u].desc)}"><img alt="" src="${icon('u', u, p.color)}"></span>`,
            );
          }
        }
        for (const T of Object.values(TECHS)) {
          if (T.at === t && T.age === a && (!T.faction || T.faction === p.faction)) {
            L.push(
              `<span class="c${p.techs.has(T.id) ? ' done' : a > p.age ? ' lock' : ''}" data-tip="${T.name}" data-d="${esc(T.desc)}">${T.line ? `<img alt="" src="${icon('u', T.line[0], p.color)}">` : svg(T.icon)}</span>`,
            );
          }
        }
        return `<div class="cell">${L.join('')}</div>`;
      })
      .join('');
  return `<h2>${FACTIONS[p.faction].name}</h2><p style="margin-bottom:10px">${FACTIONS[p.faction].perks.join('. ')}.</p><div class="tt"><div></div>${AGES.map((a) => `<div><h4>${a}</h4></div>`).join('')}${['tc', 'barracks', 'range', 'stable', 'aerie', 'siege', 'dock', 'castle', 'shrine', 'blacksmith', 'university', 'lumber', 'mill', 'mining', 'market', 'tower', 'wall', 'wonder'].map(row).join('')}</div><p id="tt" style="min-height:2.700em;margin-top:8px">Point at a picture to read about it.</p><div class="row">${btn('shut', 'Close', 'go')}</div>`;
}

$('#modal').addEventListener('pointerover', (e) => {
  const t = e.target.closest('.tt [data-tip]');
  if (t) {
    $('#tt').innerHTML = `<b>${esc(t.dataset.tip)}.</b> ${esc(t.dataset.d)}`;
  }
});

const overBox = () => {
  const w = g.w;
  return `<div data-end="1"><h2>${g.won ? 'Victory' : 'Defeat'}</h2><p style="margin-bottom:10px">${g.won ? { wonder: 'Your Wonder still stands.', relics: 'The relics are yours.' }[g.why] || 'No enemy banner is left on the field.' : { wonder: 'An enemy Wonder outlasted you.', relics: 'The enemy kept every relic.' }[g.why] || 'Your town has fallen.'} ${clock(w.time)} played.</p><table><tr><th>Player</th><th>Trained</th><th>Kills</th><th>Lost</th><th>Razed</th><th>Gathered</th><th>Score</th></tr>${w.players
    .slice(1)
    .sort((a, b) => score(b) - score(a))
    .map(
      (p) =>
        `<tr><td style="color:${p.color === '#2c5fd0' ? '#7fa4f5' : p.color}">${esc(p.name)}</td><td>${p.stat.trained}</td><td>${p.stat.kills}</td><td>${p.stat.lost}</td><td>${p.stat.razed || 0}</td><td>${Math.round(p.stat.gathered)}</td><td>${score(p)}</td></tr>`,
    )
    .join(
      '',
    )}</table><div class="row" style="margin-top:18px">${g.net ? (w.over ? btn('room', 'Back to the room', 'go') : '') : btn('again', 'New battle', 'go')}${w.over ? '' : btn('watch', 'Watch the rest', g.net ? 'go' : '')}${btn('quit', 'Main menu')}</div></div>`;
};

// ---------------------------------------------------------------- playing with friends
const btn2 = (id, t, c = '') =>
  `<button type="button" class="btn ${c}" data-n="${id}">${t}</button>`;
const net = online(g, { lore, preview, title: () => title(), opt });

function talk() {
  const c = $('#chat');
  const i = c.querySelector('input');
  if (!g.net) {
    return;
  }
  c.hidden = false;
  i.value = '';
  i.focus();
  g.keys.clear();
}

$('#chat').addEventListener('submit', (e) => {
  e.preventDefault();
  const i = $('#chat input');
  const t = i.value.trim();
  if (t && g.net) {
    g.net.order(['say', t.slice(0, 200)]);
  }
  i.blur();
});
$('#chat input').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.target.blur();
  }
  e.stopPropagation();
});
$('#chat input').addEventListener('blur', () => {
  $('#chat').hidden = true;
});
g.talk = talk;

if (!net.screen) {
  title();
}
requestAnimationFrame(loop);
