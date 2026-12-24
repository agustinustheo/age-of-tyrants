// The title screen.
import { painting } from '@tyrants/assets';
import { scene } from '../audio/music.ts';
import type { Game } from '../game/game.ts';
import { $, clock } from '../page/dom.ts';
import { readBattle, readSeat } from '../page/storage.ts';
import { theme } from '../page/theme.ts';
import { btn, friendBtn } from './parts.ts';

export function drawTitle(g: Game): void {
  scene('title');
  theme(g.options.faction);
  const saved = readBattle();
  const seat = readSeat();
  const buttons = [
    seat
      ? friendBtn('back', `Return to your friends’ ${seat.waiting ? 'room' : 'battle'}`, 'go')
      : '',
    saved ? btn('load', `Continue, ${clock(saved.time)} in`, 'go') : '',
    btn('setup', 'New battle', saved ? '' : 'go'),
    friendBtn('friends', 'Play with friends'),
    btn('help', 'How to play'),
    btn('models', 'Model viewer'),
  ];
  $('#menu').innerHTML =
    `<div class="title" style="--art:url(${painting('title')})"><h1>Age of<br>Tyrants</h1><div><p>Raise a town, breed an army of saurians, and take the field by land, water and air.</p><div class="row">${buttons.join('')}</div></div></div>`;
  if (seat) {
    void g.friends.checkSeat();
  }
}

/** Says on the title screen that something went wrong. */
export function titleAlert(text: string): void {
  $('#menu .title .row').insertAdjacentHTML('beforebegin', `<p role="alert"><b>${text}</b></p>`);
}
