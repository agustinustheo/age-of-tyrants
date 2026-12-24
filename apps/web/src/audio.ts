// Sound: public-domain recordings from audio/, with a synthesised stand-in for each until it has loaded or if it cannot be.
let C = null;
let out;
let fx;
let mus;
let noise;
let timer = 0;
const last = {};
export const vol = { fx: 0.7, music: 0.45 };
try {
  Object.assign(vol, JSON.parse(localStorage.getItem('tyrants.vol') || '{}'));
} catch {}

export function setVol(k, v) {
  vol[k] = v;
  if (C) {
    (k === 'fx' ? fx : mus).gain.setTargetAtTime(v * (k === 'fx' ? 0.9 : 1.1), C.currentTime, 0.05);
  }
  try {
    localStorage.setItem('tyrants.vol', JSON.stringify(vol));
  } catch {}
}

export function wake() {
  // call from a click
  if (C) {
    if (C.state === 'suspended') {
      C.resume();
    }
    return;
  }
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) {
    return;
  }
  C = new A();
  out = C.createDynamicsCompressor();
  out.threshold.value = -16;
  out.connect(C.destination);
  fx = C.createGain();
  mus = C.createGain();
  fx.connect(out);
  mus.connect(out);
  setVol('fx', vol.fx);
  setVol('music', vol.music);
  noise = C.createBuffer(1, C.sampleRate, C.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    d[i] = Math.random() * 2 - 1;
  }
  record();
  band();
}

const env = (g, t, a, v, d) => {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
};

function chain(v, pan, to = fx) {
  const g = C.createGain();
  if (pan && C.createStereoPanner) {
    const p = C.createStereoPanner();
    p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    g.connect(p);
    p.connect(to);
  } else {
    g.connect(to);
  }
  return g;
}

function tone(f0, f1, dur, v, { type = 'sine', at = 0, a = 0.005, pan = 0, to, lp } = {}) {
  const t = C.currentTime + at;
  const o = C.createOscillator();
  const g = chain(v, pan, to);
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, a, v, dur);
  if (lp) {
    const f = C.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f);
    f.connect(g);
  } else {
    o.connect(g);
  }
  o.start(t);
  o.stop(t + dur + a + 0.05);
}

function hiss(f, q, dur, v, { type = 'bandpass', at = 0, a = 0.003, pan = 0, f1 } = {}) {
  const t = C.currentTime + at;
  const s = C.createBufferSource();
  const b = C.createBiquadFilter();
  const g = chain(v, pan);
  s.buffer = noise;
  b.type = type;
  b.frequency.setValueAtTime(f, t);
  if (f1) {
    b.frequency.exponentialRampToValueAtTime(f1, t + dur);
  }
  b.Q.value = q;
  env(g, t, a, v, dur);
  s.connect(b);
  b.connect(g);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + a + 0.05);
}

const R = Math.random;

const horn = (notes, v, step = 0.2, pan) =>
  notes.forEach((n, i) => {
    for (const [k, w] of [
      [1, 1],
      [2.003, 0.4],
      [3.01, 0.18],
    ]) {
      tone(n * k, n * k * 1.004, i === notes.length - 1 ? 0.9 : step * 1.1, v * w, {
        type: 'sawtooth',
        at: i * step,
        a: 0.04,
        pan,
        lp: 900 + n * 2,
      });
    }
  });

