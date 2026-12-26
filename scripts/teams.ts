// Sides of computer players against each other: who wins, how often each faction does, and how allies work together.
// Every draw of factions is fought twice, with the places on the map exchanged.
//   pnpm teams map=plains,river seed=1-8 level=hard size=standard minutes=90 each=2
//   pnpm teams teams=jade+ivory:sapphire+iron       always the same factions
//   pnpm teams each=1 seed=1-56 json=1              one against one, everyone against everyone, and JSON for each battle
//   pnpm teams person=1 level=normal                the scripted person and an ally against two
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { DifficultyId, FactionId, MapId, MapSizeId, Point } from '@tyrants/sim';
import { FACTIONS, landFor, MAPS, raidOn, rng, UNITS, World } from '@tyrants/sim';
import { Person } from '../packages/sim/test/support/person.ts';

const ALL = Object.keys(FACTIONS) as FactionId[];
const WET: readonly MapId[] = ['river', 'isles', 'fjord'];
/** Soldiers near a town that make an attack, and how near. */
const PARTY = 5;
const NEAR = 24;
/** Seconds within which two of them come together, and after which a town has peace again. */
const TOGETHER = 60;
const PEACE = 45;
/** Enemies in a town of an ally from which on help is expected, and soldiers who count as help. */
const DANGER = 5;
const HELP = 3;

interface Job {
  teams: string;
  each: number;
  map: MapId;
  seed: number;
  level: DifficultyId;
  size: MapSizeId;
  minutes: number;
  person: boolean;
}
interface Result {
  map: MapId;
  seed: number;
  min: number;
  why: string;
  f: FactionId[];
  /** The side that won, 0 or 1, or null. */
  won: number | null;
  died: (number | null)[];
  /** Attacks set out by those with an ally, by kind, and whether they agreed on it, joined one or went alone. */
  waves: Record<string, number>;
  /** Attacks on a town by a side with two or more, those in which two of them stood there within a minute, and from two sides. */
  attacks: number;
  joint: number;
  sides: number;
  /** Times a town was in danger, an ally who could came to help, and it was over with the town still there. */
  raids: number;
  helped: number;
  saved: number;
  savedAlone: number;
  firstMarch: number;
  made: Record<string, number>[];
}
interface Visit extends Point {
  t: number;
}

function draw({ teams, each, seed }: Job): FactionId[][] {
  if (teams !== 'random') {
    return teams.split(':').map((t) => t.split('+') as FactionId[]);
  }
  if (each === 1) {
    // everyone meets everyone, in 56 seeds
    const pairs = ALL.flatMap((a, i) => ALL.slice(i + 1).map((b) => [[a], [b]]));
    return pairs[(Math.floor((seed - 1) / 2) * 11) % pairs.length];
  }
  // seeds 1 and 2 have the same factions in exchanged places
  const r = rng(Math.floor((seed + 1) / 2) * 7919 + 13);
  for (let i = 0; i < 5; i++) {
    r();
  }
  const free = [...ALL];
  const d = Array.from(
    { length: each * 2 },
    () => free.splice(Math.floor(r() * free.length), 1)[0],
  );
  return [d.slice(0, each), d.slice(each)];
}

