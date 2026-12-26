// Lets computer players of two levels meet many times and prints who wins, how long it takes, and how many orders a
// minute each level gives, counted as a person's actions and from outside. `person` is the scripted person of the tests.
// `helped` is the same with villagers who work by themselves and buildings that keep training.
//   pnpm levels pairs=easy:normal,helped:normal map=plains,river seed=1-10 size=standard minutes=90 workers=8
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { DifficultyId, FactionId, MapId, MapSizeId } from '@tyrants/sim';
import { DIFFICULTY, FACTIONS, landFor, MAPS, UNITS, World } from '@tyrants/sim';
import { Person } from '../packages/sim/test/support/person.ts';
import { watchHands } from '../packages/sim/test/support/hands.ts';

/** `with=normal.apm:30,hard.think:1` tries other numbers for a level. */
function tryNumbers(text: string): void {
  for (const one of text.split(',').filter(Boolean)) {
    const [name, n] = one.split(':');
    const [level, field] = name.split('.');
    Object.assign(DIFFICULTY[level as DifficultyId], { [field]: Number(n) });
  }
}

const isPerson = (who: Who): who is 'person' | 'helped' => who === 'person' || who === 'helped';

type Who = DifficultyId | 'person' | 'helped';
interface Job {
  pair: string;
  map: MapId;
  size: MapSizeId;
  seed: number;
  minutes: number;
  with: string;
}
interface Side {
  level: Who;
  faction: FactionId;
  won: boolean;
  /** Actions in each five minutes, the busiest minute, the most in one instant, and the most places in one instant. */
  each5: number[];
  busiest: number;
  instant: number;
  places: number;
  villagers: number[];
  army: number[];
  /** When each attack set out, in seconds, and with how many. */
  attacks: [time: number, size: number][];
}
interface Result {
  pair: string;
  map: MapId;
  min: number;
  end: string;
  sides: Side[];
  march: number;
}
const SIDES = Object.keys(FACTIONS) as FactionId[];

function fight(j: Job): Result {
  tryNumbers(j.with);
  const two = j.pair.split(':') as Who[];
  // both levels get both places on the map, and every faction meets others
  const levels = j.seed % 2 ? two : two.toReversed();
  const factions = [SIDES[j.seed % 8], SIDES[(j.seed + 1 + (Math.floor(j.seed / 8) % 7)) % 8]];
  const w = new World({
    map: j.map,
    ...landFor(j.size, 1),
    seed: j.seed,
    popCap: 150,
    players: levels.map((level, i) => ({
      name: `P${i + 1}`,
      faction: factions[i],
      color: '#fff',
      ai: isPerson(level) ? null : level,
    })),
  });
  const hands = [1, 2].map((p) => watchHands(w, p));
  const villagers: number[][] = [[], []];
  const army: number[][] = [[], []];
  const attacks: [number, number][][] = [[], []];
  const people = levels.flatMap((level, i) =>
    isPerson(level) ? [new Person(i + 1, { seed: j.seed, tools: level === 'helped' })] : [],
  );
  let march = 0;
  while (w.tick < j.minutes * 1200 && !w.over) {
    for (const p of people) {
      p.play(w);
    }
    w.step();
    w.ev.length = 0;
    for (const h of hands) {
      h.count();
    }
    for (const i of [0, 1]) {
      const ai = w.players[i + 1].ai;
      if (ai && ai.wave > attacks[i].length) {
        attacks[i].push([w.time, ai.start ?? 0]);
      }
    }
    if (!march && w.tick % 20 === 0 && w.players.some((p) => p.ai?.wave)) {
      march = w.time / 60;
    }
    if (w.tick % 6000 === 0) {
      for (const i of [0, 1]) {
        const mine = w.units.filter((u) => u.owner === i + 1);
        villagers[i].push(mine.filter((u) => u.type === 'villager').length);
        army[i].push(mine.filter((u) => UNITS[u.type].atk && u.type !== 'villager').length);
      }
    }
  }
  return {
    pair: j.pair,
    map: j.map,
    min: w.time / 60,
    end: w.over?.why ?? 'open',
    march,
    sides: levels.map((level, i) => ({
      level,
      faction: factions[i],
      won: w.over?.team === i + 1,
      villagers: villagers[i],
      army: army[i],
      attacks: attacks[i],
      ...hands[i].report(),
    })),
  };
}

