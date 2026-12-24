// When a battle throws an error: reports it, saves what can be saved, and lets the player choose what to do.
import { World } from '@tyrants/sim';
import type { Game } from '../game/game.ts';
import { readBattle } from '../page/storage.ts';
import { telemetry } from './telemetry.ts';

/** Ticks a rescued battle has to run before it is saved over the last one. */
const TRIAL = 40;
/** Milliseconds in which an error counts as the same trouble as before. */
const AGAIN = 60_000;

export interface Trouble {
  /** The id of the report, when one was sent. */
  id: string | null;
  /** What became of the battle. A match between friends is not saved. */
  kept: 'saved' | 'older save' | 'nothing' | 'friends';
  /** It has just happened before. */
  again: boolean;
  /** When the player saw it. */
  t: number;
}
/** The last one. The dialogs read it. */
export let trouble: Trouble | null = null;

/** Does the work of a battle. An error stops this one time, not the game. */
export function guard(g: Game, where: string, work: () => void): void {
  try {
    work();
  } catch (e) {
    stumble(g, e, where);
  }
}

function stumble(g: Game, e: unknown, where: string): void {
  const id = telemetry.report(e, { where });
  // at the end of a battle, or while the player reads or writes about it, the boxes stay
  if (!g.w || g.ended || g.dialog === 'trouble' || g.dialog === 'report') {
    return;
  }
  const t = performance.now();
  const again = !!trouble && t - trouble.t < AGAIN;
  trouble = { id: id ?? trouble?.id ?? null, kept: rescue(g), again, t };
  telemetry.track('error_shown', { where });
  g.shut();
  g.openDialog('trouble');
}

/**
 * Saves the running battle if it still works. A battle that is broken itself would fail again after loading, so it is
 * tried out first and does not take the place of the last good save.
 */
function rescue(g: Game): Trouble['kept'] {
  if (g.net || !g.w) {
    return 'friends';
  }
  try {
    const s = JSON.parse(JSON.stringify(g.w.save()));
    const trial = new World(s.cfg, s);
    for (let i = 0; i < TRIAL; i++) {
      trial.step();
    }
    g.broken = false;
    if (g.save(true)) {
      return 'saved';
    }
  } catch {
    g.broken = true;
  }
  return readBattle() ? 'older save' : 'nothing';
}

export function goOn(g: Game): void {
  g.broken = false;
  if (trouble) {
    trouble.t = performance.now();
  }
  g.shut();
}
