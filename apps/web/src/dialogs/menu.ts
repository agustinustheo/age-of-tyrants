// The game menu: saving, leaving and settings.
import type { Speed } from '@tyrants/net';
import { SPEEDS } from '@tyrants/net';
import { setVolume, volume } from '../audio/mixer.ts';
import type { Game } from '../game/game.ts';
import { setPace } from '../game/orders.ts';
import { reverseWheel, wheelReversed } from '../input/wheel.ts';
import type { Volume } from '../page/storage.ts';
import { btn } from '../screens/parts.ts';
import { sharingChoice } from './report.ts';

export function menuDialog(g: Game): string {
  const guest = g.net && !g.net.host;
  return `<h2>Game menu</h2><div class="col">${btn('shut', 'Back to battle', 'go')}${leaving(g)}<label${guest || g.show ? ' hidden' : ''}>Speed <select data-s="1">${SPEEDS.map((p) => `<option value="${p}"${p === g.speed ? ' selected' : ''}>${p}×</option>`).join('')}</select></label>${slider('fx', 'Effects')}${slider('music', 'Music')}<label>Scrolling up <select data-w="1"><option value="">Zooms in</option><option value="1"${wheelReversed() ? ' selected' : ''}>Zooms out</option></select></label>${btn('report', 'Report a bug')}${sharingChoice()}</div>`;
}

function leaving(g: Game): string {
  if (g.net?.watches) {
    return btn('quit', 'Stop watching');
  }
  if (g.net) {
    return g.ended
      ? btn('quit', 'Leave the battle')
      : `${btn('resign', 'Resign')}${btn('quit', 'Leave the battle')}<p class="hint">If you leave, a computer minds your town until you return. The battle goes on while this menu is open.</p>`;
  }
  return g.ended
    ? btn('quit', 'Main menu')
    : btn('save', 'Save game') + btn('saves', 'Saved battles') + btn('quit', 'Save and leave');
}

const slider = (k: keyof Volume, name: string): string =>
  `<label>${name}<input type="range" min="0" max="1" step=".05" value="${volume[k]}" data-v="${k}"></label>`;

/** A setting in the menu has been moved. */
export function changeSetting(g: Game, el: EventTarget | null): void {
  if (!(el instanceof HTMLSelectElement || el instanceof HTMLInputElement)) {
    return;
  }
  if (el.dataset.w) {
    reverseWheel(!!el.value);
  }
  if (el.dataset.v) {
    setVolume(el.dataset.v as keyof Volume, Number(el.value));
  }
  if (el.dataset.s) {
    setPace(g, Number(el.value) as Speed);
  }
}
