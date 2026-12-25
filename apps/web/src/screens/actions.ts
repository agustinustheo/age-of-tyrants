// What the buttons of the menus and dialogs do. A button names its action in data-a.
import { play } from '../audio/play.ts';
import { copyReport, downloadReport, openReport, sendReport } from '../dialogs/report.ts';
import type { Game } from '../game/game.ts';
import { startNew, startWatching, tryStart, watchAgain } from '../game/start.ts';
import { $, find } from '../page/dom.ts';
import { newSeed } from '../page/storage.ts';
import { troubleOf } from '../saves/record.ts';
import { leaveAnyway, leaveBattle, loadBattle, saveToFile } from '../saves/saving.ts';
import { TROUBLE } from '../saves/words.ts';
import { savesFailed } from '../telemetry/saves.ts';
import { goOn } from '../telemetry/trouble.ts';
import { drawSetup } from './setup.ts';
import { titleAlert } from './title.ts';

const ACTIONS = {
  setup: (g) => newSetup(g, false),
  /** The same, after a battle. */
  again: (g) => newSetup(g, false),
  /** The same, after a battle that was watched. */
  watchSetup: (g) => newSetup(g, true),
  /** On the setup screen: play a battle, or watch one. */
  toPlay: (g) => choosePart(g, false),
  toWatch: (g) => choosePart(g, true),
  watchGo: (g) => {
    wait('watchGo', 'Drawing the armies…', () => tryStart(g, () => startWatching(g)));
  },
  watchAgain: (g) => {
    const b = $<HTMLButtonElement>('#modal [data-a=watchAgain]');
    b.textContent = 'Drawing the armies…';
    b.disabled = true;
    setTimeout(() => tryStart(g, () => watchAgain(g)), 40);
  },
  title: (g) => g.go({ at: 'title' }),
  help: (g) => g.openDialog('help'),
  models: () => {
    location.href = 'models.html';
  },
  go: (g) => {
    wait('go', 'Drawing the armies…', () => tryStart(g, () => startNew(g)));
  },
  load: (g) => {
    const s = g.saves.latest;
    if (s) {
      $('#latest b').textContent = 'Loading…';
      setTimeout(() => {
        loadBattle(g, s.id).catch((e: unknown) => {
          savesFailed(e);
          g.go({ at: 'title' });
          titleAlert(TROUBLE[troubleOf(e)]);
        });
      }, 40);
    }
  },
  /** All of them: a screen of their own, or a dialog during a battle. */
  saves: (g) => {
    if (g.w) {
      g.swapDialog('saves');
    } else {
      g.go({ at: 'saves' });
    }
    g.saves.refresh().catch(savesFailed);
  },
  shut: (g) => g.shut(),
  save: (g) => g.swapDialog('save'),
  tofile: (g) => saveToFile(g, find<HTMLInputElement>('#saveas [name=name]')?.value.trim()),
  quit: (g) => {
    const b = find<HTMLButtonElement>('#modal [data-a=quit]');
    if (b) {
      b.disabled = true;
    }
    void leaveBattle(g, () => g.quit());
  },
  leave: (g) => leaveAnyway(g),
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

function newSetup(g: Game, watch: boolean): void {
  g.toWatch = watch;
  g.options.seed = newSeed();
  g.go({ at: 'setup' });
}

function choosePart(g: Game, watch: boolean): void {
  g.toWatch = watch;
  drawSetup(g);
  $(`#menu [data-a=${watch ? 'toWatch' : 'toPlay'}]`).focus();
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
