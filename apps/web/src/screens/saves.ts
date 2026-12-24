// The saved battles, as a screen of their own and as a dialog during a battle, and the dialogs around saving.
import type { Game } from '../game/game.ts';
import { $, esc, find } from '../page/dom.ts';
import { theme } from '../page/theme.ts';
import type { SaveInfo } from '../saves/record.ts';
import { ageName, describe, freshName, placeName } from '../saves/record.ts';
import { LONGEST_NAME } from '../saves/saves.ts';
import { whyNotSaved } from '../saves/saving.ts';
import { dayAndTime, KEEPING, playTime, sides, titleOf, TROUBLE } from '../saves/words.ts';
import { btn } from './parts.ts';

/** What a button in the list does. It names this in data-save, and the battle in data-id. */
export type SaveAction = 'load' | 'rename' | 'file' | 'delete' | 'sure' | 'cancel' | 'bring';

interface State {
  /** The battle that is being renamed, or that waits for a second press to be deleted. */
  asks: { id: string; what: 'rename' | 'delete' } | null;
  /** What has just happened. */
  note: string;
  bad: boolean;
}
let state: State = { asks: null, note: '', bad: false };

export function drawSaves(g: Game): void {
  state = { asks: null, note: '', bad: false };
  theme(g.options.faction);
  $('#menu').innerHTML =
    `<div class="saves-screen"><h2>Saved battles ${btn('title', 'Back')}</h2><div class="saves">${content(g)}</div></div>`;
}

export function savesDialog(g: Game): string {
  state = { asks: null, note: '', bad: false };
  const back = g.ended ? 'Back' : 'Back to battle';
  return `<h2>Saved battles</h2><div class="saves">${content(g)}</div><div class="row foot">${btn('shut', back)}</div>`;
}

/** Changes what the list asks or says, and draws it again. `focus` is the control to go to. */
export function showSaves(g: Game, change: Partial<State> = {}, focus = ''): void {
  state = { ...state, ...change };
  const box = find('.saves');
  if (!box || (!('asks' in change) && state.asks)) {
    return; // nothing is drawn under a name the player is typing
  }
  const was = document.activeElement;
  const kept =
    was instanceof HTMLElement && box.contains(was) && was.dataset.save
      ? `[data-save=${was.dataset.save}][data-id="${was.dataset.id ?? ''}"]`
      : '';
  box.innerHTML = content(g);
  const to = (focus && find(focus, box)) || (kept && find(kept, box));
  if (to) {
    to.focus();
    if (to instanceof HTMLInputElement) {
      to.select();
    }
  }
}

function content(g: Game): string {
  const { saves } = g;
  const waiting =
    saves.waiting && !state.note
      ? `An older saved battle is still waiting to be moved here. ${TROUBLE[saves.waiting]}`
      : '';
  const says = state.note || waiting || KEEPING[saves.keeping];
  const bad = state.note ? state.bad : true;
  const list = saves.list.length
    ? `<ul>${saves.list.map(row).join('')}</ul>`
    : `<p>${saves.ready ? 'No saved battles yet. During a battle, open the game menu and choose “Save game”.' : 'Looking for your saved battles…'}</p>`;
  return `${says ? `<p class="${bad ? 'flag' : 'said'}" role="${bad ? 'alert' : 'status'}">${esc(says)}</p>` : ''}${list}<div class="row">${button('bring', '', 'Open a battle from a file')}</div>`;
}

const button = (what: SaveAction, id: string, text: string, look = ''): string =>
  `<button type="button" class="btn small ${look}" data-save="${what}" data-id="${esc(id)}">${text}</button>`;

function row(s: SaveInfo, _: number, all: readonly SaveInfo[]): string {
  const { about: a, id } = s;
  const asks = state.asks?.id === id ? state.asks.what : null;
  const title = titleOf(s);
  const lines = a
    ? `<p>${esc(title.startsWith(placeName(a)) ? ageName(a) : `${placeName(a)}, ${ageName(a)}`)}</p><small>${esc(sides(a))}</small><small>Played ${playTime(a.time)}, saved ${esc(dayAndTime(s.when))}</small>`
    : `<small>Found ${esc(dayAndTime(s.when))}</small>`;
  const wrong =
    s.fault === 'damaged'
      ? '<p class="bad">Damaged. It cannot be opened.</p>'
      : s.fault === 'newer'
        ? '<p class="bad">Made by a newer version of the game.</p>'
        : '';
  const head =
    asks === 'rename'
      ? `<form data-id="${esc(id)}"><input name="name" maxlength="${LONGEST_NAME}" aria-label="Name of the saved battle" value="${esc(s.kind === 'auto' ? freshName(a, all) : s.name)}" placeholder="Name" autocomplete="off"><button class="btn small go">Save name</button>${button('cancel', id, 'Cancel')}</form>${s.kind === 'auto' ? '<small>With a name, this battle is kept until you delete it.</small>' : ''}`
      : `<b>${esc(title)}</b>`;
  const buttons =
    asks === 'delete'
      ? `<span>Delete this battle for good?</span>${button('sure', id, 'Delete', 'go')}${button('cancel', id, 'Keep it')}`
      : (s.fault === 'damaged' ? '' : button('load', id, 'Load', 'go')) +
        button('rename', id, s.kind === 'auto' ? 'Keep' : 'Rename') +
        button('file', id, 'Save to a file') +
        button('delete', id, 'Delete');
  return `<li data-row="${esc(id)}">${s.picture ? `<img alt="" src="${esc(s.picture)}">` : '<div class="none"></div>'}<div class="what">${head}${lines}${wrong}</div>${asks === 'rename' ? '' : `<div class="does">${buttons}</div>`}</li>`;
}

// ---- the dialogs around saving
/** Asks for a name. The one in the field is good enough to just press Enter. */
export function saveDialog(g: Game): string {
  const name = g.w ? freshName(describe(g.w, g.me), g.saves.list) : '';
  const lost = KEEPING[g.saves.keeping];
  return `<h2>Save game</h2><form id="saveas" class="col"><label class="name">Name <input name="name" maxlength="${LONGEST_NAME}" value="${esc(name)}" autocomplete="off"></label>${lost ? `<p class="hint">${lost}</p>` : ''}<p class="bad" role="alert" hidden></p><button class="btn go">Save</button>${btn('tofile', 'Save to a file')}${btn('shut', 'Cancel')}</form>`;
}

/** The running battle could not be saved, and the player is about to leave it. */
export const unsavedDialog = (): string =>
  `<h2>Not saved</h2><p class="wide">Your battle could not be saved. ${esc(whyNotSaved())}</p><p class="wide">If you leave now, it is lost.</p><div class="row foot">${btn('shut', 'Back to battle', 'go')}${btn('tofile', 'Save to a file')}${btn('leave', 'Leave without saving')}</div>`;
