// Playing with friends: finding a room, the room itself, and the match while it runs.
import { FACTIONS, UNITS, MAPS, DIFFICULTY } from './data.js';
import { Match, clean, SEATS } from './match.js';
import { findHub, newCode, isCode } from './link.js';
import { $, esc, theme } from './ui.js';
import { icon } from './render.js';
import { play } from './audio.js';

const M = $('#menu');
const SEAT = 'tyrants.seat';
const NAME = 'tyrants.name';

const read = (S, k) => {
  try {
    return JSON.parse(S.getItem(k));
  } catch {
    return null;
  }
};

const write = (S, k, v) => {
  try {
    v === null ? S.removeItem(k) : S.setItem(k, JSON.stringify(v));
  } catch {}
};
const btn = (id, t, c = '', x = '') =>
  `<button type="button" class="btn ${c}" data-n="${id}" ${x}>${t}</button>`;
const pick = (k, v, o, x = '') =>
  `<select data-n="${k}" aria-label="${k}" ${x}>${o.map(([a, n]) => `<option value="${a}"${String(a) === String(v) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
const FAC = Object.values(FACTIONS).map((f) => [f.id, f.name]);
const STARTS = [
  ['standard', 'Standard'],
  ['high', 'High resources'],
  ['tyrant', 'Tyrant Age, everything open'],
];
const PACES = [
  [1, 'Slow'],
  [1.5, 'Normal'],
  [2, 'Fast'],
  [3, 'Very fast'],
];
const nameOf = (L, k) => L.find((a) => String(a[0]) === String(k))?.[1] || '';

export function online(g, { lore, preview, title, opt }) {
  const o = { screen: null, hub: null, link: null, m: null, code: '', note: '' };
  let key = null;
  const myName = () => clean(read(localStorage, NAME) || '') || '';
  // the page's own beat, which keeps going while the page is out of sight
  const beat = () => {
    const now = performance.now();
    o.hub?.pump(now);
    if (o.m) {
      o.m.tick(now / 1000, document.hidden ? 40 : 10);
      if (g.w && g.net) {
        g.drain();
      }
    }
  };
  try {
    const t = new Worker(new URL('./ticker.js', import.meta.url));
    t.onmessage = beat;
    t.onerror = () => {
      t.terminate();
      setInterval(beat, 50);
    };
  } catch {
    setInterval(beat, 50);
  }

  const drop = () => {
    const m = o.m;
    const l = o.link;
    o.m = o.link = null;
    g.net = null;
    if (m) {
      l?.advertise(null);
      m.leave();
    }
  };
  const hooks = {
    room: (m) => {
      if (m !== o.m) {
        return;
      }
      if (m.host) {
        const l = m.lob;
        const ad =
          l.cfg || l.seats.length >= SEATS
            ? null
            : { host: l.seats[0]?.n || '', map: l.map, n: l.seats.length };
        const s = JSON.stringify(ad);
        if (s !== o.ad) {
          o.ad = s;
          o.link.advertise(ad);
        }
      }
      if (!g.w && o.screen === 'room') {
        o.room();
      }
    },
    begin: (cfg, slot) => {
      o.screen = null;
      o.waits = null;
      g.net = o.m;
      g.me = slot;
      write(localStorage, SEAT, { code: o.code, key, t: Date.now() });
      write(sessionStorage, SEAT, { code: o.code, key, t: Date.now() });
      g.begin(cfg);
      o.banner();
      return g.w;
    },
    note: (t, w) => {
      if (g.w) {
        g.ui.log(t, w);
      } else {
        o.note = t;
        if (o.screen === 'room') {
          o.room();
        }
        clearTimeout(o.fade);
        o.fade = setTimeout(() => {
          o.note = '';
          if (o.screen === 'room') {
            o.room();
          }
        }, 5000);
      }
    },
    say: (p, t) => {
      if (!g.w) {
        return;
      }
      const q = g.w.players[p];
      g.ui.log(t, false, q);
      play('click');
    },
    wait: (t) => {
      o.waits = t;
      o.banner();
    },
    state: () => o.banner(),
  };
  o.banner = () => {
    const m = o.m;
    const t =
      !g.w || !m || g.net !== m
        ? null
        : o.waits ||
          (m.paused
            ? `${m.paused === 'You' ? 'You have' : m.paused + ' has'} paused the battle`
            : null);
    const b = $('#wait');
    b.hidden = !t;
    b.textContent = t || '';
    if (m && g.w) {
      g.showPause(!!m.paused);
    }
  };
  o.reach = async () => {
    if (o.hub) {
      return o.hub;
    }
    o.hub = await findHub();
    if (o.hub) {
      o.hub.onGames = () => {
        if (o.screen !== 'friends') {
          return;
        }
        if (o.down) {
          o.due = 1;
        } else {
          o.friends();
        }
      };
    }
    return o.hub;
  };
  o.enter = async (code, host, k) => {
    code = code.trim().toLowerCase();
    if (!isCode(code)) {
      o.note = 'A code is five letters and numbers, like k7mpq.';
      return o.friends();
    }
    drop();
    o.code = code;
    o.note = '';
    o.screen = 'room';
    o.since = performance.now();
    o.ad = '';
    o.room();
    const hub = await o.reach();
    const link = hub && (await hub.enter(code));
    if (o.screen !== 'room' || o.code !== code) {
      link?.close();
      return;
    }
    if (!link) {
      o.screen = 'friends';
      o.note = hub ? 'That room could not be opened. It may be full.' : '';
      return o.friends();
    }
    key =
      k ||
      Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('');
    o.link = link;
    o.m = new Match(
      link,
      { name: myName() || 'Player', key, faction: opt.faction },
      hooks,
      host ? { map: opt.map, seed: opt.seed, start: opt.start, speed: +opt.speed } : null,
    );
    hooks.room(o.m);
    o.room();
    setTimeout(() => {
      if (o.screen === 'room') {
        o.room();
      }
    }, 7000);
  };

  // ------------------------------------------------------------ finding each other
  o.friends = () => {
    o.screen = 'friends';
    const was = M.querySelector('[data-n=code]')?.value || '';
    const act = document.activeElement?.dataset?.n;
    theme(opt.faction);
    M.hidden = false;
    const h = o.hub;
    const G = h?.games || [];
    if (!h && !o.failed) {
      o.reach().then((q) => {
        o.failed = !q;
        if (o.screen === 'friends') {
          o.friends();
        }
      });
    }
    M.innerHTML = `<div class="friends"><h2>Play with friends ${btn('title', 'Back')}</h2>${o.note ? `<p class="flag">${esc(o.note)}</p>` : ''}<label>Your name <input data-n="name" maxlength="20" value="${esc(myName())}" placeholder="Player" autocomplete="off"></label>
    ${!h ? `<p>${o.failed ? 'Playing together is not available here. On the shared claude.ai page it works for signed-in members of the owner’s organization and people invited to the page. Everyone else can play from the game’s own server: run <code>npm run host</code> in the project and open the address it prints.' : 'Looking for a way to reach other players…'}</p>${o.failed ? btn('retry', 'Try again') : ''}` : `<section><h3>Open battles</h3>${G.length ? G.map((r) => `<div class="game"><span><b>${esc(r.host || 'Someone')}</b> on ${esc(MAPS[r.map]?.name || 'an unknown map')}, ${r.n} of ${SEATS} seats taken</span>${btn('join', 'Join', '', `data-code="${esc(r.code)}"`)}</div>`).join('') : '<p>Nobody has opened a battle yet. Open one and send your friends the code.</p>'}</section><div class="row">${btn('host', 'Open a new battle', 'go')}</div><form class="row" data-n="codeform"><label>Or join with a code <input data-n="code" maxlength="12" value="${esc(was)}" placeholder="k7mpq" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="btn">Join</button></form>`}</div>`;
    if (act) {
      M.querySelector(`[data-n=${act}]`)?.focus();
    }
  };

  // ------------------------------------------------------------ the room
  o.room = () => {
    o.screen = 'room';
    const m = o.m;
    const l = m?.lob;
    const me = l?.seats.find((s) => s.g === m.tag);
    const shut =
      m?.refused ||
      (!l && performance.now() - (o.since || 0) > 6500
        ? 'Nobody is in that room. Check the code with your friend.'
        : null);
    const again = l?.cfg && !m.w && !m.refused;
    if (!me || shut || again) {
      theme(opt.faction);
      M.hidden = false;
      M.innerHTML = `<div class="friends"><h2>Room ${esc(o.code)} ${btn('out', 'Leave')}</h2><p>${esc(shut || (again ? 'Waiting for the host to open the room again…' : 'Going in…'))}</p></div>`;
      return;
    }
    // only what has changed is drawn again, and nothing under a finger, so a friend's choice never swallows a click
    if (o.down) {
      o.due = 1;
      return;
    }
    const H = m.host;
    const F = FACTIONS[me.f];
    const sides = Array.from({ length: SEATS }, (_, i) => [i + 1, 'Side ' + (i + 1)]);
    const why = H ? m.why() : null;
    const link =
      o.hub.kind === 'server'
        ? /^(localhost|127\.|\[::1)/.test(location.hostname)
          ? o.link.urls[0] || ''
          : location.origin
        : '';
    theme(me.f);
    M.hidden = false;
    if (!M.querySelector('.room')) {
      o.drawn = {};
      M.innerHTML = `<div class="setup room"><h2>Battle room ${btn('out', 'Leave')}</h2><div class="seats"><div id="r-note"></div>${Array.from({ length: SEATS }, (_, i) => `<div id="r-${i}"></div>`).join('')}<div id="r-add"></div></div><div id="r-lore"></div><div class="opts"><canvas width="600" height="300"></canvas><div class="code"><span>Room code</span><b>${esc(o.code)}</b></div><div id="r-link"></div><div id="r-set"></div><div id="r-go"></div></div></div>`;
    }
    const part = (id, h) => {
      if (o.drawn[id] === h) {
        return;
      }
      o.drawn[id] = h;
      const b = $('#r-' + id);
      const f = b.contains(document.activeElement) && document.activeElement.dataset.n;
      b.innerHTML = h;
      if (f) {
        b.querySelector(`[data-n=${f}]`)?.focus({ preventScroll: true });
      }
    };
    part('note', o.note ? `<p class="flag">${esc(o.note)}</p>` : '');
    for (let i = 0; i < SEATS; i++) {
      const s = l.seats[i];
      if (!s) {
        part(i, '');
        continue;
      }
      const own = s.g === m.tag;
      const ed = own || (H && s.k === 'c');
      const x = `data-i="${i}"`;
      part(
        i,
        `<div class="seat" style="--c:${FACTIONS[s.f].color}"><img alt="" src="art/${s.f}.jpg"><div><b>${s.k === 'c' ? 'Computer' : esc(s.n)}${own ? ' <small>you</small>' : ''}${s.p === l.h ? ' <small>host</small>' : ''}</b>${
          s.k === 'c'
            ? ed
              ? pick(
                  'level',
                  s.d,
                  Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]),
                  x,
                )
              : `<span>${DIFFICULTY[s.d].name}</span>`
            : `<span class="${s.r ? 'yes' : ''}">${s.r ? 'Ready' : 'Choosing'}</span>`
        }</div>${ed ? pick('faction', s.f, FAC, x) + pick('team', s.m, sides, x) : `<span>${FACTIONS[s.f].name}</span><span>Side ${s.m}</span>`}${H && !own ? btn('kick', 'Remove', 'small', x) : '<i></i>'}</div>`,
      );
    }
    part(
      'add',
      H && l.seats.length < SEATS ? btn('computer', 'Add a computer player', 'small') : '',
    );
    part('lore', lore(F));
    part(
      'link',
      link
        ? `<small>Friends open <u>${esc(link)}/?join=${esc(o.code)}</u></small>${btn('copy', 'Copy the address', 'small')}`
        : o.hub.kind === 'server'
          ? '<small>Only this computer can reach this server. Start it with <u>npm run host</u> to let friends in.</small>'
          : '<small>Friends open this same page and choose “Play with friends”.</small>',
    );
    part(
      'set',
      H
        ? `<label>Map${pick(
            'map',
            l.map,
            Object.entries(MAPS).map(([k, v]) => [k, v.name]),
          )}</label><label>Start${pick('start', l.start, STARTS)}</label><label>Speed${pick('speed', l.speed, PACES)}</label>`
        : `<label>Map<span>${MAPS[l.map].name}</span></label><label>Start<span>${nameOf(STARTS, l.start)}</span></label><label>Speed<span>${nameOf(PACES, l.speed)}</span></label>`,
    );
    part(
      'go',
      H
        ? btn('march', 'March', 'go', why ? 'disabled' : '') + (why ? `<small>${why}</small>` : '')
        : btn('ready', me.r ? 'Not ready after all' : 'I am ready', me.r ? '' : 'go') +
            `<small>${me.r ? 'The battle starts when the host is ready too.' : ''}</small>`,
    );
    const view = JSON.stringify([l.map, l.seed, l.seats.map((s) => s.f)]);
    if (view !== o.drawn.view) {
      o.drawn.view = view;
      preview(
        l.map,
        Math.max(2, l.seats.length),
        l.seed,
        l.seats.map((s) => FACTIONS[s.f].color),
      );
    }
  };

  // ------------------------------------------------------------ buttons
  o.leave = () => {
    drop();
    o.screen = null;
    o.banner();
  };
  const act = {
    friends: () => {
      o.note = '';
      o.failed = false;
      o.friends();
    },
    retry: () => {
      o.failed = false;
      o.friends();
    },
    title: () => {
      o.screen = null;
      title();
    },
    host: () => {
      opt.seed = (1 + Math.random() * 99998) | 0;
      o.enter(newCode(), true);
    },
    join: (d) => o.enter(d.code),
    out: () => {
      o.leave();
      o.note = '';
      o.friends();
    },
    computer: () => o.m.computer(),
    kick: (d) => o.m.remove(+d.i),
    march: () => {
      M.querySelector('[data-n=march]').textContent = 'Drawing the armies…';
      setTimeout(() => o.m?.start(), 40);
    },
    ready: () => o.m.me({ ready: !o.m.lob.seats.find((s) => s.g === o.m.tag).r }),
    copy: (d) => {
      const t = M.querySelector('.opts u').textContent;
      const b = M.querySelector('[data-n=copy]');
      const done = () => {
        b.textContent = 'Copied';
      };
      if (navigator.clipboard) {
        navigator.clipboard.writeText(t).then(done, () => {});
      } else {
        const r = document.createRange();
        r.selectNodeContents(M.querySelector('.opts u'));
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
        if (document.execCommand('copy')) {
          done();
        }
        s.removeAllRanges();
      }
    },
    back: () => {
      const s = o.held();
      if (s) {
        o.enter(s.code, false, s.key);
      }
    },
  };
  M.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-n]');
    if (b && act[b.dataset.n]) {
      play('click');
      act[b.dataset.n](b.dataset);
    }
  });
  M.addEventListener('pointerdown', () => {
    o.down = true;
  });
  for (const t of ['pointerup', 'pointercancel']) {
    addEventListener(t, () =>
      setTimeout(() => {
        o.down = false;
        if (o.due) {
          o.due = 0;
          if (o.screen === 'room') {
            o.room();
          } else if (o.screen === 'friends') {
            o.friends();
          }
        }
      }, 0),
    );
  }
  M.addEventListener('submit', (e) => {
    e.preventDefault();
    o.enter(M.querySelector('[data-n=code]').value);
  });
  M.addEventListener('change', (e) => {
    const d = e.target.dataset;
    const v = e.target.value;
    const m = o.m;
    if (d.n === 'name') {
      return write(localStorage, NAME, clean(v));
    }
    if (!m?.lob || e.target.tagName !== 'SELECT') {
      return;
    }
    const i = +d.i;
    const own = m.lob.seats[i]?.g === m.tag;
    if (d.n === 'faction' || d.n === 'team') {
      if (own) {
        if (d.n === 'faction') {
          opt.faction = v;
        }
        m.me(d.n === 'faction' ? { faction: v } : { team: +v });
      } else {
        m.edit(i, { [d.n]: v });
      }
    } else if (d.n === 'level') {
      m.edit(i, { level: v });
    } else {
      m.set({ [d.n]: v });
    }
  });

  // a battle this browser was in, to return to after a reload
  o.held = () => {
    const s = read(sessionStorage, SEAT) || read(localStorage, SEAT);
    return s && isCode(String(s.code)) && s.key && Date.now() - s.t < 3 * 36e5 ? s : null;
  };
  o.forget = () => {
    write(sessionStorage, SEAT, null);
    write(localStorage, SEAT, null);
  };
  o.again = () => {
    const m = o.m;
    if (!m) {
      return;
    }
    o.forget();
    g.close();
    o.screen = 'room';
    m.again();
    g.net = null;
    o.room();
    o.banner();
  };
  const q = new URLSearchParams(location.search).get('join');
  if (q && isCode(q.toLowerCase())) {
    history.replaceState(null, '', location.pathname);
    setTimeout(() => o.enter(q), 0);
  }
  return o;
}
