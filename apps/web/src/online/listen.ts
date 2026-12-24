// Clicks and choices on the screens for playing with friends, and the ?join= in the address.
import type { Match } from '@tyrants/net';
import { isCode } from '@tyrants/net';
import type { FactionId } from '@tyrants/sim';
import type { Game } from '../game/game.ts';
import { $, under } from '../page/dom.ts';
import { writeName } from '../page/storage.ts';
import { actWithFriends } from './actions.ts';

export function listenToFriends(g: Game): void {
  const { friends: f } = g;
  const menu = $('#menu');
  menu.addEventListener('click', (e) => {
    const b = under(e, 'button[data-n]');
    if (b) {
      actWithFriends(g, b.dataset);
    }
  });
  menu.addEventListener('submit', (e) => {
    e.preventDefault();
    void f.enter($<HTMLInputElement>('[data-n=code]', menu).value);
  });
  menu.addEventListener('change', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.dataset.n === 'name') {
      writeName(e.target.value);
    } else if (e.target instanceof HTMLSelectElement && f.match?.lob) {
      choose(g, f.match, e.target);
    }
  });
  menu.addEventListener('pointerdown', () => f.press());
  for (const t of ['pointerup', 'pointercancel']) {
    addEventListener(t, () => setTimeout(() => f.release(), 0));
  }

  const code = new URLSearchParams(location.search).get('join');
  if (code && isCode(code.toLowerCase())) {
    history.replaceState(null, '', location.pathname);
    setTimeout(() => f.enter(code), 0);
  }
}

/** A choice in the room. The match checks all of them, and says no to what a guest may not change. */
function choose(g: Game, m: Match, { dataset, value }: HTMLSelectElement): void {
  const id = dataset.n ?? '';
  if (dataset.i === undefined) {
    m.set({ [id]: value });
    return;
  }
  const seat = Number(dataset.i);
  if (m.lob?.seats[seat]?.g !== m.tag) {
    m.edit(seat, { [id]: value });
  } else if (id === 'team') {
    m.me({ team: Number(value) });
  } else {
    g.options.faction = value as FactionId;
    m.me({ faction: g.options.faction });
  }
}
