// Clicks and choices on the screens for playing with friends, and the ?join= in the address.
import type { Match } from '@tyrants/net';
import { readCode } from '@tyrants/net';
import type { FactionId } from '@tyrants/sim';
import type { Game } from '../game/game.ts';
import { $, under } from '../page/dom.ts';
import { readTabSeat, readWatched, writeName } from '../page/storage.ts';
import { actWithFriends } from './actions.ts';
import { BAD_LINK } from './words.ts';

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
      f.match?.me({ name: e.target.value });
    } else if (e.target instanceof HTMLSelectElement && f.match?.lob) {
      choose(g, f.match, e.target);
    }
  });
  menu.addEventListener('pointerdown', () => f.press());
  for (const t of ['pointerup', 'pointercancel']) {
    addEventListener(t, () => setTimeout(() => f.release(), 0));
  }

  setTimeout(() => arrive(g), 0);
}

/** The page has just opened: maybe by an invitation, or it was loaded again in the middle of a battle. */
function arrive({ friends: f }: Game): void {
  const url = new URL(location.href);
  const invited = url.searchParams.get('join');
  if (invited !== null) {
    url.searchParams.delete('join');
    history.replaceState(null, '', url);
    if (readCode(invited)) {
      void f.enter(invited);
    } else {
      f.find(BAD_LINK);
    }
    return;
  }
  const [opened] = performance.getEntriesByType('navigation');
  if (opened instanceof PerformanceNavigationTiming && opened.type === 'reload' && readTabSeat()) {
    void f.back();
  } else if (readWatched()) {
    // phones also throw away a page in the background, and open it again as a new one
    void f.lookAgain();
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
