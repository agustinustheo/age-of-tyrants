// Heads-up display: resources, command grid, selection panel, minimap, messages, tooltips.
import {
  AGES,
  RES,
  FORMATIONS,
  STANCES,
  UNITS,
  BUILDINGS,
  TECHS,
  FACTIONS,
  BUILD_MENU,
  unlockedUnits,
  MAPS,
} from './data.js';
import { TER } from './map.js';
import { icon } from './render.js';
import { svg } from './glyphs.js';
import { play } from './audio.js';

export const $ = (s) => document.querySelector(s);
export const KEYS = ['Q', 'Y', 'E', 'R', 'T', 'J', 'K', 'L', 'F', 'G', 'Z', 'X', 'C', 'V', 'B']; // W A S D scroll the map
const RC = { f: '#e8705c', w: '#c58a4e', g: '#f0c542', s: '#b9bcc0' };
const RI = { f: 'food', w: 'wood', g: 'gold', s: 'stone' };
const RT = { tree: 'w', berry: 'f', carcass: 'f', farm: 'f', fish: 'f', gold: 'g', stone: 's' };
const ORDER = ['w', 'f', 'g', 's'];

const RNAME = {
  tree: 'Tree',
  berry: 'Berry Bush',
  gold: 'Gold Vein',
  stone: 'Stone Outcrop',
  fish: 'Shoal of Fish',
  carcass: 'Carcass',
  relic: 'Amber Relic',
};

const STONE = {
  iron: '#46423f',
  emerald: '#4c4a35',
  ivory: '#75664d',
  pale: '#3e3f45',
  frost: '#515b62',
  sapphire: '#434d58',
  jade: '#5a4740',
  sky: '#655641',
};

export const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
export const clock = (t) => `${(t / 60) | 0}:${String((t % 60) | 0).padStart(2, '0')}`;

export const score = (p) =>
  Math.round(
    p.stat.gathered * 0.1 +
      p.stat.trained * 4 +
      p.stat.kills * 15 +
      (p.stat.razed || 0) * 30 +
      p.stat.converted * 20 +
      p.age * 250 +
      p.techs.size * 20,
  );

