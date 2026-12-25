// How a watched battle went: a row of numbers every few seconds, and what is worth a mark on the chart.
import { isRecord } from '@tyrants/net';
import type { World } from '@tyrants/sim';
import { score } from '../hud/score.ts';
import type { GreatFight } from './scout.ts';
import { isSoldier, isWorker } from './scout.ts';

export const LINES = ['score', 'army', 'workers'] as const;
export type Line = (typeof LINES)[number];

export type Mark =
  | { t: number; k: 'age'; p: number; age: number }
  | { t: number; k: 'fight'; who: number[]; lost: number }
  | { t: number; k: 'defeat'; p: number };

/** Most rows. With more, every second one goes. */
const MOST = 360;

export class History {
  /** Seconds of battle between two rows. */
  step = 5;
  /** For each player after another, for each row: score, army and workers. */
  rows: number[][] = [];
  marks: Mark[] = [];
  /** When the first row was taken. A battle can be watched from the middle. */
  from: number;

  constructor(w: World) {
    this.from = w.time;
    this.rows.push(rowOf(w));
  }

  /** Call it after every tick. */
  tick(w: World): void {
    if (w.time >= this.from + this.rows.length * this.step - 1e-6) {
      this.rows.push(rowOf(w));
      if (this.rows.length > MOST) {
        this.rows = this.rows.filter((_, i) => i % 2 === 0);
        this.step *= 2;
      }
    }
  }

  fight({ t, who, lost }: GreatFight): void {
    this.marks.push({ t, k: 'fight', who, lost });
  }

  /** The line of one player, as pairs of seconds and value. */
  line(p: number, what: Line): [t: number, v: number][] {
    const k = (p - 1) * LINES.length + LINES.indexOf(what);
    return this.rows.map((r, i) => [this.from + i * this.step, r[k] ?? 0]);
  }

  save(): SavedHistory {
    return { from: this.from, step: this.step, rows: this.rows, marks: this.marks };
  }

  /** Takes over what a saved battle has kept, if it makes sense. */
  restore(v: unknown, w: World): void {
    if (!isRecord(v) || !Array.isArray(v.rows) || !Array.isArray(v.marks)) {
      return;
    }
    const wide = (w.players.length - 1) * LINES.length;
    const { from, step } = v;
    const fits =
      num(from) &&
      num(step) &&
      step >= 1 &&
      v.rows.length > 0 &&
      v.rows.length <= MOST &&
      v.rows.every((r) => Array.isArray(r) && r.length === wide && r.every(num));
    if (!fits || Math.abs(from + (v.rows.length - 1) * step - w.time) > step + 1) {
      return; // not about this moment
    }
    this.from = from;
    this.step = step;
    this.rows = v.rows as number[][];
    this.marks = v.marks.filter((m): m is Mark => isMark(m, w.players.length - 1));
  }
}

export interface SavedHistory {
  from: number;
  step: number;
  rows: number[][];
  marks: Mark[];
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isMark(m: unknown, players: number): boolean {
  if (!isRecord(m) || !num(m.t)) {
    return false;
  }
  const seat = (p: unknown) => Number.isInteger(p) && Number(p) >= 1 && Number(p) <= players;
  return m.k === 'fight'
    ? Array.isArray(m.who) && m.who.every(seat) && num(m.lost)
    : (m.k === 'age' && seat(m.p) && [1, 2, 3].includes(Number(m.age))) ||
        (m.k === 'defeat' && seat(m.p));
}

export interface Count {
  army: number;
  workers: number;
}
/** Soldiers and workers of every player. */
export function countPeople(w: World): Count[] {
  const out = w.players.map(() => ({ army: 0, workers: 0 }));
  for (const u of w.units) {
    if (isWorker(u)) {
      out[u.owner].workers++;
    } else if (isSoldier(u)) {
      out[u.owner].army++;
    }
  }
  return out;
}

function rowOf(w: World): number[] {
  const people = countPeople(w);
  return w.players
    .slice(1)
    .flatMap((p) => [p.dead ? 0 : score(p), people[p.id].army, people[p.id].workers]);
}
