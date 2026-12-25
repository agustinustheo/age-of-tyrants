// Lets the director film whole battles without a page, and prints what it did: every shot with its reason, and how
// much of what matters was on the screen.
//   pnpm watching map=plains players=4 seed=3 level=hard minutes=60 log=1 view=1920x1080
import type { DifficultyId, FactionId, MapId, World } from '@tyrants/sim';
import { DT, FACTIONS, landFor, World as Battle } from '@tyrants/sim';
import { crowds } from '../apps/web/src/watch/crowds.ts';
import { toPlane } from '../apps/web/src/watch/crane.ts';
import { seatNames } from '../apps/web/src/watch/names.ts';
import type { Entry, Eye } from '../apps/web/src/watch/show.ts';
import { LAST, Show } from '../apps/web/src/watch/show.ts';

const o: Record<string, string> = {
  map: 'plains',
  players: '4',
  seed: '3',
  level: 'hard',
  size: 'standard',
  minutes: '60',
  log: '',
  view: '1920x1080',
};
for (const a of process.argv.slice(2)) {
  const [k, v] = a.split('=');
  if (!(k in o)) {
    throw new Error(`Unknown: ${a}. Choices: ${Object.keys(o).join(', ')}`);
  }
  o[k] = v;
}
const FPS = 30;
const SIDES = Object.keys(FACTIONS) as FactionId[];
const middle = (list: number[]): number =>
  list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const fixed = (n: number, d = 1): number => Number(n.toFixed(d));

function film(map: MapId, players: number, seed: number): Record<string, string | number> {
  const factions = Array.from({ length: players }, (_, i) => SIDES[(seed + i * 3) % 8]);
  const names = seatNames(factions);
  const w = new Battle({
    map,
    ...landFor(o.size as 'standard', players - 1),
    seed,
    popCap: 150,
    players: factions.map((f, i) => ({
      name: names[i],
      faction: f,
      color: FACTIONS[f].color,
      team: i + 1,
      ai: o.level as DifficultyId,
    })),
  });
  const [W, H] = o.view.split('x').map(Number);
  const eye: Eye = {
    w: W,
    h: H,
    tx: 0,
    tz: 0,
    zoom: 1,
    center(x, z) {
      this.tx = Math.max(1, Math.min(w.N - 1, x));
      this.tz = Math.max(1, Math.min(w.N - 1, z));
    },
  };
  const show = new Show(w, Number(o.minutes) * 60);
  const dt = 1 / FPS;
  let acc = 0;
  let fastest = 0;
  let jerk = 0;
  let was = 0;
  let large = 0;
  let largeSeen = 0;
  let missed = 0;
  let looks = 0;
  const seen = new Map<number, number>();
  const lived = new Map<number, number>();
  const zooms = new Map<number, number>();
  const spent = { look: 0 };
  /** What each shot turned into. */
  const went: string[][] = [];
  while (show.over < LAST) {
    if (!show.outcome) {
      acc += dt * show.pacer.now;
      while (acc >= DT && !show.timeUp && !w.over) {
        w.step();
        show.tick();
        acc -= DT;
      }
    }
    show.hear(w.ev);
    w.ev.length = 0;
    show.checkTime();
    const t = performance.now();
    show.frame(eye, dt);
    spent.look += performance.now() - t;
    const { shot } = show.director;
    if (shot && went[show.log.length - 1]?.at(-1) !== shot.story.kind) {
      (went[show.log.length - 1] ??= []).push(shot.story.kind);
    }
    if (show.crane.veil === 0) {
      fastest = Math.max(fastest, show.crane.speed / Math.min(W, H));
      jerk = Math.max(jerk, Math.abs(show.crane.speed - was) / dt / Math.min(W, H));
    }
    was = show.crane.speed;
    for (const p of w.players) {
      if (p.id && !p.dead) {
        lived.set(p.id, (lived.get(p.id) ?? 0) + dt);
      }
    }
    if (shot) {
      for (const p of shot.story.who) {
        seen.set(p, (seen.get(p) ?? 0) + dt);
      }
      zooms.set(show.crane.zoom, (zooms.get(show.crane.zoom) ?? 0) + dt);
    }
    if (Math.round(show.seconds * FPS) % (FPS / 2) === 0) {
      looks++;
      const [big, bigSeen, any, anySeen] = truth(w, eye);
      large += big;
      largeSeen += bigSeen;
      if (any && !anySeen && shot?.story.heat !== 1) {
        missed++;
      }
    }
  }
  const log = show.log;
  const lengths = log.map((e, i) => (log[i + 1]?.at ?? show.seconds) - e.at);
  const cuts = log.filter((e) => e.cut).length;
  if (o.log) {
    log.forEach((e, i) => console.log(line(e, lengths[i]), went[i].slice(1).join(' ')));
  }
  const minutes = show.seconds / 60;
  const each = w.players
    .slice(1)
    .map((p) => Math.round(Math.min(1, (seen.get(p.id) ?? 0) / (lived.get(p.id) ?? 1)) * 100));
  return {
    map,
    players,
    seed,
    battle: fixed(w.time / 60),
    watched: fixed(minutes),
    end: show.outcome?.why ?? '',
    shots: log.length,
    median: fixed(middle(lengths)),
    shortest: fixed(Math.min(...lengths.slice(0, -1))),
    'cuts/min': fixed(cuts / minutes),
    'moves/min': fixed((log.length - cuts) / minutes),
    'large%': large ? fixed((largeSeen / large) * 100, 0) : '-',
    'missed%': fixed((missed / looks) * 100),
    'each%': each.join('/'),
    'v/side': fixed(fastest, 2),
    'a/side': fixed(jerk, 2),
    zooms: [...zooms]
      .filter(([z]) => Number.isInteger(z * 4))
      .toSorted((a, b) => a[0] - b[0])
      .map(([z, t]) => `${z}:${Math.round((t / show.seconds) * 100)}`)
      .join(' '),
    ms: fixed(spent.look / (show.seconds * FPS), 3),
  };
}

