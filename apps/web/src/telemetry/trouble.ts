// When a battle throws an error: reports it, saves what can be saved, and lets the player choose what to do.
import type { Game } from '../game/game.ts';
import { openBattle } from '../saves/saves.ts';
import { autosave, saveNow } from '../saves/saving.ts';
import { telemetry } from './telemetry.ts';

/** Ticks a rescued battle has to run before it is saved. */
const TRIAL = 40;
/** Milliseconds in which an error counts as the same trouble as before. */
const AGAIN = 60_000;

export interface Trouble {
  /** The id of the report, when one was sent. */
  id: string | null;
  /** What became of the battle. A match between friends is not saved. */
  kept: 'saving' | 'saved' | 'older save' | 'nothing' | 'friends';
  /** It has just happened before. */
  again: boolean;
  /** When the player saw it. */
  t: number;
}
/** The last one. The dialogs read it. */
export let trouble: Trouble | null = null;
/** Called when it is known what became of the battle. */
let onKept: () => void = () => {};
export const whenKept = (f: () => void): void => {
  onKept = f;
};

/** Does the work of a battle. An error stops this one time, not the game. */
export function guard(g: Game, where: string, work: () => void): void {
  try {
    work();
    if (!g.held) {
      g.broken = false; // it runs again
    }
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
  trouble = { id: id ?? trouble?.id ?? null, kept: g.net ? 'friends' : 'saving', again, t };
  rescue(g, trouble);
  telemetry.track('error_shown', { where });
  g.shut();
  g.openDialog('trouble');
}

/**
 * Saves the running battle if it still works. A battle that is broken itself would fail again after loading, so it is
 * tried out first, and not saved when it fails.
 */
function rescue(g: Game, now: Trouble): void {
  if (g.net) {
    return;
  }
  g.broken = !runs(g);
  // the first save goes beside the older ones, and when it happens again, that one is brought up to date
  const saving = g.broken ? Promise.resolve(false) : (now.again ? autosave : saveNow)(g);
  void saving.then((ok) => {
    const older = g.saves.list.some((s) => s.battle === g.battleId && !s.fault);
    now.kept = ok ? 'saved' : older ? 'older save' : 'nothing';
    if (now === trouble) {
      onKept();
    }
  });
}

function runs(g: Game): boolean {
  try {
    const { world } = openBattle(JSON.stringify(g.w?.save()));
    for (let i = 0; i < TRIAL; i++) {
      world.step();
    }
    return true;
  } catch {
    return false;
  }
}

export function goOn(g: Game): void {
  if (trouble) {
    trouble.t = performance.now();
  }
  g.shut();
}
