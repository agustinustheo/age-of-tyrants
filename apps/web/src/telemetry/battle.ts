// Counts battles: when one starts, how it ends, and how smooth it ran.
import type { BattleConfig, DifficultyId, SavedWorld, World } from '@tyrants/sim';
import { DIFFICULTY } from '@tyrants/sim';
import type { BattleFacts } from '@tyrants/telemetry';
import type { Game } from '../game/game.ts';
import type { Result } from '../game/place.ts';
import { Frames } from './frames.ts';
import { telemetry } from './telemetry.ts';

export const frames = new Frames();
/** The battle that has not been reported as over. */
let open: { w: World; facts: BattleFacts } | null = null;

const minutes = (seconds: number): number => Math.round(seconds / 6) / 10;

function factsOf(cfg: BattleConfig, me: number, friends: boolean): BattleFacts {
  const levels = Object.keys(DIFFICULTY) as DifficultyId[];
  const ais = cfg.players.flatMap((p) => (p.ai ? [levels.indexOf(p.ai as DifficultyId)] : []));
  return {
    mode: friends ? 'friends' : 'solo',
    map: cfg.map,
    size: cfg.size,
    faction: cfg.players[me - 1].faction,
    players: cfg.players.length,
    people: cfg.players.length - ais.length,
    difficulty: levels[Math.max(...ais)] ?? 'none',
    start: cfg.start ?? 'standard',
  };
}

export function battleBegan(g: Game, cfg: BattleConfig, load: SavedWorld | null, ms: number): void {
  if (!g.w) {
    return;
  }
  const facts = factsOf(cfg, g.me, !!g.net);
  const seconds_to_open = Math.round(ms / 100) / 10;
  open = { w: g.w, facts };
  frames.clear();
  if (load) {
    telemetry.track('battle_loaded', { ...facts, seconds_to_open, minutes_in: minutes(load.time) });
  } else {
    telemetry.track('battle_started', { ...facts, seconds_to_open });
  }
}

export function battleSaved(ok: boolean, quiet: boolean): void {
  if (!ok) {
    telemetry.report(new Error('The browser did not keep the battle'), {
      where: 'saving',
      level: 'warning',
    });
  } else if (!quiet && open) {
    telemetry.track('battle_saved', { ...open.facts, minutes_in: minutes(open.w.time) });
  }
}

export function battleEnded({ won, why }: Result): void {
  over(won ? 'won' : 'lost', why ?? 'conquest');
}

/** The player leaves the battle or closes the page. Nothing is counted twice. */
export function battleLeft(): void {
  over('left', 'left');
}

function over(result: 'won' | 'lost' | 'left', why: string): void {
  if (!open) {
    return;
  }
  telemetry.track('battle_finished', {
    ...open.facts,
    result,
    why,
    minutes: minutes(open.w.time),
    minutes_played: minutes(frames.total / 1000),
    ...frames.summary(),
  });
  open = null;
}