const S = {
  steel: () => S.yes(),
  wood: () => S.yes(),
  stone: (p) => S.gold(p),
  fall: (p) => S.roar(p, 1.6),
  click: () => tone(720, 380, 0.05, 0.14, { type: 'triangle' }),
  order: () => {
    tone(330, 262, 0.08, 0.12, { type: 'triangle' });
    hiss(900, 2, 0.04, 0.06);
  },
  no: () => tone(150, 110, 0.16, 0.2, { type: 'square', lp: 500 }),
  clash: (p) => {
    const f = 1800 + R() * 1400;
    tone(f, f * 0.97, 0.16, 0.05, { type: 'square', pan: p });
    tone(f * 1.51, f * 1.5, 0.11, 0.035, { type: 'triangle', pan: p });
    hiss(3500, 1, 0.05, 0.1, { pan: p });
  },
  thud: (p) => {
    hiss(260, 1, 0.13, 0.3, { type: 'lowpass', pan: p });
    tone(110, 50, 0.14, 0.22, { pan: p });
  },
  arrow: (p) => hiss(2600, 2.5, 0.13, 0.13, { f1: 900, pan: p }),
  cannon: (p) => {
    tone(120, 32, 0.45, 0.6, { pan: p });
    hiss(700, 0.5, 0.4, 0.42, { type: 'lowpass', f1: 90, pan: p });
  },
  boom: (p) => {
    tone(90, 26, 0.6, 0.6, { pan: p });
    hiss(480, 0.5, 0.7, 0.5, { type: 'lowpass', f1: 60, pan: p });
  },
  tree: (p) => {
    hiss(900, 3, 0.06, 0.25, { pan: p });
    tone(190, 110, 0.06, 0.14, { type: 'triangle', pan: p });
  },
  gold: (p) => {
    tone(2100 + R() * 300, 1900, 0.09, 0.07, { type: 'triangle', pan: p });
    hiss(3200, 3, 0.04, 0.1, { pan: p });
  },
  build: (p) => {
    tone(420, 240, 0.05, 0.16, { type: 'square', lp: 900, pan: p });
    hiss(1400, 2, 0.04, 0.14, { pan: p });
  },
  farm: (p) => hiss(1500, 1, 0.1, 0.06, { pan: p }),
  die: (p) => {
    tone(230, 90, 0.26, 0.13, { type: 'sawtooth', lp: 700, pan: p });
    hiss(300, 1, 0.2, 0.12, { type: 'lowpass', at: 0.1, pan: p });
  },
  ruin: (p) => {
    hiss(380, 0.6, 1.2, 0.5, { type: 'lowpass', f1: 70, pan: p });
    for (let i = 0; i < 6; i++) {
      hiss(400 + R() * 900, 3, 0.07, 0.2, { at: 0.1 + R() * 0.8, pan: p });
    }
  },
  roar: (p, s = 1) => {
    for (const d of [1, 1.013, 0.5]) {
      tone((150 / s) * d, (62 / s) * d, 0.55 + 0.25 * s, 0.15, {
        type: 'sawtooth',
        a: 0.05,
        lp: 620,
        pan: p,
      });
    }
    hiss(420 / s, 0.8, 0.6, 0.16, { type: 'lowpass', a: 0.05, pan: p });
  },
  raptor: (p) => {
    tone(620, 1100, 0.09, 0.08, { type: 'sawtooth', lp: 2200, pan: p });
    tone(1000, 520, 0.15, 0.08, { type: 'sawtooth', at: 0.1, lp: 2000, pan: p });
  },
  ptero: (p) => {
    tone(1500, 2300, 0.12, 0.055, { type: 'sawtooth', lp: 4200, pan: p });
    tone(2200, 1200, 0.22, 0.055, { type: 'sawtooth', at: 0.12, lp: 3800, pan: p });
  },
  yes: () => {
    const b = 125 + R() * 45;
    tone(b, b * 1.18, 0.1, 0.16, { type: 'sawtooth', lp: 780 });
    tone(b * 1.1, b * 0.85, 0.16, 0.16, { type: 'sawtooth', at: 0.12, lp: 560 });
  },
  splash: (p) => hiss(900, 0.7, 0.3, 0.13, { f1: 300, pan: p }),
  trained: () => {
    tone(392, 392, 0.1, 0.09, { type: 'triangle' });
    tone(523, 523, 0.2, 0.09, { type: 'triangle', at: 0.1 });
  },
  built: () => {
    [262, 330, 392].forEach((f, i) => tone(f, f, 0.25, 0.08, { type: 'triangle', at: i * 0.08 }));
  },
  tech: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.4, 0.07, { at: i * 0.1 })),
  age: () => horn([196, 261.6, 329.6, 392], 0.13, 0.22),
  alarm: () => {
    horn([233, 185, 233, 185], 0.13, 0.2);
  },
  relic: () => [660, 880, 990, 1320].forEach((f, i) => tone(f, f, 0.9, 0.05, { at: i * 0.12 })),
  chant: (p) => {
    tone(196, 196, 0.7, 0.05, { type: 'triangle', a: 0.15, pan: p });
    tone(294, 294, 0.7, 0.04, { type: 'triangle', a: 0.2, pan: p });
  },
  bell: () => {
    for (let i = 0; i < 3; i++) {
      for (const [k, v] of [
        [1, 0.15],
        [2.76, 0.07],
        [5.4, 0.03],
      ]) {
        tone(440 * k, 440 * k, 1 / k + 0.3, v, { at: i * 0.42 });
      }
    }
  },
  coin: () => {
    tone(1760, 1760, 0.1, 0.07);
    tone(2350, 2350, 0.18, 0.07, { at: 0.06 });
  },
  win: () => horn([196, 247, 294, 392, 494], 0.14, 0.28),
  lose: () => horn([220, 208, 196, 147], 0.13, 0.4),
};

