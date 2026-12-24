// Messages at the side: they come and go.
import type { Player } from '@tyrants/sim';
import { $, readable } from '../page/dom.ts';

/** `who` is the player who says it. */
export function addMessage(text: string, warn = false, who?: Player): void {
  const p = document.createElement('p');
  p.textContent = text;
  if (who) {
    const b = document.createElement('b');
    b.textContent = `${who.name}: `;
    b.style.color = readable(who.color);
    p.prepend(b);
  }
  if (warn) {
    p.className = 'warn';
  } else if (who) {
    p.className = 'said';
  }
  const log = $('#log');
  log.append(p);
  while (log.children.length > 6) {
    log.firstElementChild?.remove();
  }
  setTimeout(() => p.remove(), who ? 16000 : 7000);
}
