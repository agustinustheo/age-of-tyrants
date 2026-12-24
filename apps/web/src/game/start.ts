// Starting a battle against computers: a new one from the choices, or the saved one.
import type { StoredBattle } from '../page/storage.ts';
import { writeOptions } from '../page/storage.ts';
import { titleAlert } from '../screens/title.ts';
import { telemetry } from '../telemetry/telemetry.ts';
import type { Game } from './game.ts';
import { newBattle } from './new-battle.ts';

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
    const noGl = !g.v;
    telemetry.report(e, { where: noGl ? '3D graphics' : 'opening a battle' });
    telemetry.track('error_shown', { where: noGl ? '3D graphics' : 'opening a battle' });
    g.go({ at: 'title' });
    titleAlert(
      noGl
        ? 'This browser could not start 3D graphics. Turn on hardware acceleration, or try another browser.'
        : 'That battle could not be opened. Start a new one.',
    );
  }
}
