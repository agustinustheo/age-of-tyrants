// Starting a battle against computers: a new one from the choices, or the saved one.
import { writeOptions } from '../page/storage.ts';
import type { Opened } from '../saves/saves.ts';
import { KEEPING } from '../saves/words.ts';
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
  sayWhatIsKept(g);
}

export function startSaved(g: Game, { info, world, cam }: Opened): void {
  g.me = 1;
  g.net = null;
  g.begin(world.cfg, world, info.battle);
  // where the player looked last. Without a place, or with one they have never seen, it opens on their town
  const [x, z] = Array.isArray(cam) ? cam.map(Number) : [];
  if (world.players[g.me].exp[(z | 0) * world.N + (x | 0)] && x >= 0 && x < world.N) {
    g.v?.center(x, z);
  }
  sayWhatIsKept(g);
}

/** Once a visit is enough. */
let said = false;
function sayWhatIsKept(g: Game): void {
  const text = KEEPING[g.saves.keeping];
  if (text && !said) {
    said = true;
    g.ui?.log(text, true);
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
