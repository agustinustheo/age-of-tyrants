// Lets computer players fight whole battles and prints how each one went: who won and when, the first attack, who got
// stuck, how often a search for a way was cut short, and how long a tick takes.
//   pnpm battles map=plains,river foes=1,5 size=80 level=easy,hard seed=1-5 minutes=60 workers=8
// Everything has a default. workers=1 gives the steadiest times.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import type {
  BattleConfig,
  DifficultyId,
  FactionId,
  MapId,
  MapSizeId,
  StartId,
  Unit,
} from '@tyrants/sim';
import { DT, FACTIONS, landFor, MAP_SIZES, MAPS, Nav, UNITS, World } from '@tyrants/sim';

interface Job {
  map: MapId;
  foes: number;
  size: string;
  level: DifficultyId;
  seed: number;
  start: StartId;
  minutes: number;
}
type Row = Record<string, string | number>;

const SIDES = Object.keys(FACTIONS) as FactionId[];
const TICKS = 1 / DT;
/** Tiles from a town center at which an enemy counts as arrived. */
const DOOR = 24;

/** small, standard or large, or a number of tiles along a side by the old rules. */
const landOf = (j: Job): Pick<BattleConfig, 'size' | 'land'> =>
  j.size in MAP_SIZES ? landFor(j.size as MapSizeId, j.foes) : { size: Number(j.size) };

/** What the path search does, counted from outside. */
const seen = { ways: 0, cut: 0, short: 0, tiles: 0, ms: 0, lost: 0, maps: 0, mapMs: 0 };
function watchPaths(): void {
  const { find, nearest, regions } = Nav.prototype;
  Nav.prototype.find = function (...a) {
    const t = performance.now();
    const r = find.apply(this, a);
    seen.ms += performance.now() - t;
    seen.ways++;
    seen.tiles += this.exp;
    if (this.partial) {
      seen.short++;
      if (this.exp > (a[6] ?? 9000)) {
        seen.cut++;
      }
    }
    return r;
  };
  Nav.prototype.nearest = function (...a) {
    const r = nearest.apply(this, a);
    if (!r && a[5] === undefined) {
      seen.lost++;
    }
    return r;
  };
  Nav.prototype.regions = function () {
    const t = performance.now();
    regions.call(this);
    seen.mapMs += performance.now() - t;
    seen.maps++;
  };
}

const fixed = (n: number, d = 1): number => Number(n.toFixed(d));
const share = (sorted: Float64Array, p: number): number =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

function fight(j: Job): Row {
  for (const k of Object.keys(seen) as (keyof typeof seen)[]) {
    seen[k] = 0;
  }
  const land = landOf(j);
  const t0 = performance.now();
  const w = new World({
    map: j.map,
    ...land,
    seed: j.seed,
    start: j.start,
    popCap: 150,
    players: Array.from({ length: j.foes + 1 }, (_, i) => ({
      name: `P${i + 1}`,
      faction: SIDES[(j.seed + i * 3) % 8],
      color: '#fff',
      ai: j.level,
    })),
  });
  const open = performance.now() - t0;
  const first = w.map.starts[0];
  const home = w.nav.compAt(first.x, first.z + 4, 0);
  const cutOff = w.map.starts.filter((s) => w.nav.compAt(s.x, s.z + 4, 0) !== home).length;
  const ticks: number[] = [];
  let march = 0;
  let door = 0;
  let waited = 0;
  let most = 0;
  let worst = 0;
  let stuck = 0;
  let idle = 0;
  let looks = 0;
  let explored = 0;
  const still = new Map<number, { x: number; z: number; t: number }>();
  const total = j.minutes * 60 * TICKS;
  while (w.tick < total && !w.over) {
    const t = performance.now();
    w.step();
    const spent = performance.now() - t;
    ticks.push(spent);
    if (w.tick > 20) {
      worst = Math.max(worst, spent); // not the first second, in which everything is still compiled
    }
    w.ev.length = 0;
    if (w.budget <= 0) {
      waited++;
    }
    if (w.tick % 20 === 0) {
      if (!march && w.players.some((p) => p.ai?.wave)) {
        march = w.time;
      }
      if (!door && w.units.some((u) => arrived(w, u))) {
        door = w.time;
      }
    }
    if (w.tick % 400 === 0) {
      most = Math.max(most, w.units.filter((u) => u.owner).length);
      const working = w.units.filter((u) => u.type === 'villager' && !u.inside);
      idle += working.filter((u) => !u.ord).length / Math.max(1, working.length);
      looks++;
      stuck = Math.max(stuck, countStuck(w, still));
    }
    if (w.tick === 15 * 60 * TICKS) {
      explored = seenShare(w);
    }
  }
  const late = Float64Array.from(ticks.slice(-5 * 60 * TICKS)).sort();
  const text = JSON.stringify(w.save());
  const got = w.players.slice(1).map((p) => p.stat.gathered / 1000);
  return {
    map: j.map,
    foes: j.foes,
    N: w.N,
    level: j.level,
    seed: j.seed,
    end: w.over ? w.over.why : 'open',
    team: w.over?.team ?? 0,
    min: fixed(w.time / 60),
    march: fixed(march / 60),
    door: fixed(door / 60),
    left: w.players.filter((p) => p.id && !p.dead).length,
    ages: w.players
      .slice(1)
      .map((p) => p.age)
      .join(''),
    units: most,
    // thousands gathered by each player, and how many never set out to attack
    got: got.map((n) => fixed(n, 0)).join(),
    home: w.players.filter((p) => p.ai && !p.ai.wave).length,
    cutOff: j.map === 'isles' ? '-' : cutOff,
    stuck,
    'idle%': fixed((idle / Math.max(1, looks)) * 100),
    'seen%': fixed(explored * 100, 0),
    ways: seen.ways,
    cut: seen.cut,
    short: seen.short,
    lost: seen.lost,
    waited,
    wayUs: fixed((seen.ms / Math.max(1, seen.ways)) * 1000, 0),
    regMs: fixed(seen.mapMs / Math.max(1, seen.maps), 2),
    openMs: fixed(open, 0),
    tick: fixed(late.reduce((a, b) => a + b, 0) / Math.max(1, late.length), 2),
    p99: fixed(share(late, 0.99), 1),
    max: fixed(share(late, 1), 1),
    worst: fixed(worst, 0),
    saveKB: fixed(text.length / 1024, 0),
    zipKB: fixed(gzipSync(text).length / 1024, 0),
  };
}

