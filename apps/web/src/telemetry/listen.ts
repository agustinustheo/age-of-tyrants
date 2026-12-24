// The key for a bug report, and what is typed and chosen in its box.
import { changeReport, openReport } from '../dialogs/report.ts';
import type { Game } from '../game/game.ts';
import { $ } from '../page/dom.ts';

export function listenToReports(g: Game): void {
  addEventListener('keydown', (e) => {
    if (e.code === 'F8') {
      e.preventDefault();
      if (!e.repeat && g.dialog !== 'report') {
        openReport(g);
      }
    }
  });
  $('#modal').addEventListener('input', (e) => changeReport(e.target));
}
