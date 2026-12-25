// A computer player has two hands, like a person. Everything it orders costs actions, and its level says how many it
// has in a minute. At one moment it does one thing. What it has no hands for waits until it looks again.
import type { DifficultyDef } from '../data/types.ts';
import { hypot } from '../exact.ts';
import { DT } from '../time.ts';
import type { HandsState, Mind, Point } from '../types.ts';
import type { World } from '../world.ts';
import type { Turn } from './turn.ts';

/** Choosing a group and sending it, or choosing a builder and a place. */
export const SEND = 2;
/** One click on a queue, a technology, a flag or the market. */
export const CLICK = 1;
/** The most in one decision: one thing. */
const AT_ONCE = 2;
/** Everyday work leaves this much for an attack on the town. */
const KEPT = 2;
/** The part of a minute's actions it can save up for a busy moment. */
const SAVED = 0.2;

/** Tiles between two buildings that are on one screen. */
const SCREEN = 25;

/** What it does with its hands. The names are saved. */
export type JobId =
  | 'villagers'
  | 'houses'
  | 'age'
  | 'wonder'
  | 'town'
  | 'sites'
  | 'work'
  | 'settlers'
  | 'boats'
  | 'market'
  | 'research'
  | 'train'
  | 'aid'
  | 'army'
  | 'fleet'
  | 'relics'
  | 'ferries';

/** The hands during one decision. */
export interface Hands {
  used: number;
  /** The building it clicked. Another click in the same moment has to be on that screen. */
  at: Point | null;
  job: JobId;
  /** The job that had to wait last time and goes first now. */
  waited: JobId | null;
  /** The jobs that have to wait now. */
  missed: Set<JobId>;
  urgent: boolean;
}

const mostSaved = (D: DifficultyDef): number => Math.max(KEPT + AT_ONCE, D.apm * SAVED);

/** Rests the hands since the last decision. Over any minute they never do more than `apm`: what is saved up counts too. */
export function rest(world: World, ai: Mind, D: DifficultyDef): Hands {
  const most = mostSaved(D);
  const was: HandsState = ai.hands ?? { left: most, t: world.tick };
  const more = (((world.tick - was.t) * DT) / 60) * (D.apm - most);
  ai.hands = { left: Math.min(most, was.left + more), t: world.tick };
  const waited = (was.next as JobId | undefined) ?? null;
  return { used: 0, at: null, job: 'army', waited, missed: new Set(), urgent: false };
}

/** Whether it has hands for this now. If not, the job waits for its turn. */
export function free(t: Turn, n: number): boolean {
  const { hands: h } = t;
  const left = t.ai.hands?.left ?? 0;
  const ok = h.used + n <= AT_ONCE && left - (h.urgent ? 0 : KEPT) >= n;
  // who has just had its turn lets the others go first
  if (!ok && !(h.job === h.waited && h.used)) {
    h.missed.add(h.job);
  }
  return ok;
}

/** Takes the actions for an order. Without hands for it the answer is no, and the order must not be given. */
export function act(t: Turn, n: number): boolean {
  const state = t.ai.hands;
  if (!state || !free(t, n)) {
    return false;
  }
  state.left -= n;
  t.hands.used += n;
  return true;
}

/** Takes the action for a click on a building's queue. */
export function click(t: Turn, b: Point): boolean {
  const { hands: h } = t;
  if (h.at && hypot(b.x - h.at.x, b.z - h.at.z) > SCREEN) {
    h.missed.add(h.job);
    return false;
  }
  if (!act(t, CLICK)) {
    return false;
  }
  h.at = { x: b.x, z: b.z };
  return true;
}

/** Work that is only looked at every k-th time. Who had to wait does not wait for that again. */
export const due = (t: Turn, k: number): boolean =>
  t.ai.n % k === 0 || t.hands.job === t.hands.waited;

/** Does the jobs in order: an emergency first, then the one that had to wait, then the others. */
export function doJobs(t: Turn, jobs: readonly (readonly [JobId, (t: Turn) => void])[]): void {
  const h = t.hands;
  // an ally who called does not wait for everyday work either
  const urgent = (id: JobId) => id === 'aid' || (!!t.threat && id === 'army');
  const first = (id: JobId) => (urgent(id) ? 0 : id === h.waited ? 1 : 2);
  for (const [id, job] of [...jobs].sort((a, b) => first(a[0]) - first(b[0]))) {
    h.job = id;
    h.urgent = urgent(id);
    job(t);
  }
  if (h.missed.size && t.ai.hands) {
    // the turn goes round, so that no job waits for ever behind the busy ones
    const ids = jobs.map(([id]) => id);
    const from = h.waited ? ids.indexOf(h.waited) : 0;
    t.ai.hands.next = [...ids.slice(from), ...ids.slice(0, from)].find((id) => h.missed.has(id));
  }
}
