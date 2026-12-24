// What the buttons of the menus and dialogs do. A button names its action in data-a.
import { play } from '../audio/play.ts';
import { copyReport, downloadReport, openReport, sendReport } from '../dialogs/report.ts';
import type { Game } from '../game/game.ts';
import { startNew, startSaved, tryStart } from '../game/start.ts';
import { $ } from '../page/dom.ts';
import { newSeed, readBattle } from '../page/storage.ts';
import { goOn } from '../telemetry/trouble.ts';

const ACTIONS = {
  setup: newSetup,
  /** The same, after a battle. */
  again: newSetup,
  title: (g) => g.go({ at: 'title' }),
  help: (g) => g.openDialog('help'),
  models: () => {
    location.href = 'models.html';
  },
  go: (g) => {
    wait('go', 'Drawing the armies…', () => tryStart(g, () => startNew(g)));
  },
  load: (g) => {
    const s = readBattle();
    if (s) {
      wait('load', 'Loading…', () => tryStart(g, () => startSaved(g, s)));
    }
  },
  shut: (g) => g.shut(),
  save: (g) => {
    g.shut();
    g.save();
  },
  quit: (g) => g.quit(),
  /** Back to the room after a battle between friends. */
  room: (g) => g.friends.again(),
  resign: (g) => {
    g.shut();
    g.net?.order(['resign']);
  },
  watch: (g) => g.watch(),
  report: openReport,
  sendReport,
  copyReport,
  downloadReport,
  /** Plays on after an error. */
  goOn,
} satisfies Record<string, (g: Game) => void>;
export type Action = keyof typeof ACTIONS;

function newSetup(g: Game): void {
  g.options.seed = newSeed();
  g.go({ at: 'setup' });
}

/** The button says what goes on, and the page gets a moment to show it before the work begins. */
function wait(id: Action, text: string, then: () => void): void {
  $(`#menu [data-a=${id}]`).textContent = text;
  setTimeout(then, 40);
}

export function act(g: Game, name: string | undefined): void {
  play('click');
  if (name && name in ACTIONS) {
    ACTIONS[name as Action](g);
  }
}
