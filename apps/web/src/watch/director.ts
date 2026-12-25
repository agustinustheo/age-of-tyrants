// Decides what the camera shows and for how long. It gets stories from the scout and answers with a shot.
//
// The rules:
// - It shows the story with the highest score. In quiet times the player who has not been seen for longest gains
//   points, so everyone is seen in turn, and a scene that was just shown loses some.
// - Every shot has a shortest time. Only something far bigger ends it sooner, and never in the first seconds.
// - A quiet shot has a longest time. A fight goes on until it is over, or until something clearly bigger happens.
// - After a fight it stays a moment for what is left.
// - An army that is about to meet the enemy is shown before it does, and its fight belongs to the same shot.
// - It does not go back at once to a place it just left, and it cuts only so often in a minute.
import type { Kind, Story } from './story.ts';

export interface Shot {
  story: Story;
  /** Seconds of watching at which it began. */
  start: number;
  /** When the story was last there. */
  seen: number;
  /** Counts the shots. */
  n: number;
  /** When the caption last changed. */
  told: number;
  text: string;
}

/** Shortest and longest time of a shot, in seconds of watching. */
const TIME: Record<Kind, readonly [least: number, most: number]> = {
  fight: [7, 1e9],
  siege: [8, 1e9],
  raid: [7, 1e9],
  stand: [8, 1e9],
  march: [6, 16],
  sail: [6, 12],
  fall: [5, 7],
  defeat: [5.5, 7],
  end: [1e9, 1e9],
  age: [5, 7],
  built: [5, 7],
  first: [5, 7.5],
  hold: [6, 9],
  relic: [5.5, 9],
  build: [6, 10],
  muster: [6, 9],
  work: [6, 10],
  town: [5.5, 9],
};
/** No shot is shorter, whatever happens. */
export const SHORTEST = 3.5;
/** Most changes of picture in a minute, unless what it shows is over. */
export const CUTS = 9;
/** A score from which nothing may be missed. */
const HUGE = 84;
/** Seconds the camera stays when a story is over. */
const AFTER = [0.8, 1.5, 3.5] as const;
/** Seconds a caption stays at least. */
const CAPTION = 4;

const far = (a: Story, b: Story): number => Math.hypot(a.x - b.x, a.z - b.z);
const isMoment = (k: Kind): boolean =>
  k === 'age' || k === 'built' || k === 'first' || k === 'fall' || k === 'defeat';

export class Director {
  shot: Shot | null = null;
  /** Only stories about this player, or 0 for all. */
  only = 0;
  private now = 0;
  private n = 0;
  /** When each player was last seen, and each scene. */
  private readonly saw = new Map<number, number>();
  private readonly shown = new Map<string, number>();
  /** Fights that have been on for long are worth less for a while. */
  private readonly tired = new Map<string, number>();
  private changes: number[] = [];
  private last: { story: Story; t: number } | null = null;

  /** Forgets the shot, so that the next look begins a new one. */
  drop(): void {
    this.shot = null;
  }

  /** What this story is worth to the viewer now. */
  worth(s: Story): number {
    const { now } = this;
    const cur = this.shot?.story.key === s.key ? this.shot : null;
    let v = s.score;
    if (s.heat === 0) {
      const p = s.who[0];
      const since = now - (this.saw.get(p) ?? -60);
      v += this.only ? 0 : Math.min(26, since * 0.42);
      const before = this.shown.get(sceneOf(s));
      if (!cur && before !== undefined) {
        v -= 16 * Math.max(0, 1 - (now - before) / 100);
      }
    } else if (s.kind === 'hold' && s.score < 97 && !cur) {
      // a Wonder stands still: look in on it now and then
      v -= 45 * Math.max(0, 1 - (now - (this.shown.get(s.key) ?? -99)) / 40);
    }
    v -= Math.min(s.score >= 90 ? 30 : 45, this.tired.get(s.key) ?? 0);
    if (!cur && this.last && now - this.last.t < 12 && far(this.last.story, s) < 14) {
      v -= 14; // not back and forth
    }
    return v;
  }

  /** Goes on by dt seconds. The answer is the shot, a new one when `n` has changed. */
  update(dt: number, all: readonly Story[]): Shot | null {
    this.now += dt;
    const stories = this.only ? all.filter((s) => s.who.includes(this.only)) : all;
    const { shot } = this;
    if (shot) {
      this.goOn(shot, stories, dt);
    }
    const best = this.best(stories, shot);
    if (!shot) {
      if (best) {
        this.begin(best);
      }
    } else if (best && this.mayLeave(shot, best)) {
      this.begin(best);
    }
    return this.shot;
  }