function fight(j: Job): Result {
  const [a, b] = draw(j);
  const flip = j.seed % 2 === 0;
  const f = flip ? [...b, ...a] : [...a, ...b];
  const n = a.length;
  const w = new World({
    map: j.map,
    ...landFor(j.size, f.length - 1),
    seed: j.seed,
    popCap: 150,
    players: f.map((faction, i) => ({
      name: `P${i + 1}`,
      faction,
      color: '#fff',
      ai: j.person && !i ? null : j.level,
      team: i < n ? 1 : 2,
    })),
  });
  const person = j.person ? new Person(1, { seed: j.seed }) : null;
  const r: Result = {
    map: j.map,
    seed: j.seed,
    min: 0,
    why: 'open',
    f,
    won: null,
    died: f.map(() => null),
    waves: {},
    attacks: 0,
    joint: 0,
    sides: 0,
    raids: 0,
    helped: 0,
    saved: 0,
    savedAlone: 0,
    firstMarch: 0,
    made: f.map(() => ({})),
  };
  const counted = new Set<number>();
  const wave = w.players.map(() => 0);
  const visits = new Map<number, Map<number, Visit>>();
  const open = new Map<number, { t: number; joint: boolean; sides: boolean; able: boolean }>();
  const raids = new Map<number, { t: number; helped: boolean }>();
  const soldiers = (p: number) =>
    w.units.filter((u) => u.owner === p && UNITS[u.type].atk > 0 && u.type !== 'villager');
  const closeRaid = (id: number, lost: boolean) => {
    const q = raids.get(id);
    if (q) {
      raids.delete(id);
      r.raids++;
      r.helped += Number(q.helped);
      r.saved += Number(q.helped && !lost);
      r.savedAlone += Number(!q.helped && !lost);
    }
  };
  const closeAttack = (id: number) => {
    const q = open.get(id);
    if (q) {
      open.delete(id);
      r.attacks += Number(q.able);
      r.joint += Number(q.joint);
      r.sides += Number(q.sides);
    }
  };
  while (w.tick < j.minutes * 1200 && !w.over) {
    person?.play(w);
    w.step();
    w.ev.length = 0;
    for (const { ai, id, team } of w.players) {
      if (ai && ai.wave > wave[id]) {
        wave[id] = ai.wave;
        if (w.players.some((q) => q.id && q.id !== id && q.team === team && !q.dead)) {
          const joined = ai.joined !== undefined && w.time - ai.joined < 3;
          const k = `${ai.plan?.kind} ${ai.pact ? 'agreed' : joined ? 'joined' : 'alone'}`;
          r.waves[k] = (r.waves[k] ?? 0) + 1;
        }
      }
    }
    if (w.tick % 40) {
      continue;
    }
    if (!r.firstMarch && w.players.some((p) => p.ai?.wave)) {
      r.firstMarch = w.time / 60;
    }
    for (const u of w.units) {
      if (u.owner && u.type !== 'villager' && !counted.has(u.id)) {
        counted.add(u.id);
        const m = r.made[u.owner - 1];
        m[u.type] = (m[u.type] ?? 0) + 1;
      }
    }
    const armies = w.players.map((p) => (p.id ? soldiers(p.id) : []));
    for (const p of w.players.slice(1)) {
      if (p.dead) {
        if (r.died[p.id - 1] === null) {
          r.died[p.id - 1] = Math.round(w.time / 60);
          closeRaid(p.id, true);
          closeAttack(p.id);
        }
        continue;
      }
      const town =
        w.blds.find((b) => b.owner === p.id && b.type === 'tc') ??
        w.blds.find((b) => b.owner === p.id);
      if (!town) {
        continue;
      }
      const near = (at: Point, R: number) => (u: Point) => Math.hypot(u.x - at.x, u.z - at.z) < R;
      const here = visits.get(p.id) ?? new Map<number, Visit>();
      visits.set(p.id, here);
      for (const q of w.players.slice(1)) {
        const band = q.team === p.team ? [] : armies[q.id].filter(near(town, NEAR));
        if (band.length >= PARTY) {
          const mid = (k: 'x' | 'z') => band.reduce((s, u) => s + u[k], 0) / band.length;
          here.set(q.id, { x: mid('x') - town.x, z: mid('z') - town.z, t: w.time });
          const o = open.get(p.id) ?? { t: 0, joint: false, sides: false, able: false };
          o.t = w.time;
          o.able ||= w.players.filter((m) => m.team === q.team && !m.dead).length > 1;
          open.set(p.id, o);
          for (const [other, v] of here) {
            if (other !== q.id && w.time - v.t < TOGETHER) {
              o.joint = true;
              const me = here.get(q.id) ?? v;
              const turn = Math.abs(Math.atan2(v.x, v.z) - Math.atan2(me.x, me.z));
              o.sides ||= Math.min(turn, 2 * Math.PI - turn) > 0.9;
            }
          }
        }
      }
      if (w.time - (open.get(p.id)?.t ?? w.time) > TOGETHER) {
        closeAttack(p.id);
      }
      const mates = w.players.filter((q) => q.id && q !== p && q.team === p.team && !q.dead);
      const raid = mates.length ? raidOn(w, p) : null;
      if (raid && raid.foes.length >= DANGER) {
        const q = raids.get(p.id) ?? { t: 0, helped: false };
        q.t = w.time;
        q.helped ||= mates.some((m) => armies[m.id].filter(near(raid, 18)).length >= HELP);
        raids.set(p.id, q);
      } else if (w.time - (raids.get(p.id)?.t ?? w.time) > PEACE) {
        closeRaid(p.id, false);
      }
    }
  }
  r.min = w.time / 60;
  r.why = w.over?.why ?? 'open';
  // side 0 is the first that was named or drawn, wherever it stood
  r.won = w.over ? (w.over.team === (flip ? 2 : 1) ? 0 : 1) : null;
  if (flip) {
    for (const k of ['f', 'died', 'made'] as const) {
      const l = r[k] as unknown[];
      l.push(...l.splice(0, n));
    }
  }
  return r;
}

