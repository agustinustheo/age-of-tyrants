// The title screen.
import { painting } from '@tyrants/assets';
import { scene } from '../audio/music.ts';
import type { Game } from '../game/game.ts';
import { $, esc, find } from '../page/dom.ts';
import { readSeat } from '../page/storage.ts';
import { theme } from '../page/theme.ts';
import { ageName, placeName } from '../saves/record.ts';
import { dayAndTime } from '../saves/words.ts';
import { btn, friendBtn } from './parts.ts';

export function drawTitle(g: Game): void {
  scene('title');
  theme(g.options.faction);
  const seat = readSeat();
  const buttons = [
    seat
      ? friendBtn('back', `Return to your friends’ ${seat.waiting ? 'room' : 'battle'}`, 'go')
      : '',
    btn('setup', 'New battle', 'go'),
    btn('saves', 'Saved battles'),
    friendBtn('friends', 'Play with friends'),
    btn('help', 'How to play'),
    import.meta.env.VITE_MODEL_VIEWER === 'off' ? '' : btn('models', 'Model viewer'),
    btn('report', 'Report a bug'),
  ];
  $('#menu').innerHTML =
    `<div class="title" style="--art:url(${painting('title')})"><h1>Age of<br>Tyrants</h1><div><p>Raise a town, breed an army of saurians, and take the field by land, water and air.</p><div id="latest"></div><div class="row">${buttons.join('')}</div></div></div>`;
  showLatest(g);
  if (seat) {
    void g.friends.checkSeat();
  }
}

/** The battle to carry on with, once the saves have been read. */
export function showLatest(g: Game): void {
  const box = find('#latest');
  if (!box) {
    return;
  }
  const s = g.saves.latest;
  const { about } = s ?? {};
  box.innerHTML =
    s && about
      ? `<button type="button" class="btn go latest" data-a="load">${s.picture ? `<img alt="" src="${esc(s.picture)}">` : ''}<span><b>Continue</b><span>${esc(placeName(about))}</span><small>${esc(ageName(about))}, saved ${esc(dayAndTime(s.when))}</small></span></button>`
      : '';
  $('#menu [data-a=setup]').classList.toggle('go', !s);
}

/** Says on the title screen that something went wrong. */
export function titleAlert(text: string): void {
  find('#menu .title [role=alert]')?.remove();
  $('#latest').insertAdjacentHTML('beforebegin', `<p role="alert"><b>${text}</b></p>`);
}