// chiselled-stone grain shared by every panel
{
  const c = document.createElement('canvas');
  c.width = c.height = 192;
  const x = c.getContext('2d');
  const d = x.createImageData(192, 192);
  const n = new Float32Array(192 * 192);
  for (let k = 0; k < 5; k++) {
    const s = 3 << k;
    const a = 0.5 / (1 + k * 0.4);
    const g = Array.from({ length: 64 * 64 }, Math.random);
    const m = Math.ceil(192 / s);
    for (let i = 0; i < 192 * 192; i++) {
      const u = (i % 192) / s;
      const v = ((i / 192) | 0) / s;
      const U = u | 0;
      const V = v | 0;
      const f = u - U;
      const h = v - V;
      const q = (a, b) => g[(b % m) * 64 + (a % m)];
      n[i] +=
        a *
        ((q(U, V) * (1 - f) + q(U + 1, V) * f) * (1 - h) +
          (q(U, V + 1) * (1 - f) + q(U + 1, V + 1) * f) * h -
          0.5);
    }
  }
  for (let i = 0; i < 192 * 192; i++) {
    const v = 122 + n[i] * 62 + (n[i] - n[(i + 193) % 36864]) * 170 + (Math.random() - 0.5) * 14;
    d.data.set([v, v, v, 255], i * 4);
  }
  x.putImageData(d, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
}

export const theme = (f) => {
  const s = document.documentElement.style;
  s.setProperty(
    '--cloth',
    {
      sky: '#a85f12',
      frost: '#2f7ba8',
      jade: '#2d7d5a',
      ivory: '#0f766d',
      iron: '#a32c1e',
      emerald: '#2a7343',
      sapphire: '#2a52a8',
      pale: '#744096',
    }[f] || FACTIONS[f].color,
  );
  s.setProperty('--stone', STONE[f]);
};

export class UI {
  constructor(g) {
    this.g = g;
    this.page = null;
    this.sig = {};
    this.items = [];
    this.pings = [];
    const tip = (el, f) => {
      el.addEventListener('pointermove', (e) => e.pointerType !== 'touch' && this.tip(f(e), e));
      el.addEventListener('pointerleave', () => this.tip(null));
    };
    const press = (el, f) => {
      el.addEventListener('pointerdown', (e) => {
        if (!e.button) {
          f(e);
        }
      });
      el.addEventListener('click', (e) => {
        if (!e.detail) {
          f(e);
        }
      });
    }; // panels redraw often, so act on press; click covers the keyboard
    press($('#cmd'), (e) => {
      const b = e.target.closest('.c');
      if (b) {
        this.use(+b.dataset.i, e.shiftKey);
      }
    });
    $('#cmd').addEventListener('contextmenu', (e) => e.preventDefault());
    tip($('#cmd'), (e) => this.items[e.target.closest('.c')?.dataset.i]);
    press($('#info'), (e) => {
      const q = e.target.closest('[data-q]');
      const u = e.target.closest('[data-u]');
      if (q) {
        const b = [...g.sel][0];
        const i = +q.dataset.q;
        g.cmd(['cancel', b, i, g.w.get(b)?.q[i]?.id]);
        play('click');
        this.refresh(1);
      } else if (u) {
        const id = +u.dataset.u;
        const t = g.w.get(id);
        if (e.shiftKey) {
          g.sel.delete(id);
        } else if (e.ctrlKey || e.metaKey) {
          for (const i of [...g.sel]) {
            if (g.w.get(i)?.type !== t?.type) {
              g.sel.delete(i);
            }
          }
        } else {
          g.sel.clear();
          g.sel.add(id);
        }
        this.refresh(1);
      }
    });
    tip($('#info'), (e) => {
      const s = e.target.closest('[data-tip]');
      return s && { n: s.dataset.tip, d: s.dataset.d || '' };
    });
    tip($('#res'), (e) => {
      const k = e.target.closest('.res')?.dataset.k;
      return (
        k &&
        (k === 'pop'
          ? {
              n: 'Population',
              d: 'Units you have and the most your houses can support. Build houses, town centers and castles to raise it.',
            }
          : {
              n: RES[k],
              d:
                {
                  f: 'From berries, herds, hunting, farms and fish.',
                  w: 'From trees.',
                  g: 'From gold veins, relics in a shrine, or the market.',
                  s: 'From stone outcrops. Used for castles, towers and walls.',
                }[k] + ` ${this.cnt[k]} villagers on it now.`,
            })
      );
    });
    $('#idle').innerHTML = svg('idle') + '<span>0</span>';
    $('#idle').onclick = () => g.idle();
    tip($('#idle'), () => ({
      n: 'Idle villagers',
      k: '.',
      d: 'Select the next villager with nothing to do.',
    }));
    const T = [
      ['chat', 'Talk to the others', 'Enter', () => g.talk()],
      ['tree', 'Tech tree', 'F2', () => g.dialog('tree')],
      ['pause', 'Pause', 'P', () => g.pause()],
      ['help', 'How to play', 'F1', () => g.dialog('help')],
      ['menu', 'Game menu', 'Esc', () => g.dialog('menu')],
    ];
    $('#tools').innerHTML =
      '<time></time>' +
      T.map(
        ([i, n]) =>
          `<button class="tool" type="button" aria-label="${n}" data-t="${i}">${svg(i)}</button>`,
      ).join('');
    $('#tools').onclick = (e) => {
      const b = e.target.closest('.tool');
      if (b) {
        play('click');
        T.find((t) => t[0] === b.dataset.t)[3]();
      }
    };
    tip($('#tools'), (e) => {
      const t = T.find((t) => t[0] === e.target.closest('.tool')?.dataset.t);
      return t && { n: t[1], k: t[2] };
    });
    const M = $('#mini');
    const at = (e) => {
      const r = M.getBoundingClientRect();
      const a = ((e.clientX - r.left) / r.width) * 2 - 1;
      const b = ((e.clientY - r.top) / r.height) * 2;
      const N = g.w.N;
      return [((b + a) * N) / 2, ((b - a) * N) / 2];
    };
    let drag = 0;
    M.addEventListener('contextmenu', (e) => e.preventDefault());
    M.addEventListener('pointerdown', (e) => {
      const [x, z] = at(e);
      if (x < 0 || z < 0 || x > g.w.N || z > g.w.N) {
        return;
      }
      if (e.button === 2 || (g.mode && g.mode.t !== 'build')) {
        g.order(x, z, null, e.shiftKey);
      } else {
        drag = 1;
        M.setPointerCapture(e.pointerId);
        g.v.center(x, z);
      }
    });
    M.addEventListener('pointermove', (e) => drag && g.v.center(...at(e)));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      M.addEventListener(t, () => {
        drag = 0;
      });
    }
    $('#hud').addEventListener('click', (e) => {
      if (e.detail) {
        e.target.closest('button')?.blur();
      }
    }); // so Enter or Space does not press it again
  }

  start() {
    const g = this.g;
    theme(g.w.players[g.me].faction);
    this.sig = {};
    this.page = null;
    this.pings = [];
    this.cnt = { f: 0, w: 0, g: 0, s: 0 };
    $('#log').innerHTML = '';
    $('#hud').hidden = false;
    this.base();
    this.refresh(1);
  }

  // ------------------------------------------------------------ command grid
  commands() {
    const g = this.g;
    const w = g.w;
    const p = w.players[g.me];
    const es = [...g.sel].map((i) => w.get(i)).filter(Boolean);
    const out = Array(15).fill(null);
    if (!es.length || es[0].owner !== g.me || p.dead) {
      return out;
    }
    const del = {
      i: svg('trash'),
      n: es[0].k === 'b' ? 'Demolish' : 'Dismiss',
      k: 'Del',
      d:
        es.length > 1
          ? 'Removes the first of the selection for good. Hold Shift to remove them all.'
          : 'Removes it for good.',
      f: (sh) => g.destroy(sh),
    };
    if (es[0].k === 'u') {
      const vill = es.some((u) => u.type === 'villager');
      const mil = es.some((u) => u.type !== 'villager');
      const cargo = es.some((u) => w.cargo(u).length);
      if (this.page) {
        BUILD_MENU[this.page].forEach((t, i) => {
          const d = BUILDINGS[t];
          out[i] = {
            img: icon('b', t, p.color, FACTIONS[p.faction].style),
            n: d.name,
            c: w.bCost(p, t),
            d: d.desc,
            w: w.bldOk(p, t),
            on: g.mode?.type === t,
            f: () => g.setMode({ t: 'build', type: t, rot: 0 }),
          };
        });
        out[14] = {
          i: svg('back'),
          n: 'Back',
          d: '',
          f: () => {
            this.page = null;
            g.setMode(null);
          },
        };
        return out;
      }
      const eco = {
        i: svg('eco'),
        n: 'Economy and town',
        d: 'Houses, camps, farms, docks, markets and more.',
        f: () => {
          this.page = 'eco';
        },
      };
      const war = {
        i: svg('mil'),
        n: 'Military buildings',
        d: 'Barracks, ranges, pens, aeries, walls and castles.',
        f: () => {
          this.page = 'mil';
        },
      };
      if (mil) {
        out[3] = {
          i: svg('attack'),
          n: 'Attack-move',
          d: 'Advance to a point and fight everything on the way.',
          on: g.mode?.t === 'amove',
          f: () => g.setMode({ t: 'amove' }),
        };
        out[0] = {
          i: svg('patrol'),
          n: 'Patrol',
          d: 'March back and forth between here and a point.',
          on: g.mode?.t === 'patrol',
          f: () => g.setMode({ t: 'patrol' }),
        };
        if (vill) {
          out[2] = eco;
        }
      } else {
        out[0] = eco;
        out[1] = war;
      }
      if (cargo) {
        out[1] = {
          i: svg('eject'),
          n: 'Unload',
          d: 'Land everyone on board, here or at a point you right-click on the shore.',
          f: () => {
            for (const u of es) {
              if (w.cargo(u).length) {
                g.unload(u);
              }
            }
          },
        };
      }
      out[4] = {
        i: svg('garrison'),
        n: 'Garrison',
        d: 'Enter a town center, tower, castle or transport. Garrisoned archers add arrows.',
        on: g.mode?.t === 'garrison',
        f: () => g.setMode({ t: 'garrison' }),
      };
      out[9] = {
        i: svg('stop'),
        n: 'Stop',
        d: 'Drop all orders.',
        f: () => {
          g.cmd(['stop', [...g.sel]]);
          play('order');
        },
      };
      if (mil) {
        Object.keys(STANCES).forEach((s, i) => {
          out[5 + i] = {
            i: svg(s),
            n: STANCES[s].name,
            d: STANCES[s].desc,
            on: es.every((u) => u.stance === s),
            f: () => {
              g.cmd(['stance', es.map((u) => u.id), s]);
            },
          };
        });
      }
      if (es.length > 1) {
        Object.keys(FORMATIONS).forEach((f, i) => {
          out[10 + i] = {
            i: svg(f),
            n: FORMATIONS[f].name + ' formation',
            d: FORMATIONS[f].desc,
            on: g.form === f,
            f: () => {
              g.form = f;
              g.reform(es);
            },
          };
        });
      }
      out[14] = del;
      return out;
    }
    if (es[0].k !== 'b') {
      return out;
    }
    const b = es[0];
    const d = BUILDINGS[b.type];
    const same = es.filter((e) => e.type === b.type && e.done);
    out[14] = del;
    if (!b.done) {
      return out;
    }
    let n = 0;
    for (const t of unlockedUnits(p.faction, b.type)) {
      out[n++] = {
        img: icon('u', t, p.color),
        n: p.us[t].name,
        c: p.us[t].cost,
        d: UNITS[t].desc,
        u: t,
        w: w.unitOk(p, t),
        num: same.reduce((s, e) => s + e.q.filter((q) => q.id === t).length, 0) || '',
        f: (sh) => {
          const r = g.cmd(['train', same.map((e) => e.id), t, sh ? 5 : 1]);
          if (r) {
            g.say(r, 'no');
          } else {
            play('click');
          }
        },
      };
    }
    n = n > 5 ? n : n ? 5 : 0;
    if (b.type === 'market') {
      ['f', 'w', 's'].forEach((k, i) => {
        const fee = Math.max(0.05, p.m.fee);
        const pr = p.market[k];
        const buy = Math.round(pr * (1 + fee));
        const sell = Math.round(pr * (1 - fee));
        const go = (B) => {
          const r = g.cmd(['trade', k, B]);
          if (r) {
            g.say(r, 'no');
          } else {
            play('coin');
          }
        };
        out[i] = {
          i: svg(RI[k], RC[k]),
          n: 'Buy 100 ' + RES[k].toLowerCase(),
          c: { g: buy },
          d: 'Prices rise as you buy.',
          num: '+',
          f: () => go(true),
        };
        out[5 + i] = {
          i: svg(RI[k], RC[k]),
          n: `Sell 100 ${RES[k].toLowerCase()} for ${sell} gold`,
          c: { [k]: 100 },
          d: 'Prices fall as you sell.',
          num: '−',
          f: () => go(false),
        };
      });
      n = 10;
    }
    for (const t of w.techsAt(p, b.type)) {
      if (n < 14 && !w.researching(p, t.id)) {
        const tr = w.techOk(p, t.id);
        out[n++] = {
          ...(t.line ? { img: icon('u', t.line[0], p.color), num: '▲' } : { i: svg(t.icon) }),
          n: t.name,
          c: w.tCost(p, t.id),
          d: t.desc,
          w: tr,
          f: () => {
            const r = g.cmd(['research', b.id, t.id]);
            if (r) {
              g.say(r, 'no');
            } else {
              play('click');
            }
          },
        };
      }
    }
    if (b.type === 'tc') {
      out[13] = {
        i: svg('bell'),
        n: 'Town bell',
        k: 'V',
        d: 'Send all villagers to shelter. Ring again to send them back to work.',
        f: () => g.bell(),
      };
    }
    if (b.gar.length) {
      out[12] = {
        i: svg('eject'),
        n: 'Empty the building',
        d: 'Send everyone outside.',
        num: b.gar.length,
        f: () => {
          g.cmd(['eject', b.id]);
        },
      };
    }
    return out;
  }

  use(i, shift) {
    const c = this.items[i];
    if (!c) {
      return false;
    }
    if (c.w) {
      this.g.say(c.w, 'no');
      return true;
    }
    c.f(shift);
    if (!c.c) {
      play('click');
    }
    this.refresh(1);
    return true;
  }

  drawCmd(p) {
    const it = (this.items = this.commands());
    const poor = (c) => c?.c && !this.g.w.can(p, c.c);
    const sig = it
      .map((c) =>
        c ? [c.n, c.w || '', c.on ? 1 : 0, c.num || '', poor(c) ? 1 : 0].join('~') : '-',
      )
      .join('|');
    if (sig === this.sig.cmd) {
      return;
    }
    this.sig.cmd = sig;
    $('#cmd').innerHTML = it
      .map((c, i) =>
        c
          ? `<button type="button" class="c${c.on ? ' on' : ''}${c.w ? ' why' : poor(c) ? ' poor' : ''}" data-i="${i}" aria-label="${esc(c.n)}">${c.img ? `<img src="${c.img}" alt="">` : c.i}<kbd>${KEYS[i]}</kbd>${c.num ? `<em>${c.num}</em>` : ''}</button>`
          : '<div class="c nil"></div>',
      )
      .join('');
  }

  cost(c, p) {
    return c && Object.keys(c).length
      ? `<div class="cost">${ORDER.filter((k) => c[k])
          .map(
            (k) =>
              `<span class="${p && p.res[k] < c[k] ? 'no' : ''}">${svg(RI[k], RC[k])}${c[k]}</span>`,
          )
          .join('')}</div>`
      : '';
  }

  tip(c, e) {
    const t = $('#tip');
    if (!c || !e) {
      t.hidden = true;
      this.tipC = null;
      return;
    }
    const p = this.g.w?.players[this.g.me];
    if (this.tipC !== c) {
      this.tipC = c;
      const u = c.u && p.us[c.u];
      t.innerHTML = `<h4>${esc(c.n)}<kbd>${c.k || (c.f ? KEYS[this.items.indexOf(c)] || '' : '')}</kbd></h4>${this.cost(c.c, p)}${c.d ? `<div>${esc(c.d)}</div>` : ''}${u ? this.stats(u) : ''}${c.w ? `<div class="why">${esc(c.w)}.</div>` : ''}`;
    }
    t.hidden = false;
    const r = t.getBoundingClientRect();
    t.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, e.clientX - 40)) + 'px';
    t.style.top =
      (e.clientY > innerHeight / 2
        ? Math.min(e.clientY - 18, innerHeight - (e.target.closest('#bar') ? 196 : 0)) - r.height
        : e.clientY + 26) + 'px';
  }

  stats(d, e) {
    const r = (v) => Math.round(v * 10) / 10;
    const s = (i, v, t) => `<span data-tip="${t}">${svg(i)}${v}</span>`;
    return `<div class="stats">${e ? '' : s('heart', d.hp, 'Hit points')}${d.atk ? s('sword', d.atk + (d.volley ? ' ×' + d.volley : ''), 'Attack') : ''}${s('shield', `${d.mAr}/${d.pAr}`, 'Melee and pierce armour')}${d.range ? s('bow', r(d.range), 'Range') : ''}${d.speed ? s('boot', r(d.speed), 'Speed') : ''}${d.los && e ? s('eye', r(d.los), 'Sight') : ''}</div>`;
  }

  // ------------------------------------------------------------ selection panel
  drawInfo(p) {
    const g = this.g;
    const w = g.w;
    const es = [...g.sel].map((i) => w.get(i)).filter(Boolean);
    const box = $('#info');
    const hp = (e) => {
      const f = e.hp / e.max;
      return `<div class="hp${f < 0.3 ? ' low' : f < 0.6 ? ' mid' : ''}"><i style="width:${f * 100}%"></i></div>`;
    };
    let h = '';
    if (es.length > 1) {
      h = `<div class="many">${es
        .slice(0, 44)
        .map(
          (u) =>
            `<button type="button" class="c" data-u="${u.id}" data-tip="${esc(w.S(u).name)}"><img alt="" src="${icon(u.k, u.type, w.players[u.owner].color, FACTIONS[w.players[u.owner].faction].style)}"><u><i style="width:${Math.round((u.hp / u.max) * 20) * 5}%"></i></u></button>`,
        )
        .join('')}</div>`;
    } else if (es.length) {
      const e = es[0];
      if (e.k === 'r') {
        const k = RT[e.type];
        const im =
          e.type === 'carcass'
            ? icon('u', e.a)
            : icon(
                'n',
                {
                  tree:
                    MAPS[w.map.kind].biome === 'desert'
                      ? 'palm'
                      : MAPS[w.map.kind].biome === 'snow'
                        ? 'pine'
                        : 'oak',
                  berry: 'bush',
                }[e.type] || e.type,
              );
        h = `<div class="face"><div><img alt="" src="${im}"></div></div><div class="about"><h3>${RNAME[e.type]}</h3>${k ? `<div class="stats"><span>${svg(RI[k], RC[k])}${Math.ceil(e.amt)} ${RES[k].toLowerCase()} left</span></div>` : '<p class="note">A shaman can carry it to a shrine, where it yields gold. Hold every relic for 200 seconds to win.</p>'}</div>`;
      } else {
        const o = w.players[e.owner];
        const S = w.S(e);
        const D = e.k === 'u' ? UNITS[e.type] : BUILDINGS[e.type];
        const mine = e.owner === g.me;
        let x = '';
        if (mine && e.k === 'b' && !e.done) {
          x = `<div class="prog">Under construction, ${Math.round(e.prog * 100)}%<div><i style="width:${e.prog * 100}%"></i></div></div>`;
        } else if (mine && e.q?.length && e.k === 'b') {
          const q = e.q[0];
          const tot = q.k === 'u' ? UNITS[q.id].time : TECHS[q.id].time;
          const f = Math.min(1, q.t / tot);
          x = `<div class="queue"><div class="prog">${esc(q.k === 'u' ? p.us[q.id].name : TECHS[q.id].name)}${e.held ? ' waits for houses' : ''}<div><i style="width:${f * 100}%"></i></div></div>${e.q
            .slice(0, 11)
            .map(
              (q, i) =>
                `<button type="button" class="c" data-q="${i}" data-tip="Cancel ${esc(q.k === 'u' ? UNITS[q.id].name : TECHS[q.id].name)}">${q.k === 'u' ? `<img alt="" src="${icon('u', q.id, o.color)}">` : TECHS[q.id].line ? `<img alt="" src="${icon('u', TECHS[q.id].line[0], o.color)}">` : svg(TECHS[q.id].icon)}</button>`,
            )
            .join('')}</div>`;
        } else if (mine && e.k === 'u' && w.cargo(e).length) {
          x = `<p class="note">${w.cargo(e).length} of ${UNITS[e.type].cap} aboard.</p>`;
        } else if (mine && e.type === 'farm') {
          x = `<div class="stats"><span>${svg('food', RC.f)}${Math.ceil(e.food)} food left</span></div>`;
        } else if (mine && e.carry?.n >= 1) {
          x = `<div class="stats"><span>${svg(RI[e.carry.k], RC[e.carry.k])}Carrying ${e.carry.n | 0} ${RES[e.carry.k].toLowerCase()}</span></div>`;
        } else if (mine && e.type === 'shrine' && e.relics) {
          x = `<p class="note">Relics held: ${e.relics}</p>`;
        } else {
          x = `<p class="note">${esc(D.desc)}</p>`;
        }
        h = `<div class="face"><div><img alt="" src="${icon(e.k, e.type, o.color, FACTIONS[o.faction].style)}"></div>${hp(e)}<small>${Math.ceil(e.hp)} / ${e.max}</small></div><div class="about"><h3>${esc(S.name)}</h3><p>${e.owner ? `<b style="color:${o.color === '#2c5fd0' ? '#86a9f5' : o.color}">${esc(o.name)}</b>, ${FACTIONS[o.faction].name}` : D.cat === 'animal' ? 'Wild' : ''}${mine && e.gar?.length ? `. ${e.gar.length} garrisoned` : ''}</p>${this.stats(e.k === 'u' || S.arrows ? S : { ...S, atk: 0, range: 0 }, 1)}${x}</div>`;
      }
    }
    if (h !== this.sig.info) {
      this.sig.info = h;
      box.innerHTML = h;
    }
  }

  // ------------------------------------------------------------ periodic refresh
  refresh(force) {
    const g = this.g;
    const w = g.w;
    if (!w) {
      return;
    }
    const p = w.players[g.me];
    if (force) {
      for (const i of [...g.sel]) {
        const e = w.get(i);
        if (!e || e.dead || e.inside) {
          g.sel.delete(i);
        }
      }
    }
    const cnt = (this.cnt = { f: 0, w: 0, g: 0, s: 0 });
    let idle = 0;
    for (const u of w.units) {
      if (u.owner === g.me && (u.type === 'villager' || u.type === 'fishingShip')) {
        if (!u.ord && !u.inside) {
          idle++;
        }
        const k = u.ord?.t === 'gather' && RT[u.ord.res];
        if (k) {
          cnt[k]++;
        }
      }
    }
    const full = p.pop >= p.cap && p.cap < (w.cfg.popCap || 200);
    const R =
      ORDER.map(
        (k) =>
          `<div class="res" data-k="${k}">${svg(RI[k], RC[k])}${Math.floor(p.res[k])}<i>${cnt[k]}</i></div>`,
      ).join('') +
      `<div class="res${full ? ' bad' : ''}" data-k="pop">${svg('pop')}${p.pop}/${p.cap}</div>`;
    if (R !== this.sig.res) {
      this.sig.res = R;
      $('#res').innerHTML = R;
    }
    let up = null;
    for (const b of w.blds) {
      if (b.owner === g.me && b.q[0]?.k === 't' && TECHS[b.q[0].id].ageUp) {
        up = b.q[0];
      }
    }
    const A = `<b>${AGES[p.age]}</b>${up ? `<u><i style="width:${Math.round((up.t / TECHS[up.id].time) * 100)}%"></i></u>` : ''}`;
    if (A !== this.sig.age) {
      this.sig.age = A;
      $('#age').innerHTML = A;
    }
    $('#tools time').textContent = clock(w.time);
    $('#idle').classList.toggle('has', idle > 0);
    $('#idle span').textContent = idle;
    this.drawCmd(p);
    this.drawInfo(p);
    const H = Object.entries(w.hold)
      .map(([k, v]) => {
        const q = w.players[+k[0]];
        return `<div>${esc(q.name)} ${k.endsWith('relics') ? 'holds every relic' : 'guards a Wonder'}: ${clock(v)}</div>`;
      })
      .join('');
    if (H !== this.sig.hold) {
      this.sig.hold = H;
      $('#hold').innerHTML = H;
    }
    const L = w.players
      .slice(1)
      .sort((a, b) => score(b) - score(a))
      .map((q) => {
        const t = `<span style="color:${q.color === '#2c5fd0' ? '#7fa4f5' : q.color}">${esc(q.name)}${q.id !== g.me && !w.foe(g.me, q.id) ? ' <small>ally</small>' : ''} ${score(q)}</span>`;
        return `<div>${q.dead ? `<s>${t}</s>` : t}</div>`;
      })
      .join('');
    if (L !== this.sig.sc) {
      this.sig.sc = L;
      $('#scores').innerHTML = L;
    }
    this.mini();
    this.advise(p);
  }

  log(t, warn, who) {
    const p = document.createElement('p');
    p.textContent = t;
    if (who) {
      const b = document.createElement('b');
      b.textContent = who.name + ': ';
      b.style.color = who.color === '#2c5fd0' ? '#7fa4f5' : who.color;
      p.prepend(b);
    }
    if (warn) {
      p.className = 'warn';
    } else if (who) {
      p.className = 'said';
    }
    const l = $('#log');
    l.append(p);
    while (l.children.length > 6) {
      l.firstChild.remove();
    }
    setTimeout(() => p.remove(), who ? 16000 : 7000);
  }

  advise(p) {
    // first-game goals, one at a time
    const g = this.g;
    const w = g.w;
    const T = matchMedia('(pointer: coarse)').matches;
    const own = (t) => w.blds.some((b) => b.owner === g.me && b.type === t && b.done);
    const v = w.units.filter((u) => u.owner === g.me && u.type === 'villager').length;
    const S = [
      [
        'Put your villagers to work',
        T
          ? 'Hold and drag a box around them, then tap the berries, a herd animal or trees.'
          : 'Drag a box around them, then right-click the berries, a herd animal or trees.',
        Object.values(this.cnt).reduce((a, b) => a + b, 0) >= 3 || w.time > 240,
      ],
      [
        'Train more villagers',
        T
          ? 'Tap the Town Center, then the villager button. Aim for ten.'
          : 'Select the Town Center and press Q. Shift-click trains five. Aim for ten.',
        v >= 10 || p.age > 0,
      ],
      [
        'Build houses',
        T
          ? 'Select a villager, open the town page, choose the house, then tap the ground.'
          : 'Select a villager, press Q for the economy page, then Q again for a house.',
        own('house') || p.age > 0,
      ],
      [
        'Build two camps',
        'A lumber camp beside trees and a mill beside food shorten every trip.',
        p.age > 0 || (own('mill') && own('lumber')),
      ],
      [
        'Reach the Feather Age',
        'Save 500 food, then research it at the Town Center. It unlocks archers and flyers.',
        p.age > 0,
      ],
      [
        'Raise an army',
        'Build a barracks, then an Aerie or Raptor Pens. Drag-select troops and pick a formation.',
        p.stat.trained - v > 8,
      ],
      [
        'Break your enemy',
        'Use attack-move to advance together. Bring breachers or bombers for walls.',
        w.time > 1500 || p.stat.kills > 25,
      ],
    ];
    const i = g.noAdvice ? -1 : S.findIndex((s) => !s[2]);
    if (i === this.sig.adv) {
      return;
    }
    this.sig.adv = i;
    $('#advice').innerHTML =
      i < 0
        ? ''
        : `<div><h4>${S[i][0]}</h4><p>${S[i][1]}</p><button type="button" aria-label="Hide goals">${svg('close')}</button></div>`;
    const b = $('#advice button');
    if (b) {
      b.onclick = () => {
        g.noAdvice = true;
        this.sig.adv = null;
        this.advise(p);
      };
    }
  }

  // ------------------------------------------------------------ minimap
  base() {
    const w = this.g.w;
    this.mb = terrainImage(w.map);
    this.mf = document.createElement('canvas');
    this.mf.width = this.mf.height = w.N;
  }

  ping(x, z, c = '#ff4a35') {
    this.pings.push({ x, z, c, t: performance.now() });
  }

  mini() {
    const g = this.g;
    const w = g.w;
    const N = w.N;
    const c = $('#mini');
    const x = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    const p = w.players[g.me];
    const v = g.v;
    const F = this.mf.getContext('2d');
    const d = (this.fd ||= F.createImageData(N, N));
    if (d.width !== N) {
      this.fd = null;
      return;
    }
    for (let i = 0; i < N * N; i++) {
      d.data[i * 4 + 3] = v.reveal ? 0 : p.exp[i] ? (p.vis[i] ? 0 : 95) : 255;
    }
    F.putImageData(d, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, W, H);
    x.imageSmoothingEnabled = true;
    const iso = () => x.setTransform(W / 2 / N, H / 2 / N, -W / 2 / N, H / 2 / N, W / 2, 0);
    iso();
    x.drawImage(this.mb, 0, 0);
    for (const r of w.ress) {
      const q = {
        gold: '#ffd84a',
        stone: '#d5d8dc',
        relic: '#ff9a2e',
        berry: '#e05a66',
        fish: '#cfe9ff',
      }[r.type];
      if (q) {
        x.fillStyle = q;
        x.fillRect(r.x - 0.8, r.z - 0.8, 1.6, 1.6);
      }
    }
    x.drawImage(this.mf, 0, 0);
    for (const b of w.blds) {
      if (v.reveal || b.known & (1 << g.me) || w.sees(g.me, b)) {
        x.fillStyle = w.players[b.owner].color;
        const k = BUILDINGS[b.type].wall ? 0 : 0.5;
        x.fillRect(b.tx - k, b.tz - k, b.w + 2 * k, b.d + 2 * k);
      }
    }
    for (const u of w.units) {
      if (u.inside || (!u.owner && UNITS[u.type].cat === 'animal' && !UNITS[u.type].food)) {
        continue;
      }
      if (!v.reveal && u.owner !== g.me && !w.sees(g.me, u)) {
        continue;
      }
      x.fillStyle = g.sel.has(u.id) ? '#fff' : u.owner ? w.players[u.owner].color : '#b9a27a';
      const s = u.owner ? 1.9 : 1.2;
      x.fillRect(u.x - s / 2, u.z - s / 2, s, s);
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    const to = (a, b) => [W / 2 + ((a - b) * W) / 2 / N, ((a + b) * H) / 2 / N];
    if (v.corners) {
      x.save();
      x.beginPath();
      x.moveTo(W / 2, 0);
      x.lineTo(W, H / 2);
      x.lineTo(W / 2, H);
      x.lineTo(0, H / 2);
      x.clip();
      x.strokeStyle = '#fff';
      x.lineWidth = 1.5;
      x.beginPath();
      v.corners.forEach((k, i) => x[i ? 'lineTo' : 'moveTo'](...to(...k)));
      x.closePath();
      x.stroke();
      x.restore();
    }
    const now = performance.now();
    this.pings = this.pings.filter((q) => now - q.t < 3500);
    for (const q of this.pings) {
      const [a, b] = to(q.x, q.z);
      const k = ((now - q.t) % 900) / 900;
      x.strokeStyle = q.c;
      x.lineWidth = 2.5;
      x.beginPath();
      x.arc(a, b, 3 + 15 * (1 - k), 0, 7);
      x.stroke();
    }
  }
}

export function terrainImage(m) {
  // one pixel per tile
  const N = m.N;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d');
  const d = x.createImageData(N, N);
  const B = {
    steppe: ['#7e8a42', '#94713f', '#c4a468', '#5d9aa0', '#255d7c', '#3f5a28'],
    forest: ['#5b8037', '#84683f', '#bfa470', '#4f97a3', '#205577', '#2d4a22'],
    desert: ['#cfa865', '#b98a4d', '#dcc188', '#63b0ae', '#22688a', '#6b7a35'],
    snow: ['#d3dde4', '#a19c92', '#b9bdba', '#8bb6c8', '#2b5876', '#3f5c56'],
  }[MAPS[m.kind].biome].map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)));
  const tr = new Set(m.things.filter((t) => t.t === 'tree').map((t) => (t.z | 0) * N + (t.x | 0)));
  for (let i = 0; i < N * N; i++) {
    const q = B[tr.has(i) ? TER.FOREST : m.ter[i]];
    const k = 0.93 + Math.random() * 0.14;
    d.data.set([q[0] * k, q[1] * k, q[2] * k, 255], i * 4);
  }
  x.putImageData(d, 0, 0);
  return c;
}