function arrived(w: World, u: Unit): boolean {
  const c = UNITS[u.type].cat;
  return (
    u.owner > 0 &&
    !u.inside &&
    c !== 'villager' &&
    c !== 'animal' &&
    u.ord?.t === 'amove' &&
    w.blds.some(
      (b) => b.type === 'tc' && w.foe(b.owner, u.owner) && Math.hypot(b.x - u.x, b.z - u.z) < DOOR,
    )
  );
}

/** Units that are on their way somewhere and have not moved for a minute and a half. */
function countStuck(w: World, still: Map<number, { x: number; z: number; t: number }>): number {
  let n = 0;
  for (const u of w.units) {
    const s = still.get(u.id);
    const going =
      u.owner > 0 &&
      !u.inside &&
      !u.busy &&
      !!u.ord &&
      (u.ord.t === 'move' || u.ord.t === 'amove' || (u.ord.t === 'gather' && !!u.want));
    if (!going || !s || Math.hypot(s.x - u.x, s.z - u.z) > 0.7) {
      still.set(u.id, { x: u.x, z: u.z, t: w.time });
    } else if (w.time - s.t > 90) {
      n++;
    }
  }
  return n;
}

function seenShare(w: World): number {
  const ps = w.players.slice(1);
  return ps.reduce((s, p) => s + p.exp.reduce((a, b) => a + b, 0) / p.exp.length, 0) / ps.length;
}

function jobs(): { list: Job[]; workers: number } {
  const o: Record<string, string> = {
    map: Object.keys(MAPS).join(),
    foes: '1,3,5',
    size: 'standard',
    level: 'hard',
    seed: '1-3',
    start: 'standard',
    minutes: '60',
    workers: String(availableParallelism()),
  };
  for (const a of process.argv.slice(2)) {
    const [k, v] = a.split('=');
    if (!(k in o) || !v) {
      throw new Error(`Unknown: ${a}. Choices: ${Object.keys(o).join(', ')}`);
    }
    o[k] = v;
  }
  const seeds = o.seed.split(',').flatMap((s) => {
    const [a, b = a] = s.split('-').map(Number);
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  });
  const list: Job[] = [];
  for (const level of o.level.split(',') as DifficultyId[]) {
    for (const map of o.map.split(',') as MapId[]) {
      for (const foes of o.foes.split(',').map(Number)) {
        for (const size of o.size.split(',')) {
          for (const seed of seeds) {
            const start = o.start as StartId;
            list.push({ map, foes, size, level, seed, start, minutes: Number(o.minutes) });
          }
        }
      }
    }
  }
  return { list, workers: Math.min(Number(o.workers), list.length) };
}

if (isMainThread) {
  const { list, workers } = jobs();
  const rows: Row[] = [];
  // the longest battles first, so that no worker is left alone with one at the end
  const queue = list.map((job, k) => [k, job] as const).sort((a, b) => b[1].foes - a[1].foes);
  for (let i = 0; i < workers; i++) {
    const worker = new Worker(new URL(import.meta.url), { workerData: 'fight' });
    const give = () => {
      const job = queue.shift();
      if (job) {
        worker.postMessage(job);
      } else {
        void worker.terminate();
      }
    };
    worker.on('message', ([k, row]: [number, Row]) => {
      rows[k] = row;
      if (rows.filter(Boolean).length === list.length) {
        print(rows);
      }
      give();
    });
    give();
  }
} else if (workerData === 'fight') {
  watchPaths();
  parentPort?.on('message', ([k, job]: [number, Job]) => {
    parentPort?.postMessage([k, fight(job)]);
  });
}

function print(rows: Row[]): void {
  const keys = Object.keys(rows[0]);
  const wide = keys.map((k) => Math.max(k.length, ...rows.map((r) => String(r[k]).length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padStart(wide[i])).join(' ');
  console.log(line(keys));
  for (const r of rows) {
    console.log(line(keys.map((k) => String(r[k]))));
  }
}
