// The title has its theme. In play, six town tunes take turns with a breath between them. When fighting heats up the war
// music fades in, and once it has been quiet for a while the tune it cut off picks up where it stopped.
import { sound } from '@tyrants/assets';
import { telemetry } from '../telemetry/telemetry.ts';
import type { Mixer } from './mixer.ts';
import { theMixer, volume } from './mixer.ts';
import { playPlucked } from './plucked.ts';

type Scene = 'title' | 'game' | 'win' | 'lose';
export const TOWN = ['town1', 'town2', 'town3', 'town4', 'town5', 'town6'] as const;
export const WAR = ['war1', 'war2', 'war3'] as const;
type Tune = Exclude<Scene, 'game'> | (typeof TOWN)[number] | (typeof WAR)[number];
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

/** How fierce the fighting is. Every blow adds to it, and it cools down by itself. */
export const heat = { v: 0 };

/** One of two players, so that one tune can fade out while the next fades in. */
interface Deck {
  el: HTMLAudioElement;
  g: GainNode;
  /** Counts its tunes, so that a late fade does not stop the next one. */
  n: number;
  key?: Tune;
  /** Paused only while the page is hidden or the music is off. */
  held?: boolean;
}
const decks: Deck[] = [];

let place: Scene = 'title';
/** The tune that plays or loads, and the deck of the last one. */
let now: Tune | null = null;
let deck: Deck | null = null;
let war = false;
/** Seconds of calm in a war, and seconds of silence that are left. */
let calm = 0;
let rest = 0;
/** The town tune that war cut off. */
let cut: { tune: Tune; at: number } | null = null;
/** Tunes still to come before any is repeated, and the last one drawn. */
let bag: Tune[] = [];
let drawn: Tune | undefined;
/** Counts requests. A tune that loads too late is not started. */
let request = 0;
/** The files can be had. */
let works = true;
let plucked = false;

export const tunesWork = (): boolean => works;

function draw(list: readonly Tune[]): Tune {
  bag = bag.filter((k) => list.includes(k));
  if (!bag.length) {
    bag = list.filter((k) => k !== drawn).sort(() => Math.random() - 0.5);
  }
  drawn = bag.pop() ?? list[0];
  return drawn;
}

/** Whole files as blobs, so that a tune can jump to where it stopped on any server. */
const files = new Map<Tune, Promise<string>>();
function file(k: Tune): Promise<string> {
  let p = files.get(k);
  if (!p) {
    p = fetch(sound(k))
      .then((r) => {
        if (!r.ok) {
          throw new Error(String(r.status));
        }
        return r.blob();
      })
      .then((b) => URL.createObjectURL(b));
    p.catch(() => files.delete(k));
    files.set(k, p);
  }
  return p;
}

/** Fades a deck out in s seconds. */
function hush(m: Mixer, d: Deck | null, s: number): void {
  if (!d) {
    return;
  }
  const n = ++d.n;
  d.g.gain.cancelScheduledValues(m.ctx.currentTime);
  d.g.gain.setTargetAtTime(0, m.ctx.currentTime, s / 3);
  setTimeout(
    () => {
      if (d.n === n) {
        d.el.pause();
      }
    },
    s * 1000 + 200,
  );
}

async function start(m: Mixer, k: Tune, { from = 0, fade = 2 } = {}): Promise<void> {
  const id = ++request;
  now = k;
  let url: string;
  try {
    url = await file(k);
  } catch (e) {
    if (id === request) {
      telemetry.report(e, { where: 'music', level: 'warning', extra: { tune: k } });
      works = false;
      now = null;
      if (!plucked) {
        plucked = true;
        playPlucked(m, heat);
      }
    }
    return;
  }
  const d = decks.find((x) => x !== deck);
  if (id !== request || !d) {
    return; // something else was asked for meanwhile
  }
  hush(m, deck, fade);
  d.n++;
  deck = d;
  d.key = k;
  d.el.src = url;
  if (from) {
    const jump = () => {
      d.el.currentTime = from;
    };
    d.el.addEventListener('loadedmetadata', jump, { once: true });
  }
  const t = m.ctx.currentTime;
  d.g.gain.cancelScheduledValues(t);
  d.g.gain.setValueAtTime(from || fade > 2 ? 0 : 0.0001, t);
  d.g.gain.setTargetAtTime(1, t, fade / 3);
  d.el.play().catch(() => {
    now = null;
  });
}

/** Changes the music for where the player is. */
export function scene(s: Scene): void {
  if (s === place) {
    return;
  }
  place = s;
  war = false;
  calm = rest = heat.v = 0;
  cut = null;
  const m = theMixer();
  if (!m || !works) {
    return;
  }
  if (s === 'game') {
    now = null;
    request++;
    hush(m, deck, 1.6);
    rest = 2;
  } else {
    void start(m, s, { fade: s === 'title' ? 1.6 : 0.5 });
  }
}

const resume = (d: Deck): void => {
  d.el.play().catch(() => {});
};

/** Chooses what plays next, twice a second. */
function conduct(m: Mixer): void {
  if (!works) {
    return;
  }
  const d = deck;
  if (document.hidden || volume.music < 0.01) {
    if (d && !d.el.paused) {
      d.el.pause();
      d.held = true;
    }
    return;
  }
  if (d?.held) {
    d.held = false;
    if (now) {
      resume(d);
    }
    return;
  }
  if (m.ctx.state !== 'running') {
    return;
  }
  heat.v *= 0.955;
  const over = !!d && !!now && d.key === now && d.el.ended;
  if (place !== 'game') {
    if (d && over && place === 'title') {
      d.el.currentTime = 0;
      resume(d);
    } else if (!now && place === 'title') {
      void start(m, 'title', { fade: 1 });
    }
  } else if (war) {
    goOnWithWar(m, over);
  } else if (heat.v > 5) {
    war = true;
    calm = 0;
    if (now && d && !over) {
      cut = { tune: now, at: d.el.currentTime };
    }
    void start(m, draw(WAR), { fade: 1.2 });
  } else {
    goOnWithTown(m, over);
  }
}

function goOnWithWar(m: Mixer, over: boolean): void {
  calm = heat.v < 1 ? calm + 0.5 : 0;
  if (calm > 9) {
    war = false;
    now = null;
    request++;
    hush(m, deck, 5);
    rest = 6;
  } else if (over) {
    void start(m, draw(WAR), { fade: 0.5 });
  }
}

function goOnWithTown(m: Mixer, over: boolean): void {
  if (over) {
    now = null;
    rest = 4 + Math.random() * 5;
  }
  if (now || (rest -= 0.5) > 0) {
    return;
  }
  const before = cut;
  cut = null;
  if (before && before.at < 100) {
    void start(m, before.tune, { from: before.at, fade: 4 });
  } else {
    void start(m, draw(TOWN), { fade: 1 });
  }
}

/** Both decks must first be started by a click, or phones refuse them later. */
export function startMusic(m: Mixer): void {
  for (let i = 0; i < 2; i++) {
    const el = new Audio();
    const g = m.ctx.createGain();
    el.preload = 'auto';
    g.gain.value = 0;
    m.ctx.createMediaElementSource(el).connect(g);
    g.connect(m.music);
    el.src = SILENT;
    el.play().catch(() => {});
    decks.push({ el, g, n: 0 });
  }
  setInterval(conduct, 500, m);
  if (place === 'game') {
    rest = 1;
  } else {
    void start(m, place, { fade: 1 });
  }
}