const pct = (n: number, of: number) => `${Math.round((100 * n) / Math.max(1, of))}%`;
/** Between which shares the true one lies, 19 times out of 20 (Wilson). */
function range(n: number, of: number): string {
  if (!of) {
    return 'none';
  }
  const z = 1.96;
  const p = n / of;
  const m = (p + (z * z) / (2 * of)) / (1 + (z * z) / of);
  const d = (z / (1 + (z * z) / of)) * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of));
  return `${n} of ${of}, ${pct(n, of)} (${Math.round(100 * (m - d))} to ${Math.round(100 * (m + d))})`;
}
const middle = (l: number[]) => l.toSorted((a, b) => a - b)[Math.floor(l.length / 2)] ?? 0;
const sum = (l: Result[], of: (r: Result) => number) => l.reduce((s, r) => s + of(r), 0);

/** Wins of each name in battles that ended. */
function table(l: Result[], names: (side: FactionId[]) => string[]): [string, number, number][] {
  const t = new Map<string, [number, number]>();
  for (const r of l) {
    const n = r.f.length / 2;
    [r.f.slice(0, n), r.f.slice(n)].forEach((side, i) => {
      for (const k of r.won === null ? [] : names(side)) {
        const [won, of] = t.get(k) ?? [0, 0];
        t.set(k, [won + Number(r.won === i), of + 1]);
      }
    });
  }
  return [...t]
    .map(([k, [won, of]]): [string, number, number] => [k, won, of])
    .sort((a, b) => b[1] / b[2] - a[1] / a[2]);
}

