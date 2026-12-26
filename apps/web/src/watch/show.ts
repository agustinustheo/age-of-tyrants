// A battle that is watched: only computer players fight, a director shows it, and a history keeps how it went.
// It only reads the simulation. The battle is the same whether somebody watches or not.
import { isRecord } from '@tyrants/net';
import type { GameEvent, Point, WinReason, World } from '@tyrants/sim';
import { DT } from '@tyrants/sim';
import { score } from '../hud/score.ts';
import type { Aim, Frame } from './crane.ts';
import { Crane, toPlane } from './crane.ts';
import { Director } from './director.ts';
import type { SavedHistory } from './history.ts';
import { History } from './history.ts';
import { does } from './names.ts';
import { Pacer } from './pace.ts';
import { Scout } from './scout.ts';
import type { Story } from './story.ts';

/** What the show moves: the camera of the view. */
export interface Eye extends Frame {
  tx: number;
  tz: number;
  zoom: number;
  center(x: number, z: number): void;
}

export type Watching =
  | { by: 'director' }
  /** The director, but only for this player. With `eyes` the rest is hidden in fog. */
  | { by: 'player'; p: number; eyes: boolean }
  /** The viewer moves the camera. */
  | { by: 'hand' };

export interface Outcome {
  team: number;
  /** 'time' when the limit was up and the highest score won. */
  why: WinReason | 'time';
}

/** What a saved battle keeps of the show. */
export interface SavedShow {
  limit: number;
  history: SavedHistory;
}

/** A line in the log of shots, for tests and for looking at how the director works. */
export interface Entry {
  /** Second of watching, and of battle. */
  at: number;
  time: number;
  key: string;
  kind: Story['kind'];
  text: string;
  who: number[];
  score: number;
  x: number;
  z: number;
  /** It cut there. If not, it glided. */
  cut: boolean;
  /** Tiles from the shot before. */
  far: number;
}

/** Ticks between two looks around. */
const LOOK = 10;
/** In a long fight the camera changes between the whole of it and a closer look, every so many seconds. */
const LOOK_CLOSER = 13;
/** Seconds the camera stays on what decided the battle. */
export const LAST = 5.5;

export class Show {
  readonly scout: Scout;
  readonly director = new Director();
  readonly crane: Crane;
  readonly pacer = new Pacer();
  readonly history: History;
  watching: Watching = { by: 'director' };
  /** Everything but the picture is hidden. */
  clean = false;
  /** Seconds of battle after which the highest score wins, 0 for no limit. */
  readonly limit: number;
  /** It goes on from a save. */
  readonly resumed: boolean;
  outcome: Outcome | null = null;
  /** Seconds of watching, and since the battle was decided. */
  seconds = 0;
  over = 0;
  /** What this computer really manages, when that is less than asked: a pace, or null. */
  behind: number | null = null;
  readonly log: Entry[] = [];
  private readonly w: World;
  private stories: Story[] = [];
  private looked = -99;
  private shot = 0;
  /** Where this put the camera last. If it is elsewhere now, somebody moved it. */
  private put: { x: number; z: number; zoom: number } | null = null;
  private asked = 0;
  private done = 0;

  /** `film` is the time limit in seconds of battle, or what a saved battle has kept: see save(). */
  constructor(w: World, film: unknown = 0) {
    this.w = w;
    this.scout = new Scout(w);
    this.crane = new Crane(w.N);
    this.history = new History(w);
    const kept = isRecord(film) ? film : { limit: film };
    this.resumed = isRecord(film);
    const limit = Number(kept.limit);
    this.limit = limit > 0 && limit < 1e6 ? limit : 0;
    this.history.restore(kept.history, w);
    if (w.over) {
      this.decide(w.over); // it came to watch too late
    }
  }

  save(): SavedShow {
    return { limit: this.limit, history: this.history.save() };
  }

  // ---- the battle goes on
  /** The time is up: no more ticks. */
  get timeUp(): boolean {
    return this.limit > 0 && this.w.time >= this.limit - DT / 2;
  }

  /** Call it after every tick. */
  tick(): void {
    this.history.tick(this.w);
  }

  /** What happened since the last time. */
  hear(news: readonly GameEvent[]): void {
    const { w, scout, history } = this;
    scout.hear(news);
    for (const e of news) {
      if (e.t === 'age') {
        history.marks.push({ t: w.time, k: 'age', p: e.p, age: w.players[e.p].age });
      } else if (e.t === 'defeat') {
        history.marks.push({ t: w.time, k: 'defeat', p: e.p });
        if (this.watching.by === 'player' && this.watching.p === e.p) {
          this.watching = { by: 'director' }; // the rest of the battle goes on
          this.director.only = 0;
        }
      } else if (e.t === 'over') {
        this.decide({ team: e.team, why: e.why });
      }
    }
  }

  /** Ends the battle when its time is up. True when it did. */
  checkTime(): boolean {
    if (this.outcome || !this.timeUp) {
      return false;
    }
    this.decide({ team: strongest(this.w), why: 'time' });
    return true;
  }

  private decide(outcome: Outcome): void {
    this.outcome = outcome;
    this.flushFights();
    const { w, scout, director } = this;
    const winners = w.players.filter((p) => p.id && p.team === outcome.team);
    const names = winners.map((p) => p.name).join(' and ');
    const text = winners.length > 1 ? `${names} win` : does(winners[0], 'wins', 'win');
    director.only = 0;
    if (this.watching.by === 'player') {
      this.watching = { by: 'director' };
    }
    const at = this.deciding(outcome) ?? scout.home[winners[0].id];
    this.last = scout.end(
      at,
      winners.map((p) => p.id),
      text,
    );
  }
  private last: Story | null = null;

