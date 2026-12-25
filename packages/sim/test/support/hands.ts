// Counts from outside what a computer player does, as if a person did it: choosing a group and sending it is two
// actions, a new building two, a click on a queue or in the market one.
import type { Order, World } from '../../src/index.ts';
import { UNITS } from '../../src/index.ts';

/** Tiles from which two orders are not on one screen any more. */
const SCREEN = 30;

interface Before {
  orders: Map<number, Order | null>;
  queues: Map<number, number>;
  prices: string[];
}
export interface HandsReport {
  each5: number[];
  busiest: number;
  instant: number;
  places: number;
}

export function watchHands(
  w: World,
  pid: number,
): { count(): { sum: number; did: Map<string, object> } | undefined; report(): HandsReport } {
  const p = w.players[pid];
  let before: Before | null = null;
  const log: [time: number, n: number][] = [];
  let instant = 0;
  let places = 0;
  const prices = () => Object.entries(p.market).map(([k, v]) => `${k}${v}`);
  if (p.ai) {
    // a decision begins with n + 1, after everything else of its tick
    let n = p.ai.n;
    Object.defineProperty(p.ai, 'n', {
      enumerable: true,
      get: () => n,
      set: (v: number) => {
        n = v;
        before = {
          orders: new Map(w.units.filter((u) => u.owner === pid).map((u) => [u.id, u.ord])),
          queues: new Map(w.blds.filter((b) => b.owner === pid).map((b) => [b.id, b.q.length])),
          prices: prices(),
        };
      },
    });
  }
  return {
    count() {
      const was = before;
      before = null;
      if (!was) {
        return undefined;
      }
      const did = new Map<string, { n: number; x: number; z: number }>();
      for (const b of w.blds) {
        if (b.owner !== pid) {
          continue;
        }
        const q = was.queues.get(b.id);
        if (q === undefined) {
          did.set(`build${b.id}`, { n: 2, x: b.x, z: b.z });
        } else if (q !== b.q.length) {
          did.set(`queue${b.id}`, { n: 1, x: b.x, z: b.z });
        }
      }
      // one order sends a whole group, each to a place of their own, and all of them will look the same way there. Ships,
      // flyers and those on foot can go with the same click, but each kind looks from where it stands
      const moves = new Map<string, Map<number, { x: number; z: number }>>();
      for (const u of w.units) {
        const o = u.ord;
        if (!o || u.owner !== pid || o === was.orders.get(u.id) || !was.orders.has(u.id)) {
          continue;
        }
        if (o.t === 'move' || o.t === 'amove' || o.t === 'patrol') {
          const kind = `${o.t} ${UNITS[u.type].domain}`;
          const groups = moves.get(kind) ?? new Map<number, { x: number; z: number }>();
          moves.set(kind, groups.set(o.dir ?? 0, { x: u.x, z: u.z }));
          continue;
        }
        const key = `${o.t}${'id' in o ? o.id : 0}`;
        if (!did.has(key)) {
          did.set(key, { n: 2, x: u.x, z: u.z });
        }
      }
      for (const kind of ['move', 'amove', 'patrol']) {
        const [most] = [...moves]
          .filter(([k]) => k.startsWith(`${kind} `))
          .map(([, g]) => [...g.values()])
          .sort((x, y) => y.length - x.length);
        most?.forEach((g, i) => did.set(`${kind}${i}`, { n: 2, ...g }));
      }
      let sum = prices().filter((v) => !was.prices.includes(v)).length;
      const spots: { x: number; z: number }[] = [];
      for (const d of did.values()) {
        sum += d.n;
        if (!spots.some((s) => Math.hypot(s.x - d.x, s.z - d.z) < SCREEN)) {
          spots.push(d);
        }
      }
      if (sum) {
        log.push([w.time, sum]);
      }
      instant = Math.max(instant, sum);
      places = Math.max(places, spots.length);
      return { sum, did };
    },
    report() {
      const each5 = Array.from({ length: Math.floor(w.time / 300) }, () => 0);
      let busiest = 0;
      let from = 0;
      let within = 0;
      for (const [t, n] of log) {
        const k = Math.floor(t / 300);
        if (k < each5.length) {
          each5[k] += n;
        }
        within += n;
        while (log[from][0] <= t - 60) {
          within -= log[from++][1];
        }
        busiest = Math.max(busiest, within);
      }
      return { each5, busiest, instant, places };
    },
  };
}