/** Units that really fight now, counted without the scout: large fights and any fights, all and in the picture. */
function truth(w: World, eye: Eye): [number, number, boolean, boolean] {
  const dots = w.units
    .filter((u) => u.owner && !u.inside && w.tick - (u.lastHit ?? -999) < 60)
    .map((u) => ({ x: u.x, z: u.z, w: 1, p: u.owner }));
  let large = 0;
  let largeSeen = 0;
  let any = false;
  let anySeen = false;
  const [a, b] = toPlane({ x: eye.tx, z: eye.tz });
  const k = 56 * eye.zoom;
  for (const c of crowds(dots, 6)) {
    const [p, q] = toPlane(c);
    const inside = Math.abs(p - a) * k < eye.w / 2 && Math.abs(q - b) * k < eye.h / 2;
    if (c.dots.length >= 10) {
      large++;
      largeSeen += inside ? 1 : 0;
    }
    if (c.dots.length >= 3) {
      any = true;
      anySeen ||= inside;
    }
  }
  return [large, largeSeen, any, anySeen];
}

const clock = (t: number): string =>
  `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const line = (e: Entry, length: number): string =>
  [
    clock(e.at).padStart(6),
    `(${clock(e.time)})`.padStart(8),
    `${length.toFixed(1)}s`.padStart(6),
    e.cut ? 'cut  ' : 'glide',
    String(e.far).padStart(4),
    String(e.score).padStart(3),
    e.kind.padEnd(7),
    e.text,
  ].join(' ');

const rows: Record<string, string | number>[] = [];
for (const map of o.map.split(',') as MapId[]) {
  for (const players of o.players.split(',').map(Number)) {
    for (const seed of o.seed.split(',').map(Number)) {
      rows.push(film(map, players, seed));
    }
  }
}
const keys = Object.keys(rows[0]);
const wide = keys.map((k) => Math.max(k.length, ...rows.map((r) => String(r[k]).length)));
for (const r of [Object.fromEntries(keys.map((k) => [k, k])), ...rows]) {
  console.log(keys.map((k, i) => String(r[k]).padStart(wide[i])).join(' '));
}
