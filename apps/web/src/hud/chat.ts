// The line to talk to the other players.
import type { Game } from '../game/game.ts';
import { $ } from '../page/dom.ts';

const form = $<HTMLFormElement>('#chat');
const line = $<HTMLInputElement>('input', form);

export function openChat(): void {
  form.hidden = false;
  line.value = '';
  line.focus();
}

export function listenToChat(g: Game): void {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = line.value.trim();
    if (text && g.net) {
      g.net.order(['say', text.slice(0, 200)]);
    }
    line.blur();
  });
  line.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      line.blur();
    }
    e.stopPropagation();
  });
  line.addEventListener('blur', () => {
    form.hidden = true;
  });
}