const GAP = {
  fall: 300,
  raptor: 160,
  ptero: 260,
  steel: 90,
  stone: 130,
  clash: 60,
  arrow: 55,
  tree: 130,
  gold: 130,
  build: 130,
  farm: 200,
  thud: 70,
  die: 70,
  boom: 80,
  cannon: 80,
  roar: 260,
  chant: 600,
  alarm: 5000,
  splash: 120,
};

// Recordings, all public domain (audio/CREDITS.md): how many takes there are, how loud, how far the pitch may wander.
const TAKES = {
  clash: [5, 0.5, 0.12],
  thud: [3, 0.6, 0.12],
  arrow: [3, 0.3, 0.15],
  cannon: [2, 0.8, 0.06],
  boom: [2, 0.8, 0.08],
  tree: [4, 0.42, 0.1],
  gold: [3, 0.3, 0.1],
  stone: [2, 0.36, 0.1],
  build: [3, 0.32, 0.1],
  farm: [2, 0.16, 0.15],
  die: [4, 0.42, 0.1],
  roar: [4, 0.75, 0.08],
  fall: [1, 0.8, 0.08],
  raptor: [4, 0.36, 0.1],
  ptero: [2, 0.34, 0.1],
  ruin: [2, 0.8, 0.06],
  splash: [1, 0.35, 0.1],
  coin: [2, 0.35, 0.05],
  steel: [4, 0.28, 0.1],
  wood: [2, 0.3, 0.1],
  bell: [1, 0.6, 0],
  built: [1, 0.45, 0.03],
};

const tapes = {};
const prior = {};
let busy = 0;

async function record() {
  for (const k in TAKES) {
    await Promise.all(
      Array.from({ length: TAKES[k][0] }, async (_, i) => {
        try {
          const r = await fetch(new URL(`../audio/${k}${i + 1}.mp3`, import.meta.url));
          if (!r.ok) {
            return;
          }
          const b = await r.arrayBuffer();
          const d = await new Promise((y, n) => C.decodeAudioData(b, y, n));
          (tapes[k] ||= []).push(d);
        } catch {
          /* the synthesised sound stands in */
        }
      }),
    );
  }
}

function tape(k, pan, size = 1, at = 0) {
  const L = tapes[k];
  const [, v, jit] = TAKES[k];
  let i = (R() * L.length) | 0;
  if (L.length > 1 && i === prior[k]) {
    i = (i + 1) % L.length;
  }
  prior[k] = i;
  const s = C.createBufferSource();
  const g = chain(1, pan);
  s.buffer = L[i];
  s.playbackRate.value = (1 + (R() - 0.5) * 2 * jit) / size ** 0.45;
  g.gain.value = v * (0.85 + R() * 0.3);
  s.connect(g);
  busy++;
  s.onended = () => {
    busy--;
  };
  s.start(C.currentTime + at);
}

export function play(k, pan = 0, x) {
  if (k === 'win' || k === 'lose') {
    scene(k);
  }
  if (!C || C.state !== 'running' || vol.fx < 0.01) {
    return;
  }
  const t = performance.now();
  if (t - (last[k] || -1e9) < (GAP[k] || 40)) {
    return;
  }
  last[k] = t;
  if (tapes[k]) {
    if (k === 'bell') {
      for (let i = 0; i < 3; i++) {
        tape(k, pan, 1, i * 0.55);
      }
    } else if (busy < 20) {
      tape(k, pan, x);
    }
  } else if ((S[k] && !(k === 'win' || k === 'lose')) || (S[k] && !mp3)) {
    S[k](pan, x);
  }
}

