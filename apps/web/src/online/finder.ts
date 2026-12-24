// Finding each other: the open battles, a new one, or a code.
import type { Hub, OpenRoom } from '@tyrants/net';
import { SEATS } from '@tyrants/net';
import type { MapId } from '@tyrants/sim';
import { MAPS } from '@tyrants/sim';
import { $, esc, find } from '../page/dom.ts';
import type { Options } from '../page/storage.ts';
import { readName } from '../page/storage.ts';
import { theme } from '../page/theme.ts';
import { friendBtn } from '../screens/parts.ts';
import type { Friends } from './friends.ts';

const NOWHERE =
  'Playing together is not available here. On the shared claude.ai page it works for signed-in members of the owner’s organization and people invited to the page. Everyone else can play from the game’s own server: run <code>pnpm host</code> in the project and open the address it prints.';

export function drawFinder(f: Friends, options: Options): void {
  const menu = $('#menu');
  const typed = find<HTMLInputElement>('[data-n=code]', menu)?.value || '';
  const focused = (document.activeElement as HTMLElement | null)?.dataset?.n;
  theme(options.faction);
  menu.innerHTML = `<div class="friends"><h2>Play with friends ${friendBtn('title', 'Back')}</h2>${f.note ? `<p class="flag">${esc(f.note)}</p>` : ''}<label>Your name <input data-n="name" maxlength="20" value="${esc(readName())}" placeholder="Player" autocomplete="off"></label>
    ${f.hub ? battles(f.hub, typed) : searching(f)}</div>`;
  if (focused) {
    find(`[data-n=${focused}]`, menu)?.focus();
  }
}

const searching = (f: Friends): string =>
  f.failed
    ? `<p>${NOWHERE}</p>${friendBtn('retry', 'Try again')}`
    : '<p>Looking for a way to reach other players…</p>';

const battles = (hub: Hub, typed: string): string =>
  `<section><h3>Open battles</h3>${
    hub.games.map(game).join('') ||
    '<p>Nobody has opened a battle yet. Open one and send your friends the code.</p>'
  }</section><div class="row">${friendBtn('host', 'Open a new battle', 'go')}</div><form class="row" data-n="codeform"><label>Or join with a code <input data-n="code" maxlength="12" value="${esc(typed)}" placeholder="k7mpq" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="btn">Join</button></form>`;

/** One open battle. All of it comes from other players. */
const game = (r: OpenRoom): string =>
  `<div class="game"><span><b>${esc(r.host || 'Someone')}</b> on ${esc(MAPS[r.map as MapId]?.name || 'an unknown map')}, ${r.n} of ${SEATS} seats taken</span>${friendBtn('join', 'Join', '', `data-code="${esc(r.code)}"`)}</div>`;
