// What calling the allies is worth: plays each battle of two against two twice, once with a player who calls whenever
// they may and once without a call, and compares them.
//   pnpm calls map=plains,isles size=standard level=normal ally=normal seed=1-4 minutes=40 workers=4
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { DifficultyId, FactionId, MapId, MapSizeId } from '@tyrants/sim';
import { DT, FACTIONS, landFor, raidOn, UNITS, World } from '@tyrants/sim';

interface Job {
  map: MapId;
  size: MapSizeId;
  level: DifficultyId;
  ally: DifficultyId;
  seed: number;
  minutes: number;
  calls: boolean;
}
interface Told {
  calls: number;
  no: Record<string, number>;
  /** For each time that soldiers were sent: how many, and seconds until the first and until half were there. */
  sent: { n: number; army: number; first: number; half: number; late: boolean; back: number }[];
  lost: number;
  out: number;
}
interface Side {
  score: number;
  army: number;
  gathered: number;
  kills: number;
  lost: number;
  dead: number;
}
interface Result extends Told {
  job: Job;
  won: number;
  end: number;
  /** The caller, the ally and the two enemies after 15 and 25 minutes. */
  at: Side[][];
}

const SIDES = Object.keys(FACTIONS) as FactionId[];
const TICKS = 1 / DT;
const LOOKS = [15, 25];
const NEAR = 14;

const fighters = (w: World, p: number) =>
  w.units.filter(
    (u) => u.owner === p && !u.dead && !!UNITS[u.type].atk && UNITS[u.type].cat !== 'villager',
  );

function look(w: World): Side[] {
  return w.players.slice(1).map((p) => {
    const army = fighters(w, p.id);
    const price = army.reduce((s, u) => {
      const c = UNITS[u.type].cost;
      return s + (c.f ?? 0) + (c.w ?? 0) + (c.g ?? 0) + (c.s ?? 0);
    }, 0);
    return {
      score: price,
      army: army.length,
      gathered: p.stat.gathered,
      kills: p.stat.kills,
      lost: p.stat.lost,
      dead: p.dead ? 1 : 0,
    };
  });
}

function fight(j: Job): Result {
  const w = new World({
    map: j.map,
    ...landFor(j.size, 3),
    seed: j.seed,
    popCap: 150,
    players: [1, 1, 2, 2].map((team, i) => ({
      name: `P${i + 1}`,
      faction: SIDES[(j.seed + i * 3) % 8],
      color: '#fff',
      team,
      ai: i === 0 ? j.level : i === 1 ? j.ally : j.level,
    })),
  });
  const r: Result = {
    job: j,
    won: 0,
    end: 0,
    at: [],
    calls: 0,
    no: {},
    sent: [],
    lost: 0,
    out: 0,
  };
  let trips: { ids: number[]; t: number; row: Result['sent'][0] }[] = [];
  while (w.tick < j.minutes * 60 * TICKS && !w.over) {
    w.step();
    if (j.calls && w.tick % 10 === 0 && w.exec(1, ['call']) === null) {
      r.calls++;
    }
    for (const e of w.ev) {
      if (e.t === 'call') {
        const [a] = e.answers;
        if (a?.n) {
          const aid = w.players[2].ai?.aid?.find((x) => x.to === 1);
          const army = fighters(w, 2).length;
          const row = { n: a.n, army, first: -1, half: -1, late: false, back: -1 };
          r.sent.push(row);
          trips.push({ ids: aid?.ids.slice(-a.n) ?? [], t: w.time, row });
        } else if (a) {
          const why = a.had ? 'there' : (a.why ?? '?');
          r.no[why] = (r.no[why] ?? 0) + 1;
        }
      }
    }
    w.ev.length = 0;
    if (w.tick % 20 === 0) {
      const aid = w.players[2].ai?.aid?.[0];
      r.out += aid ? 1 : 0;
      trips = trips.filter((t) => {
        const alive = t.ids.flatMap((i) => w.getUnit(i) ?? []);
        const live = aid?.ids.filter((i) => t.ids.includes(i)) ?? [];
        if (aid && aid.step !== 'home') {
          const near = alive.filter((u) => Math.hypot(u.x - aid.x, u.z - aid.z) < NEAR).length;
          if (near && t.row.first < 0) {
            t.row.first = w.time - t.t;
            t.row.late = !raidOn(w, w.players[1]);
          }
          if (near * 2 >= t.ids.length && t.row.half < 0) {
            t.row.half = w.time - t.t;
          }
        }
        if (!live.length) {
          t.row.back = w.time - t.t;
          r.lost += t.ids.length - alive.length;
          return false;
        }
        return true;
      });
    }
    if (LOOKS.some((m) => w.tick === m * 60 * TICKS)) {
      r.at.push(look(w));
    }
  }
  while (r.at.length < LOOKS.length) {
    r.at.push(look(w));
  }
  r.won = w.over?.team ?? 0;
  r.end = w.time / 60;
  return r;
}

