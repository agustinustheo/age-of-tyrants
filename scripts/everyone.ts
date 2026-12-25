// A person among computer players: how often several of them come at the same time, whom they attack, and how far apart
// the attacks of allies set out. The person is the scripted one of the tests.
//   pnpm everyone map=plains,river seed=1-6 foes=3 sides=ffa level=normal minutes=40
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { DifficultyId, FactionId, MapId } from '@tyrants/sim';
import { FACTIONS, landFor, MAPS, UNITS, World } from '@tyrants/sim';
import { Person } from '../packages/sim/test/support/person.ts';

const o: Record<string, string> = {
  map: Object.keys(MAPS).join(),
  seed: '1-4',
  foes: '3',
  sides: 'ffa',
  level: 'normal',
  minutes: '45',
};
interface Job {
  map: MapId;
  seed: number;
}
interface Row {
  map: MapId;
  /** The person was under attack in this many minutes, and by two or more in this many. */
  hot: number;
  crowded: number;
  /** Two or more came within three minutes of each other. */
  together: boolean;
  /** Attacks that set out, and those against the person. */
  waves: number;
  onPerson: number;
  /** Seconds between an attack and the last one of an ally. */
  gaps: number[];
  /** Minute at which the person was beaten, or 0. */
  fell: number;
  won: boolean;
  min: number;
  open: boolean;
}
const SIDES = Object.keys(FACTIONS) as FactionId[];
for (const a of process.argv.slice(2)) {
  const [k, v] = a.split('=');
  if (!(k in o) || !v) {
    throw new Error(`Unknown: ${a}. Choices: ${Object.keys(o).join(', ')}`);
  }
  o[k] = v;
}

function fight(j: Job): Row {
  const n = Number(o.foes) + 1;
  // the person's side has one more when they cannot be even
  const team = (i: number) => (o.sides === 'ffa' ? i + 1 : i < Math.ceil(n / 2) ? 1 : 2);
  const w = new World({
    map: j.map,
    ...landFor('standard', n - 1),
    seed: j.seed,
    popCap: 150,
    players: Array.from({ length: n }, (_, i) => ({
      name: `P${i + 1}`,
      faction: SIDES[(j.seed + i * 3) % 8],
      color: '#fff',
      team: team(i),
      ai: i ? (o.level as DifficultyId) : null,
    })),
  });
  const person = new Person(1, { seed: j.seed });
  const waves = w.players.map(() => 0);
  const last = new Map<number, number>();
  const came = new Map<number, number>();
  const r: Row = {
    map: j.map,
    hot: 0,
    crowded: 0,
    together: false,
    waves: 0,
    onPerson: 0,
    gaps: [],
    fell: 0,
    won: false,
    min: 0,
    open: false,
  };
  let now = new Set<number>();
  while (w.tick < Number(o.minutes) * 1200 && !w.over) {
    person.play(w);
    w.step();
    w.ev.length = 0;
    const me = w.players[1];
    for (const p of w.players.slice(2)) {
      if (p.ai && p.ai.wave > waves[p.id]) {
        waves[p.id] = p.ai.wave;
        r.waves++;
        r.onPerson += Number(p.ai.foe === 1);
        for (const [q, t] of last) {
          if (q !== p.id && w.players[q].team === p.team) {
            r.gaps.push(w.time - t);
          }
        }
        last.set(p.id, w.time);
      }
    }
    if (me.dead) {
      r.fell ||= w.time / 60;
      continue;
    }
    if (w.tick % 100 === 0) {
      const mine = w.blds.filter((b) => b.owner === 1);
      for (const p of w.players.slice(2)) {
        const near = w.units.filter(
          (u) =>
            u.owner === p.id &&
            w.foe(1, p.id) &&
            u.type !== 'villager' &&
            UNITS[u.type].atk > 0 &&
            mine.some((b) => Math.hypot(b.x - u.x, b.z - u.z) < 14),
        );
        if (near.length >= 4) {
          now.add(p.id);
          came.set(p.id, w.time);
        }
      }
      if ([...came.values()].filter((t) => w.time - t < 180).length > 1) {
        r.together = true;
      }
    }
    if (w.tick % 1200 === 0) {
      r.hot += Number(now.size > 0);
      r.crowded += Number(now.size > 1);
      now = new Set();
    }
  }
  r.won = w.over?.team === 1;
  r.min = w.time / 60;
  r.open = !w.over;
  return r;
}

const share = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`;
const middle = (l: number[]) => l.toSorted((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0;
const sum = (l: Row[], of: (r: Row) => number) => l.reduce((s, r) => s + of(r), 0);

function print(rows: Row[]): void {
  for (const map of [...new Set(rows.map((r) => r.map)), 'all']) {
    const l = rows.filter((r) => map === 'all' || r.map === map);
    const gaps = l.flatMap((r) => r.gaps);
    console.log(
      `${map.padEnd(7)}| ${l.length} battles | person wins ${share(l.filter((r) => r.won).length, l.length)}, falls ${share(l.filter((r) => r.fell).length, l.length)} at ${middle(l.filter((r) => r.fell).map((r) => r.fell)).toFixed(0)} min | two or more came within 3 min in ${share(l.filter((r) => r.together).length, l.length)} | minutes under attack ${sum(l, (r) => r.hot)}, by several ${share(
        sum(l, (r) => r.crowded),
        sum(l, (r) => r.hot),
      )} | attacks ${sum(l, (r) => r.waves)}, on the person ${share(
        sum(l, (r) => r.onPerson),
        sum(l, (r) => r.waves),
      )}${gaps.length ? ` | allies within 20 s ${share(gaps.filter((g) => g < 20).length, gaps.length)}, closest ${Math.min(...gaps).toFixed(0)} s` : ''}`,
    );
  }
}

if (isMainThread) {
  const [from, to = from] = o.seed.split('-').map(Number);
  const queue: Job[] = [];
  for (const map of o.map.split(',') as MapId[]) {
    for (let seed = from; seed <= to; seed++) {
      queue.push({ map, seed });
    }
  }
  const total = queue.length;
  const rows: Row[] = [];
  console.log(process.argv.slice(2).join(' '));
  for (let i = 0; i < Math.min(availableParallelism(), total); i++) {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: 'fight',
      argv: process.argv.slice(2),
    });
    const give = () => {
      const job = queue.shift();
      if (job) {
        worker.postMessage(job);
      } else {
        void worker.terminate();
      }
    };
    worker.on('message', (r: Row) => {
      rows.push(r);
      if (rows.length === total) {
        print(rows);
      }
      give();
    });
    give();
  }
} else if (workerData === 'fight') {
  parentPort?.on('message', (job: Job) => parentPort?.postMessage(fight(job)));
}
