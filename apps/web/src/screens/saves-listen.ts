// Clicks, names and files in the list of saved battles.
import { play } from '../audio/play.ts';
import type { Game } from '../game/game.ts';
import { $, find, under } from '../page/dom.ts';
import { chooseFile, download, fileName, fileText, readFile } from '../saves/file.ts';
import { troubleOf } from '../saves/record.ts';
import { loadBattle, saveAs } from '../saves/saving.ts';
import { titleOf, TROUBLE } from '../saves/words.ts';
import { savesFailed } from '../telemetry/saves.ts';
import type { SaveAction } from './saves.ts';
import { showSaves } from './saves.ts';
import { showLatest } from './title.ts';

/** The control of this battle that does this. */
const at = (what: SaveAction, id: string): string => `[data-save=${what}][data-id="${id}"]`;

const ACTIONS: Record<SaveAction, (g: Game, id: string) => unknown> = {
  load: async (g, id) => {
    for (const b of document.querySelectorAll<HTMLButtonElement>('.saves button')) {
      b.disabled = true;
    }
    $(`.saves ${at('load', id)}`).textContent = 'Loading…';
    await new Promise((done) => setTimeout(done, 40)); // so that the page shows it
    await loadBattle(g, id);
  },
  rename: (g, id) => showSaves(g, { asks: { id, what: 'rename' }, note: '' }, 'li form input'),
  delete: (g, id) => showSaves(g, { asks: { id, what: 'delete' }, note: '' }, at('cancel', id)),
  cancel: (g, id) => {
    const back = find('.saves li form') ? 'rename' : 'delete';
    showSaves(g, { asks: null }, at(back, id));
  },
  sure: async (g, id) => {
    const list = g.saves.list.map((s) => s.id);
    const next = list[list.indexOf(id) + 1] ?? list.at(-2) ?? '';
    await g.saves.remove(id);
    const focus = next ? `[data-row="${next}"] button` : at('bring', '');
    showSaves(g, { asks: null, note: 'Deleted.', bad: false }, focus);
  },
  file: async (g, id) => {
    const info = g.saves.list.find((s) => s.id === id);
    if (info) {
      download(fileName(titleOf(info)), fileText(info, await g.saves.text(id)));
    }
  },
  bring: async (g) => {
    const { text, name, when } = readFile(await chooseFile());
    const info = await g.saves.bring(text, name, when);
    showSaves(g, { asks: null, note: `Added “${info.name}”.`, bad: false }, at('load', info.id));
  },
};

/** Whatever goes wrong is said above the list, and the list stays as it is. */
async function act(g: Game, what: SaveAction, id: string): Promise<void> {
  play('click');
  try {
    await ACTIONS[what](g, id);
  } catch (e) {
    savesFailed(e);
    showSaves(g, { asks: null, note: TROUBLE[troubleOf(e)], bad: true });
    find('.saves [role=alert]')?.scrollIntoView({ block: 'nearest' });
  }
}

export function listenToSaves(g: Game): void {
  g.saves.onChange = () => {
    showLatest(g);
    showSaves(g);
  };
  for (const box of [$('#menu'), $('#modal')]) {
    box.addEventListener('click', (e) => {
      const b = under(e, 'button[data-save]');
      if (b) {
        void act(g, b.dataset.save as SaveAction, b.dataset.id ?? '');
      }
    });
    // caught on the way down, before the screens for playing with friends take it for a room code
    const submit = (e: Event) => {
      const form = e.target as HTMLFormElement;
      const list = !!form.closest('.saves');
      if (!list && form.id !== 'saveas') {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const name = find<HTMLInputElement>('[name=name]', form)?.value ?? '';
      void (list ? rename(g, form.dataset.id ?? '', name) : save(g, form, name));
    };
    box.addEventListener('submit', submit, { capture: true });
    box.addEventListener('keydown', (e) => {
      const asks = under(e, '.saves li')?.querySelector<HTMLElement>('[data-save=cancel]');
      if (e.key === 'Escape' && asks) {
        e.stopPropagation(); // takes back the question, not the whole dialog
        asks.click();
      }
    });
  }
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && g.place.at === 'saves' && !g.dialog) {
      g.go({ at: 'title' });
    }
  });
}

async function rename(g: Game, id: string, name: string): Promise<void> {
  play('click');
  try {
    await g.saves.rename(id, name);
    showSaves(g, { asks: null }, at('rename', id));
  } catch (e) {
    savesFailed(e);
    showSaves(g, { asks: null, note: TROUBLE[troubleOf(e)], bad: true });
  }
}

/** Saves under the name in the dialog. The dialog stays open when it does not work. */
async function save(g: Game, form: HTMLFormElement, name: string): Promise<void> {
  play('click');
  const button = $<HTMLButtonElement>('button.go', form);
  button.disabled = true;
  try {
    const info = await saveAs(g, name);
    if (g.dialog === 'save') {
      g.shut();
    }
    if (info) {
      g.ui?.log(`Saved as “${info.name}”.`);
    }
  } catch (e) {
    savesFailed(e);
    const says = $('[role=alert]', form);
    says.hidden = false;
    says.textContent = TROUBLE[troubleOf(e)];
    button.disabled = false;
  }
}