function print(rs: Result[], o: Record<string, string>): void {
  const maps = [...new Set(rs.map((r) => r.map))];
  const grounds: [string, Result[]][] = [
    ['all', rs],
    ['land', rs.filter((r) => !WET.includes(r.map))],
    ['water', rs.filter((r) => WET.includes(r.map))],
    ...maps.map((m): [string, Result[]] => [m, rs.filter((r) => r.map === m)]),
  ];
  for (const [name, l] of grounds.filter(([, l]) => l.length)) {
    const ended = l.filter((r) => r.won !== null);
    const ways = ['conquest', 'town', 'relics', 'wonder', 'open']
      .map((e) => `${e} ${pct(l.filter((r) => r.why === e).length, l.length)}`)
      .join(', ');
    console.log(
      `${name} | ${l.length} battles | ${ways} | ended after ${middle(ended.map((r) => r.min)).toFixed(0)} min (middle) | first march ${Math.min(...l.map((r) => r.firstMarch)).toFixed(1)} earliest, ${middle(l.map((r) => r.firstMarch)).toFixed(1)} middle`,
    );
    if (o.teams !== 'random' || o.person === '1') {
      const first = ended.filter((r) => r.won === 0).length;
      console.log(`   first side wins ${range(first, ended.length)}`);
    }
    if (Number(o.each) > 1) {
      const attacks = sum(l, (r) => r.attacks);
      const raids = sum(l, (r) => r.raids);
      const helped = sum(l, (r) => r.helped);
      console.log(
        `   attacks ${attacks}, together ${pct(
          sum(l, (r) => r.joint),
          attacks,
        )}, from two sides ${pct(
          sum(l, (r) => r.sides),
          attacks,
        )} | town in danger ${raids}, help came ${pct(helped, raids)}, saved with help ${pct(
          sum(l, (r) => r.saved),
          helped,
        )}, without ${pct(
          sum(l, (r) => r.savedAlone),
          raids - helped,
        )}`,
      );
      const kinds = [...new Set(l.flatMap((r) => Object.keys(r.waves)))]
        .map((k) => [k, sum(l, (r) => r.waves[k] ?? 0)] as const)
        .sort((a, b) => b[1] - a[1]);
      const all = kinds.reduce((s, [, n]) => s + n, 0);
      console.log(`   set out: ${kinds.map(([k, n]) => `${k} ${pct(n, all)}`).join(', ')}`);
    }
    if (o.teams === 'random' && o.person !== '1') {
      const row = table(l, (side) => side).map(([k, n, of]) => `${k} ${pct(n, of)} of ${of}`);
      console.log(`   ${row.join(', ')}`);
    }
  }
  if (o.teams === 'random' && o.person !== '1') {
    console.log('\nhow sure, over all maps');
    for (const [k, n, of] of table(rs, (side) => side)) {
      console.log(`   ${k.padEnd(9)}${range(n, of)}`);
    }
    if (Number(o.each) > 1) {
      const pairs = table(rs, (side) => [side.toSorted().join('+')]);
      console.log('pairs, best and worst');
      for (const [k, n, of] of [...pairs.slice(0, 6), ...pairs.slice(-6)]) {
        console.log(`   ${k.padEnd(18)}${range(n, of)}`);
      }
    }
    for (const k of ALL) {
      const mine = rs.flatMap((r) => r.f.flatMap((f, i) => (f === k ? [r.made[i]] : [])));
      const kinds = [...new Set(mine.flatMap((m) => Object.keys(m)))]
        .map((u) => [u, mine.reduce((s, m) => s + (m[u] ?? 0), 0) / mine.length] as const)
        .sort((a, b) => b[1] - a[1]);
      console.log(
        `${k} trains ${kinds
          .slice(0, 12)
          .map(([u, n]) => `${u} ${n.toFixed(1)}`)
          .join(', ')}`,
      );
    }
  }
}

if (isMainThread) {
  const o: Record<string, string> = {
    teams: 'random',
    each: '2',
    map: Object.keys(MAPS).join(),
    seed: '1-4',
    level: 'hard',
    size: 'standard',
    minutes: '90',
    person: '',
    json: '',
    workers: String(availableParallelism()),
  };
  for (const a of process.argv.slice(2)) {
    const [k, v] = a.split('=');
    if (!(k in o) || !v) {
      throw new Error(`Unknown: ${a}. Choices: ${Object.keys(o).join(', ')}`);
    }
    o[k] = v;
  }
  const [from, to = from] = o.seed.split('-').map(Number);
  const queue: Job[] = [];
  for (let seed = from; seed <= to; seed++) {
    for (const map of o.map.split(',') as MapId[]) {
      queue.push({
        teams: o.teams,
        each: Number(o.each),
        map,
        seed,
        level: o.level as DifficultyId,
        size: o.size as MapSizeId,
        minutes: Number(o.minutes),
        person: o.person === '1',
      });
    }
  }
  const total = queue.length;
  const done: Result[] = [];
  const began = Date.now();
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
      if (o.json) {
        console.log(JSON.stringify(r));
      }
      if (done.length === total) {
        print(done, o);
        console.log(`took ${((Date.now() - began) / 1000).toFixed(0)} s with ${o.workers} workers`);
      }
      give();
    });
    give();
  }
} else if (workerData === 'fight') {
  parentPort?.on('message', (job: Job) => parentPort?.postMessage(fight(job)));
}