const share = (n: number, of: number) => `${Math.round((n / Math.max(1, of)) * 100)}%`;
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
const middle = (l: number[]) => l.toSorted((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0;

function print(rs: Result[]): void {
  const factions = new Map<FactionId, [won: number, of: number]>();
  for (const pair of new Set(rs.map((r) => r.pair))) {
    const l = rs.filter((r) => r.pair === pair);
    const [a, b] = pair.split(':');
    const wins = (k: string, of = l) =>
      of.filter((r) => r.sides.some((s) => s.won && s.level === k)).length;
    const ended = l.filter((r) => r.end !== 'open');
    const ways = ['conquest', 'town', 'relics', 'wonder']
      .map((e) => `${e} ${share(l.filter((r) => r.end === e).length, l.length)}`)
      .join(', ');
    const won =
      a === b ? '' : ` | ${a} wins ${share(wins(a), l.length)}, ${b} ${share(wins(b), l.length)}`;
    console.log(
      `${pair} | ${l.length} battles${won} | open ${share(l.length - ended.length, l.length)} | ended after ${middle(ended.map((r) => r.min)).toFixed(0)} min (middle), ${mean(ended.map((r) => r.min)).toFixed(0)} (mean) | first march ${middle(l.map((r) => r.march)).toFixed(1)} | ${ways}`,
    );
    const maps = [...new Set(l.map((r) => r.map))].map((m) => {
      const on = l.filter((r) => r.map === m);
      const score = a === b ? '' : ` ${wins(a, on)}:${wins(b, on)}`;
      return `${m}${score} of ${on.length} (${on.filter((r) => r.end === 'open').length} open)`;
    });
    console.log(`   ${maps.join(', ')}`);
  }
  for (const level of new Set(rs.flatMap((r) => r.sides.map((s) => s.level)))) {
    const l = rs.flatMap((r) => r.sides).filter((s) => s.level === level);
    const at = (of: (s: Side) => number[], k: number) =>
      mean(l.filter((s) => of(s).length > k).map((s) => of(s)[k]));
    const row = (of: (s: Side) => number[], by: number) =>
      [0, 1, 2, 3, 4, 5].map((k) => (at(of, k) / by).toFixed(0)).join(' ');
    console.log(
      `${level} | actions a minute, by five minutes: ${row((s) => s.each5, 5)} | busiest minute ${Math.max(...l.map((s) => s.busiest))} (middle ${middle(l.map((s) => s.busiest))}) | in one instant ${Math.max(...l.map((s) => s.instant))}, places ${Math.max(...l.map((s) => s.places))} | villagers ${row((s) => s.villagers, 1)} | army ${row((s) => s.army, 1)}`,
    );
    const gaps = l.flatMap((s) => s.attacks.slice(1).map(([t], k) => t - s.attacks[k][0]));
    // how far an attack is from what the one before would make one expect
    const sizes = l.flatMap((s) =>
      s.attacks.slice(1).map(([, n], k) => n / Math.max(1, s.attacks[k][1])),
    );
    const spread = (v: number[], digits = 0) => {
      const o = v.toSorted((a, b) => a - b);
      return [0.1, 0.25, 0.5, 0.75, 0.9]
        .map((q) => (o[Math.floor(o.length * q)] ?? 0).toFixed(digits))
        .join(' ');
    };
    console.log(
      `   attacks: ${(gaps.length / l.length + 1).toFixed(1)} each | first at (10, 25, 50, 75, 90 of 100), min: ${spread(
        l.flatMap((s) => (s.attacks[0] ? [s.attacks[0][0] / 60] : [])),
        1,
      )} | seconds between two: ${spread(gaps)} | size beside the one before: ${spread(sizes, 2)}`,
    );
  }
  for (const s of rs.filter((r) => r.end !== 'open').flatMap((r) => r.sides)) {
    const f = factions.get(s.faction) ?? [0, 0];
    factions.set(s.faction, [f[0] + Number(s.won), f[1] + 1]);
  }
  console.log(
    `factions | ${[...factions].map(([f, [n, of]]) => `${f} ${share(n, of)} of ${of}`).join(', ')}`,
  );
}

function jobs(o: Record<string, string>): Job[] {
  const [from, to = from] = o.seed.split('-').map(Number);
  const list: Job[] = [];
  for (const pair of o.pairs.split(',')) {
    for (const map of o.map.split(',') as MapId[]) {
      for (let seed = from; seed <= to; seed++) {
        list.push({
          pair,
          map,
          size: o.size as MapSizeId,
          seed,
          minutes: Number(o.minutes),
          with: o.with,
        });
      }
    }
  }
  return list;
}

if (isMainThread) {
  const o: Record<string, string> = {
    pairs: 'easy:normal,normal:hard,hard:brutal',
    map: Object.keys(MAPS).join(),
    seed: '1-4',
    size: 'standard',
    minutes: '90',
    with: '',
    workers: String(availableParallelism()),
  };
  for (const a of process.argv.slice(2)) {
    const [k, v] = a.split('=');
    if (!(k in o) || !v) {
      throw new Error(`Unknown: ${a}. Choices: ${Object.keys(o).join(', ')}`);
    }
    o[k] = v;
  }
  const queue = jobs(o);
  const total = queue.length;
  const done: Result[] = [];
  for (let i = 0; i < Math.min(Number(o.workers), total); i++) {
    const worker = new Worker(new URL(import.meta.url), { workerData: 'fight' });
    const give = () => {
      const job = queue.shift();
      if (job) {
        worker.postMessage(job);
      } else {
        void worker.terminate();
      }
    };
    worker.on('message', (r: Result) => {
      done.push(r);
      if (done.length === total) {
        print(done);
      }
      give();
    });
    give();
  }
} else if (workerData === 'fight') {
  parentPort?.on('message', (job: Job) => parentPort?.postMessage(fight(job)));
}
