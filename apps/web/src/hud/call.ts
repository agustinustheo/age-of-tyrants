// The button that calls the allies. It is only there while an ally is alive: quiet in peace, bright when this player is
// attacked, and after a call it counts the seconds to the next one.
import { CALL_WAIT, callWait, raidOn } from '@tyrants/sim';
import { callAllies, hasAllies } from '../game/call.ts';
import type { Battle } from '../game/game.ts';
import { $ } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import type { Hud } from './hud.ts';
import { onHover, onPress } from './listen.ts';
import type { Tip } from './tooltip.ts';

type State = 'calm' | 'ready' | 'wait';

const NAME = 'Call your allies';
const TEXT = `Computer allies send some of their soldiers to where you are attacked. Other players see where it is. You can call again after ${CALL_WAIT} seconds.`;

export class CallButton {
  private readonly g: Battle;
  private readonly ui: Hud;
  private readonly button = $<HTMLButtonElement>('#call');
  /** What the button shows. */
  private shown = '';
  private tip: Tip = { name: NAME };
  /** The pointer that rests on the button, so that the text beside it stays true. */
  private over: PointerEvent | null = null;

  constructor(g: Battle, ui: Hud) {
    this.g = g;
    this.ui = ui;
    this.button.setAttribute('aria-label', NAME);
    this.button.innerHTML = `${svg('horn')}<span></span>`;
    onPress(this.button, () => {
      callAllies(g);
      this.refresh();
    });
    onHover(ui, this.button, (e) => {
      this.over = e;
      return this.tip;
    });
    this.button.addEventListener('pointerleave', () => (this.over = null));
  }

  refresh(): void {
    const { g, button } = this;
    const on = hasAllies(g);
    if (button.hidden === on) {
      button.hidden = !on;
      $('#hud').classList.toggle('allied', on);
      this.ui.tip(null);
      this.over = null;
    }
    if (!on) {
      return;
    }
    const p = g.w.players[g.me];
    const wait = Math.ceil(callWait(g.w, p));
    const state: State = wait ? 'wait' : raidOn(g.w, p) ? 'ready' : 'calm';
    const now = `${state} ${wait}`;
    if (now === this.shown) {
      return;
    }
    this.shown = now;
    button.className = state;
    button.style.setProperty('--left', `${(wait / CALL_WAIT) * 100}%`);
    $('span', button).textContent = wait
      ? `${wait} s`
      : state === 'ready'
        ? 'Call allies'
        : 'Allies';
    this.tip = {
      name: NAME,
      key: 'N',
      text: TEXT,
      why: wait
        ? `You can call again in ${wait} s`
        : state === 'calm'
          ? 'Nobody is attacking your land'
          : undefined,
    };
    if (this.over) {
      this.ui.tip(this.tip, this.over);
    }
  }
}
