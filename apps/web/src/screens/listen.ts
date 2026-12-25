// Clicks and choices in the menus and dialogs. What belongs to playing with friends is in online/listen.ts.
import type { FactionId } from '@tyrants/sim';
import { wake } from '../audio/wake.ts';
import { changeSetting } from '../dialogs/menu.ts';
import { explain } from '../dialogs/tree.ts';
import { chooseLine, pointAtChart } from '../dialogs/watch-end.ts';
import type { Game } from '../game/game.ts';
import { $, under } from '../page/dom.ts';
import { act } from './actions.ts';
import { chooseFaction, chooseOption } from './setup.ts';

export function listenToMenus(g: Game): void {
  const menu = $('#menu');
  menu.addEventListener('click', (e) => {
    wake();
    const faction = under(e, '[data-f]');
    const action = under(e, '[data-a]');
    if (faction) {
      chooseFaction(g, faction.dataset.f as FactionId);
    } else if (action) {
      act(g, action.dataset.a);
    }
  });
  menu.addEventListener('change', (e) => {
    if (e.target instanceof HTMLSelectElement && e.target.dataset.o) {
      chooseOption(g, e.target.dataset.o, e.target.value, e.target.dataset.seat);
    }
  });

  const modal = $('#modal');
  modal.addEventListener('click', (e) => {
    const action = under(e, '[data-a]');
    const line = under(e, '[data-line]');
    if (action) {
      act(g, action.dataset.a);
    } else if (line) {
      chooseLine(g, line.dataset.line);
    } else if (e.target === modal) {
      g.shut();
    }
  });
  modal.addEventListener('input', (e) => changeSetting(g, e.target));
  modal.addEventListener('pointermove', (e) => pointAtChart(g, e));
  modal.addEventListener('pointerdown', (e) => pointAtChart(g, e));
  modal.addEventListener('pointerover', (e) => explain(under(e, '.tt [data-tip]')));
}
