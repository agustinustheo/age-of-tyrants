// Counts battles: when one starts, how it ends, and how smooth it ran.
import type { BattleConfig, DifficultyId, World } from '@tyrants/sim';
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
    mode: !me ? 'watch' : friends ? 'friends' : 'solo',
    map: cfg.map,
    size: cfg.size,
    faction: me ? cfg.players[me - 1].faction : 'none',
    players: cfg.players.length,
    people: cfg.players.length - ais.length,
    difficulty: levels[Math.max(...ais)] ?? 'none',
    start: cfg.start ?? 'standard',
  };
}

export function battleBegan(g: Game, cfg: BattleConfig, saved: World | null, ms: number): void {
  if (!g.w) {
    return;
  }
  battleLeft(); // a saved battle can take the place of the running one
  const facts = factsOf(cfg, g.me, !!g.net);
  const seconds_to_open = Math.round(ms / 100) / 10;
  open = { w: g.w, facts };
  frames.clear();
  if (g.show) {
    const limit = Math.round(g.show.limit / 60);
    const minutes_in = minutes(g.w.time);
    telemetry.track('watch_started', { ...facts, seconds_to_open, minutes_in, limit });
  } else if (saved) {
    telemetry.track('battle_loaded', {
      ...facts,
      seconds_to_open,
      minutes_in: minutes(saved.time),
    });
  } else {
    telemetry.track('battle_started', { ...facts, seconds_to_open });
  }
}

/** The player saved by hand. */
export function battleSaved(): void {
  if (open && open.facts.mode !== 'watch') {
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
  const { facts, w } = open;
  const pace = { minutes: minutes(w.time), ...frames.summary() };
  const sat = minutes(frames.total / 1000);
  if (facts.mode === 'watch') {
    const end = result === 'left' ? result : 'over';
    telemetry.track('watch_finished', {
      ...facts,
      ...pace,
      result: end,
      why,
      minutes_watched: sat,
    });
  } else {
    telemetry.track('battle_finished', { ...facts, ...pace, result, why, minutes_played: sat });
  }
  open = null;
}