  /** Where it was decided. */
  private deciding({ team, why }: Outcome): Point | null {
    const { w, scout } = this;
    const own = w.blds.filter((b) => w.players[b.owner].team === team);
    if (why === 'wonder') {
      return own.find((b) => b.type === 'wonder' && b.done) ?? null;
    }
    if (why === 'relics') {
      return own.sort((a, b) => b.relics - a.relics)[0] ?? null;
    }
    const lost = this.history.marks.findLast((m) => m.k === 'defeat');
    return (why === 'conquest' || why === 'town') && lost?.k === 'defeat'
      ? scout.home[lost.p]
      : null;
  }

  private flushFights(): void {
    for (const f of this.scout.great.splice(0)) {
      this.history.fight(f);
    }
  }

  // ---- the picture
  /** The shot on the screen, unless the viewer moves the camera. */
  get caption(): string {
    return this.watching.by === 'hand' ? '' : (this.director.shot?.text ?? '');
  }

  /** The players it is about. */
  get cast(): readonly number[] {
    return this.watching.by === 'hand' ? [] : (this.director.shot?.story.who ?? []);
  }

  direct(): void {
    this.watching = { by: 'director' };
    this.director.only = 0;
    this.director.drop();
  }

  follow(p: number, eyes = false): void {
    if (!this.w.players[p] || this.w.players[p].dead || !p) {
      return;
    }
    const same = this.watching.by === 'player' && this.watching.p === p;
    this.watching = { by: 'player', p, eyes };
    this.director.only = p;
    if (!same) {
      this.director.drop();
    }
  }

  /** Sees what the followed player sees, or everything again. */
  look(): void {
    if (this.watching.by === 'player') {
      this.follow(this.watching.p, !this.watching.eyes);
    }
  }

  /** The viewer takes the camera. */
  takeOver(): void {
    this.put = null;
    this.watching = { by: 'hand' };
    this.director.only = 0;
    this.crane.veil = 0;
  }

  /** Goes on by dt seconds of watching: chooses the shot, moves the camera, and sets the pace. */
  frame(eye: Eye, dt: number): void {
    const { w, crane, director, put } = this;
    if (put && (eye.tx !== put.x || eye.tz !== put.z || eye.zoom !== put.zoom)) {
      this.takeOver();
    }
    if (dt <= 0) {
      return;
    }
    this.seconds += dt;
    if (this.outcome) {
      this.over += dt;
    }
    if (w.tick - this.looked >= LOOK || this.looked > w.tick) {
      this.looked = w.tick;
      this.stories = this.scout.look();
      this.flushFights();
    }
    const stories = this.last ? [this.last] : this.stories;
    if (this.watching.by === 'hand') {
      const near = nearest(stories, eye);
      this.pacer.update(dt, near, 0);
      crane.set(eye.tx, eye.tz, eye.zoom);
      return;
    }
    const shot = director.update(dt, stories);
    if (!shot) {
      return;
    }
    const { heat, n } = shot.story;
    const long = Math.floor((this.seconds - this.began) / LOOK_CLOSER) % 2 === 1;
    const same = shot.n === this.shot;
    const aim: Aim = { ...shot.story, close: same && long && heat === 2 && n >= 8 };
    if (!same) {
      const far = Math.hypot(aim.x - crane.x, aim.z - crane.z);
      const cut = crane.go(aim, eye);
      this.shot = shot.n;
      this.write(shot.story, cut, far);
    }
    crane.move(aim, eye, dt);
    this.pacer.update(dt, shot.story, this.seconds - this.began);
    eye.center(crane.x, crane.z);
    eye.zoom = crane.zoom;
    this.put = { x: eye.tx, z: eye.tz, zoom: eye.zoom };
  }
  private began = 0;

  private write(s: Story, cut: boolean, far: number): void {
    this.began = this.seconds;
    const { key, kind, text, who, score: worth, x, z } = s;
    this.log.push({
      at: this.seconds,
      time: this.w.time,
      key,
      kind,
      text,
      who,
      score: Math.round(worth),
      x,
      z,
      cut,
      far: Math.round(far),
    });
    if (this.log.length > 2000) {
      this.log.shift();
    }
  }

  /** Notes how many seconds of battle were played in dt seconds, to tell the viewer when it is less than asked. */
  measure(played: number, dt: number): void {
    this.asked += this.pacer.now * dt;
    this.done += played;
    if (this.asked > this.pacer.now * 3) {
      const part = this.done / this.asked;
      this.behind = part < 0.85 ? Math.round(part * this.pacer.now * 10) / 10 : null;
      this.asked = this.done = 0;
    }
  }
}

/** The team with the highest score among those still standing. */
export function strongest(w: World): number {
  const sums = new Map<number, number>();
  for (const p of w.players) {
    if (p.id && !p.dead) {
      sums.set(p.team, (sums.get(p.team) ?? 0) + score(p));
    }
  }
  return [...sums].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 1;
}

/** The strongest story in the picture. */
function nearest(stories: readonly Story[], eye: Eye): Story | null {
  const [a, b] = toPlane({ x: eye.tx, z: eye.tz });
  const k = 56 * eye.zoom;
  const seen = stories.filter((s) => {
    const [c, d] = toPlane(s);
    return Math.abs(c - a) * k < eye.w / 2 && Math.abs(d - b) * k < eye.h / 2;
  });
  return seen.sort((p, q) => q.score - p.score)[0] ?? null;
}
