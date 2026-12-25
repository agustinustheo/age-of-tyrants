// The box beside the pointer that explains a button.
import type { Game } from '../game/game.ts';
import { $, esc, under } from '../page/dom.ts';
import type { Slot } from './commands.ts';
import { KEYS } from './commands.ts';
import { costLine, statsLine } from './parts.ts';

/** What it says: a command, or just a name and some text. */
export type Tip = Partial<Slot> & Pick<Slot, 'name'>;
let shown: Tip | null = null;

const keyOf = (g: Game, t: Tip): string =>
  t.key || (t.run && KEYS[g.ui?.items.indexOf(t as Slot) ?? -1]) || '';

export function showTip(g: Game, t: Tip | null | undefined, e?: PointerEvent): void {
  const box = $('#tip');
  if (!t || !e) {
    box.hidden = true;
    shown = null;
    return;
  }
  const p = g.w?.players[g.me];
  if (shown !== t) {
    shown = t;
    box.innerHTML = [
      `<h4>${esc(t.name)}<kbd>${keyOf(g, t)}</kbd></h4>`,
      costLine(t.cost, p),
      t.text ? `<div>${esc(t.text)}</div>` : '',
      t.unit && p ? statsLine(p.us[t.unit]) : '',
      t.more && !t.why ? `<div class="more">${esc(t.more)}</div>` : '',
      t.why ? `<div class="why">${esc(t.why)}.</div>` : '',
    ].join('');
  }
  box.hidden = false;
  const r = box.getBoundingClientRect();
  box.style.left = `${Math.max(6, Math.min(innerWidth - r.width - 6, e.clientX - 40))}px`;
  box.style.top = `${
    e.clientY > innerHeight / 2
      ? Math.min(e.clientY - 18, innerHeight - (under(e, '#bar') ? 196 : 0)) - r.height
      : e.clientY + 26
  }px`;
}
