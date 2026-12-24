// Starting a battle against computers: a new one from the choices, or the saved one.
import type { BattleConfig, FactionId } from '@tyrants/sim';
import { FACTIONS, LEADERS, MAP_SIZE, opponents, PLAYER_COLORS } from '@tyrants/sim';
import type { Options, StoredBattle } from '../page/storage.ts';
import { writeOptions } from '../page/storage.ts';
import { titleAlert } from '../screens/title.ts';
import type { Game } from './game.ts';

export function newBattle(o: Options): BattleConfig {
  const foes = (Object.keys(FACTIONS) as FactionId[])
    .filter((f) => f !== o.faction)
    .sort(() => Math.random() - 0.5)
    .slice(0, o.foes);
  const used = new Set<string>();
  const color = (f: FactionId): string => {
    let c = FACTIONS[f].color;
    if (used.has(c)) {
      c = PLAYER_COLORS.find((q) => !used.has(q)) ?? c;
    }
    used.add(c);
    return c;
  };
  /** Side of opponent i. The player is on side 1. */
  const team = (i: number): number => {
    if (o.teams === 'ally' && o.foes > 1) {
      return i === 0 ? 1 : 2;
    }
    return o.teams === 'one' ? 2 : i + 2;
  };
  return {
    map: o.map,
    size: MAP_SIZE[opponents(o.foes)],
    seed: o.seed,
    players: [
      { name: 'You', faction: o.faction, color: color(o.faction), team: 1, ai: null },
      ...foes.map((f, i) => ({
        name: LEADERS[f],
        faction: f,
        color: color(f),
        team: team(i),
        ai: o.diff,
      })),
    ],
    start: o.start,
    speed: o.speed,
    popCap: 150,
  };
}

export function startNew(g: Game): void {
  const cfg = newBattle(g.options);
  writeOptions(g.options);
  g.me = 1;
  g.net = null;
  g.begin(cfg);
}

export function startSaved(g: Game, s: StoredBattle): void {
  g.me = 1;
  g.net = null;
  g.begin(s.cfg, s);
  if (s.cam) {
    g.v?.center(...s.cam);
  }
}

/** A battle that cannot start says why and returns to the title, instead of leaving a dead button. */
export function tryStart(g: Game, start: () => void): void {
  try {
    start();
  } catch (e) {
    console.error(e);
    const noGl = !g.v;
    g.go({ at: 'title' });
    titleAlert(
      noGl
        ? 'This browser could not start 3D graphics. Turn on hardware acceleration, or try another browser.'
        : 'That battle could not be opened. Start a new one.',
    );
  }
}