  /** The best of what is not on the screen now. */
  private best(stories: readonly Story[], shot: Shot | null): Story | null {
    let best: Story | null = null;
    let top = -1e9;
    for (const s of stories) {
      if (shot && s.key === shot.story.key) {
        continue;
      }
      const v = this.worth(s);
      if (v > top) {
        top = v;
        best = s;
      }
    }
    return best;
  }

  /** Follows the story of the running shot. */
  private goOn(shot: Shot, stories: readonly Story[], dt: number): void {
    const { now } = this;
    const was = shot.story;
    let next = stories.find((s) => s.key === was.key);
    if (was.heat > 0 || !next) {
      // an army has met the enemy, or a fight went on under another name: the same shot
      const grown = stories
        .filter((s) => s.heat === 2 && s.key !== was.key && far(s, was) < 9)
        .sort((a, b) => b.score - a.score)[0];
      if (grown && (!next || grown.score > next.score) && !isMoment(was.kind)) {
        next = grown;
        this.shown.set(sceneOf(grown), now);
      }
    }
    // an army that lost its name when it split or met another is still the same army
    next ??= stories.find(
      (s) =>
        s.heat > 0 &&
        was.heat > 0 &&
        s.who[0] === was.who[0] &&
        far(s, was) < 14 &&
        !isMoment(was.kind) &&
        was.kind !== 'hold',
    );
    if (next) {
      shot.story = next;
      shot.seen = now;
      if (next.text !== shot.text && now - shot.told > CAPTION) {
        shot.text = next.text;
        shot.told = now;
      }
      if (next.heat === 2 && now - shot.start > 30) {
        this.tired.set(next.key, (this.tired.get(next.key) ?? 0) + dt * 0.7);
      }
    }
    for (const p of was.who) {
      this.saw.set(p, now);
    }
    this.shown.set(sceneOf(was), now);
    for (const [k, v] of this.tired) {
      if (k !== shot.story.key) {
        if (v < dt * 0.6) {
          this.tired.delete(k);
        } else {
          this.tired.set(k, v - dt * 0.6);
        }
      }
    }
  }

  private mayLeave(shot: Shot, next: Story): boolean {
    const { now } = this;
    const { story } = shot;
    const age = now - shot.start;
    const [least, long] = TIME[story.kind];
    // nobody turns away from an army that is about to strike
    const most = story.kind === 'march' && (story.eta ?? 99) < 25 ? long * 2 : long;
    const gone = now - shot.seen;
    const mine = this.worth(story) - gone * 12;
    const other = this.worth(next);
    if (age < SHORTEST || story.kind === 'end') {
      return story.kind !== 'end' && next.kind === 'end';
    }
    /** Another corner of the same battle: no reason to jump to and fro. */
    const same =
      story.heat === 2 &&
      next.heat === 2 &&
      far(story, next) < 40 &&
      next.who.every((p) => story.who.includes(p));
    this.changes = this.changes.filter((t) => now - t < 60);
    if (next.kind === 'end') {
      return true;
    }
    if (this.changes.length >= CUTS && gone === 0) {
      return false; // enough for one minute
    }
    if (next.score >= HUGE && other > mine + 12 && !same) {
      return true;
    }
    const tight = this.changes.length >= CUTS - 1;
    if (age < (tight ? least + 5 : least)) {
      // from quiet life to a fight it may go a little sooner
      return !tight && story.heat === 0 && next.heat === 2 && other > mine + 20 && age > 4.5;
    }
    if (gone > 0) {
      return isMoment(story.kind) || gone > AFTER[story.heat];
    }
    if (age > most) {
      return true;
    }
    if (same && age < 14) {
      return false;
    }
    return other > mine + (same ? 22 : story.heat === 2 ? 14 : 11);
  }

  private begin(story: Story): void {
    const { now, shot } = this;
    if (shot) {
      this.last = { story: shot.story, t: now };
    }
    this.changes.push(now);
    this.shot = {
      story,
      start: now,
      seen: now,
      n: ++this.n,
      told: now,
      text: story.text,
    };
  }
}

/** Scenes of the same kind in the same town look alike, whatever the building is called. */
const sceneOf = (s: Story): string => (s.kind === 'build' ? `${s.who[0]}:build` : s.key);