// ---------------------------------------------------------------- music
// The title has its theme. In play, six town tunes take turns with a breath between them; when fighting heats up the war
// music fades in, and once it has been quiet for a while the tune it cut off picks up where it stopped.
export let heat = { v: 0 };
const TOWN = ['town1', 'town2', 'town3', 'town4', 'town5', 'town6'];
const WAR = ['war1', 'war2', 'war3'];
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const files = new Map();
const decks = [];

const M = {
  scene: 'title',
  now: null,
  deck: null,
  war: 0,
  calm: 0,
  rest: 0,
  town: null,
  bag: [],
  load: 0,
};

let mp3 = true;
let synth = false;

export const tune = () => ({
  scene: M.scene,
  now: M.now,
  war: !!M.war,
  playing: !!M.deck && !M.deck.el.paused,
  takes: Object.keys(tapes).length,
}); // for tests

const draw = (list) => {
  M.bag = M.bag.filter((k) => list.includes(k));
  if (!M.bag.length) {
    M.bag = list.filter((k) => k !== M.was).sort(() => R() - 0.5);
  }
  return (M.was = M.bag.pop());
};

const file = (k) => {
  if (!files.has(k)) {
    const p = fetch(new URL(`../audio/${k}.mp3`, import.meta.url))
      .then((r) => {
        if (!r.ok) {
          throw new Error(r.status);
        }
        return r.blob();
      })
      .then((b) => URL.createObjectURL(b));
    p.catch(() => files.delete(k));
    files.set(k, p);
  }
  return files.get(k);
};

function hush(d, s) {
  if (!d) {
    return;
  }
  const n = ++d.n;
  d.g.gain.cancelScheduledValues(C.currentTime);
  d.g.gain.setTargetAtTime(0, C.currentTime, s / 3);
  setTimeout(
    () => {
      if (d.n === n) {
        d.el.pause();
      }
    },
    s * 1000 + 200,
  );
}

async function start(k, { from = 0, fade = 2 } = {}) {
  const id = ++M.load;
  M.now = k;
  let url;
  try {
    url = await file(k);
  } catch {
    if (id === M.load) {
      mp3 = false;
      M.now = null;
      if (!synth) {
        synth = true;
        music();
      }
    }
    return;
  }
  if (id !== M.load) {
    return;
  } // something else was asked for meanwhile
  const old = M.deck;
  const d = decks.find((x) => x !== old);
  hush(old, fade);
  d.n++;
  M.deck = d;
  d.key = k;
  d.el.src = url;
  if (from) {
    d.el.addEventListener(
      'loadedmetadata',
      () => {
        d.el.currentTime = from;
      },
      { once: true },
    );
  }
  d.g.gain.cancelScheduledValues(C.currentTime);
  d.g.gain.setValueAtTime(from || fade > 2 ? 0 : 0.0001, C.currentTime);
  d.g.gain.setTargetAtTime(1, C.currentTime, fade / 3);
  d.el.play().catch(() => {
    M.now = null;
  });
}

export function scene(s) {
  if (s === M.scene) {
    return;
  }
  M.scene = s;
  M.war = M.calm = M.rest = 0;
  heat.v = 0;
  M.town = null;
  if (!C || !mp3) {
    return;
  }
  if (s === 'game') {
    M.now = null;
    M.load++;
    hush(M.deck, 1.6);
    M.rest = 2;
  } else {
    start(s, { fade: s === 'title' ? 1.6 : 0.5 });
  }
}