function jobs(): { list: Job[]; workers: number } {
  const o: Record<string, string> = {
    map: 'plains,river,isles',
    size: 'small',
    level: 'normal',
    ally: '',
    seed: '1-4',
    minutes: '40',
    workers: String(availableParallelism()),
  };
  for (const a of process.argv.slice(2)) {
    const [k, v] = a.split('=');
    if (!(k in o) || !v) {
      throw new Error(`Unknown: ${a}. Choices: ${Object.keys(o).join(', ')}`);
    }
    o[k] = v;
  }
  const [a, b = a] = o.seed.split('-').map(Number);
  const list: Job[] = [];
  for (const level of o.level.split(',') as DifficultyId[]) {
    for (const map of o.map.split(',') as MapId[]) {
      for (const size of o.size.split(',') as MapSizeId[]) {
        for (let seed = a; seed <= b; seed++) {
          for (const calls of [true, false]) {
            const ally = (o.ally || level) as DifficultyId;
            list.push({ map, size, level, ally, seed, minutes: Number(o.minutes), calls });
          }
        }
      }
    }
  }
  return { list, workers: Math.min(Number(o.workers), list.length) };
}

if (isMainThread) {
  const { list, workers } = jobs();
  const rows: Result[] = [];
  let next = 0;
  for (let i = 0; i < workers; i++) {
    const worker = new Worker(new URL(import.meta.url), { workerData: 'calls' });
    const give = () => {
      if (next < list.length) {
        worker.postMessage(list[next++]);
      } else {
        void worker.terminate();
      }
    };
    worker.on('message', (r: Result) => {
      rows.push(r);
      if (rows.length === list.length) {
        report(rows);
      }
      give();
    });
    give();
  }
} else if (workerData === 'calls') {
  parentPort?.on('message', (j: Job) => {
    parentPort?.postMessage(fight(j));
  });
}

const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
/** How far the mean of these can be off by chance. */
const doubt = (a: number[]): number =>
  Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)) / Math.max(1, a.length - 1));
const middle = (a: number[], p = 0.5): number => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0;
};

function report(rows: Result[]): void {
  const of = (calls: boolean) =>
    rows
      .filter((r) => r.job.calls === calls)
      .sort((x, y) => `${x.job.map}${x.job.seed}`.localeCompare(`${y.job.map}${y.job.seed}`));
  const on = of(true);
  const off = of(false);
  const name = (r: Result) =>
    `${r.job.map} ${r.job.size} ${r.job.level}/${r.job.ally} ${r.job.seed}`;
  on.forEach((r, i) => {
    const o = off[i];
    const trips = r.sent
      .map(
        (s) =>
          `${s.n}/${s.army}:${s.first.toFixed(0)}${s.late ? 'late' : ''},back${s.back.toFixed(0)}`,
      )
      .join(' ');
    console.log(
      `${name(r)} | won ${o.won} -> ${r.won} | end ${o.end.toFixed(0)} -> ${r.end.toFixed(0)} | calls ${r.calls} no ${JSON.stringify(r.no)} | lost ${r.lost} | ${trips}`,
    );
  });
  const sent = on.flatMap((r) => r.sent);
  const came = sent.filter((s) => s.first >= 0);
  const count = (rs: Result[]) =>
    [1, 2, 0].map((t) => rs.filter((r) => r.won === t).length).join('/');
  const total = (k: string) => on.reduce((s, r) => s + (r.no[k] ?? 0), 0);
  const calls = on.reduce((s, r) => s + r.calls, 0);
  console.log(`battles ${on.length}, won/lost/open without calls ${count(off)}, with ${count(on)}`);
  console.log(
    `calls ${calls}, answered with soldiers ${sent.length}, no: ${['attacked', 'few', 'way', 'away', 'there', '?'].map((k) => `${k} ${total(k)}`).join(', ')}`,
  );
  console.log(
    `sent ${mean(sent.map((s) => s.n)).toFixed(1)} of ${mean(sent.map((s) => s.army)).toFixed(1)}, arrived ${came.length}/${sent.length}, in time ${came.filter((s) => !s.late).length}, first after ${middle(came.map((s) => s.first)).toFixed(0)} s (90%: ${middle(
      came.map((s) => s.first),
      0.9,
    ).toFixed(
      0,
    )}), half after ${middle(came.filter((s) => s.half >= 0).map((s) => s.half)).toFixed(0)} s, back after ${middle(sent.filter((s) => s.back >= 0).map((s) => s.back)).toFixed(0)} s, longest ${Math.max(0, ...sent.map((s) => s.back)).toFixed(0)} s, lost ${on.reduce((s, r) => s + r.lost, 0)} of ${sent.reduce((s, r) => s + r.n, 0)}`,
  );
  LOOKS.forEach((m, i) => {
    ['caller', 'ally', 'enemies'].forEach((who, k) => {
      const at = (rs: Result[], f: keyof Side) => mean(rs.map((r) => one(r, f)));
      const one = (r: Result, f: keyof Side) =>
        k < 2 ? r.at[i][k][f] : (r.at[i][2][f] + r.at[i][3][f]) / 2;
      const change = on.map((r, n) => one(r, 'army') - one(off[n], 'army'));
      console.log(
        `${m} min ${who}: ${(['army', 'score', 'gathered', 'kills', 'lost', 'dead'] as const).map((f) => `${f} ${at(off, f).toFixed(1)} -> ${at(on, f).toFixed(1)}`).join(', ')}, army changes by ${mean(change).toFixed(1)} give or take ${doubt(change).toFixed(1)}`,
      );
    });
  });
}