function conduct() {
  // twice a second
  if (!C || !mp3) {
    return;
  }
  const d = M.deck;
  const quiet = document.hidden || vol.music < 0.01;
  if (quiet) {
    if (d && !d.el.paused) {
      d.el.pause();
      d.held = true;
    }
    return;
  }
  if (d?.held) {
    d.held = false;
    if (M.now) {
      d.el.play().catch(() => {});
    }
    return;
  }
  if (C.state !== 'running') {
    return;
  }
  heat.v *= 0.955;
  const over = d && M.now && d.key === M.now && d.el.ended;
  if (M.scene !== 'game') {
    if (over && M.scene === 'title') {
      d.el.currentTime = 0;
      d.el.play().catch(() => {});
    } else if (!M.now && M.scene === 'title') {
      start('title', { fade: 1 });
    }
    return;
  }
  if (!M.war && heat.v > 5) {
    M.war = 1;
    M.calm = 0;
    if (M.now && d && !over) {
      M.town = { k: M.now, at: d.el.currentTime };
    }
    start(draw(WAR), { fade: 1.2 });
    return;
  }
  if (M.war) {
    M.calm = heat.v < 1 ? M.calm + 0.5 : 0;
    if (M.calm > 9) {
      M.war = 0;
      M.now = null;
      M.load++;
      hush(d, 5);
      M.rest = 6;
    } else if (over) {
      start(draw(WAR), { fade: 0.5 });
    }
    return;
  }
  if (over) {
    M.now = null;
    M.rest = 4 + R() * 5;
  }
  if (!M.now && (M.rest -= 0.5) <= 0) {
    const t = M.town;
    M.town = null;
    if (t && t.at < 100) {
      start(t.k, { from: t.at, fade: 4 });
    } else {
      start(draw(TOWN), { fade: 1 });
    }
  }
}

function band() {
  // both players must first be started by a click, or phones refuse them later
  for (let i = 0; i < 2; i++) {
    const el = new Audio();
    const g = C.createGain();
    el.preload = 'auto';
    g.gain.value = 0;
    C.createMediaElementSource(el).connect(g);
    g.connect(mus);
    el.src = SILENT;
    el.play().catch(() => {});
    decks.push({ el, g, n: 0 });
  }
  setInterval(conduct, 500);
  if (M.scene !== 'game') {
    start(M.scene, { fade: 1 });
  } else {
    M.rest = 1;
  }
}

// If the music files cannot be had: a slow plucked modal tune over a drone. It wanders, rests, and grows drums in battle.
function music() {
  const scale = [0, 2, 3, 5, 7, 9, 10];
  const root = 146.83;
  let pos = 4;
  let bar = 0;
  let mode = 0;
  const beat = 0.42;
  const pluck = (f, at, v) => {
    const t = C.currentTime + at;
    const o = C.createOscillator();
    const o2 = C.createOscillator();
    const g = C.createGain();
    const l = C.createBiquadFilter();
    o.type = 'triangle';
    o2.type = 'sawtooth';
    o.frequency.value = f;
    o2.frequency.value = f * 1.002;
    l.type = 'lowpass';
    l.frequency.setValueAtTime(2600, t);
    l.frequency.exponentialRampToValueAtTime(420, t + 0.5);
    env(g, t, 0.006, v, 1.1);
    o.connect(l);
    o2.connect(l);
    l.connect(g);
    g.connect(mus);
    o.start(t);
    o2.start(t);
    o.stop(t + 1.2);
    o2.stop(t + 1.2);
  };
  const drum = (at, f, v) => tone(f, f * 0.45, 0.28, v, { at, to: mus });
  const note = (d) => root * 2 ** ((scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7)) / 12);
  const step = () => {
    timer = setTimeout(step, beat * 8 * 1000);
    if (C.state !== 'running' || vol.music < 0.01 || document.hidden) {
      return;
    }
    heat.v *= 0.8;
    const war = heat.v > 4;
    if (bar++ % 8 === 0) {
      mode = R() < 0.5 ? 0 : 3;
    }
    const deg = [0, 3, 4, 0, 5, 3, 4, 0][bar % 8] + mode;
    for (const [k, v] of [
      [0.5, 0.16],
      [0.75, 0.08],
      [1, 0.05],
    ]) {
      tone(note(deg) * k, note(deg) * k, beat * 7.6, v, { type: 'triangle', a: 0.7, to: mus });
    }
    if (bar % 8 !== 7 || war) {
      for (let i = 0; i < 8; i++) {
        if (R() < (i % 2 ? 0.42 : 0.78)) {
          pos += Math.round((R() - 0.5) * 4);
          pos = Math.max(2, Math.min(11, pos));
          if (i === 0) {
            pos = 7 + (deg % 7);
          }
          pluck(note(pos), i * beat, 0.1 + R() * 0.05);
        }
      }
    }
    if (war || bar % 4 > 1) {
      for (let i = 0; i < 8; i++) {
        if (i % 4 === 0 || (war && i % 4 !== 1) || R() < 0.12) {
          drum(i * beat, i % 4 ? 150 : 88, war ? 0.4 : 0.2);
        }
      }
    }
  };
  step();
}
